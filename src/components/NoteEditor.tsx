import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  CheckSquare,
  ChevronDown,
  Eraser,
  FileStack,
  Highlighter,
  Italic,
  Keyboard,
  Lasso,
  Layers,
  Link2,
  List,
  ListOrdered,
  Lock,
  Mic,
  MoreVertical,
  Paperclip,
  PenLine,
  PenTool,
  Pencil,
  Plus,
  Redo2,
  Shapes,
  Share2,
  Sigma,
  Table,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import {
  deleteAttachmentFromDB,
  getAllAttachmentsForNote,
  saveAttachmentToDB,
} from '../db/database';
import {
  exportNoteAsPdf,
  shareNoteAsPdf,
  type PdfDeliveryOutcome,
} from '../engine/export/exportManager';
import { TouchGestureManager, type GestureState } from '../engine/stylus/TouchGestureManager';
import { stripHtmlToExcerpt } from '../store/useWorkspaceStore';
import type {
  AttachmentKind,
  AttachmentRef,
  CoverConfig,
  DrawingTool,
  EditorMode,
  FolderItem,
  NoteItem,
  NotePage,
  PageBackgroundId,
  PageTemplate,
  PenType,
  ScrollDirection,
  ShapeKind,
  StickyNoteItem,
  StylusSettings,
  TextBoxItem,
} from '../types';
import { AmbientBackdrop } from './AmbientBackdrop';
import {
  AttachMenuPopover,
  ColourSwitchPopover,
  MoreMenuPopover,
  NoteStyleModal,
  PageSettingsModal,
  PageSorterDrawer,
  PenMenuPopover,
} from './EditorPopovers';
import { PageSheet, type PageSheetHandle } from './PageSheet';

interface NoteEditorProps {
  note: NoteItem;
  folders: FolderItem[];
  stylusSettings: StylusSettings;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onUpdateNote: (noteId: string, updater: (n: NoteItem) => NoteItem) => void;
  onUpdateStylusSettings: (patch: Partial<StylusSettings>) => void;
  onDeleteNote: (noteId: string) => void;
  onBack: () => void;
  onOpenStylusSettings: (tab?: 'settings' | 'diagnostics') => void;
  onToast: (msg: string) => void;
}

const HEADINGS: { label: string; tag: string }[] = [
  { label: 'Heading 01', tag: 'H1' },
  { label: 'Heading 02', tag: 'H2' },
  { label: 'Heading 03', tag: 'H3' },
  { label: 'Body', tag: 'P' },
];

const FONT_SIZES = [13, 15, 18, 22];
const FONT_FAMILIES = ['Geist', 'Mulish', 'Geist Mono', 'Georgia'];
const LINE_SPACINGS = [1.45, 1.65, 1.9];

function safeEvalArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/\^/g, '**').replace(/[^\d+\-*/().\s]/g, '');
  if (!cleaned.trim()) return null;
  try {
    // Tokenized safe recursive-descent arithmetic evaluator (no eval/Function)
    const tokens = cleaned.match(/\d+(?:\.\d+)?|\*\*|[+\-*/()]/g);
    if (!tokens || tokens.length === 0) return null;
    let pos = 0;

    const parsePrimary = (): number => {
      const tok = tokens[pos];
      if (tok === '(') {
        pos++;
        const v = parseAddSub();
        if (tokens[pos] === ')') pos++;
        return v;
      }
      if (tok === '-') {
        pos++;
        return -parsePrimary();
      }
      if (tok === '+') {
        pos++;
        return parsePrimary();
      }
      const n = Number(tok);
      if (!Number.isFinite(n)) throw new Error('Invalid');
      pos++;
      return n;
    };

    const parsePow = (): number => {
      let left = parsePrimary();
      while (tokens[pos] === '**') {
        pos++;
        left = Math.pow(left, parsePrimary());
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parsePow();
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++];
        const right = parsePow();
        if (op === '*') left *= right;
        else left = right === 0 ? NaN : left / right;
      }
      return left;
    };

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++];
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const res = parseAddSub();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return res;
  } catch {
    return null;
  }
}


