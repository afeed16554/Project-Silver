import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Keyboard,
  LayoutGrid,
  Library,
  Lock,
  Menu,
  Mic,
  Moon,
  MoreVertical,
  NotebookPen,
  PenLine,
  PenTool,
  Plus,
  RotateCcw,
  Rows3,
  Search,
  Settings,
  Share2,
  Shield,
  SquarePen,
  Star,
  Sun,
  Trash2,
  Type,
  User,
  X,
} from 'lucide-react';
import {
  exportNotesAsPdf,
  shareNotesAsPdf,
  type PdfDeliveryOutcome,
} from '../engine/export/exportManager';
import { importPdfFileAsPages } from '../engine/import/pdfImporter';
import { useOneHandMode } from '../hooks/useOneHandMode';
import type { FolderItem, LibraryCategory, NoteItem, NoteTemplatePreset, ViewMode } from '../types';
import { isVoiceNote } from '../utils/history';
import { pruneMissingSelectedIds, toggleSelectedNoteId } from '../utils/pageGeometry';
import { DEFAULT_NOTE_LOCK_POLICY, type NoteLockPolicy } from '../utils/noteSecurity';
import { NOTE_STYLE_PRESETS, createStyleTemplatePreset } from '../utils/stylePresets';
import { AmbientBackdrop } from './AmbientBackdrop';
import { DismissBackdrop } from './DismissBackdrop';
import { LockSecurityModal, UnlockNoteModal } from './NoteLockModal';
import { NoteThumbnail } from './NoteThumbnail';
import { PdfImportModal } from './PdfImportModal';
import { PdfImportIcon } from './ToolIcons';

interface LibraryWorkspaceProps {
  notes: NoteItem[];
  folders: FolderItem[];
  lastOpenedId: string | null;
  darkMode: boolean;
  stylusFingerDrawing: boolean;
  lockPolicy?: NoteLockPolicy;
  savedStyleTemplates?: NoteTemplatePreset[];
  onCreateNoteFromTemplate?: (template: NoteTemplatePreset) => void;
  onUpdateLockPolicy?: (policy: NoteLockPolicy) => void;
  onOpenNote: (noteId: string) => void;
  onCreateNote: (type: 'document' | 'notes', mode: 'stylus' | 'typing', folderId?: string) => void;
  onImportPdfNote: (note: NoteItem) => void;
  onDuplicateNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onRenameNote: (noteId: string, title: string) => void;
  onMoveNote: (noteId: string, folderId: string | undefined) => void;
  onToggleFavorite: (noteId: string) => void;
  onToggleLock: (noteId: string) => void;
  onCreateFolder: (name: string, tab: string, body: string) => void;
  onToggleDarkMode: () => void;
  onResetWorkspace: () => void;
  onOpenStylusSettings: (tab?: 'settings' | 'diagnostics') => void;
  onOpenAdvancedSettings?: () => void;
  onToast: (msg: string) => void;
}

const FOLDER_COLORS = [
  { tab: '#4C7EFF', body: 'rgba(52, 82, 148, 0.55)', label: 'Blue' },
  { tab: '#F44336', body: 'rgba(130, 48, 44, 0.55)', label: 'Red' },
  { tab: '#84C341', body: 'rgba(84, 114, 42, 0.65)', label: 'Green' },
  { tab: '#BA55D3', body: 'rgba(92, 54, 128, 0.55)', label: 'Purple' },
  { tab: '#F97316', body: 'rgba(154, 68, 20, 0.55)', label: 'Orange' },
  { tab: '#9E9E9E', body: 'rgba(90, 90, 90, 0.55)', label: 'Slate' },
];

