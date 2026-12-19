import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowUpDown,
  Bold,
  BookOpen,
  CheckSquare,
  ChevronDown,
  EyeOff,
  FileStack,
  Italic,
  Keyboard,
  Layers,
  Link2,
  List,
  ListOrdered,
  Lock,
  Mic,
  Minus,
  MoreVertical,
  Paperclip,
  Pause,
  PenLine,
  PenTool,
  Play,
  Plus,
  Redo2,
  Shapes,
  Share2,
  Sigma,
  Square,
  Superscript,
  Table,
  Trash2,
  Underline,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  deleteAttachmentFromDB,
  getAllAttachmentsForNote,
  saveAttachmentToDB,
} from '../db/database';
import {
  formatDurationMs,
  resolveAudioBlobMimeType,
  selectSupportedAudioMimeType,
} from '../engine/audio/voiceRecorder';
import {
  exportNoteAsPdf,
  shareNoteAsPdf,
  type PdfDeliveryOutcome,
} from '../engine/export/exportManager';
import { importPdfFileAsPages } from '../engine/import/pdfImporter';
import { TouchGestureManager, type GestureState } from '../engine/stylus/TouchGestureManager';
import { stripHtmlToExcerpt } from '../store/useWorkspaceStore';
import {
  clampEditorZoom,
  EDITOR_ZOOM_STEP,
  MAX_EDITOR_ZOOM,
  MIN_EDITOR_ZOOM,
  replaceColorSwatchSlot,
  stepEditorZoom,
} from '../utils/pageGeometry';
import type {
  AttachmentKind,
  AttachmentRef,
  CoverConfig,
  DrawingTool,
  EditorMode,
  EraserConfig,
  FolderItem,
  HighlighterConfig,
  LaserConfig,
  LineStyle,
  NoteEditorPrefs,
  NoteItem,
  NotePage,
  PageBackgroundId,
  PageOrientation,
  PageSizeId,
  PageTemplate,
  PenType,
  ScrollDirection,
  ShapeKind,
  StickyNoteItem,
  StylusSettings,
  TapeConfig,
  TextBoxItem,
} from '../types';
import { AmbientBackdrop } from './AmbientBackdrop';
import {
  AttachMenuPopover,
  ColourSwitchPopover,
  EraserPopover,
  HighlighterPopover,
  LaserPointerPopover,
  MoreMenuPopover,
  NoteStyleModal,
  PageSettingsModal,
  PageSorterDrawer,
  PenMenuPopover,
  TapePopover,
} from './EditorPopovers';
import { DismissBackdrop } from './DismissBackdrop';
import { PageSheet, type PageSheetHandle } from './PageSheet';
import {
  EraserToolIcon,
  HighlighterToolIcon,
  LaserPointerIcon,
  LassoSelectIcon,
  MaskingTapeIcon,
  PenStyleIcon,
  TextColorBarIcon,
} from './ToolIcons';

interface NoteEditorProps {
  note: NoteItem;
  folders: FolderItem[];
  stylusSettings: StylusSettings;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onUpdateNote: (
    noteId: string,
    updater: (n: NoteItem) => NoteItem,
    options?: { immediate?: boolean },
  ) => void;
  onUpdateStylusSettings: (patch: Partial<StylusSettings>) => void;
  onDeleteNote: (noteId: string) => void;
  onBack: () => void;
  onOpenStylusSettings: (tab?: 'settings' | 'diagnostics') => void;
  onToast: (msg: string) => void;
}

const DEFAULT_TOOLBAR_SWATCHES = ['#FFFFFF', '#8EA8FF', '#F7E28C', '#F97316'];
const DEFAULT_TYPING_SWATCHES = ['#EF4444', '#FFFFFF', '#8EA8FF'];

const DEFAULT_EDITOR_PREFS: NoteEditorPrefs = {
  drawingTool: 'pen',
  penType: 'fountain',
  shapeKind: 'arrow',
  currentColor: '#FFFFFF',
  strokeWidth: 4,
  strokeOpacity: 1,
  lineStyle: 'solid',
  variableThickness: true,
  straightenLines: false,
  highlighterConfig: {
    shape: 'rounded',
    width: 7,
    opacity: 0.78,
    color: '#F7E28C',
    straighten: false,
  },
  laserConfig: {
    style: 'line',
    colorMode: 'rainbow',
    color: '#FF4D4F',
    borderColor: '#FF4D4F',
    fillColor: '#FFFFFF',
  },
  tapeConfig: {
    mode: 'pattern',
    color: '#F5E6CA',
    pattern: 'stripes-blue',
    width: 30,
    straighten: false,
  },
  eraserConfig: {
    size: 28,
    highlighterOnly: false,
    tapeOnly: false,
  },
  fontIdx: 0,
  sizeIdx: 1,
  spacingIdx: 1,
  alignMode: 'left',
  inkLayerVisible: true,
  canvasLocked: false,
  zoom: 1,
  toolbarSwatches: DEFAULT_TOOLBAR_SWATCHES,
  typingSwatches: DEFAULT_TYPING_SWATCHES,
  typingColor: '#FFFFFF',
  typingHighlightColor: '#F7E28C',
};

