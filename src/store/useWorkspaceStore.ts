import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_APP_ADVANCED_SETTINGS, DEFAULT_STYLUS_SETTINGS, mergeAppAdvancedSettings } from '../data/seed';
import {
  deleteNoteFromDB,
  loadWorkspaceFromDB,
  resetDatabaseToSeed,
  saveFolderToDB,
  saveMetaToDB,
  saveNoteToDB,
  saveStyleTemplatesToDB,
} from '../db/database';
import { registerAndroidAppPause } from '../native/androidBridge';
import { DEFAULT_NOTE_LOCK_POLICY, type NoteLockPolicy } from '../utils/noteSecurity';
import {
  cloneStyleConfig,
  createStyleTemplatePreset,
  getResolvedStyleConfig,
  mergeStyleConfig,
  stripUndefinedDeep,
} from '../utils/stylePresets';
import type {
  AppAdvancedSettings,
  EditorMode,
  FolderItem,
  NoteItem,
  NoteStyleConfigPatch,
  NoteTemplateCategory,
  NoteTemplatePreset,
  NoteType,
  StylusSettings,
} from '../types';

function formatTimeNow(): string {
  const d = new Date();
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export function formatRelativeTime(ts: number): string {
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `Active ${diffMin}m ago`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Active ${diffH}h ago`;
  const diffD = Math.round(diffH / 24);
  return `Active ${diffD}d ago`;
}

export function stripHtmlToExcerpt(html: string): string {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > 105 ? `${text.slice(0, 102)}...` : text;
}

export function useWorkspaceStore() {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [lastOpenedId, setLastOpenedId] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [stylusSettings, setStylusSettings] = useState<StylusSettings>(DEFAULT_STYLUS_SETTINGS);
  const [appSettings, setAppSettings] = useState<AppAdvancedSettings>(() =>
    mergeAppAdvancedSettings(DEFAULT_APP_ADVANCED_SETTINGS),
  );
  const [lockPolicy, setLockPolicy] = useState<NoteLockPolicy>(DEFAULT_NOTE_LOCK_POLICY);
  const [savedStyleTemplates, setSavedStyleTemplates] = useState<NoteTemplatePreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const notesRef = useRef<NoteItem[]>([]);
  const pendingNotesRef = useRef<Map<string, NoteItem>>(new Map());
  const flushTimerRef = useRef<number | null>(null);

  const commitNotesState = useCallback((nextNotes: NoteItem[]) => {
    notesRef.current = nextNotes;
    setNotes(nextNotes);
  }, []);

  const flushPendingSaves = useCallback(async () => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const entries = Array.from(pendingNotesRef.current.values());
    if (entries.length === 0) return;
    pendingNotesRef.current.clear();
    setSaveStatus('saving');
    try {
      await Promise.all(entries.map((n) => saveNoteToDB(n)));
      if (pendingNotesRef.current.size === 0) {
        setSaveStatus('saved');
      }
    } catch {
      for (const n of entries) {
        if (!pendingNotesRef.current.has(n.id)) {
          pendingNotesRef.current.set(n.id, n);
        }
      }
      setSaveStatus('error');
    }
  }, []);

  const scheduleNoteSave = useCallback(
    (note: NoteItem, immediate = false) => {
      pendingNotesRef.current.set(note.id, note);
      setSaveStatus('saving');
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (immediate) {
        void flushPendingSaves();
        return;
      }
      flushTimerRef.current = window.setTimeout(() => {
        void flushPendingSaves();
      }, 150);
    },
    [flushPendingSaves],
  );

  useEffect(() => {
    let active = true;
    loadWorkspaceFromDB()
      .then((snap) => {
        if (!active) return;
        notesRef.current = snap.notes;
        setNotes(snap.notes);
        setFolders(snap.folders);
        setLastOpenedId(snap.lastOpenedId);
        setDarkMode(snap.darkMode);
        setStylusSettings(snap.stylusSettings);
        setAppSettings(mergeAppAdvancedSettings(snap.appSettings));
        if (snap.lockPolicy) setLockPolicy(snap.lockPolicy);
        setSavedStyleTemplates(Array.isArray(snap.savedStyleTemplates) ? snap.savedStyleTemplates : []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to open local IndexedDB database.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Recovery flush when tab hides, closes, or Android app backgrounds
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flushPendingSaves();
    };
    const onPageHide = () => {
      void flushPendingSaves();
    };
    const onBeforeUnload = () => {
      void flushPendingSaves();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    const unsubPause = registerAndroidAppPause(() => {
      void flushPendingSaves();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      unsubPause();
      void flushPendingSaves();
    };
  }, [flushPendingSaves]);

  const createNote = useCallback(
    (opts?: {
      type?: NoteType;
      defaultEditorMode?: EditorMode;
      folderId?: string;
      title?: string;
    }): NoteItem => {
      const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const type = opts?.type ?? 'notes';
      const defaultMode = opts?.defaultEditorMode ?? 'stylus';
      const modeLabel = defaultMode === 'typing' ? 'Typing' : 'Typing + Stylus';
      const title = opts?.title ?? (type === 'document' ? 'Untitled Document' : 'Untitled Note');
      const now = Date.now();
      const newNote: NoteItem = {
        id,
        type,
        group: 'today',
        preview: defaultMode === 'stylus' ? 'sketch' : 'doc',
        title,
        mode: modeLabel,
        updated: formatTimeNow(),
        updatedAt: now,
        excerpt: '',
        folderId: opts?.folderId,
        tags: [],
        favorite: false,
        locked: false,
        pageTemplate: 'blank',
        scrollDirection: 'vertical',
        pageBackground: 'transparent',
        pageSize: 'auto',
        pageOrientation: 'vertical',
        adjustDarkMode: false,
        defaultEditorMode: defaultMode,
        fingerDrawing: stylusSettings.fingerDrawing,
        mathsSolver: false,
        cover: {
          enabled: false,
          category: 'text',
          palette: 'cobalt',
          style: 'summary',
          sticker: 'none',
        },
        activePageIndex: 0,
        pages: [
          {
            id: `${id}-p1`,
            label: 'Page 1',
            bookmarked: false,
            attachments: [],
            stickyNotes: [],
            textBoxes: [],
            html: '',
            strokes: [],
          },
        ],
      };

      commitNotesState([newNote, ...notesRef.current]);
      setLastOpenedId(newNote.id);
      void saveNoteToDB(newNote);
      void saveMetaToDB('lastOpenedId', newNote.id);
      return newNote;
    },
    [commitNotesState, stylusSettings.fingerDrawing],
  );

  const duplicateNote = useCallback(
    (noteId: string): NoteItem | null => {
      const source = notesRef.current.find((n) => n.id === noteId);
      if (!source) return null;
      const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const copy: NoteItem = {
        ...JSON.parse(JSON.stringify(source)),
        id,
        title: `${source.title} (Copy)`,
        group: 'today',
        updated: formatTimeNow(),
        updatedAt: Date.now(),
      };
      commitNotesState([copy, ...notesRef.current]);
      void saveNoteToDB(copy);
      return copy;
    },
    [commitNotesState],
  );

  const registerNote = useCallback(
    (newNote: NoteItem): NoteItem => {
      const stamped: NoteItem = {
        ...newNote,
        updated: formatTimeNow(),
        updatedAt: Date.now(),
      };
      commitNotesState([stamped, ...notesRef.current]);
      setLastOpenedId(stamped.id);
      void saveNoteToDB(stamped);
      void saveMetaToDB('lastOpenedId', stamped.id);
      return stamped;
    },
    [commitNotesState],
  );

  const updateNote = useCallback(
    (noteId: string, updater: (note: NoteItem) => NoteItem, options?: { immediate?: boolean }) => {
      let updatedNote: NoteItem | null = null;
      const nextList = notesRef.current.map((n) => {
        if (n.id !== noteId) return n;
        const next: NoteItem = {
          ...updater(n),
          updated: formatTimeNow(),
          updatedAt: Date.now(),
        };
        updatedNote = next;
        return next;
      });
      if (!updatedNote) return;
      commitNotesState(nextList);
      scheduleNoteSave(updatedNote, options?.immediate ?? false);
    },
    [commitNotesState, scheduleNoteSave],
  );

  const markOpened = useCallback((noteId: string) => {
    setLastOpenedId(noteId);
    void saveMetaToDB('lastOpenedId', noteId);
  }, []);

  const deleteNote = useCallback(
    (noteId: string) => {
      pendingNotesRef.current.delete(noteId);
      const remaining = notesRef.current.filter((n) => n.id !== noteId);
      commitNotesState(remaining);
      setLastOpenedId((curr) => {
        const nextId = curr === noteId ? (remaining[0]?.id ?? null) : curr;
        void saveMetaToDB('lastOpenedId', nextId);
        return nextId;
      });
      void deleteNoteFromDB(noteId);
    },
    [commitNotesState],
  );

  const createFolder = useCallback((name: string, tab: string, body: string): FolderItem => {
    const folder: FolderItem = {
      id: `folder-${Date.now()}`,
      name: name.trim() || 'New Folder',
      tab,
      body,
    };
    setFolders((prev) => [...prev, folder]);
    void saveFolderToDB(folder);
    return folder;
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      void saveMetaToDB('darkMode', next);
      return next;
    });
  }, []);

  const updateStylusSettings = useCallback((patch: Partial<StylusSettings>) => {
    setStylusSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveMetaToDB('stylusSettings', next);
      return next;
    });
  }, []);

  const updateAppSettings = useCallback((patch: Partial<AppAdvancedSettings>) => {
    setAppSettings((prev) => {
      const next = mergeAppAdvancedSettings({ ...prev, ...patch });
      void saveMetaToDB('appSettings', next);
      return next;
    });
  }, []);

  const updateLockPolicy = useCallback((next: NoteLockPolicy) => {
    setLockPolicy(next);
    void saveMetaToDB('lockPolicy', next);
  }, []);

  const saveStyleTemplate = useCallback((template: NoteTemplatePreset) => {
    const cleaned = stripUndefinedDeep(template);
    setSavedStyleTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === cleaned.id);
      const next =
        idx >= 0
          ? prev.map((t, i) => (i === idx ? { ...cleaned, updatedAt: Date.now() } : t))
          : [cleaned, ...prev];
      void saveStyleTemplatesToDB(next);
      return next;
    });
  }, []);

  const deleteStyleTemplate = useCallback((templateId: string) => {
    setSavedStyleTemplates((prev) => {
      const next = prev.filter((t) => t.id !== templateId);
      void saveStyleTemplatesToDB(next);
      return next;
    });
  }, []);

  const updateNoteStyleConfig = useCallback(
    (noteId: string, patch: NoteStyleConfigPatch, options?: { immediate?: boolean }) => {
      updateNote(
        noteId,
        (note) => {
          const base = getResolvedStyleConfig(note);
          return {
            ...note,
            styleConfig: stripUndefinedDeep(mergeStyleConfig(base, patch)),
          };
        },
        options,
      );
    },
    [updateNote],
  );

  const applyStyleTemplateToNote = useCallback(
    (noteId: string, template: NoteTemplatePreset, options?: { includeStarterBlocks?: boolean }) => {
      updateNote(
        noteId,
        (note) => {
          const next: NoteItem = {
            ...note,
            styleConfig: stripUndefinedDeep(cloneStyleConfig(template.styleConfig)),
          };
          if (options?.includeStarterBlocks && template.starterBlocks?.length && note.pages.length > 0) {
            const firstPage = note.pages[0];
            const existingBlocks = firstPage.blocks ?? [];
            const clonedBlocks = stripUndefinedDeep(
              JSON.parse(JSON.stringify(template.starterBlocks)) as typeof existingBlocks,
            );
            next.pages = note.pages.map((p, i) =>
              i === 0 ? { ...p, blocks: [...existingBlocks, ...clonedBlocks] } : p,
            );
          }
          return next;
        },
        { immediate: true },
      );
    },
    [updateNote],
  );

  const cloneStyleTemplateFromNote = useCallback(
    (
      noteId: string,
      name: string,
      category: NoteTemplateCategory = 'custom',
      includeBlocks = false,
    ): NoteTemplatePreset | null => {
      const source = notesRef.current.find((n) => n.id === noteId);
      if (!source) return null;
      const preset = createStyleTemplatePreset({
        name,
        category,
        styleConfig: getResolvedStyleConfig(source),
        starterBlocks: includeBlocks ? source.pages[0]?.blocks : undefined,
      });
      saveStyleTemplate(preset);
      return preset;
    },
    [saveStyleTemplate],
  );

  const resetWorkspace = useCallback(async () => {
    const snap = await resetDatabaseToSeed();
    setNotes(snap.notes);
    setFolders(snap.folders);
    setLastOpenedId(snap.lastOpenedId);
    setDarkMode(snap.darkMode);
    setStylusSettings(snap.stylusSettings);
    setAppSettings(mergeAppAdvancedSettings(snap.appSettings));
    setLockPolicy(DEFAULT_NOTE_LOCK_POLICY);
    setSavedStyleTemplates(snap.savedStyleTemplates ?? []);
  }, []);

  return {
    notes,
    folders,
    lastOpenedId,
    darkMode,
    stylusSettings,
    appSettings,
    lockPolicy,
    savedStyleTemplates,
    loading,
    error,
    saveStatus,
    createNote,
    registerNote,
    duplicateNote,
    updateNote,
    markOpened,
    deleteNote,
    createFolder,
    toggleDarkMode,
    updateStylusSettings,
    updateAppSettings,
    updateLockPolicy,
    saveStyleTemplate,
    deleteStyleTemplate,
    updateNoteStyleConfig,
    applyStyleTemplateToNote,
    cloneStyleTemplateFromNote,
    resetWorkspace,
    flushPendingSaves,
  };
}
