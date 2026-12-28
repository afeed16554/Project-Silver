import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  Columns2,
  ExternalLink,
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
  Pipette,
  Play,
  Plus,
  Redo2,
  Rows2,
  Shapes,
  Share2,
  Shield,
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
  FileText,
  ListTree,
  Palette,
  PlusSquare,
  ScrollText,
  Type as TypeIcon,
} from 'lucide-react';
import {
  deleteAttachmentFromDB,
  getAllAttachmentsForNote,
  getAttachmentFromDB,
  getMetaFromDB,
  saveAttachmentToDB,
  saveMetaToDB,
} from '../db/database';
import {
  extractOutlineFromPages,
  resolveEditorKeyboardShortcut,
  type HeadingOutlineItem,
} from '../utils/markdownShortcuts';
import {
  getPagelessWidthPreset,
  inspectInkForPagelessSwitch,
  resolveNotePageMode,
} from '../utils/canvasLayout';
import {
  createStyleTemplatePreset,
  getResolvedStyleConfig,
  mergeStyleConfig,
  stripUndefinedDeep,
} from '../utils/stylePresets';
import { cloneBlockWithFreshIds, createDefaultBlock } from '../utils/blockSerializers';
import { makeBlockId } from '../utils/smartTableUtils';
import { OutlineSidebar } from './editor/OutlineSidebar';
import { SemanticStylePopover } from './editor/SemanticStylePopover';
import { ThemePalettePopover } from './editor/ThemePalettePopover';
import { MobileFormatStrip } from './editor/MobileFormatStrip';
import {
  copyFormatToClipboard,
  hasCopiedFormat,
  readFormatFromClipboard,
} from './editor/CopyFormatManager';
import { BlockPickerSheet } from './blocks/BlockPickerSheet';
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
import { TouchGestureManager } from '../engine/stylus/TouchGestureManager';
import { stripHtmlToExcerpt } from '../store/useWorkspaceStore';
import {
  clampEditorZoom,
  computeZoomAnchoredScroll,
  EDITOR_ZOOM_STEP,
  MAX_EDITOR_ZOOM,
  MIN_EDITOR_ZOOM,
  replaceColorSwatchSlot,
  resolveZoomBaseWidth,
  stepEditorZoom,
} from '../utils/pageGeometry';
import {
  sanitizeHrefUrl,
  DEFAULT_NOTE_LOCK_POLICY,
  type NoteLockPolicy,
} from '../utils/noteSecurity';
import {
  addTableColumn,
  addTableRow,
  deleteTable,
  deleteTableColumn,
  deleteTableRow,
  toggleTableHeaderRow,
  type ActiveTableContext,
} from '../utils/tableDom';
import {
  getToolbarItemOrderIndex,
  isToolbarItemVisible,
  parseWebPreviewMeta,
} from '../utils/linkAndPaste';
import type {
  AppAdvancedSettings,
  AttachmentCrop,
  AttachmentKind,
  AttachmentRef,
  CoverConfig,
  DrawingTool,
  EditorMode,
  EquationItem,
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
  NoteStyleConfig,
  NoteStyleConfigPatch,
  NoteTemplatePreset,
  SavedBlockTemplate,
  ShapeKind,
  StickyNoteItem,
  Stroke,
  StructuredBlock,
  StylusSettings,
  TapeConfig,
  TextBoxItem,
} from '../types';
import { AmbientBackdrop } from './AmbientBackdrop';
import { EquationModal } from './EquationModal';
import { ImageCropModal } from './ImageCropModal';
import { LockSecurityModal } from './NoteLockModal';
import { PdfImportModal } from './PdfImportModal';
import { useOneHandMode } from '../hooks/useOneHandMode';
import {
  clampFontSizePx,
  MAX_FONT_SIZE_PX,
  MAX_UNDO_HISTORY,
  MIN_FONT_SIZE_PX,
  pushHistorySnapshot,
} from '../utils/history';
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
} from './ToolIcons';