export function NoteEditor({
  note,
  folders,
  stylusSettings,
  saveStatus,
  onUpdateNote,
  onUpdateStylusSettings,
  onDeleteNote,
  onBack,
  onOpenStylusSettings,
  onToast,
}: NoteEditorProps) {
  const [mode, setMode] = useState<EditorMode>(note.defaultEditorMode);
  const lastEditModeRef = useRef<'stylus' | 'typing'>(
    note.defaultEditorMode === 'typing' ? 'typing' : 'stylus',
  );

  // Horizontal sliding toolbar scroll state
  const toolbarScrollRef = useRef<HTMLDivElement | null>(null);
  const [toolbarScrollState, setToolbarScrollState] = useState({ left: false, right: false });

  // Swipe / pull to add page state
  const [pullProgress, setPullProgress] = useState(0);
  const pullProgressRef = useRef(0);
  const pullStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const suppressPullClickRef = useRef(false);
  const wheelPullTimerRef = useRef<number | null>(null);
  const swipeHintRef = useRef<HTMLButtonElement | null>(null);

  // Keep last active editing mode synced regardless of how mode changes
  useEffect(() => {
    if (mode === 'stylus' || mode === 'typing') {
      lastEditModeRef.current = mode;
    }
  }, [mode]);

  const [drawingTool, setDrawingTool] = useState<DrawingTool>('pen');
  const [penType, setPenType] = useState<PenType>('fountain');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('arrow');
  const [currentColor, setCurrentColor] = useState('#FFFFFF');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [strokeOpacity, setStrokeOpacity] = useState(1);
  const [straightenLines, setStraightenLines] = useState(false);
  const [canvasLocked, setCanvasLocked] = useState(false);
  const [inkLayerVisible, setInkLayerVisible] = useState(true);
  const [headingIdx, setHeadingIdx] = useState(2);
  const [sizeIdx, setSizeIdx] = useState(1);
  const [fontIdx, setFontIdx] = useState(0);
  const [spacingIdx, setSpacingIdx] = useState(1);
  const [alignMode, setAlignMode] = useState<'left' | 'center' | 'right'>('left');

  // Popovers & Modals
  const [openMenu, setOpenMenu] = useState<
    null | 'more' | 'attach' | 'colour' | 'pen' | 'shapes' | 'math' | 'link' | 'search' | 'camera'
  >(null);
  const [pageSorterOpen, setPageSorterOpen] = useState(false);
  const [noteStyleOpen, setNoteStyleOpen] = useState(false);
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const [pageClipboard, setPageClipboard] = useState<NotePage | null>(null);

  // Math / Link / Search inputs
  const [mathInput, setMathInput] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');
  const [findQuery, setFindQuery] = useState('');

  // Voice recording
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  // Camera
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // File picker
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFileKindRef = useRef<AttachmentKind>('image');

  // Attachment object URLs loaded from IndexedDB
  const [attachmentUrls, setAttachmentUrls] = useState<Map<string, string>>(new Map());

  // Gesture transform
  const [gesture, setGesture] = useState<GestureState>({ scale: 1, translateX: 0, translateY: 0 });
  const gestureMgrRef = useRef(new TouchGestureManager());

  // Continuous multi-page scroll container & per-page imperative handle registry
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const pageHandlesRef = useRef<Map<string, PageSheetHandle>>(new Map());
  const isDrawingRef = useRef(false);
  const isExportingRef = useRef(false);
  const activePageIdx = Math.min(Math.max(0, note.activePageIndex), note.pages.length - 1);
  const [visiblePageIdx, setVisiblePageIdx] = useState(activePageIdx);
  const activePageIdxRef = useRef(visiblePageIdx);
  const activePage = note.pages[Math.min(visiblePageIdx, note.pages.length - 1)] ?? note.pages[0];
  const activePageIdRef = useRef(activePage.id);
  activePageIdxRef.current = Math.min(visiblePageIdx, note.pages.length - 1);
  activePageIdRef.current = activePage.id;

  useEffect(() => {
    setVisiblePageIdx(activePageIdx);
  }, [activePageIdx, note.id]);

  const totalAttachmentCount = useMemo(
    () => note.pages.reduce((sum, p) => sum + p.attachments.length, 0),
    [note.pages],
  );

  const registerPageHandle = useCallback((pageId: string, handle: PageSheetHandle | null) => {
    if (handle) pageHandlesRef.current.set(pageId, handle);
    else pageHandlesRef.current.delete(pageId);
  }, []);

  const getActiveTypingEl = useCallback(
    () => pageHandlesRef.current.get(activePageIdRef.current)?.getTypingEl() ?? null,
    [],
  );

  const scrollToPageIndex = useCallback(
    (idx: number) => {
      const targetPage = note.pages[idx];
      if (!targetPage) return;
      const el = pageHandlesRef.current.get(targetPage.id)?.getRootEl();
      el?.scrollIntoView({
        behavior: 'smooth',
        block: note.scrollDirection === 'horizontal' ? 'nearest' : 'start',
        inline: note.scrollDirection === 'horizontal' ? 'center' : 'nearest',
      });
    },
    [note.pages, note.scrollDirection],
  );

  const activatePage = useCallback(
    (idx: number) => {
      if (idx === activePageIdxRef.current) return;
      activePageIdxRef.current = idx;
      setVisiblePageIdx(idx);
      onUpdateNote(note.id, (prev) =>
        prev.activePageIndex === idx ? prev : { ...prev, activePageIndex: idx },
      );
    },
    [note.id, onUpdateNote],
  );

  const handleSwitchMode = useCallback((next: EditorMode) => {
    setMode(next);
  }, []);

  const handleDrawingStateChange = useCallback((drawing: boolean) => {
    isDrawingRef.current = drawing;
  }, []);

  // Track visible page locally while scrolling (never churn IndexedDB on scroll!)
  useEffect(() => {
    const root = scrollViewportRef.current;
    if (!root || note.pages.length <= 1) return;
    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        if (isDrawingRef.current) return;
        for (const entry of entries) {
          const idx = Number((entry.target as HTMLElement).dataset.pageIndex);
          if (Number.isFinite(idx)) {
            ratios.set(idx, entry.intersectionRatio);
          }
        }
        let bestIdx = activePageIdxRef.current;
        let bestRatio = -1;
        ratios.forEach((ratio, idx) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestIdx = idx;
          }
        });
        if (bestRatio >= 0.35 && bestIdx !== activePageIdxRef.current) {
          activePageIdxRef.current = bestIdx;
          setVisiblePageIdx(bestIdx);
        }
      },
      {
        root,
        threshold: [0.35, 0.7],
      },
    );
    for (const p of note.pages) {
      const el = pageHandlesRef.current.get(p.id)?.getRootEl();
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [note.pages.length, note.id, note.scrollDirection]);

  // Load IndexedDB attachments for all pages in this note
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    getAllAttachmentsForNote(note.id)
      .then((records) => {
        if (cancelled) return;
        const map = new Map<string, string>();
        for (const r of records) {
          const url = URL.createObjectURL(r.blob);
          createdUrls.push(url);
          map.set(r.id, url);
        }
        setAttachmentUrls(map);
      })
      .catch(() => {
        // Ignore gracefully
      });
    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [note.id, totalAttachmentCount]);

  const handleCanvasUndo = useCallback(() => {
    pageHandlesRef.current.get(activePageIdRef.current)?.undo();
  }, []);

  const handleCanvasRedo = useCallback(() => {
    pageHandlesRef.current.get(activePageIdRef.current)?.redo();
  }, []);

  // Keyboard shortcuts targeting active page
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.isContentEditable || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'z' &&
        !inEditable &&
        mode === 'stylus'
      ) {
        e.preventDefault();
        if (e.shiftKey) handleCanvasRedo();
        else handleCanvasUndo();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inEditable) {
        const deleted = pageHandlesRef.current
          .get(activePageIdRef.current)
          ?.deleteSelectedStrokes();
        if (deleted) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCanvasRedo, handleCanvasUndo, mode]);

  // Typing layer edits delegated to the active page's editable sheet
  const saveTypingHtml = useCallback(() => {
    const el = getActiveTypingEl();
    if (!el) return;
    const html = el.innerHTML;
    const idx = activePageIdxRef.current;
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      excerpt: idx === 0 ? stripHtmlToExcerpt(html) : prev.excerpt,
      pages: prev.pages.map((p, i) => (i === idx ? { ...p, html } : p)),
    }));
  }, [getActiveTypingEl, note.id, onUpdateNote]);

  const execFormat = (cmd: string, value?: string) => {
    if (mode !== 'typing') setMode('typing');
    getActiveTypingEl()?.focus();
    document.execCommand(cmd, false, value);
    saveTypingHtml();
  };

  const cycleHeading = () => {
    const nextIdx = (headingIdx + 1) % HEADINGS.length;
    setHeadingIdx(nextIdx);
    execFormat('formatBlock', HEADINGS[nextIdx].tag);
    onToast(HEADINGS[nextIdx].label);
  };

  const cycleFontSize = () => {
    const nextIdx = (sizeIdx + 1) % FONT_SIZES.length;
    setSizeIdx(nextIdx);
    const el = getActiveTypingEl();
    if (el) {
      el.style.fontSize = `${FONT_SIZES[nextIdx]}px`;
    }
  };

  const cycleFontFamily = () => {
    const nextIdx = (fontIdx + 1) % FONT_FAMILIES.length;
    setFontIdx(nextIdx);
    onToast(`Font: ${FONT_FAMILIES[nextIdx]}`);
  };

  const cycleAlign = () => {
    const next: 'left' | 'center' | 'right' =
      alignMode === 'left' ? 'center' : alignMode === 'center' ? 'right' : 'left';
    setAlignMode(next);
    execFormat(next === 'left' ? 'justifyLeft' : next === 'center' ? 'justifyCenter' : 'justifyRight');
  };

  const insertChecklistItem = () => {
    if (mode !== 'typing') setMode('typing');
    const el = getActiveTypingEl();
    if (!el) return;
    const ul = el.querySelector('ul') ?? document.createElement('ul');
    const li = document.createElement('li');
    li.setAttribute('data-checked', 'false');
    li.textContent = 'New action item';
    ul.appendChild(li);
    if (!ul.parentElement) el.appendChild(ul);
    saveTypingHtml();
  };

  const insertTable = () => {
    if (mode !== 'typing') setMode('typing');
    execFormat(
      'insertHTML',
      `<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Item A</td><td>Detail</td><td>Status</td></tr><tr><td>Item B</td><td>Detail</td><td>Status</td></tr></tbody></table><p><br/></p>`,
    );
  };

  // Voice recording using MediaRecorder + IndexedDB
  const stopRecording = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
    setRecSeconds(0);
  }, []);

  const toggleRecording = async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      recChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: 'audio/webm' });
        const id = `att-${Date.now()}`;
        const ref: AttachmentRef = {
          id,
          kind: 'recording',
          name: `Voice memo ${new Date().toLocaleTimeString()}`,
          mimeType: blob.type || 'audio/webm',
          size: blob.size,
          createdAt: Date.now(),
        };
        await saveAttachmentToDB({
          id,
          noteId: note.id,
          pageId: activePage.id,
          kind: 'recording',
          name: ref.name,
          mimeType: ref.mimeType,
          size: ref.size,
          blob,
          createdAt: ref.createdAt,
        });
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === activePageIdx ? { ...p, attachments: [...p.attachments, ref] } : p,
          ),
        }));
        onToast('Saved voice recording to IndexedDB');
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      onToast('Microphone permission denied or unavailable.');
    }
  };

  // File attachment storage in IndexedDB
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const id = `att-${Date.now()}`;
    const kind = pendingFileKindRef.current;
    const ref: AttachmentRef = {
      id,
      kind,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      createdAt: Date.now(),
      width: 340,
    };
    try {
      await saveAttachmentToDB({
        id,
        noteId: note.id,
        pageId: activePage.id,
        kind,
        name: file.name,
        mimeType: ref.mimeType,
        size: file.size,
        blob: file,
        createdAt: ref.createdAt,
      });
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === activePageIdx ? { ...p, attachments: [...p.attachments, ref] } : p,
        ),
      }));
      onToast(`Attached "${file.name}"`);
    } catch {
      onToast('Failed to store attachment in IndexedDB');
    }
  };

  const removeAttachment = useCallback(
    async (pageIdx: number, attId: string) => {
      await deleteAttachmentFromDB(attId);
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === pageIdx ? { ...p, attachments: p.attachments.filter((a) => a.id !== attId) } : p,
        ),
      }));
    },
    [note.id, onUpdateNote],
  );

  // Camera snapshot capture
  const openCameraModal = async () => {
    setOpenMenu('camera');
    if (!navigator.mediaDevices?.getUserMedia) {
      onToast('Camera is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      onToast('Camera permission denied or unavailable.');
      setOpenMenu(null);
    }
  };

  const closeCameraModal = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOpenMenu(null);
  };

  const captureCameraPhoto = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth || 640;
    c.height = v.videoHeight || 480;
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob(async (blob) => {
      if (!blob) return;
      const id = `att-${Date.now()}`;
      const ref: AttachmentRef = {
        id,
        kind: 'image',
        name: `Camera ${new Date().toLocaleTimeString()}.png`,
        mimeType: 'image/png',
        size: blob.size,
        createdAt: Date.now(),
        width: 340,
      };
      await saveAttachmentToDB({
        id,
        noteId: note.id,
        pageId: activePage.id,
        kind: 'image',
        name: ref.name,
        mimeType: ref.mimeType,
        size: ref.size,
        blob,
        createdAt: ref.createdAt,
      });
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === activePageIdx ? { ...p, attachments: [...p.attachments, ref] } : p,
        ),
      }));
      closeCameraModal();
      onToast('Captured image saved to note');
    }, 'image/png');
  };

  const addStickyNote = () => {
    const st: StickyNoteItem = {
      id: `sticky-${Date.now()}`,
      text: 'Quick note...',
      color: '#F7E28C',
      x: 40 + (activePage.stickyNotes.length % 4) * 28,
      y: 80 + (activePage.stickyNotes.length % 4) * 28,
    };
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      pages: prev.pages.map((p, i) =>
        i === activePageIdx ? { ...p, stickyNotes: [...p.stickyNotes, st] } : p,
      ),
    }));
  };

  const addTextBox = () => {
    const tb: TextBoxItem = {
      id: `tb-${Date.now()}`,
      text: 'Editable text box',
      x: 60 + (activePage.textBoxes.length % 4) * 24,
      y: 120 + (activePage.textBoxes.length % 4) * 24,
      width: 240,
    };
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      pages: prev.pages.map((p, i) =>
        i === activePageIdx ? { ...p, textBoxes: [...p.textBoxes, tb] } : p,
      ),
    }));
  };

  const handleAttachSelect = (
    kind: 'pdf' | 'voice' | 'image' | 'camera' | 'scan' | 'audio' | 'drawing' | 'textbox' | 'sticky' | 'table',
  ) => {
    setOpenMenu(null);
    if (kind === 'voice') {
      void toggleRecording();
    } else if (kind === 'camera') {
      void openCameraModal();
    } else if (kind === 'drawing') {
      lastEditModeRef.current = 'stylus';
      setMode('stylus');
      setDrawingTool('pen');
      onToast('Switched to Stylus drawing layer');
    } else if (kind === 'sticky') {
      addStickyNote();
    } else if (kind === 'textbox') {
      addTextBox();
    } else if (kind === 'table') {
      insertTable();
    } else {
      pendingFileKindRef.current = kind;
      if (fileInputRef.current) {
        fileInputRef.current.accept =
          kind === 'pdf'
            ? 'application/pdf'
            : kind === 'audio'
              ? 'audio/*'
              : 'image/*';
        fileInputRef.current.click();
      }
    }
  };

  const reportPdfOutcome = (outcome: PdfDeliveryOutcome, intent: 'export' | 'share') => {
    if (outcome === 'canceled') return;
    if (outcome === 'saved-documents') {
      onToast('Saved PDF to Documents/NoteAndStylus');
    } else if (outcome === 'downloaded') {
      onToast('Downloaded PDF');
    } else {
      onToast(intent === 'share' ? 'PDF ready to share' : 'PDF ready to save or share');
    }
  };

  const runPdfAction = async (intent: 'export' | 'share') => {
    if (isExportingRef.current) return;
    isExportingRef.current = true;
    try {
      onToast('Generating PDF...');
      const outcome =
        intent === 'share' ? await shareNoteAsPdf(note) : await exportNoteAsPdf(note);
      reportPdfOutcome(outcome, intent);
    } catch {
      onToast(intent === 'share' ? 'Failed to share PDF' : 'Failed to export PDF');
    } finally {
      isExportingRef.current = false;
    }
  };

  const handleExport = async (format: 'json' | 'md' | 'pdf' | 'png') => {
    if (format !== 'pdf') {
      onToast(`${format.toUpperCase()} export coming soon`);
      return;
    }
    await runPdfAction('export');
  };

  const handleShare = async () => {
    await runPdfAction('share');
  };

  // Reading / Editing mode toggle
  const enterReadingMode = useCallback(() => {
    if (mode === 'reading') return;
    lastEditModeRef.current = mode;
    setOpenMenu(null);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setMode('reading');
  }, [mode]);

  const exitReadingMode = useCallback(() => {
    if (mode !== 'reading') return;
    const restore = lastEditModeRef.current;
    setMode(restore);
    if (restore === 'typing') {
      window.setTimeout(() => getActiveTypingEl()?.focus(), 60);
    }
  }, [getActiveTypingEl, mode]);

  // Sync horizontal toolbar overflow indicators
  const updateToolbarScrollState = useCallback(() => {
    const el = toolbarScrollRef.current;
    if (!el) {
      setToolbarScrollState({ left: false, right: false });
      return;
    }
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setToolbarScrollState((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    const el = toolbarScrollRef.current;
    if (!el) {
      setToolbarScrollState({ left: false, right: false });
      return;
    }
    el.scrollLeft = 0;
    const raf = window.requestAnimationFrame(updateToolbarScrollState);
    const ro = new ResizeObserver(updateToolbarScrollState);
    ro.observe(el);
    window.addEventListener('resize', updateToolbarScrollState);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', updateToolbarScrollState);
    };
  }, [mode, updateToolbarScrollState]);

  const handleToolbarWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const el = toolbarScrollRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
        updateToolbarScrollState();
      }
    },
    [updateToolbarScrollState],
  );

  // Multi-page operations
  const addPage = useCallback(() => {
    const newId = `${note.id}-p${Date.now()}`;
    const nextNum = note.pages.length + 1;
    onUpdateNote(note.id, (prev) => {
      const num = prev.pages.length + 1;
      const newPage: NotePage = {
        id: newId,
        label: `Page ${num}`,
        bookmarked: false,
        html: `<h2>Page ${num}</h2><p></p>`,
        strokes: [],
        attachments: [],
        stickyNotes: [],
        textBoxes: [],
      };
      return {
        ...prev,
        pages: [...prev.pages, newPage],
        activePageIndex: prev.pages.length,
      };
    });
    setPullProgress(0);
    pullProgressRef.current = 0;
    onToast(`Added Page ${nextNum}`);
    window.setTimeout(() => {
      const el = pageHandlesRef.current.get(newId)?.getRootEl();
      el?.scrollIntoView({
        behavior: 'smooth',
        block: note.scrollDirection === 'horizontal' ? 'nearest' : 'start',
        inline: note.scrollDirection === 'horizontal' ? 'center' : 'nearest',
      });
    }, 90);
  }, [note.id, note.pages.length, note.scrollDirection, onToast, onUpdateNote]);

  // Swipe / pull-to-add-page gesture handlers measured against the continuous scroll viewport
  const setPullClamped = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    pullProgressRef.current = clamped;
    setPullProgress(clamped);
  }, []);

  const isHorizontalPages = note.scrollDirection === 'horizontal';
  const PULL_THRESHOLD_PX = 120;

  const isAtPageEnd = useCallback(() => {
    const scroller = scrollViewportRef.current;
    if (!scroller) return true;
    if (isHorizontalPages) {
      return scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 32;
    }
    return scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 36;
  }, [isHorizontalPages]);

  const handleWorkspaceTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (mode === 'reading' || isDrawingRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0] as Touch & { touchType?: string };
      // Stylus touches must never trigger pull-to-add-page or scroll gestures
      if (touch.touchType === 'stylus') return;
      const target = e.target as HTMLElement | null;
      if (mode === 'stylus' && target?.tagName === 'CANVAS' && !canvasLocked) {
        return;
      }
      if (!isAtPageEnd()) return;
      pullStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        active: true,
      };
    },
    [canvasLocked, isAtPageEnd, mode],
  );

  const handleWorkspaceTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const start = pullStartRef.current;
      if (!start?.active || mode === 'reading' || e.touches.length !== 1) return;
      const touch = e.touches[0] as Touch & { touchType?: string };
      if (touch.touchType === 'stylus') return;
      const delta = isHorizontalPages
        ? start.x - touch.clientX
        : start.y - touch.clientY;
      if (delta > 10) {
        setPullClamped((delta - 10) / PULL_THRESHOLD_PX);
      } else if (pullProgressRef.current > 0) {
        setPullClamped(0);
      }
    },
    [isHorizontalPages, mode, setPullClamped],
  );

  const finishPullGesture = useCallback(() => {
    if (!pullStartRef.current?.active) return;
    pullStartRef.current = null;
    if (pullProgressRef.current >= 0.99) {
      addPage();
    } else {
      setPullClamped(0);
    }
  }, [addPage, setPullClamped]);

  const handlePullZonePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (mode === 'reading') return;
      suppressPullClickRef.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
      pullStartRef.current = { x: e.clientX, y: e.clientY, active: true };
    },
    [mode],
  );

  const handlePullZonePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const start = pullStartRef.current;
      if (!start?.active || mode === 'reading') return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        suppressPullClickRef.current = true;
      }
      const delta = isHorizontalPages ? start.x - e.clientX : start.y - e.clientY;
      if (delta > 4) {
        setPullClamped(delta / PULL_THRESHOLD_PX);
      } else {
        setPullClamped(0);
      }
    },
    [isHorizontalPages, mode, setPullClamped],
  );

  const handleWorkspaceWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (mode === 'reading' || isDrawingRef.current) return;
      if (!isAtPageEnd()) return;
      const delta = isHorizontalPages ? e.deltaX : e.deltaY;
      if (delta <= 0) return;
      if (wheelPullTimerRef.current !== null) {
        window.clearTimeout(wheelPullTimerRef.current);
      }
      const next = pullProgressRef.current + Math.min(delta, 90) / 360;
      if (next >= 1) {
        wheelPullTimerRef.current = null;
        addPage();
        return;
      }
      setPullClamped(next);
      wheelPullTimerRef.current = window.setTimeout(() => {
        setPullClamped(0);
        wheelPullTimerRef.current = null;
      }, 420);
    },
    [addPage, isAtPageEnd, isHorizontalPages, mode, setPullClamped],
  );

  useEffect(() => {
    return () => {
      if (wheelPullTimerRef.current !== null) {
        window.clearTimeout(wheelPullTimerRef.current);
      }
    };
  }, []);

  const duplicatePage = (idx: number) => {
    onUpdateNote(note.id, (prev) => {
      const src = prev.pages[idx];
      if (!src) return prev;
      const copy: NotePage = {
        ...JSON.parse(JSON.stringify(src)),
        id: `${prev.id}-p${Date.now()}`,
        label: `${src.label} Copy`,
      };
      const pages = [...prev.pages];
      pages.splice(idx + 1, 0, copy);
      return { ...prev, pages, activePageIndex: idx + 1 };
    });
  };

  const deletePage = (idx: number) => {
    if (note.pages.length <= 1) return;
    onUpdateNote(note.id, (prev) => {
      const pages = prev.pages.filter((_, i) => i !== idx);
      return { ...prev, pages, activePageIndex: Math.min(prev.activePageIndex, pages.length - 1) };
    });
  };

  const reorderPage = (from: number, to: number) => {
    if (to < 0 || to >= note.pages.length) return;
    onUpdateNote(note.id, (prev) => {
      const pages = [...prev.pages];
      const [moved] = pages.splice(from, 1);
      pages.splice(to, 0, moved);
      return { ...prev, pages, activePageIndex: to };
    });
  };

  const mathResult = useMemo(() => safeEvalArithmetic(mathInput), [mathInput]);
  const recLabel = `${String(Math.floor(recSeconds / 60)).padStart(2, '0')}:${String(recSeconds % 60).padStart(2, '0')}`;

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-dark-surface-dim via-dark-surface-bright to-dark-surface-container flex flex-col items-center relative overflow-hidden">
      <AmbientBackdrop variant="editor" />

      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={handleFileChange}
      />

      {/* True Floating Top Pill Toolbar Overlay (pages scroll full-bleed underneath) */}
      <header className="pointer-events-none absolute top-0 inset-x-0 w-full max-w-full flex flex-nowrap items-center justify-center gap-gutter-sm sm:gap-gutter-md px-gutter-md sm:px-gutter-lg pt-gutter-md sm:pt-gutter-lg pb-gutter-sm z-30 min-w-0">
        {/* Standalone Back Button */}
        <button
          type="button"
          aria-label="Back to library"
          onClick={onBack}
          className="pointer-events-auto h-12 w-12 rounded-full bg-dark-surface-container/75 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 shadow-lg flex items-center justify-center shrink-0 text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Separate Reading / Editing Mode Container */}
        <div
          role="group"
          aria-label="Reading and editing mode"
          className="pointer-events-auto h-12 flex items-center gap-gutter-xs px-1.5 rounded-full bg-dark-surface-container/75 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 shadow-lg shrink-0"
        >
          <button
            type="button"
            aria-pressed={mode === 'reading'}
            onClick={enterReadingMode}
            className={`h-9 px-gutter-md rounded-full flex items-center gap-gutter-xs shrink-0 whitespace-nowrap transition-colors duration-state-change ${
              mode === 'reading'
                ? 'bg-dark-surface-container-highest/95 text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-label-md">Reading</span>
          </button>
          <button
            type="button"
            aria-pressed={mode !== 'reading'}
            onClick={exitReadingMode}
            className={`h-9 px-gutter-md rounded-full flex items-center gap-gutter-xs shrink-0 whitespace-nowrap transition-colors duration-state-change ${
              mode !== 'reading'
                ? 'bg-dark-surface-container-highest/95 text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <PenLine className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-label-md">Editing</span>
          </button>
        </div>

        {/* ACTIVE TOOLS PILL (single-row, horizontally scrollable with edge fades on small windows) */}
        {mode !== 'reading' && (
          <div className="pointer-events-auto relative min-w-0 max-w-full flex items-center rounded-full bg-dark-surface-container/78 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 shadow-lg overflow-hidden animate-toolbar-in">
            {toolbarScrollState.left && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 bottom-0 w-7 z-10 bg-gradient-to-r from-dark-surface-container via-dark-surface-container/70 to-transparent"
              />
            )}
            {toolbarScrollState.right && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 bottom-0 w-7 z-10 bg-gradient-to-l from-dark-surface-container via-dark-surface-container/70 to-transparent"
              />
            )}
            {mode === 'stylus' ? (
              <div
                ref={toolbarScrollRef}
                onScroll={updateToolbarScrollState}
                onWheel={handleToolbarWheel}
                role="toolbar"
                aria-label="Stylus tools"
                className="h-12 w-full overflow-x-auto no-scrollbar touch-pan-x scroll-smooth flex items-center gap-gutter-sm px-gutter-md"
              >
                <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Switch to typing mode"
                title="Switch to Typing mode"
                onClick={() => {
                  setMode('typing');
                  window.setTimeout(() => getActiveTypingEl()?.focus(), 40);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary bg-dark-surface-container-highest hover:bg-dark-surface-variant"
              >
                <PenTool className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Undo stroke"
                onClick={handleCanvasUndo}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo stroke"
                onClick={handleCanvasRedo}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Redo2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            {/* Swatches */}
            <div className="flex items-center gap-gutter-sm shrink-0" role="group" aria-label="Ink color">
              {[
                { color: '#FFFFFF', label: 'White ink', cls: 'bg-dark-primary' },
                { color: '#8EA8FF', label: 'Periwinkle blue ink', cls: 'bg-ink-blue' },
                { color: '#F7E28C', label: 'Butter yellow ink', cls: 'bg-ink-yellow' },
                { color: '#F97316', label: 'Tangerine orange ink', cls: 'bg-ink-orange' },
              ].map((sw) => (
                <button
                  key={sw.color}
                  type="button"
                  aria-label={sw.label}
                  onClick={() => setCurrentColor(sw.color)}
                  className={`w-5 h-5 rounded-full ${sw.cls} transition-transform ${
                    currentColor.toUpperCase() === sw.color
                      ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container'
                      : 'hover:scale-110'
                  }`}
                />
              ))}
              <button
                type="button"
                aria-label="Custom color wheel"
                onClick={() => setOpenMenu((m) => (m === 'colour' ? null : 'colour'))}
                className="w-5 h-5 rounded-full rainbow-swatch hover:scale-110 transition-transform"
              />
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            {/* Highlighter / Pen / Fineliner / Eraser */}
            <div className="flex items-center gap-gutter-xs shrink-0" role="group" aria-label="Drawing tool">
              <button
                type="button"
                aria-label="Highlighter"
                onClick={() => setDrawingTool('highlighter')}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-ink-yellow hover:bg-dark-surface-container-highest ${
                  drawingTool === 'highlighter' ? 'bg-dark-surface-container-highest' : ''
                }`}
              >
                <Highlighter className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Pen options"
                onClick={() => {
                  setDrawingTool('pen');
                  setOpenMenu((m) => (m === 'pen' ? null : 'pen'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-ink-red hover:bg-dark-surface-container-highest ${
                  drawingTool === 'pen' ? 'bg-dark-surface-container-highest' : ''
                }`}
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Fineliner"
                onClick={() => setDrawingTool('fineliner')}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-ink-blue hover:bg-dark-surface-container-highest ${
                  drawingTool === 'fineliner' ? 'bg-dark-surface-container-highest' : ''
                }`}
              >
                <PenLine className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Eraser"
                onClick={() => setDrawingTool('eraser')}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest ${
                  drawingTool === 'eraser' ? 'bg-dark-surface-container-highest text-ink-red' : ''
                }`}
              >
                <Eraser className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Stroke Widths */}
            <div className="flex items-center gap-gutter-xs shrink-0" role="group" aria-label="Stroke width">
              {[
                { w: 2, h: 'h-0.5', label: 'Thin stroke' },
                { w: 4, h: 'h-1', label: 'Medium stroke' },
                { w: 8, h: 'h-1.5', label: 'Thick stroke' },
              ].map((sw) => (
                <button
                  key={sw.w}
                  type="button"
                  aria-label={sw.label}
                  onClick={() => setStrokeWidth(sw.w)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                    strokeWidth === sw.w ? 'bg-dark-surface-container-highest' : ''
                  }`}
                >
                  <span className={`w-4 ${sw.h} rounded-full bg-dark-primary`} />
                </button>
              ))}
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            {/* Utilities */}
            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Lasso select"
                onClick={() => setDrawingTool('lasso')}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'lasso' ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <Lasso className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Shapes"
                onClick={() => {
                  setDrawingTool('shape');
                  setOpenMenu((m) => (m === 'shapes' ? null : 'shapes'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'shape' ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <Shapes className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Math formula"
                onClick={() => setOpenMenu((m) => (m === 'math' ? null : 'math'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Sigma className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Attach file"
                onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Insert link"
                onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Toggle ink layer"
                onClick={() => {
                  setInkLayerVisible((v) => !v);
                  onToast(inkLayerVisible ? 'Ink layer hidden' : 'Ink layer visible');
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  inkLayerVisible ? 'text-dark-on-surface' : 'text-dark-on-surface-variant opacity-50'
                }`}
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Page sorter"
                onClick={() => setPageSorterOpen((v) => !v)}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  pageSorterOpen ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <FileStack className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Voice memo"
                onClick={() => void toggleRecording()}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  isRecording ? 'text-ink-red bg-dark-surface-container-highest' : 'text-dark-on-surface'
                }`}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Record audio"
                onClick={() => void toggleRecording()}
                className={`px-gutter-sm h-7 rounded-sm border flex items-center gap-gutter-xs hover:bg-dark-surface-container-highest ${
                  isRecording ? 'border-ink-red text-ink-red' : 'border-dark-outline-variant text-dark-on-surface'
                }`}
              >
                <span className={`w-2 h-2 rounded-full bg-ink-red ${isRecording ? 'animate-pulse' : ''}`} aria-hidden="true" />
                <span className="font-mono text-mono-sm tabular-nums">{isRecording ? recLabel : 'REC'}</span>
              </button>
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label={canvasLocked ? 'Unlock canvas' : 'Lock canvas'}
                onClick={() => {
                  setCanvasLocked((v) => !v);
                  onToast(canvasLocked ? 'Canvas unlocked' : 'Canvas locked');
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  canvasLocked ? 'text-ink-blue bg-dark-surface-container-highest' : 'text-dark-on-surface'
                }`}
              >
                {canvasLocked ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Unlock className="w-4 h-4" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-label="Share note"
                onClick={() => void handleShare()}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="More options"
                onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <MoreVertical className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
            ) : (
              /* TYPING MODE TOOLBAR */
              <div
                ref={toolbarScrollRef}
                onScroll={updateToolbarScrollState}
                onWheel={handleToolbarWheel}
                role="toolbar"
                aria-label="Typing formatting tools"
                className="h-12 w-full overflow-x-auto no-scrollbar touch-pan-x scroll-smooth flex items-center gap-gutter-sm px-gutter-md"
              >
                <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Switch to stylus mode"
                title="Switch to Stylus mode"
                onClick={() => setMode('stylus')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary bg-dark-surface-container-highest hover:bg-dark-surface-variant"
              >
                <Keyboard className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Undo text"
                onClick={() => execFormat('undo')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo text"
                onClick={() => execFormat('redo')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Redo2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Underline"
                onClick={() => execFormat('underline')}
                className="w-7 h-7 rounded-sm border border-dark-outline-variant flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
              >
                <span className="font-label text-label-md underline">U</span>
              </button>
              <button
                type="button"
                aria-label="Red text highlight"
                onClick={() => execFormat('foreColor', '#EF4444')}
                className="w-7 h-7 rounded-sm bg-ink-red flex items-center justify-center text-dark-primary"
              >
                <span className="font-label text-label-md underline">U</span>
              </button>
              <button
                type="button"
                aria-label="White text"
                onClick={() => execFormat('foreColor', '#FFFFFF')}
                className="w-7 h-7 rounded-sm bg-dark-primary flex items-center justify-center text-dark-on-primary"
              >
                <span className="font-label text-label-md underline">U</span>
              </button>
              <button
                type="button"
                aria-label="Highlight text"
                onClick={() => execFormat('hiliteColor', 'rgba(247, 226, 140, 0.35)')}
                className="w-7 h-7 rounded-sm bg-ink-yellow/80 flex items-center justify-center text-light-on-surface"
              >
                <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Bold"
                onClick={() => execFormat('bold')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <span className="font-label text-label-lg">Aa</span>
              </button>
              <button
                type="button"
                aria-label="Italic"
                onClick={() => execFormat('italic')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Italic className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Insert checklist"
                onClick={insertChecklistItem}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <CheckSquare className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Bulleted list"
                onClick={() => execFormat('insertUnorderedList')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Numbered list"
                onClick={() => execFormat('insertOrderedList')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <ListOrdered className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Align text"
                onClick={cycleAlign}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                {alignMode === 'center' ? (
                  <AlignCenter className="w-4 h-4" aria-hidden="true" />
                ) : alignMode === 'right' ? (
                  <AlignRight className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <AlignLeft className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label="Line spacing"
                onClick={() => {
                  const next = (spacingIdx + 1) % LINE_SPACINGS.length;
                  setSpacingIdx(next);
                  onToast(`Line spacing: ${LINE_SPACINGS[next]}`);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={cycleHeading}
                className="px-gutter-md py-gutter-xs rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-primary flex items-center gap-gutter-xs hover:bg-dark-surface-container-highest whitespace-nowrap"
              >
                <span className="font-label text-label-md">{HEADINGS[headingIdx].label}</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="px-gutter-md py-gutter-xs rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-primary flex items-center gap-gutter-sm whitespace-nowrap">
                <button
                  type="button"
                  onClick={cycleFontFamily}
                  className="font-label text-label-md hover:text-dark-secondary"
                >
                  Font
                </button>
                <span className="h-3.5 w-px bg-dark-outline-variant" aria-hidden="true" />
                <button
                  type="button"
                  onClick={cycleFontSize}
                  className="font-mono text-mono-sm tabular-nums text-dark-primary hover:text-dark-secondary"
                >
                  Size {FONT_SIZES[sizeIdx]}
                </button>
              </div>
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                aria-label="Superscript"
                onClick={() => execFormat('superscript')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <span className="font-label text-label-md">X²</span>
              </button>
              <button
                type="button"
                aria-label="Insert table"
                onClick={insertTable}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Table className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Attach file"
                onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Insert link"
                onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Voice recording"
                onClick={() => void toggleRecording()}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  isRecording ? 'text-ink-red' : 'text-dark-on-surface'
                }`}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Toggle ink layer"
                onClick={() => setInkLayerVisible((v) => !v)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Page sorter"
                onClick={() => setPageSorterOpen((v) => !v)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <FileStack className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Share document"
                onClick={() => void handleShare()}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="More options"
                onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <MoreVertical className="w-4 h-4" aria-hidden="true" />
              </button>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* In-note Search Bar */}
      {openMenu === 'search' && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 w-[min(92vw,28rem)] shadow-2xl">
          <input
            type="search"
            autoFocus
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text on current page..."
            className="flex-1 bg-transparent border-0 text-body-md text-dark-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const win = window as unknown as { find?: (str: string) => boolean };
              if (findQuery && win.find) win.find(findQuery);
            }}
            className="font-label text-label-md text-ink-blue"
          >
            Find
          </button>
          <button type="button" onClick={() => setOpenMenu(null)} aria-label="Close search">
            <X className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Full-Bleed Continuous Multi-Page Swipe/Scroll Workspace (scrolls under floating toolbar) */}
      <div
        ref={scrollViewportRef}
        data-editor-scroll="true"
        onTouchStart={handleWorkspaceTouchStart}
        onTouchMove={handleWorkspaceTouchMove}
        onTouchEnd={finishPullGesture}
        onTouchCancel={() => setPullClamped(0)}
        onWheel={handleWorkspaceWheel}
        className={`w-full h-full flex-1 min-h-0 z-10 px-gutter-md sm:px-gutter-lg pt-20 sm:pt-[88px] pb-20 overscroll-contain ${
          isHorizontalPages
            ? 'overflow-x-auto overflow-y-auto snap-x snap-mandatory flex items-start gap-gutter-lg'
            : 'overflow-y-auto overflow-x-hidden flex flex-col items-center gap-5'
        }`}
      >
        <div
          className={`w-full ${
            isHorizontalPages
              ? 'flex flex-nowrap gap-5 items-stretch max-w-none'
              : note.scrollDirection === 'two-page'
                ? 'max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch'
                : 'max-w-4xl flex flex-col gap-5'
          }`}
          style={
            Math.abs(gesture.scale - 1) > 0.01
              ? {
                  transform: `scale(${gesture.scale}) translate(${gesture.translateX}px, ${gesture.translateY}px)`,
                  transformOrigin: 'top center',
                }
              : undefined
          }
        >
          {note.pages.map((page, idx) => (
            <div
              key={page.id}
              className={
                isHorizontalPages
                  ? 'w-[min(92vw,860px)] shrink-0 snap-center flex'
                  : 'w-full flex'
              }
            >
              <PageSheet
                note={note}
                page={page}
                pageIndex={idx}
                totalPages={note.pages.length}
                isActive={idx === visiblePageIdx}
                mode={mode}
                drawingTool={drawingTool}
                penType={penType}
                shapeKind={shapeKind}
                currentColor={currentColor}
                strokeWidth={strokeWidth}
                strokeOpacity={strokeOpacity}
                straightenLines={straightenLines}
                canvasLocked={canvasLocked}
                inkLayerVisible={inkLayerVisible}
                fontFamily={FONT_FAMILIES[fontIdx]}
                fontSize={FONT_SIZES[sizeIdx]}
                lineHeight={LINE_SPACINGS[spacingIdx]}
                stylusSettings={stylusSettings}
                saveStatus={saveStatus}
                attachmentUrls={attachmentUrls}
                onActivatePage={activatePage}
                onUpdateNote={onUpdateNote}
                onRemoveAttachment={removeAttachment}
                onSwitchMode={handleSwitchMode}
                onBarrelUndo={handleCanvasUndo}
                onAddPage={addPage}
                onDrawingStateChange={handleDrawingStateChange}
                onToast={onToast}
                onRegisterHandle={registerPageHandle}
              />
            </div>
          ))}

          {/* Samsung Notes-style Pull / Swipe Zone below the last page (Editing modes only) */}
          {mode !== 'reading' && (
            <div
              className={`${
                isHorizontalPages
                  ? 'w-56 shrink-0 flex items-center justify-center'
                  : note.scrollDirection === 'two-page'
                    ? 'lg:col-span-2 w-full flex flex-col items-center justify-center py-4 gap-3'
                    : 'w-full flex flex-col items-center justify-center py-4 gap-3'
              }`}
            >
              {pullProgress > 0.04 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-col items-center gap-2 animate-ring-pop"
                >
                  <div className="relative w-14 h-14 rounded-full bg-dark-surface-container/90 backdrop-blur-2xl border border-dark-primary/20 shadow-2xl flex items-center justify-center">
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke="rgba(142, 145, 147, 0.28)"
                        strokeWidth="3.5"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke={pullProgress >= 0.99 ? '#8EA8FF' : '#FFFFFF'}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 22}
                        strokeDashoffset={2 * Math.PI * 22 * (1 - pullProgress)}
                      />
                    </svg>
                    <Plus
                      className={`absolute w-5 h-5 transition-transform duration-150 ${
                        pullProgress >= 0.99 ? 'text-ink-blue scale-125' : 'text-dark-primary'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <span className="font-mono text-mono-sm text-dark-primary/90 whitespace-nowrap">
                    {pullProgress >= 0.99
                      ? 'Release to add page'
                      : `New page · ${Math.round(pullProgress * 100)}%`}
                  </span>
                </div>
              ) : (
                <button
                  ref={swipeHintRef}
                  type="button"
                  aria-label="Swipe or tap to add a new page"
                  onPointerDown={handlePullZonePointerDown}
                  onPointerMove={handlePullZonePointerMove}
                  onPointerUp={finishPullGesture}
                  onPointerCancel={() => {
                    pullStartRef.current = null;
                    setPullClamped(0);
                  }}
                  onClick={() => {
                    if (suppressPullClickRef.current) {
                      suppressPullClickRef.current = false;
                      return;
                    }
                    addPage();
                  }}
                  className="smooth-press w-full py-3.5 px-gutter-md rounded-xl border border-dashed border-dark-outline-variant/55 bg-dark-surface-container/35 hover:bg-dark-surface-container/65 backdrop-blur-md text-dark-on-surface-variant hover:text-dark-primary flex items-center justify-center gap-gutter-sm touch-none select-none cursor-grab active:cursor-grabbing"
                >
                  <Plus className="w-4 h-4 text-ink-blue" aria-hidden="true" />
                  <span className="font-label text-label-md">
                    {isHorizontalPages
                      ? 'Swipe left or tap to add page'
                      : 'Swipe up or tap to add page'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Gesture Zoom Reset Chip (only visible when zoomed) */}
      {Math.abs(gesture.scale - 1) > 0.05 && (
        <button
          type="button"
          onClick={() => setGesture({ scale: 1, translateX: 0, translateY: 0 })}
          className="fixed bottom-gutter-lg left-gutter-lg z-30 px-gutter-md py-gutter-xs rounded-full bg-dark-surface-container/90 border border-dark-outline-variant font-mono text-mono-sm text-dark-primary"
        >
          {Math.round(gesture.scale * 100)}% · Reset zoom
        </button>
      )}

      {/* ==================== Popovers & Modals ==================== */}
      {openMenu === 'shapes' && (
        <div
          role="dialog"
          aria-label="Shapes picker"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-sm flex items-center gap-gutter-xs shadow-2xl"
        >
          {(['line', 'rect', 'ellipse', 'arrow'] as ShapeKind[]).map((sk) => (
            <button
              key={sk}
              type="button"
              onClick={() => {
                setShapeKind(sk);
                setDrawingTool('shape');
                setOpenMenu(null);
              }}
              className={`px-gutter-md py-gutter-xs rounded-full capitalize font-label text-label-md ${
                shapeKind === sk ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
              }`}
            >
              {sk}
            </button>
          ))}
        </div>
      )}

      {openMenu === 'math' && (
        <div
          role="dialog"
          aria-label="Math solver"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-80 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-sm shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <span className="font-title text-title-md text-dark-primary">Maths solver</span>
            <button type="button" onClick={() => setOpenMenu(null)} aria-label="Close">
              <X className="w-4 h-4 text-dark-primary" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={mathInput}
            onChange={(e) => setMathInput(e.target.value)}
            placeholder="e.g. (24 * 15) + 3^2"
            className="w-full px-gutter-sm py-gutter-xs rounded-sm bg-dark-surface-container-low border border-dark-outline-variant font-mono text-mono-sm text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          {mathResult !== null && (
            <div className="font-mono text-mono-sm text-ink-blue">= {mathResult}</div>
          )}
          <button
            type="button"
            disabled={!mathInput.trim()}
            onClick={() => {
              const txt = mathResult !== null ? `${mathInput} = ${mathResult}` : mathInput;
              execFormat('insertText', txt);
              setOpenMenu(null);
            }}
            className="w-full py-gutter-xs rounded-full bg-dark-secondary-container text-dark-primary font-label text-label-md disabled:opacity-40"
          >
            Insert into note
          </button>
        </div>
      )}

      {openMenu === 'link' && (
        <div
          role="dialog"
          aria-label="Insert hyperlink"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-80 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-sm shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <span className="font-title text-title-md text-dark-primary">Insert link</span>
            <button type="button" onClick={() => setOpenMenu(null)} aria-label="Close">
              <X className="w-4 h-4 text-dark-primary" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Label (optional)"
            className="w-full px-gutter-sm py-gutter-xs rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-body-md text-dark-primary focus:outline-none"
          />
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="w-full px-gutter-sm py-gutter-xs rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-body-md text-dark-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (!/^https?:\/\//i.test(linkUrl)) {
                onToast('Enter a valid http(s) URL');
                return;
              }
              const safeLabel = (linkText || linkUrl).replace(/[<>]/g, '');
              execFormat('insertHTML', `<a href="${encodeURI(linkUrl)}" target="_blank" rel="noopener noreferrer">${safeLabel}</a> `);
              setLinkText('');
              setLinkUrl('https://');
              setOpenMenu(null);
            }}
            className="w-full py-gutter-xs rounded-full bg-dark-secondary-container text-dark-primary font-label text-label-md"
          >
            Insert
          </button>
        </div>
      )}

      {openMenu === 'camera' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/75 backdrop-blur-sm p-gutter-lg"
        >
          <div className="w-full max-w-md rounded-xl bg-dark-surface-container border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-md">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-lg bg-dark-surface-container-lowest" />
            <div className="flex items-center justify-end gap-gutter-sm">
              <button type="button" onClick={closeCameraModal} className="px-gutter-md py-gutter-xs rounded-full text-dark-on-surface-variant font-label text-label-md">
                Cancel
              </button>
              <button type="button" onClick={captureCameraPhoto} className="px-gutter-lg py-gutter-xs rounded-full bg-dark-secondary-container text-dark-primary font-label text-label-md">
                Capture
              </button>
            </div>
          </div>
        </div>
      )}

      {openMenu === 'more' && (
        <MoreMenuPopover
          note={note}
          folders={folders}
          onClose={() => setOpenMenu(null)}
          onSearch={() => setOpenMenu('search')}
          onOpenNoteStyle={() => setNoteStyleOpen(true)}
          onOpenPageSettings={() => setPageSettingsOpen(true)}
          onOpenStylusSettings={() => onOpenStylusSettings('settings')}
          onMoveToFolder={(fid) =>
            onUpdateNote(note.id, (prev) => ({ ...prev, folderId: fid }))
          }
          onAddTag={(tag) =>
            onUpdateNote(note.id, (prev) => ({
              ...prev,
              tags: prev.tags.includes(tag) ? prev.tags : [...prev.tags, tag],
            }))
          }
          onExport={(fmt) => void handleExport(fmt)}
          onToggleFingerDrawing={() => {
            onUpdateNote(note.id, (prev) => ({ ...prev, fingerDrawing: !prev.fingerDrawing }));
            onToast(note.fingerDrawing ? 'Finger drawing disabled' : 'Finger drawing enabled');
          }}
          onToggleMathsSolver={() => {
            const next = !note.mathsSolver;
            onUpdateNote(note.id, (prev) => ({ ...prev, mathsSolver: next }));
            if (next) setOpenMenu('math');
          }}
          onToggleFavorite={() =>
            onUpdateNote(note.id, (prev) => ({ ...prev, favorite: !prev.favorite }))
          }
          onToggleLock={() =>
            onUpdateNote(note.id, (prev) => ({ ...prev, locked: !prev.locked }))
          }
          onShare={() => void handleShare()}
          onPrint={() => window.print()}
          onDelete={() => {
            onDeleteNote(note.id);
            onBack();
          }}
        />
      )}

      {openMenu === 'attach' && <AttachMenuPopover onSelect={handleAttachSelect} />}

      {openMenu === 'colour' && (
        <ColourSwitchPopover
          initialColor={currentColor}
          onCancel={() => setOpenMenu(null)}
          onDone={(hex) => {
            setCurrentColor(hex);
            setOpenMenu(null);
          }}
        />
      )}

      {openMenu === 'pen' && (
        <PenMenuPopover
          penType={penType}
          width={strokeWidth}
          opacity={strokeOpacity}
          straighten={straightenLines}
          eraserBehavior={stylusSettings.eraserBehavior}
          color={currentColor}
          onChangePenType={(t) => {
            setPenType(t);
            setDrawingTool('pen');
          }}
          onChangeWidth={setStrokeWidth}
          onChangeOpacity={setStrokeOpacity}
          onToggleStraighten={() => setStraightenLines((v) => !v)}
          onChangeEraserBehavior={(b) => onUpdateStylusSettings({ eraserBehavior: b })}
          onChangeColor={setCurrentColor}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {pageSorterOpen && (
        <PageSorterDrawer
          pages={note.pages}
          activePageIndex={activePageIdx}
          onSelectPage={(idx) => {
            onUpdateNote(note.id, (prev) => ({ ...prev, activePageIndex: idx }));
            window.setTimeout(() => scrollToPageIndex(idx), 40);
          }}
          onAddPage={addPage}
          onDuplicatePage={duplicatePage}
          onDeletePage={deletePage}
          onReorderPage={reorderPage}
          onToggleBookmark={(idx) =>
            onUpdateNote(note.id, (prev) => ({
              ...prev,
              pages: prev.pages.map((p, i) => (i === idx ? { ...p, bookmarked: !p.bookmarked } : p)),
            }))
          }
          onCopyPage={(idx) => {
            setPageClipboard(JSON.parse(JSON.stringify(note.pages[idx])));
            onToast('Copied page');
          }}
          onCutPage={(idx) => {
            setPageClipboard(JSON.parse(JSON.stringify(note.pages[idx])));
            deletePage(idx);
            onToast('Cut page');
          }}
          onPastePage={() => {
            if (!pageClipboard) return;
            onUpdateNote(note.id, (prev) => {
              const pasted: NotePage = {
                ...JSON.parse(JSON.stringify(pageClipboard)),
                id: `${prev.id}-p${Date.now()}`,
              };
              const pages = [...prev.pages];
              pages.splice(prev.activePageIndex + 1, 0, pasted);
              return { ...prev, pages, activePageIndex: prev.activePageIndex + 1 };
            });
            onToast('Pasted page');
          }}
          hasClipboard={pageClipboard !== null}
          onExportPagePng={() => onToast('PNG export coming soon')}
          onClose={() => setPageSorterOpen(false)}
        />
      )}

      {noteStyleOpen && (
        <NoteStyleModal
          template={note.pageTemplate}
          cover={note.cover}
          onClose={() => setNoteStyleOpen(false)}
          onApply={(nextTemplate: PageTemplate, nextCover: CoverConfig) => {
            onUpdateNote(note.id, (prev) => ({
              ...prev,
              pageTemplate: nextTemplate,
              cover: nextCover,
              preview: nextCover.enabled ? 'cover' : prev.preview,
            }));
            setNoteStyleOpen(false);
            onToast('Applied note style');
          }}
        />
      )}

      {pageSettingsOpen && (
        <PageSettingsModal
          scrollDirection={note.scrollDirection}
          pageBackground={note.pageBackground}
          adjustDarkMode={note.adjustDarkMode}
          onChangeScrollDirection={(d: ScrollDirection) =>
            onUpdateNote(note.id, (prev) => ({ ...prev, scrollDirection: d }))
          }
          onChangeBackground={(b: PageBackgroundId) =>
            onUpdateNote(note.id, (prev) => ({ ...prev, pageBackground: b }))
          }
          onToggleAdjustDarkMode={() =>
            onUpdateNote(note.id, (prev) => ({ ...prev, adjustDarkMode: !prev.adjustDarkMode }))
          }
          onClose={() => setPageSettingsOpen(false)}
        />
      )}
    </div>
  );
}