export function LibraryWorkspace({
  notes,
  folders,
  lastOpenedId,
  darkMode,
  stylusFingerDrawing,
  lockPolicy = DEFAULT_NOTE_LOCK_POLICY,
  savedStyleTemplates = [],
  onCreateNoteFromTemplate,
  onUpdateLockPolicy,
  onOpenNote,
  onCreateNote,
  onImportPdfNote,
  onDuplicateNote,
  onDeleteNote,
  onRenameNote,
  onMoveNote,
  onToggleFavorite,
  onToggleLock,
  onCreateFolder,
  onToggleDarkMode,
  onResetWorkspace,
  onOpenStylusSettings,
  onOpenAdvancedSettings,
  onToast,
}: LibraryWorkspaceProps) {
  const [activeCategory, setActiveCategory] = useState<LibraryCategory>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [foldersSublistOpen, setFoldersSublistOpen] = useState(false);
  const [foldersSheetOpen, setFoldersSheetOpen] = useState(false);
  const [isLiveView, setIsLiveView] = useState<ViewMode>('live');
  const { isCompactViewport, useThumbDock, isLandscapeMobile } = useOneHandMode();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'title'>('recent');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lockSecurityOpen, setLockSecurityOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColorIdx, setNewFolderColorIdx] = useState(0);
  const [unlockTarget, setUnlockTarget] = useState<NoteItem | null>(null);
  const [contextNoteId, setContextNoteId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<NoteItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [moveTargets, setMoveTargets] = useState<NoteItem[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [pdfModalProgress, setPdfModalProgress] = useState<{
    active: boolean;
    fileName: string;
    currentPage: number;
    totalPages: number;
  } | null>(null);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const suppressClickIdRef = useRef<string | null>(null);

  const isSelectionMode = selectedIds.length > 0;
  const selectedNotes = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const idSet = new Set(selectedIds);
    return notes.filter((n) => idSet.has(n.id));
  }, [notes, selectedIds]);

  useEffect(() => {
    setSelectedIds((prev) => pruneMissingSelectedIds(prev, notes));
  }, [notes]);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => () => cancelLongPress(), [cancelLongPress]);

  useEffect(() => {
    if (!isSelectionMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSelectionMode]);

  const docCount = useMemo(() => notes.filter((n) => n.type === 'document').length, [notes]);
  const noteCount = useMemo(() => notes.filter((n) => n.type === 'notes').length, [notes]);
  const voiceCount = useMemo(() => notes.filter(isVoiceNote).length, [notes]);
  const bookmarkCount = useMemo(
    () => notes.filter((n) => n.favorite || n.pages.some((p) => p.bookmarked)).length,
    [notes],
  );

  const activeFolder = useMemo(
    () => (activeFolderId ? folders.find((f) => f.id === activeFolderId) ?? null : null),
    [folders, activeFolderId],
  );

  void lastOpenedId;

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = notes.filter((item) => {
      if (activeFolderId) {
        if (item.folderId !== activeFolderId) return false;
      } else if (activeCategory === 'bookmarks') {
        if (!item.favorite && !item.pages.some((p) => p.bookmarked)) return false;
      } else if (activeCategory === 'voice') {
        if (!isVoiceNote(item)) return false;
      } else if (activeCategory !== 'all' && activeCategory !== 'folders') {
        if (item.type !== activeCategory) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.mode.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, activeCategory, activeFolderId, searchQuery, sortBy]);

  const pageTitle = activeFolder
    ? activeFolder.name
    : activeCategory === 'all'
      ? 'All Notes'
      : activeCategory === 'voice'
        ? 'Voice Notes'
        : activeCategory === 'notes'
          ? 'Notes'
          : activeCategory === 'folders'
            ? 'Folders'
            : activeCategory === 'bookmarks'
              ? 'Bookmarks'
              : 'Document';

  const badgeCount =
    activeCategory === 'folders' && !activeFolder ? folders.length : filteredNotes.length;

  function handleSelectCategory(cat: LibraryCategory) {
    setActiveCategory(cat);
    setActiveFolderId(null);
    setMoreMenuOpen(false);
    setContextNoteId(null);
    setSelectedIds([]);
  }

  function startCardLongPress(noteId: string, e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelLongPress();
    longPressOriginRef.current = { id: noteId, x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      suppressClickIdRef.current = noteId;
      setContextNoteId(null);
      setMoreMenuOpen(false);
      setSelectedIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
      try {
        navigator.vibrate?.(16);
      } catch {
        // Ignore if vibration is unavailable
      }
    }, 420);
  }

  function moveCardLongPress(e: React.PointerEvent<HTMLButtonElement>) {
    const origin = longPressOriginRef.current;
    if (!origin) return;
    if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) {
      cancelLongPress();
    }
  }

  function handleCardClick(item: NoteItem) {
    if (suppressClickIdRef.current === item.id) {
      suppressClickIdRef.current = null;
      return;
    }
    if (isSelectionMode) {
      setSelectedIds((prev) => toggleSelectedNoteId(prev, item.id));
      return;
    }
    setContextNoteId(null);
    if (item.locked) {
      setUnlockTarget(item);
      return;
    }
    onOpenNote(item.id);
  }

  const reportPdfOutcome = (outcome: PdfDeliveryOutcome, intent: 'export' | 'share', count: number) => {
    const unit = count === 1 ? 'PDF' : `${count} notes PDF`;
    if (outcome === 'shared') {
      onToast(intent === 'share' ? `${unit} ready to share` : `${unit} exported`);
    } else if (outcome === 'saved-documents') {
      onToast(`Saved ${unit} to Documents/SilverNote`);
    } else if (outcome === 'downloaded') {
      onToast(`Exported ${unit}`);
    }
  };

  async function handleBatchPdf(intent: 'export' | 'share') {
    if (selectedNotes.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      onToast('Generating PDF...');
      const outcome =
        intent === 'share'
          ? await shareNotesAsPdf(selectedNotes)
          : await exportNotesAsPdf(selectedNotes);
      reportPdfOutcome(outcome, intent, selectedNotes.length);
      if (outcome !== 'canceled') {
        setSelectedIds([]);
      }
    } catch {
      onToast(intent === 'share' ? 'Failed to share PDF' : 'Failed to export PDF');
    } finally {
      setBatchBusy(false);
    }
  }

  function handleBatchDelete() {
    if (selectedNotes.length === 0) return;
    const count = selectedNotes.length;
    selectedNotes.forEach((n) => onDeleteNote(n.id));
    setSelectedIds([]);
    onToast(count === 1 ? `Deleted "${selectedNotes[0].title}"` : `Deleted ${count} notes`);
  }

  function handleQuickAdd() {
    const type = activeCategory === 'notes' ? 'notes' : 'document';
    onCreateNote(type, type === 'notes' ? 'stylus' : 'typing', activeFolderId ?? undefined);
  }

  function triggerImportPdf() {
    setMoreMenuOpen(false);
    pdfInputRef.current?.click();
  }

  async function handlePdfImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importingPdf) return;
    setImportingPdf(true);
    setPdfModalProgress({ active: true, fileName: file.name, currentPage: 1, totalPages: 1 });
    const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      const res = await importPdfFileAsPages(file, noteId, {
        onProgress: (cur, total) => {
          setPdfModalProgress({ active: true, fileName: file.name, currentPage: cur, totalPages: total });
        },
      });
      const newNote: NoteItem = {
        id: noteId,
        type: 'document',
        group: 'today',
        preview: 'doc',
        title: res.title,
        mode: 'Typing + Stylus',
        updated: '',
        updatedAt: Date.now(),
        excerpt: res.excerpt,
        folderId: activeFolderId ?? undefined,
        tags: ['pdf'],
        favorite: false,
        locked: false,
        pageTemplate: 'blank',
        scrollDirection: 'vertical',
        pageBackground: 'paper-white',
        pageSize: res.pageSize,
        pageOrientation: res.pageOrientation,
        adjustDarkMode: false,
        defaultEditorMode: 'stylus',
        fingerDrawing: stylusFingerDrawing,
        mathsSolver: false,
        cover: {
          enabled: false,
          category: 'text',
          palette: 'cobalt',
          style: 'summary',
          sticker: 'none',
        },
        activePageIndex: 0,
        pages: res.pages,
      };
      onImportPdfNote(newNote);
      onToast(
        res.totalPagesInPdf > res.pages.length
          ? `Imported first ${res.pages.length} of ${res.totalPagesInPdf} PDF pages`
          : `Imported ${res.pages.length} PDF ${res.pages.length === 1 ? 'page' : 'pages'}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to read the selected PDF.');
    } finally {
      setImportingPdf(false);
      setPdfModalProgress(null);
    }
  }

  function handleCreateFolderSubmit(e: React.FormEvent) {
    e.preventDefault();
    const preset = FOLDER_COLORS[newFolderColorIdx];
    const name = newFolderName.trim() || 'Untitled Folder';
    onCreateFolder(name, preset.tab, preset.body);
    onToast(`Created folder "${name}"`);
    setNewFolderName('');
    setNewFolderOpen(false);
    setActiveCategory('folders');
    setActiveFolderId(null);
  }

  const todayNotes = filteredNotes.filter((n) => n.group === 'today');
  const weekNotes = filteredNotes.filter((n) => n.group === 'week');

  const renderCardActions = (item: NoteItem) => {
    const isSelected = selectedIds.includes(item.id);
    if (isSelectionMode) {
      return (
        <button
          type="button"
          aria-label={isSelected ? `Deselect ${item.title}` : `Select ${item.title}`}
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIds((prev) => toggleSelectedNoteId(prev, item.id));
          }}
          className={`absolute top-gutter-sm right-gutter-sm z-20 w-7 h-7 rounded-full flex items-center justify-center border transition-all shadow-md ${
            isSelected
              ? 'bg-ink-blue border-ink-blue text-dark-primary scale-105'
              : 'bg-dark-surface-container/85 border-dark-primary/35 text-transparent hover:border-dark-primary'
          }`}
        >
          <Check className="w-4 h-4" aria-hidden="true" />
        </button>
      );
    }
    return (
    <div
      className={`absolute top-gutter-sm right-gutter-sm ${contextNoteId === item.id ? 'z-50' : 'z-20'}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={`Options for ${item.title}`}
        onClick={() => setContextNoteId((cur) => (cur === item.id ? null : item.id))}
        className="w-8 h-8 rounded-full bg-dark-surface-container/90 backdrop-blur-md border border-dark-primary/20 text-dark-primary shadow-md flex items-center justify-center opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>
      {contextNoteId === item.id && (
        <div
          role="menu"
          className="absolute right-0 top-10 z-50 w-52 rounded-[22px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-1.5 flex flex-col gap-0.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setSelectedIds([item.id]);
              setContextNoteId(null);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <CheckCheck className="w-4 h-4 text-ink-blue" aria-hidden="true" /> Select
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setRenameTarget(item);
              setRenameValue(item.title);
              setContextNoteId(null);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <Type className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" /> Rename
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDuplicateNote(item.id);
              setContextNoteId(null);
              onToast(`Duplicated "${item.title}"`);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <Copy className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" /> Duplicate
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMoveTargets([item]);
              setContextNoteId(null);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <FolderInput className="w-4 h-4 text-ink-blue" aria-hidden="true" /> Move to folder
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleFavorite(item.id);
              setContextNoteId(null);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <Star className={`w-4 h-4 ${item.favorite ? 'text-ink-yellow fill-ink-yellow' : 'text-dark-on-surface-variant'}`} aria-hidden="true" />
            {item.favorite ? 'Remove bookmark' : 'Bookmark'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleLock(item.id);
              setContextNoteId(null);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
          >
            <Lock className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
            {item.locked ? 'Unlock' : 'Lock'}
          </button>
          <div className="my-0.5 h-px bg-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDeleteNote(item.id);
              setContextNoteId(null);
              onToast(`Deleted "${item.title}"`);
            }}
            className="w-full px-3 py-2 rounded-xl text-left font-body text-body-md text-ink-red hover:bg-ink-red/12 flex items-center gap-2.5 transition-colors"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
          </button>
        </div>
      )}
    </div>
    );
  };

  const renderLiveSection = (label: string, items: NoteItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-col gap-gutter-md">
        <h2 className="font-title text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {label}
        </h2>
        <div
          className={`grid gap-3 sm:gap-gutter-lg ${
            useThumbDock && isCompactViewport
              ? 'grid-cols-2'
              : useThumbDock
                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                : 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {items.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                data-note-id={item.id}
                data-selected={isSelected ? 'true' : 'false'}
                className="group relative"
              >
                <button
                  type="button"
                  onPointerDown={(e) => startCardLongPress(item.id, e)}
                  onPointerMove={moveCardLongPress}
                  onPointerUp={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => handleCardClick(item)}
                  className={`w-full flex flex-col items-center gap-gutter-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary rounded-lg transition-transform duration-state-change hover:-translate-y-1 active:scale-[0.98] select-none ${
                    isSelected ? 'ring-2 ring-ink-blue ring-offset-2 ring-offset-dark-surface bg-ink-blue/5' : ''
                  }`}
                >
                  <NoteThumbnail item={item} />
                  <div className="w-full px-gutter-xs flex flex-col items-center text-center gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-primary line-clamp-2 flex items-center gap-1">
                      {item.favorite && (
                        <Star className="w-3.5 h-3.5 text-ink-yellow fill-ink-yellow shrink-0" aria-hidden="true" />
                      )}
                      <span>{item.title}</span>
                    </h3>
                    <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.updated}
                    </span>
                  </div>
                </button>
                {renderCardActions(item)}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="h-[100dvh] w-full bg-gradient-to-br from-light-surface-container-low via-light-surface to-light-surface-container dark:from-dark-surface-container-lowest dark:via-dark-surface dark:to-dark-surface-container-low safe-shell-pad flex gap-gutter-md sm:gap-gutter-lg relative overflow-hidden text-light-on-surface dark:text-dark-on-surface animate-fade-up"
    >
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void handlePdfImportFile(e)}
      />
      <AmbientBackdrop variant="library" />
      {(moreMenuOpen || contextNoteId !== null) && (
        <DismissBackdrop
          className="fixed inset-0 z-40"
          onDismiss={() => {
            setContextNoteId(null);
            setMoreMenuOpen(false);
          }}
        />
      )}

      {/* Android-style Slide-Out Sidebar Drawer (bar-sized mobile only) */}
      {useThumbDock && mobileDrawerOpen && (
        <>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-[2px]"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="fixed inset-y-0 left-0 z-[70] w-[min(82vw,296px)] bg-dark-surface-container/98 backdrop-blur-3xl border-r border-white/12 shadow-2xl flex flex-col gap-3 safe-shell-pad pt-[max(env(safe-area-inset-top,0px),16px)] pb-[max(env(safe-area-inset-bottom,0px),16px)] px-3.5 overflow-y-auto animate-toolbar-in"
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-white/10">
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-dark-primary">Silver Note</span>
                <span className="font-mono text-[11px] text-dark-on-surface-variant">
                  {notes.length} {notes.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:bg-white/10"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="All sections" className="flex flex-col gap-1">
              {[
                { id: 'all' as LibraryCategory, label: 'All Notes', count: notes.length, Icon: Library },
                { id: 'document' as LibraryCategory, label: 'Documents', count: docCount, Icon: FileText },
                { id: 'notes' as LibraryCategory, label: 'Notes', count: noteCount, Icon: NotebookPen },
                { id: 'voice' as LibraryCategory, label: 'Voice Notes', count: voiceCount, Icon: Mic },
                { id: 'bookmarks' as LibraryCategory, label: 'Bookmarks', count: bookmarkCount, Icon: Bookmark },
                { id: 'folders' as LibraryCategory, label: 'Folders', count: folders.length, Icon: Folder },
              ].map(({ id, label, count, Icon }) => {
                const active = activeCategory === id && !activeFolder;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      handleSelectCategory(id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 font-label text-label-md transition-colors ${
                      active
                        ? 'bg-ink-blue/20 text-ink-blue'
                        : 'text-dark-primary hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="font-mono text-[11px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-white/10 flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">
                  Folders
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    setNewFolderOpen(true);
                  }}
                  className="text-ink-blue font-label text-[12px] flex items-center gap-1 hover:underline"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  New
                </button>
              </div>
              {folders.length === 0 ? (
                <span className="px-2 py-2 text-[12px] text-dark-on-surface-variant/75">No folders yet</span>
              ) : (
                folders.map((folder) => {
                  const count = notes.filter((n) => n.folderId === folder.id).length;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setActiveFolderId(folder.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl flex items-center justify-between text-label-md ${
                        activeFolderId === folder.id
                          ? 'bg-ink-blue/20 text-ink-blue'
                          : 'text-dark-on-surface hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: folder.tab }} />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span className="font-mono text-[11px] opacity-70">{count}</span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-auto pt-2 border-t border-white/10 flex flex-col gap-1">
              <button
                type="button"
                disabled={importingPdf}
                onClick={() => {
                  setMobileDrawerOpen(false);
                  triggerImportPdf();
                }}
                className="w-full px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-dark-primary hover:bg-white/[0.08] font-label text-label-md"
              >
                <PdfImportIcon className="w-4 h-4 text-ink-blue" />
                <span>Import PDF</span>
              </button>
              {onOpenAdvancedSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenAdvancedSettings();
                  }}
                  className="w-full px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-dark-primary hover:bg-white/[0.08] font-label text-label-md"
                >
                  <Settings className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                  <span>Advanced settings</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-dark-primary hover:bg-white/[0.08] font-label text-label-md"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
                <span>Settings</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Pinned Floating Left Sidebar (desktop / tablet / landscape mobile) */}
      {!useThumbDock && isExpanded && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setIsExpanded(false)}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] sm:hidden"
        />
      )}
      {!useThumbDock && (
      <aside
        aria-label="Workspace navigation"
        className={`shrink-0 h-full min-h-0 rounded-xl bg-light-surface-container/85 dark:bg-dark-surface-container/75 backdrop-blur-2xl backdrop-saturate-150 border border-light-outline-variant/40 dark:border-dark-primary/15 p-1.5 sm:p-gutter-sm flex flex-col gap-gutter-sm overflow-hidden transition-all duration-surface-enter ease-surface-enter ${
          isExpanded
            ? 'fixed sm:relative top-2 bottom-2 left-2 sm:inset-auto z-40 sm:z-20 w-[min(82vw,288px)] sm:w-72 h-auto sm:h-full shadow-2xl sm:shadow-none'
            : isLandscapeMobile
              ? 'relative z-20 w-14'
              : 'relative z-20 w-14 sm:w-16'
        }`}
      >
        <div className={`shrink-0 flex items-center py-gutter-xs ${isExpanded ? 'justify-between px-gutter-xs' : 'justify-center'}`}>
            <button
              type="button"
              aria-label="Toggle sidebar"
              aria-expanded={isExpanded}
              onClick={() => {
                setIsExpanded((v) => !v);
                if (isExpanded) setFoldersSublistOpen(false);
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            {isExpanded && (
              <button
                type="button"
                aria-label="Workspace settings"
                onClick={() => setSettingsOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
              </button>
          )}
        </div>

        <nav
          aria-label="Library categories"
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain"
        >
            <ul className="flex flex-col gap-gutter-xs">
              {[
                { id: 'all' as LibraryCategory, label: 'All Note & Document', count: notes.length, Icon: Library },
                { id: 'document' as LibraryCategory, label: 'Document', count: docCount, Icon: FileText },
                { id: 'notes' as LibraryCategory, label: 'Notes', count: noteCount, Icon: NotebookPen },
                { id: 'voice' as LibraryCategory, label: 'Voice Notes', count: voiceCount, Icon: Mic },
                { id: 'bookmarks' as LibraryCategory, label: 'Bookmarks', count: bookmarkCount, Icon: Bookmark },
              ].map(({ id, label, count, Icon }) => {
                const active = activeCategory === id && !activeFolder;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleSelectCategory(id)}
                      className={`rounded-full flex items-center transition-colors duration-state-change ${
                        isExpanded
                          ? 'w-full px-gutter-md py-gutter-sm justify-between gap-gutter-sm'
                          : 'w-10 h-10 mx-auto justify-center'
                      } ${
                        active
                          ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <span className="flex items-center gap-gutter-md min-w-0">
                        <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                        {isExpanded && (
                          <span className="font-label text-label-lg whitespace-nowrap truncate">
                            {label}
                          </span>
                        )}
                      </span>
                      {isExpanded && (
                        <span
                          className={`font-mono text-mono-sm tabular-nums ${
                            active
                              ? 'text-light-on-surface dark:text-dark-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}

              <li>
                <button
                  type="button"
                  aria-current={activeCategory === 'folders' || activeFolder ? 'page' : undefined}
                  onClick={() => {
                    setActiveCategory('folders');
                    setActiveFolderId(null);
                    if (isExpanded) setFoldersSublistOpen((v) => !v);
                  }}
                  className={`rounded-full flex items-center transition-colors duration-state-change ${
                    isExpanded
                      ? 'w-full px-gutter-md py-gutter-sm justify-between gap-gutter-sm'
                      : 'w-10 h-10 mx-auto justify-center'
                  } ${
                    activeCategory === 'folders' && !activeFolder
                      ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                  }`}
                >
                  <span className="flex items-center gap-gutter-md min-w-0">
                    <Folder className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {isExpanded && (
                      <span className="font-label text-label-lg whitespace-nowrap">Folders</span>
                    )}
                  </span>
                  {isExpanded && (
                    <ChevronDown
                      className={`w-4 h-4 text-dark-on-surface-variant transition-transform duration-state-change ${
                        foldersSublistOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>

                {isExpanded && foldersSublistOpen && (
                  <ul className="pl-10 pr-gutter-sm pt-gutter-xs flex flex-col gap-gutter-xs">
                    {folders.map((folder) => {
                      const active = activeFolderId === folder.id;
                      return (
                        <li key={folder.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCategory('folders');
                              setActiveFolderId(folder.id);
                            }}
                            className={`w-full text-left px-gutter-sm py-gutter-xs rounded-sm flex items-center justify-between transition-colors duration-state-change ${
                              active
                                ? 'bg-dark-surface-container-highest text-dark-primary'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-primary hover:bg-dark-surface-container-high/50'
                            }`}
                          >
                            <span className="font-body text-body-md truncate">{folder.name}</span>
                            <span className="font-mono text-label-md tabular-nums opacity-75">
                              {notes.filter((n) => n.folderId === folder.id).length}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
          </ul>
        </nav>

        {/* Bottom Profile / Account Button (always pinned at bottom without scrolling) */}
        <div className={`shrink-0 pt-gutter-sm border-t border-light-outline-variant/30 dark:border-dark-primary/10 py-gutter-xs flex items-center ${isExpanded ? 'px-gutter-xs gap-gutter-md' : 'justify-center'}`}>
          <button
            type="button"
            aria-label="Account profile"
            onClick={() => setSettingsOpen(true)}
            className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
          >
            <User className="w-5 h-5" aria-hidden="true" />
          </button>
          {isExpanded && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex flex-col items-start text-left min-w-0 hover:opacity-85 transition-opacity"
            >
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-primary truncate">
                Fahmid H.
              </span>
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                IndexedDB Workspace
              </span>
            </button>
          )}
        </div>
      </aside>
      )}

      {/* Main Library Canvas (scrolls independently from sidebar) */}
      <main
        className={`relative flex-1 min-w-0 h-full min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-4 sm:gap-gutter-xl pt-gutter-xs pr-0.5 sm:pr-1 ${
          useThumbDock ? 'pb-44 max-w-5xl mx-auto w-full' : isLandscapeMobile ? 'pb-16 gap-3' : 'pb-24'
        }`}
      >
        {/* Top Header — z-40 fixes dropdown menus appearing behind note cards */}
        <header className="relative z-40 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
          <div className="flex items-center gap-2 min-w-0 flex-1 basis-44">
            <div className="flex flex-col min-w-0">
              {useThumbDock && (
                <span className="font-label text-[10px] tracking-wide text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/75 leading-none mb-0.5">
                  Silver Note
                </span>
              )}
              <div className="flex items-center gap-gutter-sm min-w-0">
                {activeFolder && (
                  <button
                    type="button"
                    aria-label="Back to folders"
                    onClick={() => setActiveFolderId(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-dark-surface-container-highest transition-colors duration-state-change shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <h1
                  className={`font-headline text-light-on-surface dark:text-dark-primary truncate ${
                    useThumbDock ? 'text-[22px] font-bold leading-tight tracking-tight' : isLandscapeMobile ? 'text-title-md' : 'text-title-lg sm:text-headline-lg'
                  }`}
                >
                  {activeFolder ? activeFolder.name : pageTitle}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container/80 dark:bg-dark-surface-container/80 backdrop-blur-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-[11px] tabular-nums border border-light-outline-variant/50 dark:border-dark-outline-variant/50 shrink-0">
                  {badgeCount}
                </span>
              </div>
            </div>
          </div>

          {/* Top-Right Pill Action Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-40 ml-auto flex items-center gap-0.5 sm:gap-gutter-xs px-1 sm:px-gutter-sm py-1 rounded-full bg-light-surface-container/85 dark:bg-dark-surface-container/85 backdrop-blur-2xl backdrop-saturate-150 border border-light-outline-variant/40 dark:border-dark-primary/15 shrink-0"
          >
            {!useThumbDock && (
              <button
                type="button"
                aria-label="Create new note"
                onClick={handleQuickAdd}
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            {!useThumbDock && (
              <button
                type="button"
                disabled={importingPdf}
                aria-label="Import PDF"
                title="Import PDF"
                onClick={triggerImportPdf}
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change disabled:opacity-50"
              >
                <PdfImportIcon className="w-5 h-5" />
              </button>
            )}
            {!useThumbDock && (
              <button
                type="button"
                aria-label="Search notes and documents"
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-state-change ${
                  searchOpen
                    ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-primary'
                    : 'text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest'
                }`}
              >
                <Search className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              aria-label="Switch view mode"
              title="Toggle Live View / Detail Cards"
              onClick={() => setIsLiveView((m) => (m === 'live' ? 'detail' : 'live'))}
              className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
            >
              {isLiveView === 'live' ? (
                <Rows3 className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              ) : (
                <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              )}
            </button>
            {useThumbDock && (
              <button
                type="button"
                aria-label="Workspace settings"
                onClick={() => setSettingsOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              aria-label="View options"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
            >
              <MoreVertical className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                aria-label="Library options"
                className="absolute right-0 top-12 w-60 rounded-[22px] bg-dark-surface-container/98 backdrop-blur-3xl backdrop-saturate-150 border border-white/15 ring-1 ring-black/35 p-2 flex flex-col gap-0.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] z-[60] animate-menu-in"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const nextSort = sortBy === 'recent' ? 'title' : 'recent';
                    setSortBy(nextSort);
                    setMoreMenuOpen(false);
                    onToast(`Sorted by ${nextSort === 'recent' ? 'last modified' : 'title'}`);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center justify-between transition-colors"
                >
                  <span>Sort order</span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white/[0.08] text-dark-on-surface-variant">
                    {sortBy === 'recent' ? 'Recent' : 'Title'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={importingPdf}
                  onClick={triggerImportPdf}
                  className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 disabled:opacity-50 transition-colors"
                >
                  <PdfImportIcon className="w-4 h-4 text-ink-blue" />
                  <span>Import PDF</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setNewFolderOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
                >
                  <FolderPlus className="w-4 h-4 text-ink-yellow" aria-hidden="true" />
                  <span>New folder</span>
                </button>
                {filteredNotes.length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSelectedIds([filteredNotes[0].id]);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
                  >
                    <CheckCheck className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                    <span>Select notes</span>
                  </button>
                )}
                <div className="my-0.5 h-px bg-white/10" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenStylusSettings('diagnostics');
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
                >
                  <PenTool className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
                  <span>Stylus diagnostics</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
                >
                  <Settings className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
                  <span>Workspace settings</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Collapsible Search Bar */}
        {searchOpen && (
          <div className="max-w-md">
            <label htmlFor="library-search-input" className="sr-only">
              Filter notes and documents
            </label>
            <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full bg-dark-surface-container border border-dark-outline-variant">
              <Search className="w-4 h-4 text-dark-on-surface-variant shrink-0" aria-hidden="true" />
              <input
                id="library-search-input"
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, mode, or tag..."
                className="w-full bg-transparent border-0 p-0 text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="text-dark-on-surface-variant hover:text-dark-primary"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Compact horizontal "New from Template" strip */}
        {onCreateNoteFromTemplate && activeCategory !== 'folders' && !activeFolder && !searchQuery && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant/75 px-0.5">
              New from Template
            </span>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {[
                ...savedStyleTemplates,
                ...NOTE_STYLE_PRESETS.slice(0, 4).map((p) =>
                  createStyleTemplatePreset({
                    id: `builtin-${p.id}`,
                    name: p.name,
                    category: 'general',
                    styleConfig: p.config,
                  }),
                ),
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateNoteFromTemplate(tpl)}
                  className="shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-dark-surface-container/75 hover:bg-dark-surface-container-high border border-white/10 smooth-press"
                >
                  <span
                    className="w-5 h-5 rounded-md border flex items-center justify-center text-[9px] font-bold shrink-0"
                    style={{
                      backgroundColor: tpl.styleConfig.palette.pageBg,
                      color: tpl.styleConfig.palette.headingColor,
                      borderColor: tpl.styleConfig.palette.borderSubtle,
                    }}
                  >
                    Aa
                  </span>
                  <span className="text-xs font-medium text-dark-on-surface whitespace-nowrap">
                    {tpl.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Content Grid */}
        <section aria-label="Notes and documents list">
          {activeCategory === 'folders' && !activeFolder ? (
            folders.length === 0 ? (
              <div className="rounded-xl bg-dark-surface-container/60 border border-dark-outline-variant/60 p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <p className="font-title text-title-md text-dark-primary">No folders yet</p>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  Create a folder to organize your notes and documents.
                </p>
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-dark-surface-container-highest text-dark-primary hover:bg-dark-surface-variant transition-colors duration-state-change font-label text-label-md inline-flex items-center gap-gutter-sm"
                >
                  <FolderPlus className="w-4 h-4" aria-hidden="true" />
                  <span>New folder</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-lg items-stretch">
                {folders.map((folder) => {
                  const count = notes.filter((n) => n.folderId === folder.id).length;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className="group text-left relative rounded-md overflow-hidden aspect-square border border-dark-outline-variant/60 flex flex-col justify-between transition-transform duration-state-change hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
                      style={{ backgroundColor: folder.tab }}
                    >
                      {count > 0 ? (
                        <div className="mx-auto mt-2 w-4/5 h-10 rounded-t-sm bg-dark-primary/95 shadow-sm" />
                      ) : (
                        <div className="h-10" />
                      )}
                      <div
                        className="relative z-10 flex-1 w-full p-gutter-md flex flex-col justify-between backdrop-blur-md border-t border-dark-primary/20 rounded-t-sm"
                        style={{ backgroundColor: folder.body }}
                      >
                        <span className="font-mono text-mono-sm tabular-nums text-dark-primary/90">
                          {count}
                        </span>
                        <span className="font-label text-label-lg text-dark-primary text-balance leading-tight">
                          {folder.name}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : filteredNotes.length === 0 ? (
            <div className="rounded-xl bg-dark-surface-container/60 border border-dark-outline-variant/60 p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <p className="font-title text-title-md text-dark-primary">No notes found</p>
              <p className="font-body text-body-md text-dark-on-surface-variant">
                {searchQuery
                  ? 'Try clearing your search filter or start a fresh note.'
                  : 'Create a new note or document to populate this view.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={handleQuickAdd}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-dark-surface-container-highest text-dark-primary hover:bg-dark-surface-variant transition-colors duration-state-change font-label text-label-md"
                >
                  Create note
                </button>
                <button
                  type="button"
                  disabled={importingPdf}
                  onClick={triggerImportPdf}
                  className="px-gutter-lg py-gutter-sm rounded-full border border-dark-outline-variant/60 bg-dark-surface-container/80 text-dark-primary hover:bg-dark-surface-container-highest transition-colors duration-state-change font-label text-label-md inline-flex items-center gap-gutter-xs disabled:opacity-50"
                >
                  <PdfImportIcon className="w-4 h-4" />
                  <span>Import PDF</span>
                </button>
              </div>
            </div>
          ) : isLiveView === 'live' ? (
            <div className="flex flex-col gap-gutter-xl">
              {renderLiveSection('Today', todayNotes)}
              {renderLiveSection('This week', weekNotes)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
              {filteredNotes.map((item) => {
                const isMixed = item.mode.includes('+');
                const ModeIcon = item.mode === 'Stylus' ? PenTool : isMixed ? PenLine : Keyboard;
                const isSelected = selectedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    data-note-id={item.id}
                    data-selected={isSelected ? 'true' : 'false'}
                    className="group relative h-full"
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => startCardLongPress(item.id, e)}
                      onPointerMove={moveCardLongPress}
                      onPointerUp={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => handleCardClick(item)}
                      className={`w-full h-full text-left p-gutter-lg rounded-lg bg-light-surface-container/85 dark:bg-dark-surface-container/75 backdrop-blur-xl border border-light-outline-variant/50 dark:border-dark-outline-variant/60 hover:bg-dark-surface-container-high/85 hover:text-dark-primary hover:-translate-y-0.5 active:scale-[0.985] transition-all duration-state-change flex flex-col justify-between gap-gutter-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary select-none ${
                        isSelected ? 'ring-2 ring-ink-blue border-ink-blue/70' : ''
                      }`}
                    >
                      <div className="flex flex-col gap-gutter-sm w-full pr-6">
                        <header className="flex items-start justify-between gap-gutter-sm">
                          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-primary text-balance">
                            {item.title}
                          </h2>
                          <span
                            className="w-8 h-8 rounded-full bg-dark-surface-container-high flex items-center justify-center shrink-0 text-dark-on-surface-variant"
                            title={item.mode}
                          >
                            {item.locked ? (
                              <Lock className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ModeIcon className="w-4 h-4" aria-hidden="true" />
                            )}
                          </span>
                        </header>
                        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                          {item.excerpt ||
                            (item.pages.some((p) => p.strokes.length > 0 || p.pdfPageImageId || p.attachments.length > 0)
                              ? `${item.pages.reduce((s, p) => s + p.strokes.length, 0)} strokes · ${item.pages.length} ${item.pages.length === 1 ? 'page' : 'pages'}`
                              : 'Blank page')}
                        </p>
                      </div>
                      <footer className="w-full flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/60">
                        <span className="font-label text-label-md text-dark-on-surface-variant">
                          {item.mode}
                        </span>
                        <span className="font-mono text-mono-sm tabular-nums text-dark-on-surface-variant">
                          {item.updated}
                        </span>
                      </footer>
                    </button>
                    {renderCardActions(item)}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Mobile Bottom Navigation (exact 2-container spec + Start pill above) */}
      {!isSelectionMode && useThumbDock && (
        <>
          {/* Folders Bottom Sheet */}
          {foldersSheetOpen && (
            <>
              <button
                type="button"
                aria-label="Close folders sheet"
                onClick={() => setFoldersSheetOpen(false)}
                className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px]"
              />
              <div
                role="dialog"
                aria-label="Folders list"
                className="fixed bottom-[calc(max(env(safe-area-inset-bottom,0px),12px)+72px)] left-3 right-3 mx-auto max-w-[420px] z-40 max-h-[52vh] overflow-y-auto rounded-[28px] bg-dark-surface-container/96 backdrop-blur-3xl border border-white/15 p-4 flex flex-col gap-2.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.78)] animate-menu-in"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="font-title text-title-md text-dark-primary">Folders</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFoldersSheetOpen(false);
                      setNewFolderOpen(true);
                    }}
                    className="px-3 py-1 rounded-full bg-ink-blue/20 text-ink-blue font-label text-label-md flex items-center gap-1"
                  >
                    <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    New
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  {folders.length === 0 ? (
                    <span className="text-center py-4 font-body text-body-md text-dark-on-surface-variant">
                      No folders yet
                    </span>
                  ) : (
                    folders.map((folder) => {
                      const count = notes.filter((n) => n.folderId === folder.id).length;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => {
                            setActiveFolderId(folder.id);
                            setFoldersSheetOpen(false);
                          }}
                          className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between transition-colors ${
                            activeFolderId === folder.id
                              ? 'bg-ink-blue/20 text-ink-blue'
                              : 'bg-dark-surface-container-high/60 text-dark-primary hover:bg-dark-surface-container-highest'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: folder.tab }}
                            />
                            <span className="font-label text-label-md truncate">{folder.name}</span>
                          </span>
                          <span className="font-mono text-mono-sm text-dark-on-surface-variant">{count}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}

          {/* Floating Start Button ABOVE the 2 bottom containers */}
          <button
            type="button"
            onClick={() => onCreateNote('notes', 'stylus', activeFolderId ?? undefined)}
            className="fixed bottom-[calc(max(env(safe-area-inset-bottom,0px),12px)+68px)] right-[max(env(safe-area-inset-right,0px),14px)] z-30 inline-flex items-center justify-center gap-2 px-4 h-11 rounded-full bg-dark-surface-container-high/95 backdrop-blur-2xl text-dark-primary border border-white/15 hover:bg-dark-surface-container-highest active:scale-95 transition-all shadow-[0_14px_34px_-8px_rgba(0,0,0,0.75)]"
          >
            <SquarePen className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-label-lg">Start</span>
          </button>

          {/* Bottom Dock Row: Container 1 (All Notes | Voice Notes | Folders) + Container 2 (Search + 3-line Menu at end) */}
          <div className="fixed bottom-[max(env(safe-area-inset-bottom,0px),12px)] left-[max(env(safe-area-inset-left,0px),10px)] right-[max(env(safe-area-inset-right,0px),10px)] z-30 max-w-[480px] mx-auto flex items-center gap-2">
            {/* Container 1: All Notes | Voice Notes | Folders */}
            <nav
              aria-label="Quick library dock"
              className="flex-1 min-w-0 h-[56px] px-1 sm:px-1.5 rounded-full bg-dark-surface-container/94 backdrop-blur-3xl backdrop-saturate-150 border border-white/15 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.12)] grid grid-cols-3 items-center gap-0.5 sm:gap-1"
            >
              {[
                { id: 'all', label: 'All Notes', Icon: Library, active: activeCategory === 'all' && !activeFolderId && !foldersSheetOpen },
                { id: 'voice', label: 'Voice Notes', Icon: Mic, active: activeCategory === 'voice' && !activeFolderId && !foldersSheetOpen },
                { id: 'folders', label: 'Folders', Icon: Folder, active: Boolean(activeFolderId) || foldersSheetOpen },
              ].map(({ id, label, Icon, active }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === 'folders') {
                      setFoldersSheetOpen((v) => !v);
                    } else {
                      setFoldersSheetOpen(false);
                      setActiveFolderId(null);
                      setActiveCategory(id as LibraryCategory);
                    }
                  }}
                  className={`h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 px-1 ${
                    active
                      ? 'bg-white/14 text-dark-primary shadow-sm ring-1 ring-white/12'
                      : 'text-dark-on-surface-variant hover:text-dark-primary'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                  <span className="font-label text-[9.5px] sm:text-[10px] leading-none truncate max-w-full">{label}</span>
                </button>
              ))}
            </nav>

            {/* Container 2: Search + 3-line Navigation Menu at end of dock */}
            <div className="h-[56px] px-1.5 rounded-full shrink-0 bg-dark-surface-container/94 backdrop-blur-3xl backdrop-saturate-150 border border-white/15 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center gap-1">
              <button
                type="button"
                aria-label="Search notes and documents"
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
                className={`w-[42px] h-[44px] rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  searchOpen
                    ? 'bg-ink-blue/25 text-ink-blue ring-1 ring-ink-blue/40'
                    : 'text-dark-primary hover:bg-white/[0.08]'
                }`}
              >
                <Search className="w-[19px] h-[19px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileDrawerOpen}
                onClick={() => setMobileDrawerOpen(true)}
                className={`w-[42px] h-[44px] rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  mobileDrawerOpen
                    ? 'bg-white/14 text-dark-primary ring-1 ring-white/15'
                    : 'text-dark-primary hover:bg-white/[0.08]'
                }`}
              >
                <Menu className="w-[19px] h-[19px]" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Desktop Full-Mode Bottom-Right Floating Pill FAB: Start (hidden during multi-select or thumb dock mode) */}
      {!isSelectionMode && !useThumbDock && (
        <div className="fixed bottom-gutter-lg right-gutter-lg z-20">
          <button
            type="button"
            onClick={() => onCreateNote('notes', 'stylus', activeFolderId ?? undefined)}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-dark-surface-container-high/85 backdrop-blur-xl text-dark-primary border border-dark-outline-variant/60 hover:bg-dark-surface-container-highest active:scale-95 transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary shadow-xl"
          >
            <SquarePen className="w-5 h-5" aria-hidden="true" />
            <span className="h-4 w-px bg-dark-outline-variant" aria-hidden="true" />
            <span className="font-label text-label-lg">Start</span>
          </button>
        </div>
      )}

      {/* Floating Selection Action Bar (Press & Hold Multi-Select) */}
      {isSelectionMode && (
        <div
          role="toolbar"
          aria-label="Selected notes actions"
          className="fixed bottom-gutter-lg left-1/2 -translate-x-1/2 z-40 max-w-[96vw] overflow-x-auto no-scrollbar rounded-full bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/15 ring-1 ring-black/25 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)] px-2 sm:px-gutter-md py-1.5 sm:py-gutter-xs flex items-center gap-0.5 sm:gap-gutter-sm animate-menu-in"
        >
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => setSelectedIds([])}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:bg-dark-surface-container-highest shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="font-mono text-mono-sm tabular-nums text-dark-primary whitespace-nowrap px-0.5 sm:px-1 shrink-0">
            {selectedNotes.length}
            <span className="hidden sm:inline"> selected</span>
          </span>
          <button
            type="button"
            aria-label={
              selectedNotes.length === filteredNotes.length && filteredNotes.length > 0
                ? 'Deselect all notes'
                : 'Select all notes'
            }
            onClick={() => {
              if (selectedNotes.length === filteredNotes.length) {
                setSelectedIds([]);
              } else {
                setSelectedIds(filteredNotes.map((n) => n.id));
              }
            }}
            className="w-7 h-7 sm:w-auto sm:px-gutter-sm sm:py-1.5 rounded-full hover:bg-dark-surface-container-highest text-dark-on-surface hover:text-dark-primary flex items-center justify-center sm:gap-1 font-label text-label-md whitespace-nowrap shrink-0 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            <span className="hidden sm:inline">All</span>
          </button>
          <span className="h-4 sm:h-5 w-px bg-dark-outline-variant/70 mx-0.5 shrink-0" aria-hidden="true" />
          <button
            type="button"
            aria-label="Move selected notes to folder"
            onClick={() => setMoveTargets(selectedNotes)}
            className="px-1.5 sm:px-gutter-sm py-1.5 rounded-full hover:bg-dark-surface-container-highest text-dark-primary flex items-center gap-1 sm:gap-1.5 font-label text-[11px] sm:text-label-md whitespace-nowrap shrink-0 transition-colors"
          >
            <FolderInput className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-ink-blue" aria-hidden="true" />
            <span>Move</span>
          </button>
          <button
            type="button"
            disabled={batchBusy}
            aria-label="Export selected notes as PDF"
            onClick={() => void handleBatchPdf('export')}
            className="px-1.5 sm:px-gutter-sm py-1.5 rounded-full hover:bg-dark-surface-container-highest text-dark-primary flex items-center gap-1 sm:gap-1.5 font-label text-[11px] sm:text-label-md whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-ink-yellow" aria-hidden="true" />
            <span>Export</span>
          </button>
          <button
            type="button"
            disabled={batchBusy}
            aria-label="Share selected notes as PDF"
            onClick={() => void handleBatchPdf('share')}
            className="px-1.5 sm:px-gutter-sm py-1.5 rounded-full hover:bg-dark-surface-container-highest text-dark-primary flex items-center gap-1 sm:gap-1.5 font-label text-[11px] sm:text-label-md whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-dark-primary" aria-hidden="true" />
            <span>Share</span>
          </button>
          <button
            type="button"
            aria-label="Delete selected notes"
            onClick={handleBatchDelete}
            className="px-1.5 sm:px-gutter-sm py-1.5 rounded-full hover:bg-ink-red/15 text-ink-red flex items-center gap-1 sm:gap-1.5 font-label text-[11px] sm:text-label-md whitespace-nowrap shrink-0 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (renameValue.trim()) {
                onRenameNote(renameTarget.id, renameValue.trim());
                onToast('Renamed note');
              }
              setRenameTarget(null);
            }}
            className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-md shadow-2xl"
          >
            <h2 className="font-headline text-headline-md text-dark-primary">Rename document</h2>
            <input
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-dark-primary font-body text-body-md focus:outline-none focus:border-ink-blue"
            />
            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-gutter-md py-gutter-xs rounded-full text-dark-on-surface-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-gutter-lg py-gutter-xs rounded-full bg-dark-secondary-container text-dark-primary font-label text-label-md"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move to Folder Modal (supports single or multi-selected notes) */}
      {moveTargets && moveTargets.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoveTargets(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
        >
          <div className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">
            <h2 className="font-headline text-headline-md text-dark-primary">
              {moveTargets.length === 1
                ? 'Move to folder'
                : `Move ${moveTargets.length} notes to folder`}
            </h2>
            <div className="flex flex-col gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  moveTargets.forEach((n) => onMoveNote(n.id, undefined));
                  onToast(
                    moveTargets.length === 1
                      ? 'Removed from folder'
                      : `Removed ${moveTargets.length} notes from folder`,
                  );
                  setMoveTargets(null);
                  setSelectedIds([]);
                }}
                className="w-full px-gutter-md py-gutter-sm rounded-sm text-left font-body text-body-md text-dark-on-surface-variant hover:bg-dark-surface-container-highest"
              >
                No folder
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    moveTargets.forEach((n) => onMoveNote(n.id, f.id));
                    onToast(
                      moveTargets.length === 1
                        ? `Moved to "${f.name}"`
                        : `Moved ${moveTargets.length} notes to "${f.name}"`,
                    );
                    setMoveTargets(null);
                    setSelectedIds([]);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded-sm text-left font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center gap-gutter-sm"
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: f.tab }} />
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewFolderOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
        >
          <form
            onSubmit={handleCreateFolderSubmit}
            className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-md shadow-2xl"
          >
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-dark-primary">New folder</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setNewFolderOpen(false)}
                className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              className="w-full px-gutter-md py-gutter-sm rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-dark-primary placeholder:text-dark-on-surface-variant font-body text-body-md focus:outline-none focus:border-ink-blue"
            />
            <div className="flex items-center justify-between gap-gutter-sm">
              {FOLDER_COLORS.map((c, idx) => (
                <button
                  key={c.label}
                  type="button"
                  aria-label={c.label}
                  onClick={() => setNewFolderColorIdx(idx)}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    newFolderColorIdx === idx
                      ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container scale-105'
                      : ''
                  }`}
                  style={{ backgroundColor: c.tab }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="w-full py-gutter-sm rounded-full bg-dark-surface-container-highest text-dark-primary hover:bg-dark-primary hover:text-dark-on-primary transition-colors duration-state-change font-label text-label-lg"
            >
              Create
            </button>
          </form>
        </div>
      )}

      {/* Unlock Locked Note Modal (Password & Biometric Authentication) */}
      {unlockTarget && (
        lockPolicy.enabled ? (
          <UnlockNoteModal
            noteTitle={unlockTarget.title}
            policy={lockPolicy}
            onUnlocked={() => {
              const id = unlockTarget.id;
              setUnlockTarget(null);
              onOpenNote(id);
            }}
            onClose={() => setUnlockTarget(null)}
          />
        ) : (
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setUnlockTarget(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
          >
            <div className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">
              <header className="flex items-center justify-between">
                <div className="flex items-center gap-gutter-sm">
                  <Lock className="w-5 h-5 text-dark-secondary" aria-hidden="true" />
                  <h2 className="font-headline text-headline-md text-dark-primary">Locked note</h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setUnlockTarget(null)}
                  className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </header>
              <p className="font-body text-body-md text-dark-on-surface-variant">
                Open &ldquo;{unlockTarget.title}&rdquo;? Set up a password or fingerprint lock in Settings for full protection.
              </p>
              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockTarget(null);
                    setLockSecurityOpen(true);
                  }}
                  className="px-gutter-md py-gutter-xs rounded-full text-ink-blue hover:bg-white/10 font-label text-label-md"
                >
                  Set lock
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = unlockTarget.id;
                    setUnlockTarget(null);
                    onOpenNote(id);
                  }}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-dark-secondary-container text-dark-primary hover:bg-dark-secondary hover:text-dark-on-secondary transition-colors duration-state-change font-label text-label-md"
                >
                  Open
                </button>
              </div>
            </div>
          </div>
        )
      )}

      {/* Note Lock & Biometrics Security Setup Modal */}
      {lockSecurityOpen && onUpdateLockPolicy && (
        <LockSecurityModal
          policy={lockPolicy}
          onSavePolicy={(next) => {
            onUpdateLockPolicy(next);
          }}
          onToast={onToast}
          onClose={() => setLockSecurityOpen(false)}
        />
      )}

      {/* Workspace Settings Modal */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
        >
          <div className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-lg shadow-2xl">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-dark-primary">
                Workspace settings
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSettingsOpen(false)}
                className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-gutter-sm font-body text-body-md text-dark-primary">
                {darkMode ? (
                  <Moon className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                ) : (
                  <Sun className="w-4 h-4 text-ink-yellow" aria-hidden="true" />
                )}
                Dark appearance
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                onClick={onToggleDarkMode}
                className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change ${
                  darkMode ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full bg-dark-primary transition-transform duration-state-change ${
                    darkMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onOpenStylusSettings('settings');
              }}
              className="w-full py-gutter-sm rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60 text-dark-primary hover:bg-dark-surface-container-highest transition-colors flex items-center justify-center gap-gutter-sm font-label text-label-md"
            >
              <PenTool className="w-4 h-4" aria-hidden="true" />
              Stylus &amp; Input Settings
            </button>

            {onOpenAdvancedSettings && (
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenAdvancedSettings();
                }}
                className="w-full py-gutter-sm rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60 text-dark-primary hover:bg-dark-surface-container-highest transition-colors flex items-center justify-center gap-gutter-sm font-label text-label-md"
              >
                <Settings className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                Advanced settings
              </button>
            )}

            {onUpdateLockPolicy && (
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setLockSecurityOpen(true);
                }}
                className="w-full py-gutter-sm rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60 text-dark-primary hover:bg-dark-surface-container-highest transition-colors flex items-center justify-center gap-gutter-sm font-label text-label-md"
              >
                <Shield className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                Note Lock &amp; Biometrics
              </button>
            )}

            <div className="pt-gutter-sm border-t border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                IndexedDB: {notes.length} notes · {folders.length} folders
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetWorkspace();
                  setSettingsOpen(false);
                  onToast('Cleared workspace');
                }}
                className="w-full py-gutter-sm rounded-full bg-dark-surface-container-highest text-dark-primary hover:bg-dark-surface-variant transition-colors duration-state-change flex items-center justify-center gap-gutter-sm font-label text-label-md"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Clear all notes &amp; folders
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Resolution PDF Import Progress Screen */}
      {pdfModalProgress?.active && (
        <PdfImportModal
          fileName={pdfModalProgress.fileName}
          currentPage={pdfModalProgress.currentPage}
          totalPages={pdfModalProgress.totalPages}
        />
      )}
    </div>
  );
}