interface NoteEditorProps {
  note: NoteItem;
  folders: FolderItem[];
  stylusSettings: StylusSettings;
  appSettings?: AppAdvancedSettings;
  lockPolicy?: NoteLockPolicy;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onUpdateNote: (
    noteId: string,
    updater: (n: NoteItem) => NoteItem,
    options?: { immediate?: boolean },
  ) => void;
  onUpdateStylusSettings: (patch: Partial<StylusSettings>) => void;
  onUpdateLockPolicy?: (policy: NoteLockPolicy) => void;
  onDeleteNote: (noteId: string) => void;
  onBack: () => void;
  onOpenStylusSettings: (tab?: 'settings' | 'diagnostics') => void;
  onOpenAdvancedSettings?: () => void;
  onUpdateNoteStyleConfig?: (noteId: string, patch: NoteStyleConfigPatch) => void;
  onApplyStyleToFolder?: (folderId: string, styleConfig: NoteStyleConfig) => void;
  onSaveStyleTemplate?: (template: NoteTemplatePreset) => void;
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
  appSettings,
  lockPolicy = DEFAULT_NOTE_LOCK_POLICY,
  saveStatus,
  onUpdateNote,
  onUpdateStylusSettings,
  onUpdateLockPolicy,
  onDeleteNote,
  onBack,
  onOpenStylusSettings,
  onOpenAdvancedSettings,
  onUpdateNoteStyleConfig,
  onApplyStyleToFolder,
  onSaveStyleTemplate,
  onToast,
}: NoteEditorProps) {
  const initialPrefs = useMemo(() => resolveEditorPrefs(note), [note.id]);
  const [mode, setMode] = useState<EditorMode>(note.defaultEditorMode);
  const lastEditModeRef = useRef<'stylus' | 'typing'>(
    note.defaultEditorMode === 'typing' ? 'typing' : 'stylus',
  );
  const [navBarHiddenByInk, setNavBarHiddenByInk] = useState(false);
  const navSwipeStartYRef = useRef<number | null>(null);

  // Structured notes UI state (Outline TOC, semantic style, theme/copy-format, block picker)
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [stylePopoverOpen, setStylePopoverOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [blockPickerOpen, setBlockPickerOpen] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [savedBlockTemplates, setSavedBlockTemplates] = useState<SavedBlockTemplate[]>([]);
  const [canPasteFormat, setCanPasteFormat] = useState<boolean>(() => hasCopiedFormat());
  const [inkPagelessNoticeDismissed, setInkPagelessNoticeDismissed] = useState(false);

  const resolvedStyleConfig = useMemo(
    () => getResolvedStyleConfig(note),
    [note.styleConfig, note.pageBackground, note.adjustDarkMode],
  );
  const isPageless = resolveNotePageMode(note.styleConfig) === 'pageless';
  const pagelessWidthPreset = getPagelessWidthPreset(resolvedStyleConfig.pagelessWidth);
  const inkPagelessInfo = useMemo(
    () => inspectInkForPagelessSwitch(note),
    [note.pages],
  );
  const outlineHeadings = useMemo(
    () => extractOutlineFromPages(note.pages),
    [note.pages],
  );
  const allNoteBlocks = useMemo(
    () => note.pages.flatMap((p) => p.blocks ?? []),
    [note.pages],
  );

  // Load personal saved reusable block templates from IndexedDB meta store
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const stored = await getMetaFromDB<SavedBlockTemplate[]>('savedBlockTemplates');
        if (active && Array.isArray(stored)) {
          setSavedBlockTemplates(stored);
        }
      } catch {
        // ignore read error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleStylePatch = useCallback(
    (patch: NoteStyleConfigPatch) => {
      if (onUpdateNoteStyleConfig) {
        onUpdateNoteStyleConfig(note.id, patch);
        return;
      }
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          styleConfig: stripUndefinedDeep(
            mergeStyleConfig(getResolvedStyleConfig(prev), patch),
          ),
        }),
        { immediate: true },
      );
    },
    [note.id, onUpdateNote, onUpdateNoteStyleConfig],
  );

  const handleInsertStructuredBlock = useCallback(
    (block: StructuredBlock) => {
      const targetIdx = Math.min(Math.max(0, activePageIdxRef.current), note.pages.length - 1);
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === targetIdx
              ? { ...p, blocks: [...(p.blocks ?? []), block] }
              : p,
          ),
        }),
        { immediate: true },
      );
      onToast(`Inserted ${block.type.replace('_', ' ')} block`);
    },
    [note.id, note.pages.length, onToast, onUpdateNote],
  );

  const handleSaveBlockTemplate = useCallback(
    (block: StructuredBlock) => {
      const label =
        block.type === 'smart_table'
          ? block.data.title || 'Saved Smart Table'
          : block.type === 'callout'
            ? block.title || 'Saved Callout'
            : block.type === 'checklist'
              ? block.title || 'Saved Checklist'
              : block.type === 'decision_log'
                ? block.title || 'Saved Decision Log'
                : block.type === 'diagram_embed'
                  ? block.title || 'Saved Diagram'
                  : `Saved ${block.type.replace('_', ' ')}`;
      const entry: SavedBlockTemplate = {
        id: makeBlockId('btpl'),
        name: label,
        block: cloneBlockWithFreshIds(block),
        createdAt: Date.now(),
      };
      setSavedBlockTemplates((prev) => {
        const next = [entry, ...prev].slice(0, 30);
        void saveMetaToDB('savedBlockTemplates', next);
        return next;
      });
      onToast(`Saved reusable block "${label}"`);
    },
    [onToast],
  );

  const handleDeleteSavedBlockTemplate = useCallback((id: string) => {
    setSavedBlockTemplates((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void saveMetaToDB('savedBlockTemplates', next);
      return next;
    });
  }, []);

  const handleJumpToHeading = useCallback((item: HeadingOutlineItem) => {
    setActiveHeadingId(item.id);
    const pageEl = scrollViewportRef.current?.querySelector(
      `[data-page-index="${item.pageIndex}"]`,
    ) as HTMLElement | null;
    if (!pageEl) return;
    const headings = pageEl.querySelectorAll('h1, h2, h3');
    const target = headings[item.headingIndex] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleTogglePageMode = useCallback(() => {
    const nextMode = isPageless ? 'paged' : 'pageless';
    if (nextMode === 'pageless' && inkPagelessInfo.shouldWarn) {
      setInkPagelessNoticeDismissed(false);
    }
    handleStylePatch({ pageMode: nextMode });
    onToast(nextMode === 'pageless' ? 'Switched to pageless flow' : 'Switched to paged layout');
  }, [handleStylePatch, inkPagelessInfo.shouldWarn, isPageless, onToast]);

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
  const [fontSizePx, setFontSizePx] = useState<number>(
    clampFontSizePx(initialPrefs.fontSizePx ?? FONT_SIZES[initialPrefs.sizeIdx] ?? 15),
  );
  const [fontSizeInput, setFontSizeInput] = useState<string>(
    String(clampFontSizePx(initialPrefs.fontSizePx ?? FONT_SIZES[initialPrefs.sizeIdx] ?? 15)),
  );
  const [fontIdx, setFontIdx] = useState(initialPrefs.fontIdx);
  const [spacingIdx, setSpacingIdx] = useState(initialPrefs.spacingIdx);
  const [alignMode, setAlignMode] = useState<'left' | 'center' | 'right'>(initialPrefs.alignMode);
  const [editorZoom, setEditorZoom] = useState<number>(initialPrefs.zoom ?? 1);
  const [toolbarSwatches, setToolbarSwatches] = useState<string[]>(
    initialPrefs.toolbarSwatches ?? DEFAULT_TOOLBAR_SWATCHES,
  );
  const [activeColorSlot, setActiveColorSlot] = useState<number>(0);
  const [typingSwatches, setTypingSwatches] = useState<string[]>(
    initialPrefs.typingSwatches ?? DEFAULT_TYPING_SWATCHES,
  );
  const [typingColor, setTypingColor] = useState<string>(initialPrefs.typingColor ?? '#FFFFFF');
  const [typingHighlightColor, setTypingHighlightColor] = useState<string>(
    initialPrefs.typingHighlightColor ?? '#F7E28C',
  );
  const [typingColorTarget, setTypingColorTarget] = useState<'text' | 'highlight'>('text');
  const [pdfModalProgress, setPdfModalProgress] = useState<{
    active: boolean;
    fileName: string;
    currentPage: number;
    totalPages: number;
  } | null>(null);
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string | null>(null);
  const [attachmentClipboard, setAttachmentClipboard] = useState<AttachmentRef | null>(null);
  const [strokeClipboard, setStrokeClipboard] = useState<Stroke[] | null>(null);
  const [cropTarget, setCropTarget] = useState<{ pageIndex: number; att: AttachmentRef } | null>(null);
  const [activeTableCtx, setActiveTableCtx] = useState<ActiveTableContext | null>(null);
  const [activeLinkEl, setActiveLinkEl] = useState<HTMLAnchorElement | null>(null);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [lockSecurityOpen, setLockSecurityOpen] = useState(false);
  const [showTypingStyleRow, setShowTypingStyleRow] = useState(true);
  const [equationModalState, setEquationModalState] = useState<{
    open: boolean;
    pageIndex: number;
    equation: EquationItem | null;
  }>({ open: false, pageIndex: 0, equation: null });
  const { useThumbDock, isLandscapeMobile } = useOneHandMode();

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
    const nextPx = clampFontSizePx(p.fontSizePx ?? FONT_SIZES[p.sizeIdx] ?? 15);
    setFontSizePx(nextPx);
    setFontSizeInput(String(nextPx));
    setFontIdx(p.fontIdx);
    setSpacingIdx(p.spacingIdx);
    setAlignMode(p.alignMode);
    setEditorZoom(p.zoom ?? 1);
    setToolbarSwatches(p.toolbarSwatches ?? DEFAULT_TOOLBAR_SWATCHES);
    setTypingSwatches(p.typingSwatches ?? DEFAULT_TYPING_SWATCHES);
    setTypingColor(p.typingColor ?? '#FFFFFF');
    setTypingHighlightColor(p.typingHighlightColor ?? '#F7E28C');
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
      fontSizePx,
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
    fontSizePx,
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
  const gestureMgrRef = useRef(new TouchGestureManager());
  const zoomContentRef = useRef<HTMLDivElement | null>(null);
  const editorZoomRef = useRef<number>(editorZoom);
  editorZoomRef.current = editorZoom;
  const pendingZoomAnchorRef = useRef<{
    oldScale: number;
    newScale: number;
    focalViewportX?: number;
    focalViewportY?: number;
  } | null>(null);
  const [viewportInnerWidth, setViewportInnerWidth] = useState<number>(896);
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

  const applyEditorZoom = useCallback(
    (nextScale: number, focalClientPoint?: { clientX: number; clientY: number }) => {
      const clamped = clampEditorZoom(nextScale);
      const oldScale = editorZoomRef.current;
      if (Math.abs(clamped - oldScale) > 0.001) {
        const scroller = scrollViewportRef.current;
        if (scroller) {
          const rect = scroller.getBoundingClientRect();
          pendingZoomAnchorRef.current = {
            oldScale,
            newScale: clamped,
            focalViewportX: focalClientPoint
              ? focalClientPoint.clientX - rect.left
              : scroller.clientWidth / 2,
            focalViewportY: focalClientPoint
              ? focalClientPoint.clientY - rect.top
              : scroller.clientHeight / 2,
          };
        }
      }
      setEditorZoom(clamped);
    },
    [],
  );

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
      if (next !== 'stylus') setNavBarHiddenByInk(false);
    },
    [flushAllTypingHtml],
  );

  const handleDrawingStateChange = useCallback(
    (drawing: boolean) => {
      isDrawingRef.current = drawing;
      if (drawing && appSettings?.hideNavigationBarWhileHandwriting && mode === 'stylus') {
        setNavBarHiddenByInk(true);
      }
    },
    [appSettings?.hideNavigationBarWhileHandwriting, mode],
  );

  const handleConvertStrokesToText = useCallback(
    (pageIndex: number, text: string) => {
      const targetPage = note.pages[pageIndex];
      if (!targetPage || !text) return;
      const escaped = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const nextHtml = `${targetPage.html || ''}<p>${escaped}</p>`;
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          excerpt: pageIndex === 0 ? stripHtmlToExcerpt(nextHtml) : prev.excerpt,
          pages: prev.pages.map((p, i) => (i === pageIndex ? { ...p, html: nextHtml } : p)),
        }),
        { immediate: true },
      );
      const typingEl = pageHandlesRef.current.get(targetPage.id)?.getTypingEl();
      if (typingEl) typingEl.innerHTML = nextHtml;
    },
    [note.id, note.pages, onUpdateNote],
  );

  // Measure available viewport width AND unscaled page layout width/height so CSS zoom adapts cleanly across resizes without clipping
  useEffect(() => {
    const el = zoomContentRef.current;
    const scroller = scrollViewportRef.current;
    if (!el || !scroller) return;
    const measure = () => {
      const cs = window.getComputedStyle(scroller);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const availW = Math.max(240, Math.round(scroller.clientWidth - padX));
      setViewportInnerWidth((prev) => (Math.abs(prev - availW) < 2 ? prev : availW));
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
    ro.observe(scroller);
    return () => ro.disconnect();
  }, [note.pages.length, note.scrollDirection, note.pageOrientation, note.pageSize, useThumbDock, isLandscapeMobile]);

  const isHorizontalPages = note.scrollDirection === 'horizontal';
  const zoomMaxCapPx =
    note.scrollDirection === 'two-page' || (note.pageOrientation ?? 'vertical') === 'horizontal'
      ? 1152
      : 896;
  const effectiveZoomBaseWidth = isHorizontalPages
    ? zoomContentSize.width
    : resolveZoomBaseWidth(viewportInnerWidth, zoomMaxCapPx);

  // Preserve focal viewport coordinates synchronously when editorZoom changes
  useLayoutEffect(() => {
    const pending = pendingZoomAnchorRef.current;
    const scroller = scrollViewportRef.current;
    if (!pending || !scroller) return;
    pendingZoomAnchorRef.current = null;
    const cs = window.getComputedStyle(scroller);
    const padLeft = parseFloat(cs.paddingLeft) || 0;
    const padRight = parseFloat(cs.paddingRight) || 0;
    const padTop = parseFloat(cs.paddingTop) || 0;
    const anchored = computeZoomAnchoredScroll({
      oldScale: pending.oldScale,
      newScale: pending.newScale,
      scrollLeft: scroller.scrollLeft,
      scrollTop: scroller.scrollTop,
      viewportClientWidth: scroller.clientWidth,
      viewportClientHeight: scroller.clientHeight,
      unscaledContentWidth: Math.max(240, effectiveZoomBaseWidth || scroller.clientWidth - padLeft - padRight),
      padLeft,
      padRight,
      padTop,
      focalViewportX: pending.focalViewportX,
      focalViewportY: pending.focalViewportY,
    });
    scroller.scrollLeft = anchored.scrollLeft;
    scroller.scrollTop = anchored.scrollTop;
  }, [editorZoom, effectiveZoomBaseWidth]);

  // Native non-passive wheel & 2-finger pinch listeners so browser native zoom never hijacks Ctrl+Wheel or pinch
  useEffect(() => {
    const scroller = scrollViewportRef.current;
    if (!scroller) return;

    const hasStylusTouch = (list: TouchList) => {
      for (let i = 0; i < list.length; i++) {
        if ((list[i] as Touch & { touchType?: string }).touchType === 'stylus') return true;
      }
      return false;
    };

    const onNativeWheel = (ev: WheelEvent) => {
      if (canvasLocked) {
        ev.preventDefault();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && Math.abs(ev.deltaY) > 0) {
        ev.preventDefault();
        applyEditorZoom(
          editorZoomRef.current + (ev.deltaY < 0 ? EDITOR_ZOOM_STEP : -EDITOR_ZOOM_STEP),
          { clientX: ev.clientX, clientY: ev.clientY },
        );
      }
    };

    const onNativeTouchStart = (ev: TouchEvent) => {
      if (hasStylusTouch(ev.touches)) return;
      if (ev.touches.length >= 2) {
        ev.preventDefault();
        pullProgressRef.current = 0;
        setPullProgress(0);
        if (!canvasLocked && ev.touches.length === 2) {
          const [t0, t1] = [ev.touches[0], ev.touches[1]];
          gestureMgrRef.current.beginTwoFinger(
            t0.clientX,
            t0.clientY,
            t1.clientX,
            t1.clientY,
            editorZoomRef.current,
          );
        }
      }
    };

    const onNativeTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length < 2 || hasStylusTouch(ev.touches)) return;
      ev.preventDefault();
      if (canvasLocked || ev.touches.length !== 2) return;
      const [t0, t1] = [ev.touches[0], ev.touches[1]];
      if (!gestureMgrRef.current.isPinching()) {
        gestureMgrRef.current.beginTwoFinger(
          t0.clientX,
          t0.clientY,
          t1.clientX,
          t1.clientY,
          editorZoomRef.current,
        );
        return;
      }
      const upd = gestureMgrRef.current.updateTwoFinger(
        t0.clientX,
        t0.clientY,
        t1.clientX,
        t1.clientY,
        { scale: editorZoomRef.current, translateX: 0, translateY: 0 },
      );
      if (!upd) return;
      if (Math.abs(upd.dx) > 0.1) scroller.scrollLeft -= upd.dx;
      if (Math.abs(upd.dy) > 0.1) scroller.scrollTop -= upd.dy;
      if (Math.abs(upd.scale - editorZoomRef.current) >= 0.005) {
        applyEditorZoom(upd.scale, { clientX: upd.centerX, clientY: upd.centerY });
      }
    };

    const onNativeTouchEnd = (ev: TouchEvent) => {
      if (ev.touches.length < 2) {
        gestureMgrRef.current.endTwoFinger();
      }
    };

    scroller.addEventListener('wheel', onNativeWheel, { passive: false });
    scroller.addEventListener('touchstart', onNativeTouchStart, { passive: false });
    scroller.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    scroller.addEventListener('touchend', onNativeTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', onNativeTouchEnd, { passive: true });
    return () => {
      scroller.removeEventListener('wheel', onNativeWheel);
      scroller.removeEventListener('touchstart', onNativeTouchStart);
      scroller.removeEventListener('touchmove', onNativeTouchMove);
      scroller.removeEventListener('touchend', onNativeTouchEnd);
      scroller.removeEventListener('touchcancel', onNativeTouchEnd);
    };
  }, [applyEditorZoom, canvasLocked]);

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

  // Unified 15-step undo/redo history for Typing Mode (per page)
  const typingUndoRef = useRef<Map<string, string[]>>(new Map());
  const typingRedoRef = useRef<Map<string, string[]>>(new Map());
  const lastTypingSnapTimeRef = useRef<Map<string, number>>(new Map());

  const recordTypingSnapshot = useCallback((pageId: string, prevHtml: string, force = false) => {
    const now = Date.now();
    const lastTs = lastTypingSnapTimeRef.current.get(pageId) ?? 0;
    const currentStack = typingUndoRef.current.get(pageId) ?? [];
    if (!force && now - lastTs < 450 && currentStack.length > 0) return;
    if (currentStack[currentStack.length - 1] === prevHtml) return;
    typingUndoRef.current.set(pageId, pushHistorySnapshot(currentStack, prevHtml, MAX_UNDO_HISTORY));
    typingRedoRef.current.set(pageId, []);
    lastTypingSnapTimeRef.current.set(pageId, now);
  }, []);

  const handleTypingUndo = useCallback(() => {
    const pageId = activePageIdRef.current;
    const pageIdx = activePageIdxRef.current;
    const el = getActiveTypingEl();
    const currentHtml = el ? el.innerHTML : (note.pages[pageIdx]?.html ?? '');
    const undoStack = typingUndoRef.current.get(pageId) ?? [];
    if (undoStack.length === 0) {
      onToast('Nothing to undo');
      return;
    }
    const prevHtml = undoStack[undoStack.length - 1];
    typingUndoRef.current.set(pageId, undoStack.slice(0, -1));
    const redoStack = typingRedoRef.current.get(pageId) ?? [];
    typingRedoRef.current.set(pageId, pushHistorySnapshot(redoStack, currentHtml, MAX_UNDO_HISTORY));
    if (el) el.innerHTML = prevHtml;
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        excerpt: pageIdx === 0 ? stripHtmlToExcerpt(prevHtml) : prev.excerpt,
        pages: prev.pages.map((p) => (p.id === pageId ? { ...p, html: prevHtml } : p)),
      }),
      { immediate: true },
    );
  }, [getActiveTypingEl, note.id, note.pages, onToast, onUpdateNote]);

  const handleTypingRedo = useCallback(() => {
    const pageId = activePageIdRef.current;
    const pageIdx = activePageIdxRef.current;
    const el = getActiveTypingEl();
    const currentHtml = el ? el.innerHTML : (note.pages[pageIdx]?.html ?? '');
    const redoStack = typingRedoRef.current.get(pageId) ?? [];
    if (redoStack.length === 0) {
      onToast('Nothing to redo');
      return;
    }
    const nextHtml = redoStack[redoStack.length - 1];
    typingRedoRef.current.set(pageId, redoStack.slice(0, -1));
    const undoStack = typingUndoRef.current.get(pageId) ?? [];
    typingUndoRef.current.set(pageId, pushHistorySnapshot(undoStack, currentHtml, MAX_UNDO_HISTORY));
    if (el) el.innerHTML = nextHtml;
    onUpdateNote(
      note.id,
      (prev) => ({
        ...prev,
        excerpt: pageIdx === 0 ? stripHtmlToExcerpt(nextHtml) : prev.excerpt,
        pages: prev.pages.map((p) => (p.id === pageId ? { ...p, html: nextHtml } : p)),
      }),
      { immediate: true },
    );
  }, [getActiveTypingEl, note.id, note.pages, onToast, onUpdateNote]);

  const handleCanvasUndo = useCallback(() => {
    pageHandlesRef.current.get(activePageIdRef.current)?.undo();
  }, []);

  const handleCanvasRedo = useCallback(() => {
    pageHandlesRef.current.get(activePageIdRef.current)?.redo();
  }, []);

  const handleEditorUndo = useCallback(() => {
    if (mode === 'typing') handleTypingUndo();
    else handleCanvasUndo();
  }, [handleCanvasUndo, handleTypingUndo, mode]);

  const handleEditorRedo = useCallback(() => {
    if (mode === 'typing') handleTypingRedo();
    else handleCanvasRedo();
  }, [handleCanvasRedo, handleTypingRedo, mode]);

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
      const el = getActiveTypingEl();
      const pageId = activePageIdRef.current;
      if (el && cmd !== 'undo' && cmd !== 'redo') {
        recordTypingSnapshot(pageId, el.innerHTML, true);
      }
      if (cmd === 'undo') {
        handleTypingUndo();
        return;
      }
      if (cmd === 'redo') {
        handleTypingRedo();
        return;
      }
      try {
        document.execCommand('styleWithCSS', false, 'true');
      } catch {
        // Ignore in browsers where styleWithCSS is unsupported
      }
      document.execCommand(cmd, false, value);
      captureTypingSelection();
      saveTypingHtml();
    },
    [captureTypingSelection, getActiveTypingEl, handleTypingRedo, handleTypingUndo, recordTypingSnapshot, restoreTypingSelection, saveTypingHtml],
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

  // Desktop and Samsung DeX Mode Keyboard Shortcuts + Virtual Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      const inContentEditable = target?.isContentEditable === true;

      if (e.isComposing) return;
      if (e.metaKey || e.ctrlKey) {
        const key = e.key.toLowerCase();
        // 1. Save: Ctrl+S -> instant note save (prevent browser save-as dialog)
        if (key === 's') {
          e.preventDefault();
          onUpdateNote(note.id, (prev) => prev, { immediate: true });
          onToast('All changes saved');
          return;
        }
        // 2. Undo / Redo (unified 15-version history in both Stylus & Typing modes)
        if (key === 'z' && !inInput) {
          e.preventDefault();
          if (!e.shiftKey) handleEditorUndo();
          else handleEditorRedo();
          return;
        }
        if (key === 'y' && !inInput) {
          e.preventDefault();
          handleEditorRedo();
          return;
        }
        // 3. Ctrl/Cmd + Shift + 1/2/3/0 semantic block shortcuts
        if (e.shiftKey && !inInput) {
          const mapped = resolveEditorKeyboardShortcut({
            key: e.key,
            code: e.code,
            ctrlKey: e.ctrlKey,
            metaKey: e.metaKey,
            shiftKey: e.shiftKey,
            altKey: e.altKey,
            isComposing: e.isComposing,
          });
          if (mapped?.type === 'block') {
            e.preventDefault();
            execFormat('formatBlock', mapped.tag.toUpperCase());
            return;
          }
        }
        // 4. Zoom: Ctrl + / - / 0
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
        if (e.key === '0' && !e.shiftKey) {
          e.preventDefault();
          applyEditorZoom(1);
          return;
        }
        // 5. Text Formatting (Desktop & DeX mode)
        if (!inInput) {
          if (key === 'b') {
            e.preventDefault();
            execFormat('bold');
            return;
          }
          if (key === 'i') {
            e.preventDefault();
            execFormat('italic');
            return;
          }
          if (key === 'u') {
            e.preventDefault();
            execFormat('underline');
            return;
          }
          if (key === 'k') {
            e.preventDefault();
            setOpenMenu('link');
            return;
          }
          if (key === '1') {
            e.preventDefault();
            execFormat('formatBlock', 'H1');
            return;
          }
          if (key === '2') {
            e.preventDefault();
            execFormat('formatBlock', 'H2');
            return;
          }
          if (key === '3') {
            e.preventDefault();
            execFormat('formatBlock', 'H3');
            return;
          }
        }
        // 5. Find: Ctrl+F
        if (key === 'f') {
          e.preventDefault();
          setOpenMenu('search');
          return;
        }
        // 6. Paste copied attachment or strokes when outside text inputs
        if (key === 'v' && !inInput && !inContentEditable) {
          if (attachmentClipboard) {
            e.preventDefault();
            const copyId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            void (async () => {
              const rec = await getAttachmentFromDB(attachmentClipboard.id);
              if (rec) {
                await saveAttachmentToDB({
                  ...rec,
                  id: copyId,
                  noteId: note.id,
                  pageId: note.pages[activePageIdxRef.current]?.id ?? rec.pageId,
                  createdAt: Date.now(),
                });
              }
              const pasted: AttachmentRef = {
                ...attachmentClipboard,
                id: copyId,
                x: (attachmentClipboard.x ?? 48) + 22,
                y: (attachmentClipboard.y ?? 96) + 22,
                createdAt: Date.now(),
              };
              onUpdateNote(
                note.id,
                (prev) => ({
                  ...prev,
                  pages: prev.pages.map((p, i) =>
                    i === activePageIdxRef.current
                      ? { ...p, attachments: [...p.attachments, pasted] }
                      : p,
                  ),
                }),
                { immediate: true },
              );
              setSelectedAttachmentId(copyId);
              onToast('Pasted attachment');
            })();
            return;
          }
          if (strokeClipboard && strokeClipboard.length > 0 && mode === 'stylus') {
            e.preventDefault();
            const dup = strokeClipboard.map((s) => ({
              ...s,
              id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              points: s.points.map((pt) => ({ ...pt, x: pt.x + 20, y: pt.y + 20 })),
            }));
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  i === activePageIdxRef.current
                    ? { ...p, strokes: [...p.strokes, ...dup] }
                    : p,
                ),
              }),
              { immediate: true },
            );
            onToast(`Pasted ${dup.length} stroke(s)`);
            return;
          }
        }
      }

      // Delete strokes or selected attachment
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput && !inContentEditable) {
        if (selectedAttachmentId) {
          e.preventDefault();
          const targetId = selectedAttachmentId;
          setSelectedAttachmentId(null);
          void deleteAttachmentFromDB(targetId);
          onUpdateNote(
            note.id,
            (prev) => ({
              ...prev,
              pages: prev.pages.map((p, i) =>
                i === activePageIdxRef.current
                  ? { ...p, attachments: p.attachments.filter((a) => a.id !== targetId) }
                  : p,
              ),
            }),
            { immediate: true },
          );
          onToast('Deleted attachment');
          return;
        }
        const deleted = pageHandlesRef.current
          .get(activePageIdRef.current)
          ?.deleteSelectedStrokes();
        if (deleted) e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    applyEditorZoom,
    attachmentClipboard,
    editorZoom,
    execFormat,
    handleCanvasRedo,
    handleCanvasUndo,
    handleEditorRedo,
    handleEditorUndo,
    mode,
    note.id,
    note.pages,
    onToast,
    onUpdateNote,
    saveTypingHtml,
    selectedAttachmentId,
    strokeClipboard,
  ]);

  // Virtual keyboard scroll-into-view for Android on-screen keyboards
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onViewportResize = () => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable)
      ) {
        window.setTimeout(() => {
          activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 60);
      }
    };
    vv.addEventListener('resize', onViewportResize);
    return () => vv.removeEventListener('resize', onViewportResize);
  }, []);

  const cycleHeading = () => {
    const nextIdx = (headingIdx + 1) % HEADINGS.length;
    setHeadingIdx(nextIdx);
    execFormat('formatBlock', HEADINGS[nextIdx].tag);
    onToast(HEADINGS[nextIdx].label);
  };

  const applyFontSizePx = useCallback(
    (raw: number | string) => {
      const nextPx = clampFontSizePx(raw, fontSizePx);
      setFontSizePx(nextPx);
      setFontSizeInput(String(nextPx));
      const nearestIdx = FONT_SIZES.reduce(
        (best, val, idx) =>
          Math.abs(val - nextPx) < Math.abs(FONT_SIZES[best] - nextPx) ? idx : best,
        0,
      );
      setSizeIdx(nearestIdx);

      // Apply directly to active text selection when text is highlighted
      if (mode === 'typing') {
        restoreTypingSelection();
        const sel = window.getSelection();
        const el = getActiveTypingEl();
        if (el && sel && sel.rangeCount > 0 && !sel.isCollapsed && el.contains(sel.anchorNode)) {
          recordTypingSnapshot(activePageIdRef.current, el.innerHTML, true);
          try {
            const range = sel.getRangeAt(0);
            const span = document.createElement('span');
            span.style.fontSize = `${nextPx}px`;
            span.appendChild(range.extractContents());
            range.insertNode(span);
            sel.removeAllRanges();
            const after = document.createRange();
            after.selectNodeContents(span);
            sel.addRange(after);
            captureTypingSelection();
            saveTypingHtml();
            return;
          } catch {
            // Fall back to base page font size below
          }
        }
      }
      flushAllTypingHtml();
    },
    [captureTypingSelection, flushAllTypingHtml, fontSizePx, getActiveTypingEl, mode, recordTypingSnapshot, restoreTypingSelection, saveTypingHtml],
  );

  const openEquationCreator = useCallback(
    (equation: EquationItem | null = null, pageIndex = activePageIdxRef.current) => {
      setOpenMenu(null);
      setEquationModalState({ open: true, pageIndex, equation });
    },
    [],
  );

  const handleSaveEquation = useCallback(
    (latex: string, fontSize: number, existingId?: string) => {
      const trimmed = latex.trim();
      if (!trimmed) return;
      const targetIdx = Math.max(0, Math.min(note.pages.length - 1, equationModalState.pageIndex));
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, idx) => {
            if (idx !== targetIdx) return p;
            const list = p.equations ?? [];
            if (existingId) {
              return {
                ...p,
                equations: list.map((eq) =>
                  eq.id === existingId ? { ...eq, latex: trimmed, fontSize } : eq,
                ),
              };
            }
            const nextEq: EquationItem = {
              id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              latex: trimmed,
              x: 48 + (list.length % 4) * 20,
              y: 120 + (list.length % 5) * 32,
              fontSize,
              color: mode === 'typing' ? typingColor : currentColor,
            };
            return { ...p, equations: [...list, nextEq] };
          }),
        }),
        { immediate: true },
      );
      setEquationModalState({ open: false, pageIndex: targetIdx, equation: null });
      onToast(existingId ? 'Equation updated' : 'Equation added — drag to position');
    },
    [currentColor, equationModalState.pageIndex, mode, note.id, note.pages.length, onToast, onUpdateNote, typingColor],
  );

  const handleDeleteEquation = useCallback(
    (eqId: string) => {
      const targetIdx = equationModalState.pageIndex;
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, idx) =>
            idx === targetIdx
              ? { ...p, equations: (p.equations ?? []).filter((eq) => eq.id !== eqId) }
              : p,
          ),
        }),
        { immediate: true },
      );
      setEquationModalState({ open: false, pageIndex: targetIdx, equation: null });
      onToast('Equation removed');
    },
    [equationModalState.pageIndex, note.id, onToast, onUpdateNote],
  );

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
    const el = getActiveTypingEl();
    if (el) {
      el.focus();
      const sel = window.getSelection();
      if (sel && sel.anchorNode && el.contains(sel.anchorNode)) {
        let cur: Node | null = sel.anchorNode;
        while (cur && cur !== el) {
          if (
            cur instanceof HTMLElement &&
            /^(P|DIV|H1|H2|H3|LI|TD|TH|BLOCKQUOTE)$/.test(cur.tagName)
          ) {
            cur.style.textAlign = next;
            break;
          }
          cur = cur.parentNode;
        }
      } else if (el.firstElementChild instanceof HTMLElement) {
        el.firstElementChild.style.textAlign = next;
      } else {
        el.style.textAlign = next;
      }
    }
    execFormat(next === 'left' ? 'justifyLeft' : next === 'center' ? 'justifyCenter' : 'justifyRight');
    saveTypingHtml();
    onToast(`Aligned ${next}`);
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
        setPdfModalProgress({ active: true, fileName: file.name, currentPage: 1, totalPages: 1 });
        const startPageNum = note.pages.length + 1;
        const res = await importPdfFileAsPages(file, note.id, {
          startPageNumber: startPageNum,
          onProgress: (cur, total) => {
            setPdfModalProgress({ active: true, fileName: file.name, currentPage: cur, totalPages: total });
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
      } finally {
        setPdfModalProgress(null);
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

  const duplicateAttachment = useCallback(
    async (pageIdx: number, att: AttachmentRef) => {
      const rec = await getAttachmentFromDB(att.id);
      const nextId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (rec) {
        await saveAttachmentToDB({
          ...rec,
          id: nextId,
          createdAt: Date.now(),
        });
      }
      const nextRef: AttachmentRef = {
        ...att,
        id: nextId,
        x: (att.x ?? 48) + 24,
        y: (att.y ?? 96) + 24,
        zIndex: (att.zIndex ?? 12) + 1,
        createdAt: Date.now(),
      };
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === pageIdx ? { ...p, attachments: [...p.attachments, nextRef] } : p,
          ),
        }),
        { immediate: true },
      );
      setSelectedAttachmentId(nextId);
      onToast('Duplicated attachment');
    },
    [note.id, onToast, onUpdateNote],
  );

  const applyCroppedAttachment = useCallback(
    async (pageIdx: number, att: AttachmentRef, croppedBlob: Blob, crop: AttachmentCrop) => {
      const existing = await getAttachmentFromDB(att.id);
      const nextId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveAttachmentToDB({
        id: nextId,
        noteId: note.id,
        pageId: existing?.pageId ?? note.pages[pageIdx]?.id ?? '',
        kind: att.kind,
        name: att.name,
        mimeType: 'image/png',
        size: croppedBlob.size,
        blob: croppedBlob,
        createdAt: Date.now(),
      });
      await deleteAttachmentFromDB(att.id);
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) =>
            i === pageIdx
              ? {
                  ...p,
                  attachments: p.attachments.map((a) =>
                    a.id === att.id
                      ? { ...a, id: nextId, mimeType: 'image/png', size: croppedBlob.size, crop, height: undefined }
                      : a,
                  ),
                }
              : p,
          ),
        }),
        { immediate: true },
      );
      setSelectedAttachmentId(nextId);
      setCropTarget(null);
      onToast('Image cropped');
    },
    [note.id, note.pages, onToast, onUpdateNote],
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
      onToast('Saved PDF to Documents/SilverNote');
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

      {/* True Floating Top Pill Toolbar Overlay (title moved above Page 1; no One-Hand button) */}
      <header
        className={`pointer-events-none absolute top-0 inset-x-0 w-full max-w-full flex items-center safe-header-pad safe-system-top z-30 min-w-0 ${
          isLandscapeMobile ? 'pb-1 gap-2 flex-nowrap justify-center' : 'pb-gutter-sm'
        } ${
          useThumbDock
            ? 'justify-between gap-2 flex-nowrap'
            : 'flex-wrap sm:flex-nowrap justify-center gap-2 sm:gap-gutter-sm'
        }`}
      >
        {/* Standalone Back Button */}
        <button
          type="button"
          aria-label="Back to library"
          onClick={handleBackClick}
          className={`pointer-events-auto rounded-full bg-dark-surface-container/86 backdrop-blur-2xl backdrop-saturate-150 border border-white/12 shadow-lg flex items-center justify-center shrink-0 text-dark-primary hover:bg-dark-surface-container-highest transition-colors ${
            isLandscapeMobile ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
          }`}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Compact Page & Save Status Pill (editable note title now lives cleanly above Page 1) */}
        <div
          className={`pointer-events-auto flex items-center gap-2 px-3 rounded-full bg-dark-surface-container/82 backdrop-blur-2xl backdrop-saturate-150 border border-white/12 shadow-lg shrink-0 ${
            useThumbDock ? 'h-10 mr-auto' : isLandscapeMobile ? 'h-9' : 'h-11'
          }`}
        >
          <span className="font-mono text-[11px] sm:text-xs text-dark-on-surface-variant tabular-nums whitespace-nowrap">
            {mode === 'reading'
              ? `Reading · ${visiblePageIdx + 1}/${note.pages.length}`
              : `${visiblePageIdx + 1} / ${note.pages.length}`}
          </span>
          <span
            title={
              saveStatus === 'saving'
                ? 'Saving changes...'
                : saveStatus === 'error'
                  ? 'Save error'
                  : 'All changes saved'
            }
            aria-label={
              saveStatus === 'saving'
                ? 'Saving changes'
                : saveStatus === 'error'
                  ? 'Save error'
                  : 'Saved'
            }
            className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
              saveStatus === 'saving'
                ? 'bg-ink-yellow animate-pulse'
                : saveStatus === 'error'
                  ? 'bg-ink-red'
                  : 'bg-emerald-400/80'
            }`}
          />
        </div>

        {/* Right-side compact controls (Fixed Undo/Redo in thumb-dock mode across BOTH modes + Icon-Only Mode Switcher) */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {useThumbDock && mode !== 'reading' && (
            <div
              role="group"
              aria-label="Undo and redo"
              className="h-10 flex items-center gap-0.5 px-1 rounded-full bg-dark-surface-container/86 backdrop-blur-2xl border border-white/12 shadow-lg shrink-0"
            >
              <button
                type="button"
                aria-label="Undo"
                title="Undo (15 versions kept)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={handleEditorUndo}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/10"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                title="Redo (15 versions kept)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={handleEditorRedo}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/10"
              >
                <Redo2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Icon-Only Mode Switcher Container (Stylus | Typing | Reading) */}
          <div
            role="group"
            aria-label="Editor mode switcher"
            className={`flex items-center gap-0.5 px-1 rounded-full bg-dark-surface-container/86 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 shadow-lg shrink-0 ${
              useThumbDock ? 'h-10' : isLandscapeMobile ? 'h-9' : 'h-11 gap-1'
            }`}
          >
            <button
              type="button"
              aria-label="Stylus drawing mode"
              aria-pressed={mode === 'stylus'}
              title="Stylus mode"
              onClick={() => handleSwitchMode('stylus')}
              className={`rounded-full flex items-center justify-center shrink-0 transition-colors duration-state-change ${
                useThumbDock ? 'h-8 w-8' : isLandscapeMobile ? 'h-7 w-7' : 'h-9 w-9'
              } ${
                mode === 'stylus'
                  ? 'bg-dark-surface-container-highest/95 text-dark-primary shadow-sm ring-1 ring-white/15'
                  : 'text-dark-on-surface-variant hover:text-dark-primary'
              }`}
            >
              <PenTool className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Typing editor mode"
              aria-pressed={mode === 'typing'}
              title="Typing mode"
              onClick={() => {
                handleSwitchMode('typing');
                window.setTimeout(() => getActiveTypingEl()?.focus(), 60);
              }}
              className={`rounded-full flex items-center justify-center shrink-0 transition-colors duration-state-change ${
                useThumbDock ? 'h-8 w-8' : isLandscapeMobile ? 'h-7 w-7' : 'h-9 w-9'
              } ${
                mode === 'typing'
                  ? 'bg-dark-surface-container-highest/95 text-dark-primary shadow-sm ring-1 ring-white/15'
                  : 'text-dark-on-surface-variant hover:text-dark-primary'
              }`}
            >
              <Keyboard className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reading mode"
              aria-pressed={mode === 'reading'}
              title="Reading mode"
              onClick={enterReadingMode}
              className={`rounded-full flex items-center justify-center shrink-0 transition-colors duration-state-change ${
                useThumbDock ? 'h-8 w-8' : isLandscapeMobile ? 'h-7 w-7' : 'h-9 w-9'
              } ${
                mode === 'reading'
                  ? 'bg-dark-surface-container-highest/95 text-dark-primary shadow-sm ring-1 ring-white/15'
                  : 'text-dark-on-surface-variant hover:text-dark-primary'
              }`}
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Compact Structure, Style & Theme Pill (moves cleanly above Page 1 on portrait mobile) */}
          {!useThumbDock && (
            <div
              role="group"
              aria-label="Structure and style controls"
              className={`flex items-center gap-0.5 px-1 rounded-full bg-dark-surface-container/86 backdrop-blur-2xl backdrop-saturate-150 border border-white/12 shadow-lg shrink-0 ${
                isLandscapeMobile ? 'h-9' : 'h-11'
              }`}
            >
              <button
                type="button"
                aria-label="Toggle outline table of contents"
                aria-pressed={outlineOpen}
                title="Outline (TOC)"
                onClick={() => {
                  setOutlineOpen((v) => !v);
                  setStylePopoverOpen(false);
                  setThemePopoverOpen(false);
                }}
                className={`rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isLandscapeMobile ? 'h-7 w-7' : 'h-8 w-8'
                } ${outlineOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'}`}
              >
                <ListTree className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Semantic heading and text styles"
                aria-pressed={stylePopoverOpen}
                title="Semantic Styles (H1–H3)"
                onClick={() => {
                  setStylePopoverOpen((v) => !v);
                  setThemePopoverOpen(false);
                }}
                className={`rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isLandscapeMobile ? 'h-7 w-7' : 'h-8 w-8'
                } ${stylePopoverOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'}`}
              >
                <TypeIcon className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Theme palette and copy format"
                aria-pressed={themePopoverOpen}
                title="Theme & Copy Format"
                onClick={() => {
                  setCanPasteFormat(hasCopiedFormat());
                  setThemePopoverOpen((v) => !v);
                  setStylePopoverOpen(false);
                }}
                className={`rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isLandscapeMobile ? 'h-7 w-7' : 'h-8 w-8'
                } ${themePopoverOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'}`}
              >
                <Palette className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={isPageless ? 'Switch to paged layout' : 'Switch to pageless infinite scroll'}
                aria-pressed={isPageless}
                title={isPageless ? 'Pageless mode (tap for paged)' : 'Paged mode (tap for pageless)'}
                onClick={handleTogglePageMode}
                className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isPageless ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'
                }`}
              >
                {isPageless ? (
                  <ScrollText className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <FileText className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label="Insert structured block"
                title="Insert Block (/)"
                onClick={() => setBlockPickerOpen(true)}
                className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 text-ink-blue hover:bg-ink-blue/15 transition-colors"
              >
                <PlusSquare className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* ACTIVE TOOLS PILL (Desktop, Tablet & Landscape Mobile; moves to dual-row bottom thumb dock on portrait mobile) */}
        {mode !== 'reading' && !useThumbDock && (
          <div className="pointer-events-auto relative min-w-0 max-w-full w-full sm:w-auto flex items-center rounded-full bg-dark-surface-container/84 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 shadow-lg overflow-hidden animate-toolbar-in">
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
                className={`${isLandscapeMobile ? 'h-10 gap-1.5 px-2.5' : 'h-12 gap-gutter-sm px-gutter-md'} w-full overflow-x-auto no-scrollbar touch-pan-x scroll-smooth flex items-center`}
              >
                {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'undoRedo') && (
                  <div
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'undoRedo') }}
                    className="flex items-center gap-gutter-xs shrink-0"
                  >
                    <button
                      type="button"
                      aria-label="Undo"
                      title="Undo (15 versions kept)"
                      onClick={handleEditorUndo}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
                    >
                      <Undo2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Redo"
                      title="Redo (15 versions kept)"
                      onClick={handleEditorRedo}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
                    >
                      <Redo2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

            <span className="h-5 w-px bg-dark-outline-variant shrink-0 hidden" aria-hidden="true" />

            {/* Customizable Toolbar Swatches (updates active Pen, Highlighter, Laser, or Tape color) */}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'swatches') && (
            <div
              style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'swatches') }}
              className="flex items-center gap-gutter-sm shrink-0"
              role="group"
              aria-label="Ink color"
            >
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
                const isSelected = activeHex.toUpperCase() === normalizedSw;
                return (
                  <button
                    key={`${normalizedSw}-${idx}`}
                    type="button"
                    aria-label={`Toolbar color button ${idx + 1}: ${normalizedSw}`}
                    title={`Button ${idx + 1} (${normalizedSw}) · Tap to use, tap again or double-click to change color`}
                    onClick={() => {
                      setActiveColorSlot(idx);
                      if (isSelected) {
                        setOpenMenu((m) => (m === 'colour' ? null : 'colour'));
                      } else {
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
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      setActiveColorSlot(idx);
                      setOpenMenu('colour');
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActiveColorSlot(idx);
                      setOpenMenu('colour');
                    }}
                    className={`w-5 h-5 rounded-full border border-white/25 transition-transform ${
                      isSelected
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
                onClick={() => {
                  setOpenMenu((m) => (m === 'colour' ? null : 'colour'));
                }}
                className="w-5 h-5 rounded-full rainbow-swatch border border-white/30 hover:scale-110 transition-transform"
              />
            </div>
            )}

            {/* Primary Stylus Modes: Pen / Highlighter / Laser / Tape / Eraser */}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'pen') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'pen') }}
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
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'highlighter') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'highlighter') }}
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
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'laser') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'laser') }}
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
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'tape') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'tape') }}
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
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'eraser') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'eraser') }}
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
            )}

            {/* Stroke Widths */}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'width') && (
            <div
              style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'width') }}
              className="flex items-center gap-gutter-xs shrink-0"
              role="group"
              aria-label="Stroke width"
            >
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
            )}

            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'lasso') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'lasso') }}
                type="button"
                aria-label="Lasso select"
                title="Lasso selection"
                onClick={() => setDrawingTool('lasso')}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  drawingTool === 'lasso' ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <LassoSelectIcon className="w-4 h-4" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'shapes') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'shapes') }}
                type="button"
                aria-label="Shapes"
                onClick={() => {
                  setDrawingTool('shape');
                  setOpenMenu((m) => (m === 'shapes' ? null : 'shapes'));
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  drawingTool === 'shape' ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <Shapes className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'equation') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'equation') }}
                type="button"
                aria-label="Insert LaTeX equation"
                title="Equation creator (LaTeX)"
                onClick={() => openEquationCreator()}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Sigma className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'attach') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'attach') }}
                type="button"
                aria-label="Attach file"
                onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'link') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'link') }}
                type="button"
                aria-label="Insert link"
                onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'inkLayer') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'inkLayer') }}
                type="button"
                aria-label="Toggle ink layer"
                title={inkLayerVisible ? 'Hide ink layer' : 'Show ink layer'}
                onClick={() => {
                  setInkLayerVisible((v) => !v);
                  onToast(inkLayerVisible ? 'Ink layer hidden' : 'Ink layer visible');
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  inkLayerVisible ? 'text-dark-on-surface' : 'text-dark-on-surface-variant opacity-55'
                }`}
              >
                {inkLayerVisible ? (
                  <Layers className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'pageSorter') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'pageSorter') }}
                type="button"
                aria-label="Page sorter"
                onClick={() => setPageSorterOpen((v) => !v)}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  pageSorterOpen ? 'bg-dark-surface-container-highest text-ink-blue' : 'text-dark-on-surface'
                }`}
              >
                <FileStack className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'voice') && (
              <div
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'voice') }}
                className="flex items-center gap-gutter-xs shrink-0"
              >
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
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'canvasLock') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'canvasLock') }}
                type="button"
                aria-label={canvasLocked ? 'Unlock zoom & scroll' : 'Lock zoom & scroll'}
                title={
                  canvasLocked
                    ? 'Zoom & scroll locked (drawing still enabled)'
                    : 'Lock zoom & scroll while drawing'
                }
                onClick={() => {
                  setCanvasLocked((v) => !v);
                  onToast(
                    canvasLocked
                      ? 'Zoom & scroll unlocked'
                      : 'Zoom & scroll locked — drawing stays enabled',
                  );
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  canvasLocked ? 'text-ink-blue bg-dark-surface-container-highest' : 'text-dark-on-surface'
                }`}
              >
                {canvasLocked ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Unlock className="w-4 h-4" aria-hidden="true" />}
              </button>
            )}
            {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'share') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'share') }}
                type="button"
                aria-label="Share note"
                onClick={() => void handleShare()}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <div style={{ order: 999 }} className="flex items-center shrink-0">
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
                className={`${isLandscapeMobile ? 'h-10 gap-1.5 px-2.5' : 'h-12 gap-gutter-sm px-gutter-md'} w-full overflow-x-auto no-scrollbar touch-pan-x scroll-smooth flex items-center`}
              >
                {isToolbarItemVisible(appSettings?.typingToolbarItems, 'undoRedo') && (
                  <div
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'undoRedo') }}
                    className="flex items-center gap-gutter-xs shrink-0"
                  >
                    <button
                      type="button"
                      aria-label="Undo"
                      title="Undo (15 versions kept)"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        captureTypingSelection();
                      }}
                      onClick={handleEditorUndo}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
                    >
                      <Undo2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Redo"
                      title="Redo (15 versions kept)"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        captureTypingSelection();
                      }}
                      onClick={handleEditorRedo}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-highest"
                    >
                      <Redo2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

            {/* Clean B / I / U + Single Text Color Dot + Highlight + Color Wheel */}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'textStyle') && (
            <div
              style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'textStyle') }}
              className="flex items-center gap-gutter-xs shrink-0"
            >
              <button
                type="button"
                aria-label="Bold"
                title="Bold (Ctrl+B)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('bold')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
              >
                <Bold className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Italic"
                title="Italic (Ctrl+I)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('italic')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
              >
                <Italic className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Underline"
                title="Underline (Ctrl+U)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('underline')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
              >
                <Underline className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="h-4 w-px bg-dark-outline-variant/60 mx-0.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                aria-label={`Text color ${typingColor}`}
                title={`Apply text color (${typingColor})`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('foreColor', typingColor)}
                className="w-7 h-7 rounded-full flex items-center justify-center border border-white/25 hover:scale-105 transition-transform"
                style={{ backgroundColor: typingColor }}
              />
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
                title="Custom text & highlight colour wheel"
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
            </div>
            )}

            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'listsAndAlign') && (
            <div
              style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'listsAndAlign') }}
              className="flex items-center gap-gutter-xs shrink-0"
            >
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
            )}

            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'typography') && (
            <div
              style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'typography') }}
              className="flex items-center gap-gutter-sm shrink-0"
            >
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

              <div className="px-2 py-0.5 rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-primary flex items-center gap-1.5 whitespace-nowrap">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={cycleFontFamily}
                  className="font-label text-label-md hover:text-dark-secondary px-1"
                >
                  {FONT_FAMILIES[fontIdx]?.split(' ')[0] ?? 'Font'}
                </button>
                <span className="h-3.5 w-px bg-dark-outline-variant" aria-hidden="true" />
                <button
                  type="button"
                  aria-label="Decrease font size"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyFontSizePx(fontSizePx - 1)}
                  className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white/10"
                >
                  <Minus className="w-3 h-3" aria-hidden="true" />
                </button>
                <input
                  type="number"
                  aria-label="Font size in pixels"
                  min={MIN_FONT_SIZE_PX}
                  max={MAX_FONT_SIZE_PX}
                  value={fontSizeInput}
                  onMouseDown={() => captureTypingSelection()}
                  onFocus={() => captureTypingSelection()}
                  onChange={(e) => setFontSizeInput(e.target.value)}
                  onBlur={() => applyFontSizePx(fontSizeInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyFontSizePx(fontSizeInput);
                    }
                  }}
                  className="w-10 text-center bg-white/[0.06] rounded-md px-0.5 py-0.5 font-mono text-mono-sm tabular-nums text-dark-primary border border-transparent focus:border-ink-blue focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="font-mono text-[10px] text-dark-on-surface-variant">px</span>
                <button
                  type="button"
                  aria-label="Increase font size"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyFontSizePx(fontSizePx + 1)}
                  className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white/10"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
            )}

            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'superscript') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'superscript') }}
                type="button"
                aria-label="Superscript"
                title="Superscript"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={() => execFormat('superscript')}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Superscript className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'equation') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'equation') }}
                type="button"
                aria-label="Insert LaTeX equation"
                title="Equation creator (LaTeX)"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => openEquationCreator()}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Sigma className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'table') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'table') }}
                type="button"
                aria-label="Insert table"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureTypingSelection();
                }}
                onClick={insertTable}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Table className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'attach') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'attach') }}
                type="button"
                aria-label="Attach file"
                onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'link') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'link') }}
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
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'voice') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'voice') }}
                type="button"
                aria-label="Voice recording"
                onClick={() => void toggleRecording()}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  isRecording ? 'text-ink-red bg-ink-red/15' : 'text-dark-on-surface'
                }`}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'inkLayer') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'inkLayer') }}
                type="button"
                aria-label="Toggle ink layer"
                title={inkLayerVisible ? 'Hide ink layer' : 'Show ink layer'}
                onClick={() => setInkLayerVisible((v) => !v)}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-dark-surface-container-highest ${
                  inkLayerVisible ? 'text-dark-on-surface' : 'text-dark-on-surface-variant opacity-55'
                }`}
              >
                {inkLayerVisible ? (
                  <Layers className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'pageSorter') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'pageSorter') }}
                type="button"
                aria-label="Page sorter"
                onClick={() => setPageSorterOpen((v) => !v)}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <FileStack className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {isToolbarItemVisible(appSettings?.typingToolbarItems, 'share') && (
              <button
                style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'share') }}
                type="button"
                aria-label="Share document"
                onClick={() => void handleShare()}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-dark-surface-container-highest"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <div style={{ order: 999 }} className="flex items-center shrink-0">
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

      {/* Floating Contextual Table Editor Toolbar */}
      {mode === 'typing' && activeTableCtx && (
        <div
          role="toolbar"
          aria-label="Table editing tools"
          onMouseDown={(e) => e.preventDefault()}
          className={`fixed left-1/2 -translate-x-1/2 z-30 max-w-[96vw] overflow-x-auto no-scrollbar flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-white/15 shadow-[0_14px_34px_rgba(0,0,0,0.55)] animate-menu-in ${
            useThumbDock ? 'bottom-[138px]' : 'bottom-16 sm:bottom-6'
          }`}
        >
          <span className="font-mono text-[10px] text-dark-on-surface-variant px-1.5 flex items-center gap-1 shrink-0">
            <Table className="w-3 h-3 text-ink-blue" aria-hidden="true" />
            Table
          </span>
          <button
            type="button"
            onClick={() => {
              addTableRow(activeTableCtx, 'above');
              saveTypingHtml();
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-dark-on-surface hover:bg-white/10 whitespace-nowrap flex items-center gap-1"
          >
            <Rows2 className="w-3 h-3" aria-hidden="true" />+ Above
          </button>
          <button
            type="button"
            onClick={() => {
              addTableRow(activeTableCtx, 'below');
              saveTypingHtml();
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-dark-on-surface hover:bg-white/10 whitespace-nowrap"
          >
            + Row
          </button>
          <button
            type="button"
            onClick={() => {
              deleteTableRow(activeTableCtx);
              saveTypingHtml();
              setActiveTableCtx(null);
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-ink-red/90 hover:bg-ink-red/10 whitespace-nowrap"
          >
            − Row
          </button>
          <span className="w-px h-4 bg-white/15" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              addTableColumn(activeTableCtx, 'left');
              saveTypingHtml();
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-dark-on-surface hover:bg-white/10 whitespace-nowrap flex items-center gap-1"
          >
            <Columns2 className="w-3 h-3" aria-hidden="true" />+ Left
          </button>
          <button
            type="button"
            onClick={() => {
              addTableColumn(activeTableCtx, 'right');
              saveTypingHtml();
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-dark-on-surface hover:bg-white/10 whitespace-nowrap"
          >
            + Col
          </button>
          <button
            type="button"
            onClick={() => {
              deleteTableColumn(activeTableCtx);
              saveTypingHtml();
              setActiveTableCtx(null);
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-ink-red/90 hover:bg-ink-red/10 whitespace-nowrap"
          >
            − Col
          </button>
          <span className="w-px h-4 bg-white/15" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              toggleTableHeaderRow(activeTableCtx);
              saveTypingHtml();
            }}
            className="px-2 py-1 rounded-full text-[11px] font-label text-ink-blue hover:bg-white/10 whitespace-nowrap"
          >
            Header
          </button>
          <button
            type="button"
            aria-label="Delete table"
            onClick={() => {
              deleteTable(activeTableCtx);
              saveTypingHtml();
              setActiveTableCtx(null);
              onToast('Deleted table');
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-red hover:bg-ink-red/15 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Floating Link Action & Web Preview Card */}
      {mode === 'typing' && activeLinkEl && (appSettings?.showLinksInNotes ?? true) && (() => {
        const rawHref = activeLinkEl.getAttribute('href') ?? '';
        const safeHref = sanitizeHrefUrl(rawHref);
        const preview = appSettings?.showWebPreviews ? parseWebPreviewMeta(rawHref) : null;
        return (
          <div
            role="toolbar"
            aria-label="Hyperlink actions"
            className={`fixed left-1/2 -translate-x-1/2 z-40 max-w-[92vw] flex flex-col gap-2 px-3.5 py-2.5 rounded-2xl bg-dark-surface-container/95 backdrop-blur-2xl border border-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.6)] animate-menu-in ${
              useThumbDock ? 'bottom-[138px]' : 'bottom-20'
            }`}
          >
            {preview && (
              <div className="flex items-start gap-2.5 pb-1.5 border-b border-white/10">
                <div className="w-8 h-8 rounded-lg bg-ink-blue/15 text-ink-blue flex items-center justify-center shrink-0 mt-0.5 font-mono text-[11px] font-bold uppercase">
                  {preview.host.slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <span className="text-[13px] font-semibold text-dark-primary truncate">
                    {preview.titleGuess}
                  </span>
                  <span className="text-[11px] font-mono text-dark-on-surface-variant truncate">
                    {preview.protocol} · {preview.host}
                    {preview.pathSummary !== '/' ? preview.pathSummary : ''}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-ink-blue shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-mono text-dark-on-surface-variant max-w-[180px] truncate">
                {safeHref || rawHref}
              </span>
              {safeHref && (
                <a
                  href={safeHref}
                  target={safeHref.startsWith('#') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded-full text-[11px] font-label text-ink-blue hover:bg-white/10 flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  Open
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setLinkText(activeLinkEl.textContent ?? '');
                  setLinkUrl(rawHref || 'https://');
                  setOpenMenu('link');
                }}
                className="px-2 py-0.5 rounded-full text-[11px] font-label text-dark-on-surface hover:bg-white/10"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  const textNode = document.createTextNode(activeLinkEl.textContent ?? '');
                  activeLinkEl.parentNode?.replaceChild(textNode, activeLinkEl);
                  setActiveLinkEl(null);
                  saveTypingHtml();
                  onToast('Removed link');
                }}
                className="px-2 py-0.5 rounded-full text-[11px] font-label text-ink-red hover:bg-ink-red/10"
              >
                Remove
              </button>
            </div>
          </div>
        );
      })()}

      {/* Active In-App Eyedropper Banner */}
      {eyedropperActive && (
        <div className="fixed top-[120px] sm:top-[76px] left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-ink-blue/50 shadow-xl animate-menu-in">
          <Pipette className="w-4 h-4 text-ink-blue" aria-hidden="true" />
          <span className="font-label text-label-md text-dark-primary">
            Tap anywhere on page to sample color
          </span>
          <button
            type="button"
            onClick={() => setEyedropperActive(false)}
            className="px-2.5 py-0.5 rounded-full bg-white/10 text-dark-on-surface text-[11px] font-label hover:bg-white/20"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Full-Bleed Continuous Multi-Page Swipe/Scroll Workspace (scrolls under floating toolbar) */}
      <div
        ref={scrollViewportRef}
        data-editor-scroll="true"
        onTouchStart={canvasLocked ? undefined : handleWorkspaceTouchStart}
        onTouchMove={canvasLocked ? undefined : handleWorkspaceTouchMove}
        onTouchEnd={canvasLocked ? undefined : finishPullGesture}
        onTouchCancel={() => setPullClamped(0)}
        onWheel={(e) => {
          if (canvasLocked || e.ctrlKey || e.metaKey) return;
          handleWorkspaceWheel(e);
        }}
        className={`w-full h-full flex-1 min-h-0 z-10 overscroll-contain ${
          appSettings?.hideScrollBarWhileEditing && mode !== 'reading' ? 'no-scrollbar' : ''
        } ${
          canvasLocked ? 'touch-none' : 'touch-pan-x touch-pan-y'
        } ${
          useThumbDock
            ? 'pt-[calc(max(env(safe-area-inset-top,0px),10px)+54px)] pb-[calc(max(env(safe-area-inset-bottom,0px),10px)+142px)] px-2 sm:px-4'
            : isLandscapeMobile
              ? 'pt-[calc(max(env(safe-area-inset-top,0px),6px)+50px)] pb-[calc(max(env(safe-area-inset-bottom,0px),8px)+38px)] px-[max(env(safe-area-inset-left,0px),14px)] pr-[max(env(safe-area-inset-right,0px),14px)]'
              : 'safe-editor-scroll-pad'
        } ${
          canvasLocked
            ? `overflow-hidden flex flex-col gap-5 ${
                Math.abs(editorZoom - 1) > 0.01 || isHorizontalPages ? 'items-start' : 'items-center'
              }`
            : isHorizontalPages
              ? 'overflow-x-auto overflow-y-auto snap-x snap-mandatory flex items-start gap-gutter-lg'
              : Math.abs(editorZoom - 1) > 0.01
                ? 'overflow-auto flex flex-col items-start gap-5'
                : 'overflow-y-auto overflow-x-hidden flex flex-col items-center gap-5'
        }`}
      >
        <div
          className={isHorizontalPages ? 'shrink-0' : 'w-full flex justify-center'}
          style={
            Math.abs(editorZoom - 1) > 0.01 && effectiveZoomBaseWidth > 0 && zoomContentSize.height > 0
              ? {
                  width: `${Math.round(effectiveZoomBaseWidth * editorZoom)}px`,
                  height: `${Math.round(zoomContentSize.height * editorZoom)}px`,
                  minWidth: `${Math.round(effectiveZoomBaseWidth * editorZoom)}px`,
                  marginLeft: isHorizontalPages ? undefined : 'auto',
                  marginRight: isHorizontalPages ? undefined : 'auto',
                }
              : undefined
          }
        >
          <div
            ref={zoomContentRef}
            className={
              isHorizontalPages && !isPageless
                ? 'flex flex-nowrap gap-5 items-stretch max-w-none w-max'
                : note.scrollDirection === 'two-page' && !isPageless
                  ? 'w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch'
                  : (note.pageOrientation ?? 'vertical') === 'horizontal' && !isPageless
                    ? 'w-full max-w-6xl flex flex-col gap-4'
                    : isPageless
                      ? 'w-full flex flex-col gap-3'
                      : 'w-full max-w-4xl flex flex-col gap-4'
            }
            style={{
              ...(isPageless ? { maxWidth: pagelessWidthPreset.cssMaxWidth } : {}),
              ...(Math.abs(editorZoom - 1) > 0.01
                ? {
                    width: isHorizontalPages && !isPageless
                      ? 'max-content'
                      : effectiveZoomBaseWidth > 0
                        ? `${effectiveZoomBaseWidth}px`
                        : undefined,
                    transform: `scale(${editorZoom})`,
                    transformOrigin: 'top left',
                  }
                : {}),
            }}
          >
            {isPageless && inkPagelessInfo.shouldWarn && !inkPagelessNoticeDismissed && (
              <div className="rounded-xl px-3.5 py-2 bg-amber-500/12 border border-amber-400/35 text-amber-200 text-xs flex items-center justify-between gap-2">
                <span>
                  Pageless view preserves all {inkPagelessInfo.totalStrokes} ink stroke(s) across {inkPagelessInfo.pagesWithInk} pages inside their original page anchors.
                </span>
                <button
                  type="button"
                  onClick={() => setInkPagelessNoticeDismissed(true)}
                  className="shrink-0 font-semibold underline hover:opacity-80"
                >
                  Got it
                </button>
              </div>
            )}
            {/* Separated Editable Note Title right ABOVE Page 1 (never inside top toolbar UI) */}
            {!isHorizontalPages && (
              <div
                className={`w-full flex items-end justify-between gap-3 px-2 sm:px-3 pt-1 pb-1.5 border-b border-white/10 ${
                  note.scrollDirection === 'two-page' ? 'lg:col-span-2' : ''
                }`}
              >
                <input
                  type="text"
                  aria-label="Document title"
                  value={note.title}
                  placeholder="Untitled note"
                  onChange={(e) => {
                    const title = e.target.value;
                    onUpdateNote(note.id, (prev) => ({ ...prev, title }));
                  }}
                  onBlur={(e) => {
                    const title = e.target.value.trim() || 'Untitled note';
                    if (title !== note.title) {
                      onUpdateNote(note.id, (prev) => ({ ...prev, title }), { immediate: true });
                    }
                  }}
                  className="flex-1 min-w-0 bg-transparent border-0 p-0 font-headline text-2xl sm:text-3xl font-bold tracking-tight text-dark-primary placeholder:text-dark-on-surface-variant/45 focus:outline-none"
                />
                <span className="shrink-0 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-dark-on-surface-variant/65 pb-1">
                  {saveStatus === 'saving'
                    ? 'Saving...'
                    : saveStatus === 'error'
                      ? 'Save error'
                      : `${note.pages.length} ${note.pages.length === 1 ? 'page' : 'pages'}`}
                </span>
              </div>
            )}
            {/* Portrait Mobile Structure & Style Bar (cleanly below title so top header never clips) */}
            {useThumbDock && !isHorizontalPages && (
              <div
                role="group"
                aria-label="Structure and style controls"
                className="w-full flex items-center justify-between gap-2 px-2 pb-0.5"
              >
                <div className="flex items-center gap-0.5 px-1 h-9 rounded-full bg-dark-surface-container/82 backdrop-blur-xl border border-white/10 shadow-sm">
                  <button
                    type="button"
                    aria-label="Toggle outline table of contents"
                    aria-pressed={outlineOpen}
                    title="Outline (TOC)"
                    onClick={() => {
                      setOutlineOpen((v) => !v);
                      setStylePopoverOpen(false);
                      setThemePopoverOpen(false);
                    }}
                    className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      outlineOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    <ListTree className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Semantic heading and text styles"
                    aria-pressed={stylePopoverOpen}
                    title="Semantic Styles (H1–H3)"
                    onClick={() => {
                      setStylePopoverOpen((v) => !v);
                      setThemePopoverOpen(false);
                    }}
                    className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      stylePopoverOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Theme palette and copy format"
                    aria-pressed={themePopoverOpen}
                    title="Theme & Copy Format"
                    onClick={() => {
                      setCanPasteFormat(hasCopiedFormat());
                      setThemePopoverOpen((v) => !v);
                      setStylePopoverOpen(false);
                    }}
                    className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      themePopoverOpen ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPageless ? 'Switch to paged layout' : 'Switch to pageless infinite scroll'}
                    aria-pressed={isPageless}
                    title={isPageless ? 'Pageless mode' : 'Paged mode'}
                    onClick={handleTogglePageMode}
                    className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isPageless ? 'bg-ink-blue/25 text-ink-blue' : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    {isPageless ? (
                      <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Insert structured block"
                  onClick={() => setBlockPickerOpen(true)}
                  className="h-9 px-3 rounded-full bg-ink-blue/18 border border-ink-blue/30 text-ink-blue text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <PlusSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Block
                </button>
              </div>
            )}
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
                  fontSize={fontSizePx}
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
                  editorZoom={editorZoom}
                  selectedAttachmentId={selectedAttachmentId}
                  onSelectAttachment={setSelectedAttachmentId}
                  onCropAttachment={(pIdx, att) => setCropTarget({ pageIndex: pIdx, att })}
                  onCopyAttachment={(att) => {
                    setAttachmentClipboard(att);
                    onToast('Copied attachment (Ctrl+V to paste)');
                  }}
                  onCutAttachment={(pIdx, att) => {
                    setAttachmentClipboard(att);
                    setSelectedAttachmentId(null);
                    onUpdateNote(
                      note.id,
                      (prev) => ({
                        ...prev,
                        pages: prev.pages.map((p, i) =>
                          i === pIdx
                            ? { ...p, attachments: p.attachments.filter((a) => a.id !== att.id) }
                            : p,
                        ),
                      }),
                      { immediate: true },
                    );
                    onToast('Cut attachment (Ctrl+V to paste)');
                  }}
                  onDuplicateAttachment={(pIdx, att) => void duplicateAttachment(pIdx, att)}
                  onActiveTableChange={setActiveTableCtx}
                  onActiveLinkChange={setActiveLinkEl}
                  eyedropperActive={eyedropperActive}
                  onEyedropperPick={(hex) => {
                    setEyedropperActive(false);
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
                    } else {
                      setCurrentColor(hex);
                    }
                    onToast(`Picked color ${hex}`);
                  }}
                  onCopyStrokes={(strokes) => setStrokeClipboard(strokes)}
                  onCutStrokes={(strokes) => {
                    setStrokeClipboard(strokes);
                    onToast(`Cut ${strokes.length} stroke(s)`);
                  }}
                  onEditEquation={(pIdx, eq) => openEquationCreator(eq, pIdx)}
                  onTypingSnapshot={recordTypingSnapshot}
                  appSettings={appSettings}
                  onQuickSelectTool={(tool) => setDrawingTool(tool)}
                  onQuickSelectColor={(hex) => {
                    if (drawingTool === 'highlighter') {
                      setHighlighterConfig((prev) => ({ ...prev, color: hex }));
                    } else if (drawingTool === 'tape') {
                      setTapeConfig((prev) => ({ ...prev, mode: 'color', pattern: 'solid', color: hex }));
                    } else {
                      setCurrentColor(hex);
                    }
                  }}
                  onConvertStrokesToText={handleConvertStrokesToText}
                  allNoteBlocks={allNoteBlocks}
                  onSaveBlockTemplate={handleSaveBlockTemplate}
                  onSlashTrigger={() => setBlockPickerOpen(true)}
                  isPageless={isPageless}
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

      {/* ==================== DUAL-ROW THUMB DOCK (Mobile & One-Hand DeX Mode) ==================== */}
      {useThumbDock && mode !== 'reading' && navBarHiddenByInk && appSettings?.hideNavigationBarWhileHandwriting && (
        <button
          type="button"
          aria-label="Swipe up or tap to show navigation toolbar"
          onClick={() => setNavBarHiddenByInk(false)}
          onTouchStart={(e) => {
            navSwipeStartYRef.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(e) => {
            const startY = navSwipeStartYRef.current;
            const curY = e.touches[0]?.clientY;
            if (startY !== null && typeof curY === 'number' && startY - curY > 18) {
              navSwipeStartYRef.current = null;
              setNavBarHiddenByInk(false);
            }
          }}
          onTouchEnd={() => {
            navSwipeStartYRef.current = null;
          }}
          className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-dark-surface-container/75 backdrop-blur-xl border border-white/15 text-[11px] font-label text-dark-on-surface-variant hover:text-dark-primary shadow-lg flex items-center gap-1.5"
        >
          <span className="w-8 h-1 rounded-full bg-white/40 inline-block" aria-hidden="true" />
          <span>Show tools</span>
        </button>
      )}
      {useThumbDock && mode !== 'reading' && !(navBarHiddenByInk && appSettings?.hideNavigationBarWhileHandwriting) && (
        <div
          role="toolbar"
          aria-label={mode === 'stylus' ? 'Stylus thumb dock' : 'Typing thumb dock'}
          className="fixed bottom-[max(env(safe-area-inset-bottom,0px),10px)] left-1/2 -translate-x-1/2 z-30 w-[min(96vw,520px)] flex flex-col items-stretch gap-2 pointer-events-none transition-all duration-200"
        >
          {/* UPPER ROW: High-density scrollable quick-property strip */}
          {mode === 'stylus' ? (
            <div className="pointer-events-auto flex items-center justify-between gap-1 h-11 px-2.5 rounded-full bg-dark-surface-container/88 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-x-auto no-scrollbar">
              {/* Swatches + Color Wheel */}
              {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'swatches') && (
              <>
              <div className="flex items-center gap-1.5 shrink-0 pl-0.5">
                {toolbarSwatches.map((hex, slotIdx) => {
                  const activeHex =
                    drawingTool === 'highlighter'
                      ? highlighterConfig.color
                      : drawingTool === 'tape'
                        ? tapeConfig.color
                        : currentColor;
                  const isActive =
                    activeColorSlot === slotIdx && activeHex.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={`${slotIdx}-${hex}`}
                      type="button"
                      aria-label={`Color swatch ${slotIdx + 1}: ${hex}`}
                      onClick={() => {
                        setActiveColorSlot(slotIdx);
                        if (drawingTool === 'highlighter') {
                          setHighlighterConfig((prev) => ({ ...prev, color: hex }));
                        } else if (drawingTool === 'tape') {
                          setTapeConfig((prev) => ({ ...prev, mode: 'color', pattern: 'solid', color: hex }));
                        } else {
                          setCurrentColor(hex);
                        }
                      }}
                      className={`w-[22px] h-[22px] rounded-full shrink-0 transition-transform active:scale-90 ${
                        isActive ? 'ring-2 ring-white ring-offset-1 ring-offset-dark-surface-container scale-105' : 'border border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
                <button
                  type="button"
                  aria-label="Open color wheel picker"
                  onClick={() => setOpenMenu((m) => (m === 'colour' ? null : 'colour'))}
                  className="w-[22px] h-[22px] rounded-full rainbow-swatch border border-white/30 shrink-0 hover:scale-105 transition-transform"
                />
              </div>

              <span className="w-px h-4 bg-white/12 shrink-0" aria-hidden="true" />
              </>
              )}

              {/* Lock Zoom/Scroll + Compact Zoom (Undo/Redo now fixed in top header for both modes) */}
              <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'canvasLock') && (
                <button
                  type="button"
                  aria-label={canvasLocked ? 'Unlock zoom & scroll' : 'Lock zoom & scroll'}
                  onClick={() => {
                    setCanvasLocked((v) => !v);
                    onToast(
                      canvasLocked
                        ? 'Zoom & scroll unlocked'
                        : 'Zoom & scroll locked — drawing stays enabled',
                    );
                  }}
                  className={`w-7 h-7 rounded-full flex items-center justify-center ${
                    canvasLocked ? 'bg-ink-blue/20 text-ink-blue' : 'text-dark-on-surface hover:bg-white/10'
                  }`}
                >
                  {canvasLocked ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
                )}
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => applyEditorZoom(stepEditorZoom(editorZoom, 'out'))}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:bg-white/10"
                >
                  <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Reset zoom to 100%"
                  onClick={() => applyEditorZoom(1)}
                  className="px-1 h-6 rounded-full font-mono text-[10px] tabular-nums text-dark-primary hover:bg-white/10"
                >
                  {Math.round(editorZoom * 100)}%
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => applyEditorZoom(stepEditorZoom(editorZoom, 'in'))}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:bg-white/10"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            showTypingStyleRow && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="pointer-events-auto flex items-center gap-1.5 h-11 px-2.5 rounded-full bg-dark-surface-container/88 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-x-auto no-scrollbar"
              >
                <button
                  type="button"
                  onClick={cycleHeading}
                  className="px-2.5 h-7 rounded-full bg-white/[0.06] border border-white/10 text-[12px] font-label text-dark-primary flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {HEADINGS[headingIdx]?.label ?? 'Body'}
                  <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-0.5 px-1.5 h-7 rounded-full bg-white/[0.06] border border-white/10 shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease font size"
                    onClick={() => applyFontSizePx(fontSizePx - 1)}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10"
                  >
                    <Minus className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <input
                    type="number"
                    aria-label="Font size"
                    min={MIN_FONT_SIZE_PX}
                    max={MAX_FONT_SIZE_PX}
                    value={fontSizeInput}
                    onMouseDown={() => captureTypingSelection()}
                    onFocus={() => captureTypingSelection()}
                    onChange={(e) => setFontSizeInput(e.target.value)}
                    onBlur={() => applyFontSizePx(fontSizeInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        applyFontSizePx(fontSizeInput);
                      }
                    }}
                    className="w-9 text-center bg-transparent font-mono text-[11px] tabular-nums text-dark-primary focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    aria-label="Increase font size"
                    onClick={() => applyFontSizePx(fontSizePx + 1)}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Cycle font family"
                  onClick={cycleFontFamily}
                  className="px-2 h-7 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-label text-dark-on-surface whitespace-nowrap shrink-0"
                >
                  {FONT_FAMILIES[fontIdx]?.split(' ')[0] ?? 'Font'}
                </button>
                <span className="w-px h-4 bg-white/12 shrink-0" aria-hidden="true" />
                <button type="button" aria-label="Bold" onClick={() => execFormat('bold')} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Italic" onClick={() => execFormat('italic')} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Underline" onClick={() => execFormat('underline')} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="w-px h-4 bg-white/12 shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  aria-label={`Text color ${typingColor}`}
                  onClick={() => execFormat('foreColor', typingColor)}
                  className="w-6 h-6 rounded-full shrink-0 border border-white/25"
                  style={{ backgroundColor: typingColor }}
                />
                <button
                  type="button"
                  aria-label="Highlight text"
                  onClick={() => execFormat('hiliteColor', typingHighlightColor)}
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 border border-white/15"
                  style={{ backgroundColor: typingHighlightColor, color: '#131313' }}
                >
                  <HighlighterToolIcon className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Text and highlight colour picker"
                  onClick={() => {
                    captureTypingSelection();
                    setOpenMenu((m) => (m === 'colour' ? null : 'colour'));
                  }}
                  className="w-6 h-6 rounded-full rainbow-swatch border border-white/30 shrink-0"
                />
                <button type="button" aria-label="Text alignment" onClick={cycleAlign} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  {alignMode === 'center' ? <AlignCenter className="w-3.5 h-3.5" /> : alignMode === 'right' ? <AlignRight className="w-3.5 h-3.5" /> : <AlignLeft className="w-3.5 h-3.5" />}
                </button>
                <button type="button" aria-label="Superscript" onClick={() => execFormat('superscript')} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Superscript className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Insert LaTeX equation" onClick={() => openEquationCreator()} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Sigma className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Insert table" onClick={insertTable} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Table className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Insert link" onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))} className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10 shrink-0">
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          )}

          {/* LOWER ROW: Main frosted glass action dock (horizontally scrollable for maximum tools) */}
          <div className="pointer-events-auto flex items-center gap-1 h-[54px] px-1.5 rounded-full bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)]">
            {mode === 'stylus' ? (
              <>
                <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'pen') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'pen') }}
                    type="button"
                    aria-label="Pen tool"
                    onClick={() => {
                      if (drawingTool === 'pen') setOpenMenu((m) => (m === 'pen' ? null : 'pen'));
                      else setDrawingTool('pen');
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'pen' ? 'bg-white/12 text-ink-red ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <PenStyleIcon penType={penType} className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'highlighter') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'highlighter') }}
                    type="button"
                    aria-label="Highlighter tool"
                    onClick={() => {
                      if (drawingTool === 'highlighter') setOpenMenu((m) => (m === 'highlighter' ? null : 'highlighter'));
                      else setDrawingTool('highlighter');
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'highlighter' ? 'bg-white/12 text-ink-yellow ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <HighlighterToolIcon className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'eraser') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'eraser') }}
                    type="button"
                    aria-label="Eraser tool"
                    onClick={() => {
                      if (drawingTool === 'eraser') setOpenMenu((m) => (m === 'eraser' ? null : 'eraser'));
                      else setDrawingTool('eraser');
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'eraser' ? 'bg-white/12 text-dark-primary ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <EraserToolIcon className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'lasso') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'lasso') }}
                    type="button"
                    aria-label="Lasso select"
                    onClick={() => setDrawingTool('lasso')}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'lasso' ? 'bg-white/12 text-ink-blue ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <LassoSelectIcon className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'laser') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'laser') }}
                    type="button"
                    aria-label="Laser pointer"
                    onClick={() => {
                      if (drawingTool === 'laser') setOpenMenu((m) => (m === 'laser' ? null : 'laser'));
                      else setDrawingTool('laser');
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'laser' ? 'bg-white/12 text-ink-red ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <LaserPointerIcon className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'tape') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'tape') }}
                    type="button"
                    aria-label="Tape tool"
                    onClick={() => {
                      if (drawingTool === 'tape') setOpenMenu((m) => (m === 'tape' ? null : 'tape'));
                      else setDrawingTool('tape');
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'tape' ? 'bg-white/12 text-ink-yellow ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <MaskingTapeIcon className="w-5 h-5" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'shapes') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'shapes') }}
                    type="button"
                    aria-label="Shapes"
                    onClick={() => setOpenMenu((m) => (m === 'shapes' ? null : 'shapes'))}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      drawingTool === 'shape' ? 'bg-white/12 text-ink-blue ring-1 ring-white/15' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <Shapes className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'equation') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'equation') }}
                    type="button"
                    aria-label="Insert LaTeX equation"
                    onClick={() => openEquationCreator()}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <Sigma className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'attach') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'attach') }}
                    type="button"
                    aria-label="Attach"
                    onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <Paperclip className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'voice') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.stylusToolbarItems, 'voice') }}
                    type="button"
                    aria-label="Record audio"
                    onClick={() => void toggleRecording()}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      isRecording ? 'bg-ink-red/20 text-ink-red animate-pulse' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-0.5 pl-1 border-l border-white/12">
                  {isToolbarItemVisible(appSettings?.stylusToolbarItems, 'pageSorter') && (
                  <button
                    type="button"
                    aria-label="Page sorter"
                    onClick={() => setPageSorterOpen((v) => !v)}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <FileStack className="w-4.5 h-4.5" aria-hidden="true" />
                  </button>
                  )}
                  <button
                    type="button"
                    aria-label="More options"
                    onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <MoreVertical className="w-4.5 h-4.5" aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                  {isToolbarItemVisible(appSettings?.typingToolbarItems, 'textStyle') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'textStyle') }}
                    type="button"
                    aria-label="Toggle text formatting row"
                    aria-pressed={showTypingStyleRow}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowTypingStyleRow((v) => !v)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-title text-[15px] font-bold transition-all ${
                      showTypingStyleRow ? 'bg-white/12 text-dark-primary ring-1 ring-white/15' : 'text-dark-on-surface-variant hover:bg-white/10'
                    }`}
                  >
                    Aa
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.typingToolbarItems, 'listsAndAlign') && (
                  <>
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'listsAndAlign') }}
                    type="button"
                    aria-label="Insert checklist item"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={insertChecklistItem}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <CheckSquare className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'listsAndAlign') }}
                    type="button"
                    aria-label="Bullet list"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormat('insertUnorderedList')}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <List className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'listsAndAlign') }}
                    type="button"
                    aria-label="Numbered list"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormat('insertOrderedList')}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <ListOrdered className="w-5 h-5" aria-hidden="true" />
                  </button>
                  </>
                  )}
                  {isToolbarItemVisible(appSettings?.typingToolbarItems, 'attach') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'attach') }}
                    type="button"
                    aria-label="Attach"
                    onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <Paperclip className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                  {isToolbarItemVisible(appSettings?.typingToolbarItems, 'voice') && (
                  <button
                    style={{ order: getToolbarItemOrderIndex(appSettings?.typingToolbarItems, 'voice') }}
                    type="button"
                    aria-label="Record audio"
                    onClick={() => void toggleRecording()}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      isRecording ? 'bg-ink-red/20 text-ink-red animate-pulse' : 'text-dark-on-surface hover:bg-white/10'
                    }`}
                  >
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  </button>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-0.5 pl-1 border-l border-white/12">
                  {isToolbarItemVisible(appSettings?.typingToolbarItems, 'pageSorter') && (
                  <button
                    type="button"
                    aria-label="Page sorter"
                    onClick={() => setPageSorterOpen((v) => !v)}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <FileStack className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>
                  )}
                  <button
                    type="button"
                    aria-label="More options"
                    onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-dark-on-surface hover:bg-white/10"
                  >
                    <MoreVertical className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Right Floating Zoom Pill (Full DeX desktop mode or Reading mode) */}
      {(!useThumbDock || mode === 'reading') && (
        <div
          role="group"
          aria-label="Page zoom controls"
          className="fixed safe-bottom-right z-30 flex items-center gap-0.5 p-1 rounded-full bg-dark-surface-container/90 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]"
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
      )}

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
          <button
            type="button"
            onClick={() => openEquationCreator()}
            className="w-full py-2 rounded-full bg-white/[0.08] border border-white/12 text-dark-primary font-label text-label-md hover:bg-white/[0.14] transition-all"
          >
            Open LaTeX Equation Creator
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
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com, mailto:..., or #page-1"
            className="w-full px-3 py-2 rounded-xl bg-dark-surface-container-low border border-dark-outline-variant/60 text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
          />
          <button
            type="button"
            onClick={() => {
              const safeUrl = sanitizeHrefUrl(linkUrl);
              if (!safeUrl) {
                onToast('Enter a valid https://, mailto:, or #anchor URL');
                return;
              }
              const safeLabel = (linkText || safeUrl).replace(/[<>]/g, '');
              if (activeLinkEl) {
                activeLinkEl.setAttribute('href', safeUrl);
                activeLinkEl.textContent = safeLabel;
                setActiveLinkEl(null);
                saveTypingHtml();
                onToast('Updated link');
              } else {
                const targetAttr = safeUrl.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"';
                execFormat('insertHTML', `<a href="${safeUrl}"${targetAttr}>${safeLabel}</a> `);
                onToast('Inserted link');
              }
              setLinkText('');
              setLinkUrl('https://');
              setOpenMenu(null);
            }}
            className="w-full py-2 rounded-full bg-ink-blue text-dark-surface-container font-label text-label-md hover:brightness-110 transition-all"
          >
            {activeLinkEl ? 'Update link' : 'Insert link'}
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
          onOpenAdvancedSettings={onOpenAdvancedSettings}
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
          onToggleLock={() => {
            if (!note.locked && !lockPolicy.enabled && onUpdateLockPolicy) {
              setLockSecurityOpen(true);
              onToast('Set up a password or biometric to lock notes');
              return;
            }
            const nextLocked = !note.locked;
            onUpdateNote(note.id, (prev) => ({ ...prev, locked: nextLocked }), { immediate: true });
            onToast(
              nextLocked
                ? 'Note locked — password/biometric required to open'
                : 'Note unlocked',
            );
          }}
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
          activeSlotIndex={activeColorSlot}
          onSelectSlot={setActiveColorSlot}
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
          onRequestCanvasEyedropper={() => {
            setOpenMenu(null);
            setEyedropperActive(true);
          }}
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
          attachmentUrls={attachmentUrls}
          pageBackground={note.pageBackground}
          pageTemplate={note.pageTemplate}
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

      {/* High-Resolution PDF Import Progress Screen */}
      {pdfModalProgress?.active && (
        <PdfImportModal
          fileName={pdfModalProgress.fileName}
          currentPage={pdfModalProgress.currentPage}
          totalPages={pdfModalProgress.totalPages}
        />
      )}

      {/* Interactive Image Crop Editor */}
      {cropTarget && attachmentUrls.get(cropTarget.att.id) && (
        <ImageCropModal
          imageUrl={attachmentUrls.get(cropTarget.att.id)!}
          fileName={cropTarget.att.name}
          initialCrop={cropTarget.att.crop}
          onClose={() => setCropTarget(null)}
          onApply={(blob, crop) =>
            void applyCroppedAttachment(cropTarget.pageIndex, cropTarget.att, blob, crop)
          }
        />
      )}

      {/* Note Lock Security Setup Modal */}
      {lockSecurityOpen && onUpdateLockPolicy && (
        <LockSecurityModal
          policy={lockPolicy}
          onSavePolicy={(next) => {
            onUpdateLockPolicy(next);
            if (next.enabled && !note.locked) {
              onUpdateNote(note.id, (prev) => ({ ...prev, locked: true }), { immediate: true });
            }
          }}
          onToast={onToast}
          onClose={() => setLockSecurityOpen(false)}
        />
      )}

      {/* Subtle shortcut button hint when locked */}
      {note.locked && onUpdateLockPolicy && (
        <button
          type="button"
          onClick={() => setLockSecurityOpen(true)}
          aria-label="Note lock security settings"
          className="fixed bottom-4 left-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-dark-surface-container/90 backdrop-blur-xl border border-ink-blue/35 text-ink-blue font-label text-[11px] hover:bg-dark-surface-container-highest transition-colors"
        >
          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          Locked
        </button>
      )}
      {/* LaTeX Equation Creator & Editor */}
      <EquationModal
        open={equationModalState.open}
        initialEquation={equationModalState.equation}
        onClose={() => setEquationModalState((s) => ({ ...s, open: false, equation: null }))}
        onSave={handleSaveEquation}
        onDelete={handleDeleteEquation}
      />

      {/* Live Outline Table of Contents */}
      <OutlineSidebar
        open={outlineOpen}
        headings={outlineHeadings}
        activeHeadingId={activeHeadingId}
        onSelectHeading={handleJumpToHeading}
        onClose={() => setOutlineOpen(false)}
        isCompact={useThumbDock}
      />

      {/* Semantic H1-H3 & Body Typography Popover */}
      <SemanticStylePopover
        open={stylePopoverOpen}
        styleConfig={resolvedStyleConfig}
        onUpdateStyle={handleStylePatch}
        onClose={() => setStylePopoverOpen(false)}
      />

      {/* Theme Palette, Pageless Width, WCAG Contrast & Copy Format Popover */}
      <ThemePalettePopover
        open={themePopoverOpen}
        styleConfig={resolvedStyleConfig}
        hasFolder={Boolean(note.folderId)}
        onUpdateStyle={handleStylePatch}
        onApplyToFolder={
          note.folderId && onApplyStyleToFolder
            ? (cfg) => {
                onApplyStyleToFolder(note.folderId!, cfg);
                onToast('Applied style to entire folder');
              }
            : undefined
        }
        onCopyFormat={() => {
          copyFormatToClipboard(resolvedStyleConfig);
          setCanPasteFormat(true);
          onToast('Copied note format (no text copied)');
        }}
        onPasteFormat={() => {
          const copied = readFormatFromClipboard();
          if (copied) {
            handleStylePatch(copied);
            onToast('Applied copied format');
          }
        }}
        canPasteFormat={canPasteFormat}
        onSaveAsTemplate={(name, includeBlocks) => {
          const starterBlocks = includeBlocks
            ? note.pages.flatMap((p) => p.blocks ?? []).map((b) => cloneBlockWithFreshIds(b))
            : undefined;
          const preset = createStyleTemplatePreset({
            name,
            styleConfig: resolvedStyleConfig,
            starterBlocks,
          });
          if (onSaveStyleTemplate) {
            onSaveStyleTemplate(preset);
            onToast(`Saved template "${preset.name}"`);
          }
        }}
        onClose={() => setThemePopoverOpen(false)}
      />

      {/* Slash / + Block Picker Sheet */}
      <BlockPickerSheet
        open={blockPickerOpen}
        savedBlockTemplates={savedBlockTemplates}
        onInsertBlock={handleInsertStructuredBlock}
        onDeleteSavedTemplate={handleDeleteSavedBlockTemplate}
        onClose={() => setBlockPickerOpen(false)}
      />

      {/* Mobile Soft-Keyboard Formatting Strip */}
      <MobileFormatStrip
        visible={mode === 'typing' && !blockPickerOpen && !outlineOpen}
        onFormat={(cmd) => execFormat(cmd)}
        onCycleHeading={() => {
          const tags = ['H1', 'H2', 'H3', 'P'];
          const next = (headingIdx + 1) % tags.length;
          setHeadingIdx(next);
          execFormat('formatBlock', tags[next]);
        }}
        onInsertBlock={(type) => handleInsertStructuredBlock(createDefaultBlock(type))}
        onOpenBlockPicker={() => setBlockPickerOpen(true)}
        onToggleOutline={() => setOutlineOpen((v) => !v)}
        onUndo={handleEditorUndo}
        onRedo={handleEditorRedo}
        canUndo={true}
        canRedo={true}
      />
    </div>
  );
}
