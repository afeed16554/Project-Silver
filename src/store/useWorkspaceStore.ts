import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_STYLUS_SETTINGS } from '../data/seed';
import {
  deleteNoteFromDB,
  loadWorkspaceFromDB,
  resetDatabaseToSeed,
  saveFolderToDB,
  saveMetaToDB,
  saveNoteToDB,
} from '../db/database';
import type { EditorMode, FolderItem, NoteItem, NoteType, StylusSettings } from '../types';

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
  if (!text) return 'Blank canvas ready for typing and stylus ink.';
  return text.length > 105 ? `${text.slice(0, 102)}...` : text;
}

export function useWorkspaceStore() {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [lastOpenedId, setLastOpenedId] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [stylusSettings, setStylusSettings] = useState<StylusSettings>(DEFAULT_STYLUS_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const pendingNotesRef = useRef<Map<string, NoteItem>>(new Map());
  const flushTimerRef = useRef<number | null>(null);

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
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, []);

  const scheduleNoteSave = useCallback(
    (note: NoteItem) => {
      pendingNotesRef.current.set(note.id, note);
      setSaveStatus('saving');
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
      flushTimerRef.current = window.setTimeout(() => {
        void flushPendingSaves();
      }, 280);
    },
    [flushPendingSaves],
  );

  useEffect(() => {
    let active = true;
    loadWorkspaceFromDB()
      .then((snap) => {
        if (!active) return;
        setNotes(snap.notes);
        setFolders(snap.folders);
        setLastOpenedId(snap.lastOpenedId);
        setDarkMode(snap.darkMode);
        setStylusSettings(snap.stylusSettings);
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

  // Recovery flush when tab hides or unloads
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flushPendingSaves();
    };
    const onBeforeUnload = () => {
      void flushPendingSaves();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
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
        excerpt: 'Start typing or pick up the stylus to sketch your ideas.',
        folderId: opts?.folderId,
        tags: [],
        favorite: false,
        locked: false,
        pageTemplate: 'blank',
        scrollDirection: 'vertical',
        pageBackground: 'transparent',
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
            html: `<h1>${title}</h1><p>Start typing here, or switch to Stylus Mode above to annotate freely.</p>`,
            strokes: [],
          },
        ],
      };

      setNotes((prev) => [newNote, ...prev]);
      setLastOpenedId(newNote.id);
      void saveNoteToDB(newNote);
      void saveMetaToDB('lastOpenedId', newNote.id);
      return newNote;
    },
    [stylusSettings.fingerDrawing],
  );

  const duplicateNote = useCallback(
    (noteId: string): NoteItem | null => {
      const source = notes.find((n) => n.id === noteId);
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
      setNotes((prev) => [copy, ...prev]);
      void saveNoteToDB(copy);
      return copy;
    },
    [notes],
  );

  const updateNote = useCallback(
    (noteId: string, updater: (note: NoteItem) => NoteItem) => {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== noteId) return n;
          const next: NoteItem = {
            ...updater(n),
            updated: formatTimeNow(),
            updatedAt: Date.now(),
          };
          scheduleNoteSave(next);
          return next;
        }),
      );
    },
    [scheduleNoteSave],
  );

  const markOpened = useCallback((noteId: string) => {
    setLastOpenedId(noteId);
    void saveMetaToDB('lastOpenedId', noteId);
  }, []);

  const deleteNote = useCallback((noteId: string) => {
    pendingNotesRef.current.delete(noteId);
    setNotes((prev) => {
      const remaining = prev.filter((n) => n.id !== noteId);
      setLastOpenedId((curr) => {
        const nextId = curr === noteId ? (remaining[0]?.id ?? null) : curr;
        void saveMetaToDB('lastOpenedId', nextId);
        return nextId;
      });
      return remaining;
    });
    void deleteNoteFromDB(noteId);
  }, []);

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

  const resetWorkspace = useCallback(async () => {
    const snap = await resetDatabaseToSeed();
    setNotes(snap.notes);
    setFolders(snap.folders);
    setLastOpenedId(snap.lastOpenedId);
    setDarkMode(snap.darkMode);
    setStylusSettings(snap.stylusSettings);
  }, []);

  return {
    notes,
    folders,
    lastOpenedId,
    darkMode,
    stylusSettings,
    loading,
    error,
    saveStatus,
    createNote,
    duplicateNote,
    updateNote,
    markOpened,
    deleteNote,
    createFolder,
    toggleDarkMode,
    updateStylusSettings,
    resetWorkspace,
    flushPendingSaves,
  };
}