function resolveEditorPrefs(n: NoteItem): NoteEditorPrefs {
  const p = n.editorPrefs;
  return {
    ...DEFAULT_EDITOR_PREFS,
    ...p,
    zoom: clampEditorZoom(p?.zoom ?? 1),
    toolbarSwatches:
      Array.isArray(p?.toolbarSwatches) && p.toolbarSwatches.length === 4
        ? p.toolbarSwatches
        : DEFAULT_TOOLBAR_SWATCHES,
    typingSwatches:
      Array.isArray(p?.typingSwatches) && p.typingSwatches.length === 3
        ? p.typingSwatches
        : DEFAULT_TYPING_SWATCHES,
    typingColor: p?.typingColor ?? DEFAULT_EDITOR_PREFS.typingColor,
    typingHighlightColor: p?.typingHighlightColor ?? DEFAULT_EDITOR_PREFS.typingHighlightColor,
    highlighterConfig: {
      ...DEFAULT_EDITOR_PREFS.highlighterConfig,
      ...p?.highlighterConfig,
    },
    laserConfig: {
      ...DEFAULT_EDITOR_PREFS.laserConfig,
      ...p?.laserConfig,
    },
    tapeConfig: {
      ...DEFAULT_EDITOR_PREFS.tapeConfig,
      ...p?.tapeConfig,
    },
    eraserConfig: {
      ...DEFAULT_EDITOR_PREFS.eraserConfig,
      ...p?.eraserConfig,
    },
  };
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
  const initialPrefs = useMemo(() => resolveEditorPrefs(note), [note.id]);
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

  const [drawingTool, setDrawingTool] = useState<DrawingTool>(initialPrefs.drawingTool);
  const [penType, setPenType] = useState<PenType>(initialPrefs.penType);
  const [shapeKind, setShapeKind] = useState<ShapeKind>(initialPrefs.shapeKind);
  const [currentColor, setCurrentColor] = useState(initialPrefs.currentColor);
  const [strokeWidth, setStrokeWidth] = useState(initialPrefs.strokeWidth);
  const [strokeOpacity, setStrokeOpacity] = useState(initialPrefs.strokeOpacity);
  const [lineStyle, setLineStyle] = useState<LineStyle>(initialPrefs.lineStyle);
  const [variableThickness, setVariableThickness] = useState(initialPrefs.variableThickness);
  const [straightenLines, setStraightenLines] = useState(initialPrefs.straightenLines);
  const [highlighterConfig, setHighlighterConfig] = useState<HighlighterConfig>(
    initialPrefs.highlighterConfig,
  );
  const [laserConfig, setLaserConfig] = useState<LaserConfig>(initialPrefs.laserConfig);
  const [tapeConfig, setTapeConfig] = useState<TapeConfig>(initialPrefs.tapeConfig);
  const [eraserConfig, setEraserConfig] = useState<EraserConfig>(initialPrefs.eraserConfig);
  const [canvasLocked, setCanvasLocked] = useState(initialPrefs.canvasLocked);
  const [inkLayerVisible, setInkLayerVisible] = useState(initialPrefs.inkLayerVisible);
  const [headingIdx, setHeadingIdx] = useState(2);
  const [sizeIdx, setSizeIdx] = useState(initialPrefs.sizeIdx);
  const [fontIdx, setFontIdx] = useState(initialPrefs.fontIdx);
  const [spacingIdx, setSpacingIdx] = useState(initialPrefs.spacingIdx);
  const [alignMode, setAlignMode] = useState<'left' | 'center' | 'right'>(initialPrefs.alignMode);
  const [editorZoom, setEditorZoom] = useState<number>(initialPrefs.zoom ?? 1);
  const [toolbarSwatches, setToolbarSwatches] = useState<string[]>(
    initialPrefs.toolbarSwatches ?? DEFAULT_TOOLBAR_SWATCHES,
  );
  const [typingSwatches, setTypingSwatches] = useState<string[]>(
    initialPrefs.typingSwatches ?? DEFAULT_TYPING_SWATCHES,
  );
  const [typingColor, setTypingColor] = useState<string>(initialPrefs.typingColor ?? '#FFFFFF');
  const [typingHighlightColor, setTypingHighlightColor] = useState<string>(
    initialPrefs.typingHighlightColor ?? '#F7E28C',
  );
  const [typingColorTarget, setTypingColorTarget] = useState<'text' | 'highlight'>('text');

  // Re-hydrate editor preferences when switching to a different note, and persist changes reliably
  const hydratedNoteIdRef = useRef<string>(note.id);
  const skipPrefsSyncRef = useRef<boolean>(true);

  useEffect(() => {
    if (hydratedNoteIdRef.current === note.id) return;
    hydratedNoteIdRef.current = note.id;
    skipPrefsSyncRef.current = true;
    const p = resolveEditorPrefs(note);
    setMode(note.defaultEditorMode);
    lastEditModeRef.current = note.defaultEditorMode === 'typing' ? 'typing' : 'stylus';
    setDrawingTool(p.drawingTool);
    setPenType(p.penType);
    setShapeKind(p.shapeKind);
    setCurrentColor(p.currentColor);
    setStrokeWidth(p.strokeWidth);
    setStrokeOpacity(p.strokeOpacity);
    setLineStyle(p.lineStyle);
    setVariableThickness(p.variableThickness);
    setStraightenLines(p.straightenLines);
    setHighlighterConfig(p.highlighterConfig);
    setLaserConfig(p.laserConfig);
    setTapeConfig(p.tapeConfig);
    setEraserConfig(p.eraserConfig);
    setCanvasLocked(p.canvasLocked);
    setInkLayerVisible(p.inkLayerVisible);
    setSizeIdx(p.sizeIdx);
    setFontIdx(p.fontIdx);
    setSpacingIdx(p.spacingIdx);
    setAlignMode(p.alignMode);
    setEditorZoom(p.zoom ?? 1);
    setToolbarSwatches(p.toolbarSwatches ?? DEFAULT_TOOLBAR_SWATCHES);
    setTypingSwatches(p.typingSwatches ?? DEFAULT_TYPING_SWATCHES);
    setTypingColor(p.typingColor ?? '#FFFFFF');
    setTypingHighlightColor(p.typingHighlightColor ?? '#F7E28C');
    setGesture({ scale: p.zoom ?? 1, translateX: 0, translateY: 0 });
  }, [note]);

  useEffect(() => {
    if (skipPrefsSyncRef.current) {
      skipPrefsSyncRef.current = false;
      return;
    }
    const nextPrefs: NoteEditorPrefs = {
      drawingTool,
      penType,
      shapeKind,
      currentColor,
      strokeWidth,
      strokeOpacity,
      lineStyle,
      variableThickness,
      straightenLines,
      highlighterConfig,
      laserConfig,
      tapeConfig,
      eraserConfig,
      fontIdx,
      sizeIdx,
      spacingIdx,
      alignMode,
      inkLayerVisible,
      canvasLocked,
      zoom: editorZoom,
      toolbarSwatches,
      typingSwatches,
      typingColor,
      typingHighlightColor,
    };
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        defaultEditorMode: mode,
        editorPrefs: nextPrefs,
      }),
      { immediate: true },
    );
  }, [
    note.id,
    mode,
    drawingTool,
    penType,
    shapeKind,
    currentColor,
    strokeWidth,
    strokeOpacity,
    lineStyle,
    variableThickness,
    straightenLines,
    highlighterConfig,
    laserConfig,
    tapeConfig,
    eraserConfig,
    fontIdx,
    sizeIdx,
    spacingIdx,
    alignMode,
    inkLayerVisible,
    canvasLocked,
    editorZoom,
    toolbarSwatches,
    typingSwatches,
    typingColor,
    typingHighlightColor,
    onUpdateNote,
  ]);

  // Popovers & Modals
  const [openMenu, setOpenMenu] = useState<
    | null
    | 'more'
    | 'attach'
    | 'colour'
    | 'pen'
    | 'highlighter'
    | 'laser'
    | 'tape'
    | 'eraser'
    | 'shapes'
    | 'math'
    | 'link'
    | 'search'
    | 'camera'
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

  // Voice recording & live stroke sync state
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [activeRecordingInfo, setActiveRecordingInfo] = useState<{ id: string; elapsedMs: number } | null>(null);
  const [playingAudio, setPlayingAudio] = useState<{
    id: string;
    pageId: string;
    currentTimeMs: number;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recIdRef = useRef<string | null>(null);
  const recMimeTypeRef = useRef<string>('');
  const recAccumulatedMsRef = useRef<number>(0);
  const recSegmentStartPerfRef = useRef<number>(0);
  const recDiscardRef = useRef<boolean>(false);

  // Camera
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // File picker
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFileKindRef = useRef<AttachmentKind | 'pdf-import'>('image');

  // Attachment object URLs loaded from IndexedDB
  const [attachmentUrls, setAttachmentUrls] = useState<Map<string, string>>(new Map());

  // Zoom & gesture transform
  const [gesture, setGesture] = useState<GestureState>({
    scale: initialPrefs.zoom ?? 1,
    translateX: 0,
    translateY: 0,
  });
  const gestureMgrRef = useRef(new TouchGestureManager());
  const zoomContentRef = useRef<HTMLDivElement | null>(null);
  const [zoomContentSize, setZoomContentSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const savedRangeRef = useRef<Range | null>(null);
  const pendingExecRef = useRef<{ cmd: string; value?: string } | null>(null);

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

  // Escape dismisses any active popup/drawer first
  useEffect(() => {
    if (!openMenu && !pageSorterOpen && !noteStyleOpen && !pageSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenu === 'camera') closeCameraModal();
        else setOpenMenu(null);
        setPageSorterOpen(false);
        setNoteStyleOpen(false);
        setPageSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openMenu, pageSorterOpen, noteStyleOpen, pageSettingsOpen]);

  const totalAttachmentCount = useMemo(
    () =>
      note.pages.reduce(
        (sum, p) => sum + p.attachments.length + (p.pdfPageImageId ? 1 : 0),
        0,
      ),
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
      onUpdateNote(
        note.id,
        (prev) => (prev.activePageIndex === idx ? prev : { ...prev, activePageIndex: idx }),
        { immediate: true },
      );
    },
    [note.id, onUpdateNote],
  );

  const flushAllTypingHtml = useCallback(() => {
    pageHandlesRef.current.forEach((h) => h.flushTypingHtml());
  }, []);

  const captureTypingSelection = useCallback(() => {
    const el = getActiveTypingEl();
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, [getActiveTypingEl]);

  const restoreTypingSelection = useCallback(() => {
    const el = getActiveTypingEl();
    if (!el) return;
    el.focus();
    const range = savedRangeRef.current;
    const sel = window.getSelection();
    if (range && sel && el.contains(range.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }, [getActiveTypingEl]);

  const applyEditorZoom = useCallback((nextScale: number) => {
    const clamped = clampEditorZoom(nextScale);
    setEditorZoom(clamped);
    setGesture({ scale: clamped, translateX: 0, translateY: 0 });
  }, []);

  const handleBackClick = useCallback(() => {
    flushAllTypingHtml();
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors on exit
      }
    }
    onBack();
  }, [flushAllTypingHtml, onBack]);

  const handleSwitchMode = useCallback(
    (next: EditorMode) => {
      flushAllTypingHtml();
      setMode(next);
    },
    [flushAllTypingHtml],
  );

  const handleDrawingStateChange = useCallback((drawing: boolean) => {
    isDrawingRef.current = drawing;
  }, []);

  // Measure unscaled page layout width/height so CSS zoom expands scrollable bounds without clipping
  useEffect(() => {
    const el = zoomContentRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        setZoomContentSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h },
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [note.pages.length, note.scrollDirection, note.pageOrientation, note.pageSize]);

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

  // Keyboard shortcuts targeting active page + Ctrl/Cmd zoom
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.isContentEditable || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (e.metaKey || e.ctrlKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          applyEditorZoom(stepEditorZoom(editorZoom, 'in'));
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          applyEditorZoom(stepEditorZoom(editorZoom, 'out'));
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          applyEditorZoom(1);
          return;
        }
      }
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
  }, [applyEditorZoom, editorZoom, handleCanvasRedo, handleCanvasUndo, mode]);

  // Typing layer edits delegated to the active page's editable sheet
  const saveTypingHtml = useCallback(() => {
    pageHandlesRef.current.get(activePageIdRef.current)?.flushTypingHtml();
    const el = getActiveTypingEl();
    if (!el) return;
    const html = el.innerHTML;
    const idx = activePageIdxRef.current;
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        excerpt: idx === 0 ? stripHtmlToExcerpt(html) : prev.excerpt,
        pages: prev.pages.map((p, i) => (i === idx ? { ...p, html } : p)),
      }),
      { immediate: true },
    );
  }, [getActiveTypingEl, note.id, onUpdateNote]);

  const runExecFormatImmediate = useCallback(
    (cmd: string, value?: string) => {
      restoreTypingSelection();
      try {
        document.execCommand('styleWithCSS', false, 'true');
      } catch {
        // Ignore in browsers where styleWithCSS is unsupported
      }
      document.execCommand(cmd, false, value);
      captureTypingSelection();
      saveTypingHtml();
    },
    [captureTypingSelection, restoreTypingSelection, saveTypingHtml],
  );

  // Flush queued formatting command once mode finishes transitioning to 'typing'
  useEffect(() => {
    if (mode !== 'typing' || !pendingExecRef.current) return;
    const pending = pendingExecRef.current;
    pendingExecRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      runExecFormatImmediate(pending.cmd, pending.value);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [mode, runExecFormatImmediate]);

  const execFormat = useCallback(
    (cmd: string, value?: string) => {
      if (mode !== 'typing') {
        pendingExecRef.current = { cmd, value };
        setMode('typing');
        return;
      }
      runExecFormatImmediate(cmd, value);
    },
    [mode, runExecFormatImmediate],
  );

  const cycleHeading = () => {
    const nextIdx = (headingIdx + 1) % HEADINGS.length;
    setHeadingIdx(nextIdx);
    execFormat('formatBlock', HEADINGS[nextIdx].tag);
    onToast(HEADINGS[nextIdx].label);
  };

  const cycleFontSize = () => {
    const nextIdx = (sizeIdx + 1) % FONT_SIZES.length;
    setSizeIdx(nextIdx);
    flushAllTypingHtml();
  };

  const cycleFontFamily = () => {
    const nextIdx = (fontIdx + 1) % FONT_FAMILIES.length;
    setFontIdx(nextIdx);
    flushAllTypingHtml();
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
    const apply = () => {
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
    if (mode !== 'typing') {
      window.setTimeout(apply, 40);
    } else {
      apply();
    }
  };

  const insertTable = () => {
    execFormat(
      'insertHTML',
      `<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Item A</td><td>Detail</td><td>Status</td></tr><tr><td>Item B</td><td>Detail</td><td>Status</td></tr></tbody></table><p><br/></p>`,
    );
  };

  // Voice recording using MediaRecorder + IndexedDB + stroke timestamp sync
  const stopRecordingTimer = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    recDiscardRef.current = false;
    stopRecordingTimer();
    if (!isRecordingPaused && recSegmentStartPerfRef.current > 0) {
      recAccumulatedMsRef.current += Math.max(0, performance.now() - recSegmentStartPerfRef.current);
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Fallback cleanup if already stopped
      }
    }
    setIsRecording(false);
    setIsRecordingPaused(false);
    setActiveRecordingInfo(null);
  }, [isRecordingPaused, stopRecordingTimer]);

  const discardRecording = useCallback(() => {
    recDiscardRef.current = true;
    stopRecordingTimer();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    recStreamRef.current?.getTracks().forEach((t) => t.stop());
    recStreamRef.current = null;
    recChunksRef.current = [];
    recIdRef.current = null;
    setIsRecording(false);
    setIsRecordingPaused(false);
    setActiveRecordingInfo(null);
    onToast('Discarded recording');
  }, [onToast, stopRecordingTimer]);

  const pauseOrResumeRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!mr) return;
    if (!isRecordingPaused && mr.state === 'recording') {
      recAccumulatedMsRef.current += Math.max(0, performance.now() - recSegmentStartPerfRef.current);
      mr.pause();
      setIsRecordingPaused(true);
      if (recIdRef.current) {
        setActiveRecordingInfo({
          id: recIdRef.current,
          elapsedMs: Math.round(recAccumulatedMsRef.current),
        });
      }
    } else if (isRecordingPaused && mr.state === 'paused') {
      recSegmentStartPerfRef.current = performance.now();
      mr.resume();
      setIsRecordingPaused(false);
    }
  }, [isRecordingPaused]);

  const toggleRecording = async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('Voice recording is not supported on this device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      const preferredMime = selectSupportedAudioMimeType((type) =>
        typeof MediaRecorder.isTypeSupported === 'function'
          ? MediaRecorder.isTypeSupported(type)
          : false,
      );
      const mr = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      const recordingId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      recIdRef.current = recordingId;
      recMimeTypeRef.current = preferredMime || mr.mimeType || '';
      recChunksRef.current = [];
      recDiscardRef.current = false;
      recAccumulatedMsRef.current = 0;
      recSegmentStartPerfRef.current = performance.now();

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };

      const targetPageId = activePageIdRef.current;

      mr.onstop = async () => {
        stopRecordingTimer();
        stream.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        mediaRecorderRef.current = null;
        recIdRef.current = null;

        if (recDiscardRef.current) {
          recDiscardRef.current = false;
          recChunksRef.current = [];
          return;
        }

        const resolvedMime = resolveAudioBlobMimeType(
          mr.mimeType,
          recMimeTypeRef.current,
          recChunksRef.current[0]?.type,
        );
        const blob = new Blob(recChunksRef.current, { type: resolvedMime });
        recChunksRef.current = [];

        if (blob.size === 0) {
          onToast('Recording was empty — please check microphone access.');
          return;
        }

        const durationMs = Math.max(250, Math.round(recAccumulatedMsRef.current));
        const ref: AttachmentRef = {
          id: recordingId,
          kind: 'recording',
          name: `Voice memo ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          mimeType: resolvedMime,
          size: blob.size,
          durationMs,
          createdAt: Date.now(),
        };

        try {
          await saveAttachmentToDB({
            id: recordingId,
            noteId: note.id,
            pageId: targetPageId,
            kind: 'recording',
            name: ref.name,
            mimeType: ref.mimeType,
            size: ref.size,
            blob,
            createdAt: ref.createdAt,
          });
          const objUrl = URL.createObjectURL(blob);
          setAttachmentUrls((prev) => {
            const next = new Map(prev);
            next.set(recordingId, objUrl);
            return next;
          });
          onUpdateNote(
            note.id,
            (prev) => ({
              ...prev,
              pages: prev.pages.map((p) =>
                p.id === targetPageId ? { ...p, attachments: [...p.attachments, ref] } : p,
              ),
            }),
            { immediate: true },
          );
          onToast(`Saved voice note (${formatDurationMs(durationMs)})`);
        } catch {
          onToast('Failed to save recording to local storage.');
        }
      };

      mr.start(250);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setIsRecordingPaused(false);
      setActiveRecordingInfo({ id: recordingId, elapsedMs: 0 });
      recTimerRef.current = window.setInterval(() => {
        setActiveRecordingInfo((prev) => {
          if (!prev || mediaRecorderRef.current?.state === 'paused') return prev;
          const elapsedMs = Math.round(
            recAccumulatedMsRef.current + Math.max(0, performance.now() - recSegmentStartPerfRef.current),
          );
          return { id: prev.id, elapsedMs };
        });
      }, 150);
    } catch {
      onToast('Microphone permission denied or unavailable.');
    }
  };

  useEffect(() => {
    return () => {
      stopRecordingTimer();
      recDiscardRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopRecordingTimer]);

  // File attachment / PDF page import storage in IndexedDB
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const pending = pendingFileKindRef.current;

    if (pending === 'pdf-import') {
      try {
        onToast(`Importing "${file.name}"...`);
        const startPageNum = note.pages.length + 1;
        const res = await importPdfFileAsPages(file, note.id, {
          startPageNumber: startPageNum,
          onProgress: (cur, total) => {
            if (total > 3 && (cur === 1 || cur % 5 === 0 || cur === total)) {
              onToast(`Importing PDF (${cur}/${total})...`);
            }
          },
        });
        const targetIndex = note.pages.length;
        onUpdateNote(
          note.id,
          (prev) => ({
            ...prev,
            pageSize: (prev.pageSize ?? 'auto') === 'auto' ? res.pageSize : prev.pageSize,
            pageOrientation:
              (prev.pageSize ?? 'auto') === 'auto' ? res.pageOrientation : prev.pageOrientation,
            pages: [...prev.pages, ...res.pages],
            activePageIndex: prev.pages.length,
          }),
          { immediate: true },
        );
        onToast(`Imported ${res.pages.length} PDF ${res.pages.length === 1 ? 'page' : 'pages'}`);
        window.setTimeout(() => scrollToPageIndex(targetIndex), 90);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to import PDF pages');
      }
      return;
    }

    const targetPageId = activePageIdRef.current;
    const targetPageIdx = activePageIdxRef.current;
    const id = `att-${Date.now()}`;
    const kind = pending;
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
        pageId: targetPageId,
        kind,
        name: file.name,
        mimeType: ref.mimeType,
        size: file.size,
        blob: file,
        createdAt: ref.createdAt,
      });
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === targetPageIdx ? { ...p, attachments: [...p.attachments, ref] } : p,
          ),
        }),
        { immediate: true },
      );
      onToast(`Attached "${file.name}"`);
    } catch {
      onToast('Failed to store attachment in IndexedDB');
    }
  };

  const removeAttachment = useCallback(
    async (pageIdx: number, attId: string) => {
      await deleteAttachmentFromDB(attId);
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === pageIdx ? { ...p, attachments: p.attachments.filter((a) => a.id !== attId) } : p,
          ),
        }),
        { immediate: true },
      );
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
    const targetPageId = activePageIdRef.current;
    const targetPageIdx = activePageIdxRef.current;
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
        pageId: targetPageId,
        kind: 'image',
        name: ref.name,
        mimeType: ref.mimeType,
        size: ref.size,
        blob,
        createdAt: ref.createdAt,
      });
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === targetPageIdx ? { ...p, attachments: [...p.attachments, ref] } : p,
          ),
        }),
        { immediate: true },
      );
      closeCameraModal();
      onToast('Captured image saved to note');
    }, 'image/png');
  };

  const addStickyNote = () => {
    const targetPageIdx = activePageIdxRef.current;
    const st: StickyNoteItem = {
      id: `sticky-${Date.now()}`,
      text: 'Quick note...',
      color: '#F7E28C',
      x: 40 + (activePage.stickyNotes.length % 4) * 28,
      y: 80 + (activePage.stickyNotes.length % 4) * 28,
    };
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === targetPageIdx ? { ...p, stickyNotes: [...p.stickyNotes, st] } : p,
        ),
      }),
      { immediate: true },
    );
  };

  const addTextBox = () => {
    const targetPageIdx = activePageIdxRef.current;
    const tb: TextBoxItem = {
      id: `tb-${Date.now()}`,
      text: 'Editable text box',
      x: 60 + (activePage.textBoxes.length % 4) * 24,
      y: 120 + (activePage.textBoxes.length % 4) * 24,
      width: 240,
    };
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === targetPageIdx ? { ...p, textBoxes: [...p.textBoxes, tb] } : p,
        ),
      }),
      { immediate: true },
    );
  };

  const handleAttachSelect = (
    kind:
      | 'pdf-import'
      | 'pdf'
      | 'voice'
      | 'image'
      | 'camera'
      | 'scan'
      | 'audio'
      | 'drawing'
      | 'textbox'
      | 'sticky'
      | 'table',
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
          kind === 'pdf' || kind === 'pdf-import'
            ? 'application/pdf,.pdf'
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
    flushAllTypingHtml();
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
    flushAllTypingHtml();
    lastEditModeRef.current = mode;
    setOpenMenu(null);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setMode('reading');
  }, [flushAllTypingHtml, mode]);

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
    flushAllTypingHtml();
    const newId = `${note.id}-p${Date.now()}`;
    const nextNum = note.pages.length + 1;
    onUpdateNote(
      note.id,
      (prev) => {
        const num = prev.pages.length + 1;
        const newPage: NotePage = {
          id: newId,
          label: `Page ${num}`,
          bookmarked: false,
          html: '',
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
      },
      { immediate: true },
    );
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
  }, [flushAllTypingHtml, note.id, note.pages.length, note.scrollDirection, onToast, onUpdateNote]);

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
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore when pointer is not active
      }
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
    flushAllTypingHtml();
    onUpdateNote(
      note.id,
      (prev) => {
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
      },
      { immediate: true },
    );
  };

  const deletePage = (idx: number) => {
    if (note.pages.length <= 1) return;
    flushAllTypingHtml();
    onUpdateNote(
      note.id,
      (prev) => {
        const pages = prev.pages.filter((_, i) => i !== idx);
        return { ...prev, pages, activePageIndex: Math.min(prev.activePageIndex, pages.length - 1) };
      },
      { immediate: true },
    );
  };

  const reorderPage = (from: number, to: number) => {
    if (to < 0 || to >= note.pages.length) return;
    flushAllTypingHtml();
    onUpdateNote(
      note.id,
      (prev) => {
        const pages = [...prev.pages];
        const [moved] = pages.splice(from, 1);
        pages.splice(to, 0, moved);
        return { ...prev, pages, activePageIndex: to };
      },
      { immediate: true },
    );
  };

  const getActiveRecordingElapsedMs = useCallback(() => {
    if (!isRecording) return 0;
    if (isRecordingPaused) return Math.round(recAccumulatedMsRef.current);
    return Math.round(
      recAccumulatedMsRef.current + Math.max(0, performance.now() - recSegmentStartPerfRef.current),
    );
  }, [isRecording, isRecordingPaused]);

  const activeRecordingProp = useMemo(
    () =>
      activeRecordingInfo
        ? { id: activeRecordingInfo.id, getElapsedMs: getActiveRecordingElapsedMs }
        : null,
    [activeRecordingInfo?.id, getActiveRecordingElapsedMs],
  );

  const mathResult = useMemo(() => safeEvalArithmetic(mathInput), [mathInput]);
  const recLabel = formatDurationMs(activeRecordingInfo?.elapsedMs ?? 0);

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
          onClick={handleBackClick}
          className="pointer-events-auto h-12 w-12 rounded-full bg-dark-surface-container/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/12 shadow-lg flex items-center justify-center shrink-0 text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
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
                  <Keyboard className="w-4 h-4" aria-hidden="true" />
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

            {/* Customizable Toolbar Swatches (updates active Pen, Highlighter, Laser, or Tape color) */}
            <div className="flex items-center gap-gutter-sm shrink-0" role="group" aria-label="Ink color">
              {toolbarSwatches.map((swColor, idx) => {
                const activeHex =
                  drawingTool === 'highlighter'
                    ? highlighterConfig.color
                    : drawingTool === 'laser'
                      ? laserConfig.colorMode === 'single'
                        ? laserConfig.style === 'bordered'
                          ? laserConfig.borderColor
                          : laserConfig.color
                        : currentColor
                      : drawingTool === 'tape'
                        ? tapeConfig.color
                        : currentColor;
                const normalizedSw = swColor.toUpperCase();
                return (
                  <button
                    key={`${normalizedSw}-${idx}`}
                    type="button"
                    aria-label={`Toolbar color ${normalizedSw}`}
                    title={`Color ${normalizedSw} (change slots via colour wheel)`}
                    onClick={() => {
                      if (drawingTool === 'highlighter') {
                        setHighlighterConfig((prev) => ({ ...prev, color: normalizedSw }));
                      } else if (drawingTool === 'laser') {
                        setLaserConfig((prev) => ({
                          ...prev,
                          colorMode: 'single',
                          ...(prev.style === 'bordered'
                            ? { borderColor: normalizedSw }
                            : { color: normalizedSw }),
                        }));
                      } else if (drawingTool === 'tape') {
                        setTapeConfig((prev) => ({
                          ...prev,
                          mode: 'color',
                          pattern: 'solid',
                          color: normalizedSw,
                        }));
                      } else {
                        setCurrentColor(normalizedSw);
                      }
                    }}
                    className={`w-5 h-5 rounded-full border border-white/25 transition-transform ${
                      activeHex.toUpperCase() === normalizedSw
                        ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container scale-105'
                        : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: normalizedSw }}
                  />
                );
              })}
              <button
                type="button"
                aria-label="Custom color wheel"
                title="Change ink or toolbar swatch colours"
                onClick={() => setOpenMenu((m) => (m === 'colour' ? null : 'colour'))}
                className="w-5 h-5 rounded-full rainbow-swatch border border-white/30 hover:scale-110 transition-transform"
              />
            </div>

            <span className="h-5 w-px bg-dark-outline-variant shrink-0" aria-hidden="true" />

            {/* Primary Stylus Modes: Pen / Highlighter / Laser / Tape / Eraser */}
            <div className="flex items-center gap-gutter-xs shrink-0" role="group" aria-label="Drawing tool">
              <button
                type="button"
                aria-label="Pen and pencil options"
                title="Pen / Pencil"
                onClick={() => {
                  const already = drawingTool === 'pen';
                  setDrawingTool('pen');
                  setOpenMenu((m) => (already ? (m === 'pen' ? null : 'pen') : 'pen'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'pen' || drawingTool === 'fineliner'
                    ? 'bg-dark-surface-container-highest text-ink-blue ring-1 ring-dark-primary/20'
                    : 'text-dark-on-surface'
                }`}
              >
                <PenStyleIcon penType={penType} className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Highlighter options"
                title="Highlighter"
                onClick={() => {
                  const already = drawingTool === 'highlighter';
                  setDrawingTool('highlighter');
                  setOpenMenu((m) =>
                    already ? (m === 'highlighter' ? null : 'highlighter') : 'highlighter',
                  );
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'highlighter'
                    ? 'bg-dark-surface-container-highest text-ink-yellow ring-1 ring-dark-primary/20'
                    : 'text-ink-yellow/85'
                }`}
              >
                <HighlighterToolIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Laser pointer options"
                title="Laser pointer"
                onClick={() => {
                  const already = drawingTool === 'laser';
                  setDrawingTool('laser');
                  setOpenMenu((m) => (already ? (m === 'laser' ? null : 'laser') : 'laser'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'laser'
                    ? 'bg-dark-surface-container-highest text-ink-red ring-1 ring-dark-primary/20'
                    : 'text-dark-on-surface'
                }`}
              >
                <LaserPointerIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Masking tape options"
                title="Masking tape"
                onClick={() => {
                  const already = drawingTool === 'tape';
                  setDrawingTool('tape');
                  setOpenMenu((m) => (already ? (m === 'tape' ? null : 'tape') : 'tape'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'tape'
                    ? 'bg-dark-surface-container-highest text-ink-blue ring-1 ring-dark-primary/20'
                    : 'text-dark-on-surface'
                }`}
              >
                <MaskingTapeIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Eraser options"
                title="Eraser"
                onClick={() => {
                  const already = drawingTool === 'eraser';
                  setDrawingTool('eraser');
                  setOpenMenu((m) => (already ? (m === 'eraser' ? null : 'eraser') : 'eraser'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'eraser'
                    ? 'bg-dark-surface-container-highest text-ink-red ring-1 ring-dark-primary/20'
                    : 'text-dark-on-surface'
                }`}
              >
                <EraserToolIcon className="w-4 h-4" />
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
                title="Lasso selection"
                onClick={() => setDrawingTool('lasso')}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  drawingTool === 'lasso' ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <LassoSelectIcon className="w-4 h-4" />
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
                title={inkLayerVisible ? 'Hide ink layer' : 'Show ink layer'}
                onClick={() => {
                  setInkLayerVisible((v) => !v);
                  onToast(inkLayerVisible ? 'Ink layer hidden' : 'Ink layer visible');
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  inkLayerVisible ? 'text-dark-on-surface' : 'text-dark-on-surface-variant opacity-55'
                }`}
              >
                {inkLayerVisible ? (
                  <Layers className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                )}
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
                onClick={() => handleSwitchMode('stylus')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary bg-dark-surface-container-highest hover:bg-dark-surface-variant"
              >
                <PenTool className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Undo text"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('undo')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo text"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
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
                title="Underline"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('underline')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Underline className="w-4 h-4" aria-hidden="true" />
              </button>
              {typingSwatches.map((swHex, idx) => (
                <button
                  key={`${swHex}-${idx}`}
                  type="button"
                  aria-label={`Text color ${swHex}`}
                  title={`Text color ${swHex}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    captureTypingSelection();
                  }}
                  onClick={() => {
                    setTypingColor(swHex);
                    execFormat('foreColor', swHex);
                  }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest ${
                    typingColor.toUpperCase() === swHex.toUpperCase()
                      ? 'bg-dark-surface-container-highest ring-1 ring-white/20'
                      : ''
                  }`}
                >
                  <TextColorBarIcon color={swHex} />
                </button>
              ))}
              <button
                type="button"
                aria-label="Highlight text"
                title={`Highlight text (${typingHighlightColor})`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('hiliteColor', typingHighlightColor)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-light-on-surface border border-white/20 transition-transform hover:scale-105"
                style={{ backgroundColor: typingHighlightColor }}
              >
                <HighlighterToolIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Text and highlight colour picker"
                title="Custom text & highlight colour"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => {
                  captureTypingSelection();
                  setOpenMenu((m) => (m === 'colour' ? null : 'colour'));
                }}
                className="w-5 h-5 mx-0.5 rounded-full rainbow-swatch border border-white/30 hover:scale-110 transition-transform"
              />
              <button
                type="button"
                aria-label="Bold"
                title="Bold"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('bold')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Bold className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Italic"
                title="Italic"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertChecklistItem}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <CheckSquare className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Bulleted list"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('insertUnorderedList')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Numbered list"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('insertOrderedList')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <ListOrdered className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Align text"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const next = (spacingIdx + 1) % LINE_SPACINGS.length;
                  setSpacingIdx(next);
                  flushAllTypingHtml();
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
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={cycleHeading}
                className="px-gutter-md py-gutter-xs rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-primary flex items-center gap-gutter-xs hover:bg-dark-surface-container-highest whitespace-nowrap"
              >
                <span className="font-label text-label-md">{HEADINGS[headingIdx].label}</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="px-gutter-md py-gutter-xs rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-primary flex items-center gap-gutter-sm whitespace-nowrap">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={cycleFontFamily}
                  className="font-label text-label-md hover:text-dark-secondary"
                >
                  Font
                </button>
                <span className="h-3.5 w-px bg-dark-outline-variant" aria-hidden="true" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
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
                title="Superscript"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('superscript')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Superscript className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Insert table"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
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
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => {
                  captureTypingSelection();
                  setOpenMenu((m) => (m === 'link' ? null : 'link'));
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Voice recording"
                onClick={() => void toggleRecording()}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  isRecording ? 'text-ink-red bg-ink-red/15' : 'text-dark-on-surface'
                }`}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Toggle ink layer"
                title={inkLayerVisible ? 'Hide ink layer' : 'Show ink layer'}
                onClick={() => setInkLayerVisible((v) => !v)}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-dark-surface-container-highest ${
                  inkLayerVisible ? 'text-dark-on-surface' : 'text-dark-on-surface-variant opacity-55'
                }`}
              >
                {inkLayerVisible ? (
                  <Layers className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                )}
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

      {/* Floating Audio Recorder Island (syncs ink strokes with recording timeline) */}
      {isRecording && (
        <div
          role="region"
          aria-label="Voice recording controls"
          className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 pl-3 pr-2 py-1.5 rounded-full bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-ink-red/35 ring-1 ring-black/25 shadow-[0_18px_45px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full bg-ink-red shrink-0 ${
              isRecordingPaused ? 'opacity-60' : 'animate-pulse'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-mono-sm tabular-nums text-dark-primary">
            {recLabel}
          </span>
          <span className="hidden sm:inline font-label text-[11px] text-ink-blue px-2 py-0.5 rounded-full bg-ink-blue/12">
            {isRecordingPaused ? 'Paused' : 'Syncing ink'}
          </span>
          <span className="h-4 w-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            aria-label={isRecordingPaused ? 'Resume recording' : 'Pause recording'}
            onClick={pauseOrResumeRecording}
            className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-dark-primary flex items-center justify-center transition-colors"
          >
            {isRecordingPaused ? (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label="Stop and save recording"
            onClick={stopRecording}
            className="px-2.5 h-7 rounded-full bg-ink-red text-dark-primary font-label text-[11px] flex items-center gap-1 hover:brightness-110 transition-all"
          >
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Save</span>
          </button>
          <button
            type="button"
            aria-label="Discard recording"
            onClick={discardRecording}
            className="w-7 h-7 rounded-full hover:bg-ink-red/15 text-dark-on-surface-variant hover:text-ink-red flex items-center justify-center transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* In-note Search Bar */}
      {openMenu === 'search' && (
        <div
          role="dialog"
          aria-label="Search note"
          className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-4 py-2 rounded-full bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 w-[min(92vw,28rem)] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
        >
          <input
            type="search"
            autoFocus
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text on current page..."
            className="flex-1 bg-transparent border-0 text-body-md text-dark-primary placeholder:text-dark-on-surface-variant focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const win = window as unknown as { find?: (str: string) => boolean };
              if (findQuery && win.find) win.find(findQuery);
            }}
            className="px-3 py-1 rounded-full bg-ink-blue/15 text-ink-blue font-label text-label-md hover:bg-ink-blue/25 transition-colors"
          >
            Find
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu(null)}
            aria-label="Close search"
            className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Full-Bleed Continuous Multi-Page Swipe/Scroll Workspace (scrolls under floating toolbar) */}
      <div
        ref={scrollViewportRef}
        data-editor-scroll="true"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') {
            gestureMgrRef.current.onPointerDown(e.pointerId, e.clientX, e.clientY);
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' && gestureMgrRef.current.getTouchCount() >= 2) {
            const next = gestureMgrRef.current.onPointerMove(
              e.pointerId,
              e.clientX,
              e.clientY,
              gesture,
            );
            if (next) {
              setGesture(next);
              setEditorZoom(next.scale);
            }
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'touch') {
            gestureMgrRef.current.onPointerUp(e.pointerId);
          }
        }}
        onPointerCancel={(e) => {
          if (e.pointerType === 'touch') {
            gestureMgrRef.current.onPointerUp(e.pointerId);
          }
        }}
        onTouchStart={handleWorkspaceTouchStart}
        onTouchMove={handleWorkspaceTouchMove}
        onTouchEnd={finishPullGesture}
        onTouchCancel={() => setPullClamped(0)}
        onWheel={(e) => {
          if ((e.ctrlKey || e.metaKey) && Math.abs(e.deltaY) > 0) {
            e.preventDefault();
            applyEditorZoom(editorZoom + (e.deltaY < 0 ? EDITOR_ZOOM_STEP : -EDITOR_ZOOM_STEP));
            return;
          }
          handleWorkspaceWheel(e);
        }}
        className={`w-full h-full flex-1 min-h-0 z-10 px-gutter-md sm:px-gutter-lg pt-20 sm:pt-[88px] pb-24 overscroll-contain ${
          isHorizontalPages
            ? 'overflow-x-auto overflow-y-auto snap-x snap-mandatory flex items-start gap-gutter-lg'
            : Math.abs(editorZoom - 1) > 0.01
              ? 'overflow-auto flex flex-col items-start gap-5'
              : 'overflow-y-auto overflow-x-hidden flex flex-col items-center gap-5'
        }`}
      >
        <div
          className={isHorizontalPages ? 'shrink-0' : 'w-full flex justify-center'}
          style={
            Math.abs(editorZoom - 1) > 0.01 && zoomContentSize.width > 0
              ? {
                  width: `${Math.round(zoomContentSize.width * editorZoom)}px`,
                  height: `${Math.round(zoomContentSize.height * editorZoom)}px`,
                  minWidth: `${Math.round(zoomContentSize.width * editorZoom)}px`,
                  marginLeft: 'auto',
                  marginRight: 'auto',
                }
              : undefined
          }
        >
          <div
            ref={zoomContentRef}
            className={
              isHorizontalPages
                ? 'flex flex-nowrap gap-5 items-stretch max-w-none'
                : note.scrollDirection === 'two-page'
                  ? 'w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch'
                  : (note.pageOrientation ?? 'vertical') === 'horizontal'
                    ? 'w-full max-w-6xl flex flex-col gap-5'
                    : 'w-full max-w-4xl flex flex-col gap-5'
            }
            style={
              Math.abs(editorZoom - 1) > 0.01
                ? {
                    width: zoomContentSize.width > 0 ? `${zoomContentSize.width}px` : undefined,
                    transform: `scale(${editorZoom})`,
                    transformOrigin: 'top left',
                  }
                : undefined
            }
          >
            {note.pages.map((page, idx) => (
              <div
                key={page.id}
                className={
                  isHorizontalPages
                    ? (note.pageOrientation ?? 'vertical') === 'horizontal'
                      ? 'w-[min(94vw,1080px)] shrink-0 snap-center flex'
                      : 'w-[min(92vw,860px)] shrink-0 snap-center flex'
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
                  lineStyle={lineStyle}
                  variableThickness={variableThickness}
                  straightenLines={straightenLines}
                  highlighterConfig={highlighterConfig}
                  laserConfig={laserConfig}
                  tapeConfig={tapeConfig}
                  eraserConfig={eraserConfig}
                  canvasLocked={canvasLocked}
                  inkLayerVisible={inkLayerVisible}
                  fontFamily={FONT_FAMILIES[fontIdx]}
                  fontSize={FONT_SIZES[sizeIdx]}
                  lineHeight={LINE_SPACINGS[spacingIdx]}
                  stylusSettings={stylusSettings}
                  saveStatus={saveStatus}
                  attachmentUrls={attachmentUrls}
                  activeRecording={activeRecordingProp}
                  playingAudio={playingAudio && playingAudio.pageId === page.id ? playingAudio : null}
                  onAudioPlaybackUpdate={(recId, currentTimeMs) =>
                    setPlayingAudio(recId ? { id: recId, pageId: page.id, currentTimeMs } : null)
                  }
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
      </div>

      {/* Bottom-Right Floating Zoom Pill */}
      <div
        role="group"
        aria-label="Page zoom controls"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30 flex items-center gap-0.5 p-1 rounded-full bg-dark-surface-container/90 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]"
      >
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out (Ctrl -)"
          disabled={editorZoom <= MIN_EDITOR_ZOOM + 0.001}
          onClick={() => applyEditorZoom(stepEditorZoom(editorZoom, 'out'))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/[0.08] active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none"
        >
          <ZoomOut className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Reset zoom to 100%"
          title="Tap to reset zoom to 100%"
          onClick={() => applyEditorZoom(1)}
          className={`px-2.5 h-8 rounded-full font-mono text-mono-sm tabular-nums transition-colors ${
            Math.abs(editorZoom - 1) > 0.01
              ? 'bg-ink-blue/20 text-ink-blue hover:bg-ink-blue/30'
              : 'text-dark-primary hover:bg-white/[0.08]'
          }`}
        >
          {Math.round(editorZoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in (Ctrl +)"
          disabled={editorZoom >= MAX_EDITOR_ZOOM - 0.001}
          onClick={() => applyEditorZoom(stepEditorZoom(editorZoom, 'in'))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/[0.08] active:scale-95 transition-all disabled:opacity-35 disabled:pointer-events-none"
        >
          <ZoomIn className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* ==================== Popovers & Modals ==================== */}
      {((openMenu !== null && openMenu !== 'camera') || pageSorterOpen) && (
        <DismissBackdrop
          className="fixed inset-0 z-[35]"
          onDismiss={() => {
            setOpenMenu(null);
            setPageSorterOpen(false);
          }}
        />
      )}

      {openMenu === 'shapes' && (
        <div
          role="dialog"
          aria-label="Shapes picker"
          className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 rounded-full bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-1.5 flex items-center gap-1 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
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
              className={`px-3.5 py-1.5 rounded-full capitalize font-label text-label-md transition-colors ${
                shapeKind === sk
                  ? 'bg-dark-surface-container-highest text-dark-primary ring-1 ring-white/15'
                  : 'text-dark-on-surface-variant hover:text-dark-primary hover:bg-white/[0.06]'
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
          className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,340px)] rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-ink-blue/15 text-ink-blue flex items-center justify-center">
                <Sigma className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-title text-title-md text-dark-primary">Maths solver</span>
            </div>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="Close"
              className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={mathInput}
            onChange={(e) => setMathInput(e.target.value)}
            placeholder="e.g. (24 * 15) + 3^2"
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-dark-outline-variant/60 font-mono text-mono-sm text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          {mathResult !== null && (
            <div className="px-3 py-1.5 rounded-xl bg-ink-blue/12 font-mono text-mono-sm text-ink-blue">
              = {mathResult}
            </div>
          )}
          <button
            type="button"
            disabled={!mathInput.trim()}
            onClick={() => {
              const txt = mathResult !== null ? `${mathInput} = ${mathResult}` : mathInput;
              execFormat('insertText', txt);
              setOpenMenu(null);
            }}
            className="w-full py-2 rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md hover:brightness-110 transition-all disabled:opacity-40"
          >
            Insert into note
          </button>
        </div>
      )}

      {openMenu === 'link' && (
        <div
          role="dialog"
          aria-label="Insert hyperlink"
          className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,340px)] rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-ink-blue/15 text-ink-blue flex items-center justify-center">
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-title text-title-md text-dark-primary">Insert link</span>
            </div>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="Close"
              className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Label (optional)"
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-dark-outline-variant/60 text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-dark-outline-variant/60 text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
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
            className="w-full py-2 rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md hover:brightness-110 transition-all"
          >
            Insert
          </button>
        </div>
      )}

      {openMenu === 'camera' && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCameraModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/75 backdrop-blur-md p-gutter-lg"
        >
          <div className="w-full max-w-md rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl border border-white/12 ring-1 ring-black/25 p-5 flex flex-col gap-gutter-md shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-dark-surface-container-lowest" />
            <div className="flex items-center justify-end gap-gutter-sm">
              <button type="button" onClick={closeCameraModal} className="px-gutter-md py-gutter-xs rounded-full text-dark-on-surface-variant font-label text-label-md hover:bg-white/[0.06]">
                Cancel
              </button>
              <button type="button" onClick={captureCameraPhoto} className="px-gutter-lg py-gutter-xs rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md">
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
            onUpdateNote(note.id, (prev) => ({ ...prev, folderId: fid }), { immediate: true })
          }
          onAddTag={(tag) =>
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                tags: prev.tags.includes(tag) ? prev.tags : [...prev.tags, tag],
              }),
              { immediate: true },
            )
          }
          onExport={(fmt) => void handleExport(fmt)}
          onToggleFingerDrawing={() => {
            onUpdateNote(
              note.id,
              (prev) => ({ ...prev, fingerDrawing: !prev.fingerDrawing }),
              { immediate: true },
            );
            onToast(note.fingerDrawing ? 'Finger drawing disabled' : 'Finger drawing enabled');
          }}
          onToggleMathsSolver={() => {
            const next = !note.mathsSolver;
            onUpdateNote(note.id, (prev) => ({ ...prev, mathsSolver: next }), { immediate: true });
            if (next) setOpenMenu('math');
          }}
          onToggleFavorite={() =>
            onUpdateNote(note.id, (prev) => ({ ...prev, favorite: !prev.favorite }), {
              immediate: true,
            })
          }
          onToggleLock={() =>
            onUpdateNote(note.id, (prev) => ({ ...prev, locked: !prev.locked }), { immediate: true })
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
          title={
            mode === 'typing'
              ? typingColorTarget === 'highlight'
                ? 'Highlight colour'
                : 'Text colour'
              : 'Ink & Swatch picker'
          }
          initialColor={
            mode === 'typing'
              ? typingColorTarget === 'highlight'
                ? typingHighlightColor
                : typingColor
              : drawingTool === 'highlighter'
                ? highlighterConfig.color
                : drawingTool === 'laser'
                  ? laserConfig.style === 'bordered'
                    ? laserConfig.borderColor
                    : laserConfig.color
                  : drawingTool === 'tape'
                    ? tapeConfig.color
                    : currentColor
          }
          toolbarSwatches={mode === 'typing' ? typingSwatches : toolbarSwatches}
          onReplaceToolbarSwatch={(slotIdx, nextHex) => {
            if (mode === 'typing') {
              setTypingSwatches((prev) => replaceColorSwatchSlot(prev, slotIdx, nextHex));
              setTypingColor(nextHex);
              onToast(`Updated typing swatch ${slotIdx + 1}`);
            } else {
              setToolbarSwatches((prev) => replaceColorSwatchSlot(prev, slotIdx, nextHex));
              if (drawingTool === 'highlighter') {
                setHighlighterConfig((prev) => ({ ...prev, color: nextHex }));
              } else if (drawingTool === 'laser') {
                setLaserConfig((prev) => ({
                  ...prev,
                  colorMode: 'single',
                  ...(prev.style === 'bordered' ? { borderColor: nextHex } : { color: nextHex }),
                }));
              } else if (drawingTool === 'tape') {
                setTapeConfig((prev) => ({ ...prev, mode: 'color', pattern: 'solid', color: nextHex }));
              } else {
                setCurrentColor(nextHex);
              }
              onToast(`Updated toolbar swatch ${slotIdx + 1}`);
            }
          }}
          typingColorTarget={mode === 'typing' ? typingColorTarget : undefined}
          onChangeTypingColorTarget={mode === 'typing' ? setTypingColorTarget : undefined}
          onCancel={() => setOpenMenu(null)}
          onDone={(hex) => {
            if (mode === 'typing') {
              if (typingColorTarget === 'highlight') {
                setTypingHighlightColor(hex);
                execFormat('hiliteColor', hex);
              } else {
                setTypingColor(hex);
                execFormat('foreColor', hex);
              }
            } else if (drawingTool === 'highlighter') {
              setHighlighterConfig((prev) => ({ ...prev, color: hex }));
            } else if (drawingTool === 'laser') {
              setLaserConfig((prev) => ({
                ...prev,
                colorMode: 'single',
                ...(prev.style === 'bordered' ? { borderColor: hex } : { color: hex }),
              }));
            } else if (drawingTool === 'tape') {
              setTapeConfig((prev) => ({ ...prev, mode: 'color', pattern: 'solid', color: hex }));
            } else {
              setCurrentColor(hex);
            }
            setOpenMenu(null);
          }}
        />
      )}

      {openMenu === 'pen' && (
        <PenMenuPopover
          penType={penType}
          width={strokeWidth}
          opacity={strokeOpacity}
          lineStyle={lineStyle}
          variableThickness={variableThickness}
          straighten={straightenLines}
          color={currentColor}
          onChangePenType={(t) => {
            setPenType(t);
            setDrawingTool('pen');
          }}
          onChangeWidth={setStrokeWidth}
          onChangeOpacity={setStrokeOpacity}
          onChangeLineStyle={setLineStyle}
          onToggleVariableThickness={() => setVariableThickness((v) => !v)}
          onToggleStraighten={() => setStraightenLines((v) => !v)}
          onChangeColor={setCurrentColor}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {openMenu === 'highlighter' && (
        <HighlighterPopover
          config={highlighterConfig}
          onChange={(patch) => setHighlighterConfig((prev) => ({ ...prev, ...patch }))}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {openMenu === 'laser' && (
        <LaserPointerPopover
          config={laserConfig}
          onChange={(patch) => setLaserConfig((prev) => ({ ...prev, ...patch }))}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {openMenu === 'tape' && (
        <TapePopover
          config={tapeConfig}
          onChange={(patch) => setTapeConfig((prev) => ({ ...prev, ...patch }))}
          onRemoveAllTape={(scope) => {
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  scope === 'all' || i === activePageIdx
                    ? { ...p, strokes: p.strokes.filter((s) => s.tool !== 'tape') }
                    : p,
                ),
              }),
              { immediate: true },
            );
            onToast(scope === 'all' ? 'Removed all tape' : 'Removed tape on this page');
          }}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {openMenu === 'eraser' && (
        <EraserPopover
          behavior={stylusSettings.eraserBehavior}
          config={eraserConfig}
          onChangeBehavior={(b) => onUpdateStylusSettings({ eraserBehavior: b })}
          onChangeConfig={(patch) => setEraserConfig((prev) => ({ ...prev, ...patch }))}
          onEraseAll={(scope) => {
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  scope === 'all' || i === activePageIdx ? { ...p, strokes: [] } : p,
                ),
              }),
              { immediate: true },
            );
            onToast(scope === 'all' ? 'Erased all handwriting' : 'Erased current page');
          }}
          onClose={() => setOpenMenu(null)}
        />
      )}

      {pageSorterOpen && (
        <PageSorterDrawer
          pages={note.pages}
          activePageIndex={activePageIdx}
          onSelectPage={(idx) => {
            onUpdateNote(
              note.id,
              (prev) => ({ ...prev, activePageIndex: idx }),
              { immediate: true },
            );
            window.setTimeout(() => scrollToPageIndex(idx), 40);
          }}
          onAddPage={addPage}
          onDuplicatePage={duplicatePage}
          onDeletePage={deletePage}
          onReorderPage={reorderPage}
          onToggleBookmark={(idx) =>
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) => (i === idx ? { ...p, bookmarked: !p.bookmarked } : p)),
              }),
              { immediate: true },
            )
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
            onUpdateNote(
              note.id,
              (prev) => {
                const pasted: NotePage = {
                  ...JSON.parse(JSON.stringify(pageClipboard)),
                  id: `${prev.id}-p${Date.now()}`,
                };
                const pages = [...prev.pages];
                pages.splice(prev.activePageIndex + 1, 0, pasted);
                return { ...prev, pages, activePageIndex: prev.activePageIndex + 1 };
              },
              { immediate: true },
            );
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
          pageSize={note.pageSize ?? 'auto'}
          pageOrientation={note.pageOrientation ?? 'vertical'}
          onClose={() => setNoteStyleOpen(false)}
          onApply={(
            nextTemplate: PageTemplate,
            nextCover: CoverConfig,
            nextSize: PageSizeId,
            nextOrientation: PageOrientation,
          ) => {
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pageTemplate: nextTemplate,
                cover: nextCover,
                pageSize: nextSize,
                pageOrientation: nextOrientation,
                preview: nextCover.enabled ? 'cover' : prev.preview,
              }),
              { immediate: true },
            );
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
            onUpdateNote(note.id, (prev) => ({ ...prev, scrollDirection: d }), { immediate: true })
          }
          onChangeBackground={(b: PageBackgroundId) =>
            onUpdateNote(note.id, (prev) => ({ ...prev, pageBackground: b }), { immediate: true })
          }
          onToggleAdjustDarkMode={() =>
            onUpdateNote(
              note.id,
              (prev) => ({ ...prev, adjustDarkMode: !prev.adjustDarkMode }),
              { immediate: true },
            )
          }
          onClose={() => setPageSettingsOpen(false)}
        />
      )}
    </div>
  );
}
