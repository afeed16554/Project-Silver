import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  Copy,
  Crop,
  Eraser,
  FileText,
  GripHorizontal,
  Highlighter,
  Mic,
  Palette,
  PenTool,
  Plus,
  Scissors,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { COVER_PALETTES, PAGE_BACKGROUND_STYLES } from '../data/seed';
import {
  eraseAreaFromStrokes,
  getSelectionBounds,
  pointHitsStroke,
  pointInPolygon,
  StrokeRenderer,
  type LaserTrailPoint,
} from '../engine/stylus/StrokeRenderer';
import { recognizeHandwritingStrokes } from '../engine/stylus/handwritingRecognizer';
import { countSyncedStrokesForRecording, formatDurationMs } from '../engine/audio/voiceRecorder';
import { StylusInputManager } from '../engine/stylus/StylusInputManager';
import { resolveButtonShortcut } from '../engine/stylus/stylusButtons';
import { stripHtmlToExcerpt } from '../store/useWorkspaceStore';
import { renderPdfPageVector } from '../engine/import/pdfImporter';
import { autoLinkifyHtml, normalizePastePlainText } from '../utils/linkAndPaste';
import { getPageLayoutMetrics, mapClientPointToLogicalCanvas } from '../utils/pageGeometry';
import { findEnclosingTableCell, type ActiveTableContext } from '../utils/tableDom';
import { sanitizeHrefUrl } from '../utils/noteSecurity';
import { MAX_UNDO_HISTORY, pushHistorySnapshot } from '../utils/history';
import { getResolvedStyleConfig, styleConfigToCssVars } from '../utils/stylePresets';
import {
  detectSlashMenuAtCaret,
  tryApplyInlineMarkdownShortcut,
  tryApplyMarkdownDivider,
  tryApplyMarkdownSpaceShortcut,
} from '../utils/markdownShortcuts';
import { BlockRenderer } from './blocks/BlockRenderer';
import type {
  AppAdvancedSettings,
  AttachmentRef,
  ButtonShortcut,
  DrawingTool,
  EditorMode,
  EquationItem,
  EraserBehavior,
  EraserConfig,
  HighlighterConfig,
  LaserConfig,
  LineStyle,
  NormalizedInputPoint,
  NoteItem,
  NotePage,
  PageBackgroundId,
  PageTemplate,
  PenType,
  ShapeKind,
  Stroke,
  StrokePoint,
  StickyNoteItem,
  StylusSettings,
  TapeConfig,
} from '../types';
import { FloatingEquationLayer } from './FloatingEquationLayer';
import { StickerIcon } from './NoteThumbnail';

export interface PageSheetHandle {
  undo: () => void;
  redo: () => void;
  deleteSelectedStrokes: () => boolean;
  flushTypingHtml: () => void;
  getTypingEl: () => HTMLDivElement | null;
  getRootEl: () => HTMLElement | null;
}

interface PageSheetProps {
  note: NoteItem;
  page: NotePage;
  pageIndex: number;
  totalPages: number;
  isActive: boolean;
  mode: EditorMode;
  drawingTool: DrawingTool;
  penType: PenType;
  shapeKind: ShapeKind;
  currentColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  lineStyle: LineStyle;
  variableThickness: boolean;
  straightenLines: boolean;
  highlighterConfig: HighlighterConfig;
  laserConfig: LaserConfig;
  tapeConfig: TapeConfig;
  eraserConfig: EraserConfig;
  canvasLocked: boolean;
  inkLayerVisible: boolean;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  stylusSettings: StylusSettings;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  attachmentUrls: Map<string, string>;
  activeRecording: { id: string; getElapsedMs: () => number } | null;
  playingAudio: { id: string; currentTimeMs: number } | null;
  onAudioPlaybackUpdate: (attId: string | null, currentTimeMs: number) => void;
  onActivatePage: (index: number) => void;
  onUpdateNote: (
    noteId: string,
    updater: (n: NoteItem) => NoteItem,
    options?: { immediate?: boolean },
  ) => void;
  onRemoveAttachment: (pageIndex: number, attId: string) => void;
  onSwitchMode: (mode: EditorMode) => void;
  onBarrelUndo: () => void;
  onAddPage: () => void;
  onDrawingStateChange: (isDrawing: boolean) => void;
  onToast: (msg: string) => void;
  onRegisterHandle: (pageId: string, handle: PageSheetHandle | null) => void;
  editorZoom?: number;
  selectedAttachmentId?: string | null;
  onSelectAttachment?: (attId: string | null) => void;
  onCropAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onCopyAttachment?: (att: AttachmentRef) => void;
  onCutAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onDuplicateAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onActiveTableChange?: (ctx: ActiveTableContext | null) => void;
  onActiveLinkChange?: (anchor: HTMLAnchorElement | null) => void;
  eyedropperActive?: boolean;
  onEyedropperPick?: (hex: string) => void;
  onCopyStrokes?: (strokes: Stroke[]) => void;
  onCutStrokes?: (strokes: Stroke[]) => void;
  onEditEquation?: (pageIndex: number, eq: EquationItem) => void;
  onTypingSnapshot?: (pageId: string, prevHtml: string) => void;
  appSettings?: AppAdvancedSettings;
  onQuickSelectTool?: (tool: DrawingTool) => void;
  onQuickSelectColor?: (hex: string) => void;
  onConvertStrokesToText?: (pageIndex: number, text: string) => void;
  allNoteBlocks?: import('../types').StructuredBlock[];
  onSaveBlockTemplate?: (block: import('../types').StructuredBlock) => void;
  onSlashTrigger?: () => void;
  isPageless?: boolean;
}

function cloneStrokes(strokes: Stroke[]): Stroke[] {
  return strokes.map((s) => ({ ...s, points: s.points.slice() }));
}

function isStylusTouch(touch: Touch): boolean {
  return (touch as Touch & { touchType?: string }).touchType === 'stylus';
}

function getTemplateStyle(tpl: PageTemplate, isLight: boolean): React.CSSProperties | undefined {
  const line = isLight ? 'rgba(68, 71, 73, 0.16)' : 'rgba(142, 145, 147, 0.16)';
  const strong = isLight ? 'rgba(68, 71, 73, 0.28)' : 'rgba(142, 145, 147, 0.28)';
  if (tpl === 'lined' || tpl === 'lined-narrow' || tpl === 'lined-wide' || tpl === 'journal') {
    const gap = tpl === 'lined-narrow' ? '22px' : tpl === 'lined-wide' ? '40px' : '30px';
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${gap} - 1px), ${line} ${gap})`,
    };
  }
  if (tpl === 'grid' || tpl === 'grid-narrow' || tpl === 'storyboard') {
    const size = tpl === 'grid-narrow' ? '20px' : tpl === 'storyboard' ? '140px' : '32px';
    return {
      backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
      backgroundSize: `${size} ${size}`,
    };
  }
  if (tpl === 'dot-grid') {
    return {
      backgroundImage: `radial-gradient(${strong} 1.2px, transparent 1.2px)`,
      backgroundSize: '24px 24px',
    };
  }
  if (tpl === 'cornell') {
    return {
      backgroundImage: `linear-gradient(to right, transparent 0, transparent 26%, ${strong} 26%, ${strong} calc(26% + 1px), transparent calc(26% + 1px)), repeating-linear-gradient(to bottom, transparent 0, transparent 29px, ${line} 30px)`,
    };
  }
  if (tpl === 'planner' || tpl === 'checklist') {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 35px, ${line} 36px)`,
    };
  }
  return undefined;
}

const STICKY_PALETTE = ['#F7E28C', '#FFD8B2', '#B5EAD7', '#C7CEEA', '#FFB7B2', '#FFFFFF'];

function StickyNoteWidget({
  st,
  pageIndex,
  noteId,
  mode,
  getContainerScale,
  onUpdateNote,
  onActivatePage,
}: {
  st: StickyNoteItem;
  pageIndex: number;
  noteId: string;
  mode: EditorMode;
  getContainerScale: () => { scale: number; width: number; height: number };
  onUpdateNote: (id: string, updater: (prev: NoteItem) => NoteItem, opts?: { immediate?: boolean }) => void;
  onActivatePage: (idx: number) => void;
}) {
  const [pos, setPos] = useState({ x: st.x, y: st.y });
  const [size, setSize] = useState({ w: st.width ?? 200, h: st.height ?? 140 });
  const [showPalette, setShowPalette] = useState(false);
  const dragRef = useRef<{ isDragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    isDragging: false,
    startX: 0,
    startY: 0,
    origX: st.x,
    origY: st.y,
  });
  const resizeRef = useRef<{ isResizing: boolean; startX: number; startY: number; origW: number; origH: number }>({
    isResizing: false,
    startX: 0,
    startY: 0,
    origW: st.width ?? 200,
    origH: st.height ?? 140,
  });

  useEffect(() => {
    setPos({ x: st.x, y: st.y });
  }, [st.x, st.y]);

  useEffect(() => {
    setSize({ w: st.width ?? 200, h: st.height ?? 140 });
  }, [st.width, st.height]);

  const commitUpdate = (patch: Partial<StickyNoteItem>) => {
    onUpdateNote(
      noteId,
      (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === pageIndex
            ? {
                ...p,
                stickyNotes: p.stickyNotes.map((x) => (x.id === st.id ? { ...x, ...patch } : x)),
              }
            : p,
        ),
      }),
      { immediate: true },
    );
  };

  const handleDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'reading') return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    dragRef.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.isDragging) return;
    e.stopPropagation();
    const { scale, width: sheetW, height: sheetH } = getContainerScale();
    const s = scale > 0 ? scale : 1;
    const dx = (e.clientX - dragRef.current.startX) / s;
    const dy = (e.clientY - dragRef.current.startY) / s;
    const maxW = sheetW > 0 ? sheetW : 800;
    const maxH = sheetH > 0 ? sheetH : 1000;
    const newX = Math.max(0, Math.min(maxW - size.w, Math.round(dragRef.current.origX + dx)));
    const newY = Math.max(0, Math.min(maxH - size.h, Math.round(dragRef.current.origY + dy)));
    setPos({ x: newX, y: newY });
  };

  const handleDragUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.isDragging) return;
    dragRef.current.isDragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    commitUpdate({ x: pos.x, y: pos.y });
  };

  const handleResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'reading') return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    resizeRef.current = {
      isResizing: true,
      startX: e.clientX,
      startY: e.clientY,
      origW: size.w,
      origH: size.h,
    };
  };

  const handleResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current.isResizing) return;
    e.stopPropagation();
    const { scale, width: sheetW, height: sheetH } = getContainerScale();
    const s = scale > 0 ? scale : 1;
    const dw = (e.clientX - resizeRef.current.startX) / s;
    const dh = (e.clientY - resizeRef.current.startY) / s;
    const maxW = sheetW > 0 ? sheetW : 800;
    const maxH = sheetH > 0 ? sheetH : 1000;
    const newW = Math.max(140, Math.min(maxW - pos.x, Math.round(resizeRef.current.origW + dw)));
    const newH = Math.max(80, Math.min(maxH - pos.y, Math.round(resizeRef.current.origH + dh)));
    setSize({ w: newW, h: newH });
  };

  const handleResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current.isResizing) return;
    resizeRef.current.isResizing = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    commitUpdate({ width: size.w, height: size.h });
  };

  return (
    <div
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${size.w}px`,
        height: `${size.h}px`,
        backgroundColor: st.color || '#F7E28C',
      }}
      className="absolute z-20 rounded-xl p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-slate-900 flex flex-col gap-1 border border-black/10 select-none group transition-shadow hover:shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
    >
      {/* Drag handle header bar */}
      <div
        onPointerDown={handleDragDown}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragUp}
        onPointerCancel={handleDragUp}
        className="flex items-center justify-between pb-1 border-b border-black/10 cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
        title="Drag header to move sticky note"
      >
        <div className="flex items-center gap-1.5 opacity-70">
          <GripHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <StickyNote className="w-3 h-3" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase font-bold tracking-wider">Note</span>
        </div>
        {mode !== 'reading' && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Change sticky note color"
              onClick={(e) => {
                e.stopPropagation();
                setShowPalette((p) => !p);
              }}
              className="w-5 h-5 rounded-full flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-black/10 transition-colors"
            >
              <Palette className="w-3 h-3 text-slate-800" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Delete sticky note"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateNote(
                  noteId,
                  (prev) => ({
                    ...prev,
                    pages: prev.pages.map((p, i) =>
                      i === pageIndex
                        ? { ...p, stickyNotes: p.stickyNotes.filter((x) => x.id !== st.id) }
                        : p,
                    ),
                  }),
                  { immediate: true },
                );
              }}
              className="w-5 h-5 rounded-full flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-black/10 transition-colors"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Color picker chips popup */}
      {showPalette && mode !== 'reading' && (
        <div className="flex items-center gap-1.5 p-1 bg-white/95 rounded-full shadow-md border border-black/15 shrink-0 z-30 animate-menu-in">
          {STICKY_PALETTE.map((palHex) => (
            <button
              key={palHex}
              type="button"
              aria-label={`Color ${palHex}`}
              onClick={(e) => {
                e.stopPropagation();
                commitUpdate({ color: palHex });
                setShowPalette(false);
              }}
              className={`w-4 h-4 rounded-full border border-black/20 hover:scale-110 transition-transform ${
                st.color === palHex ? 'ring-2 ring-slate-800' : ''
              }`}
              style={{ backgroundColor: palHex }}
            />
          ))}
        </div>
      )}

      {/* Textarea */}
      <textarea
        readOnly={mode === 'reading'}
        value={st.text}
        onFocus={() => onActivatePage(pageIndex)}
        onChange={(e) => {
          const val = e.target.value;
          onUpdateNote(noteId, (prev) => ({
            ...prev,
            pages: prev.pages.map((p, i) =>
              i === pageIndex
                ? {
                    ...p,
                    stickyNotes: p.stickyNotes.map((x) => (x.id === st.id ? { ...x, text: val } : x)),
                  }
                : p,
            ),
          }));
        }}
        onBlur={(e) => {
          const val = e.target.value;
          commitUpdate({ text: val });
        }}
        placeholder="Type note here..."
        className="w-full flex-1 min-h-0 bg-transparent border-0 p-1 text-sm leading-snug font-sans resize-none focus:outline-none placeholder-slate-600/50"
      />

      {/* Bottom-right Corner Resize Handle */}
      {mode !== 'reading' && (
        <div
          onPointerDown={handleResizeDown}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeUp}
          onPointerCancel={handleResizeUp}
          title="Drag corner to resize sticky note"
          aria-label="Resize sticky note"
          className="absolute bottom-0 right-0 w-5 h-5 flex items-center justify-center cursor-se-resize touch-none select-none opacity-50 hover:opacity-100 text-slate-800"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="pointer-events-none">
            <path d="M9 1L1 9M9 5L5 9M9 9H9.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

function FloatingAttachmentLayer({
  att,
  url,
  idx,
  totalCount,
  pageIndex,
  noteId,
  mode,
  selected,
  audioElsRef,
  pageStrokes,
  getContainerScale,
  onSelect,
  onActivatePage,
  onUpdateNote,
  onAudioPlaybackUpdate,
  onRemoveAttachment,
  onCropAttachment,
  onCopyAttachment,
  onCutAttachment,
  onDuplicateAttachment,
  onReorderZ,
}: {
  att: AttachmentRef;
  url: string | undefined;
  idx: number;
  totalCount: number;
  pageIndex: number;
  noteId: string;
  mode: EditorMode;
  selected: boolean;
  audioElsRef: React.MutableRefObject<Map<string, HTMLAudioElement>>;
  pageStrokes: Stroke[];
  getContainerScale: () => { scale: number; width: number; height: number };
  onSelect: (attId: string | null) => void;
  onActivatePage: (idx: number) => void;
  onUpdateNote: (id: string, updater: (prev: NoteItem) => NoteItem, opts?: { immediate?: boolean }) => void;
  onAudioPlaybackUpdate: (attId: string | null, currentTimeMs: number) => void;
  onRemoveAttachment: (pageIndex: number, attId: string) => void;
  onCropAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onCopyAttachment?: (att: AttachmentRef) => void;
  onCutAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onDuplicateAttachment?: (pageIndex: number, att: AttachmentRef) => void;
  onReorderZ: (attId: string, dir: 'forward' | 'backward' | 'front' | 'back') => void;
}) {
  const defaultX = 48 + (idx % 4) * 28;
  const defaultY = 96 + (idx % 5) * 32;
  const isImage = att.kind === 'image' || att.kind === 'scan';
  const isAudio = att.kind === 'audio' || att.kind === 'recording';
  const [pos, setPos] = useState({ x: att.x ?? defaultX, y: att.y ?? defaultY });
  const [size, setSize] = useState<{ w: number; h?: number }>({
    w: att.width ?? (isImage ? 260 : 280),
    h: att.height,
  });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: att.x ?? defaultX,
    oy: att.y ?? defaultY,
  });
  const resizeRef = useRef<{
    active: boolean;
    sx: number;
    sy: number;
    ow: number;
    oh: number;
    aspect: number;
  }>({
    active: false,
    sx: 0,
    sy: 0,
    ow: att.width ?? 260,
    oh: att.height ?? 180,
    aspect: 1.4,
  });
  const rootElRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPos({ x: att.x ?? defaultX, y: att.y ?? defaultY });
  }, [att.x, att.y, defaultX, defaultY]);

  useEffect(() => {
    setSize({ w: att.width ?? (isImage ? 260 : 280), h: att.height });
  }, [att.width, att.height, isImage]);

  const commitAtt = (patch: Partial<AttachmentRef>) => {
    onUpdateNote(
      noteId,
      (prev) => ({
        ...prev,
        pages: prev.pages.map((p, i) =>
          i === pageIndex
            ? {
                ...p,
                attachments: p.attachments.map((a) => (a.id === att.id ? { ...a, ...patch } : a)),
              }
            : p,
        ),
      }),
      { immediate: true },
    );
  };

  const canInteract = mode !== 'reading';
  const zIndex = att.zIndex ?? 12 + idx;

  const startDrag = (e: React.PointerEvent) => {
    if (!canInteract) return;
    if ((e.target as HTMLElement).closest('button, a, audio')) return;
    e.stopPropagation();
    onActivatePage(pageIndex);
    onSelect(att.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
  };

  const moveDrag = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    e.stopPropagation();
    const { scale, width, height } = getContainerScale();
    const dx = (e.clientX - dragRef.current.sx) / scale;
    const dy = (e.clientY - dragRef.current.sy) / scale;
    setPos({
      x: Math.max(0, Math.min(Math.max(0, width - 64), Math.round(dragRef.current.ox + dx))),
      y: Math.max(0, Math.min(Math.max(0, height - 48), Math.round(dragRef.current.oy + dy))),
    });
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer
    }
    const { scale, width, height } = getContainerScale();
    const dx = (e.clientX - dragRef.current.sx) / scale;
    const dy = (e.clientY - dragRef.current.sy) / scale;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      commitAtt({
        x: Math.max(0, Math.min(Math.max(0, width - 64), Math.round(dragRef.current.ox + dx))),
        y: Math.max(0, Math.min(Math.max(0, height - 48), Math.round(dragRef.current.oy + dy))),
      });
    }
  };

  const startResize = (e: React.PointerEvent) => {
    if (!canInteract) return;
    e.stopPropagation();
    const rect = rootElRef.current?.getBoundingClientRect();
    const { scale } = getContainerScale();
    const currentW = size.w;
    const currentH = size.h ?? (rect ? Math.round(rect.height / scale) : 180);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resizeRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      ow: currentW,
      oh: currentH,
      aspect: currentH > 0 ? currentW / currentH : 1.4,
    };
  };

  const moveResize = (e: React.PointerEvent) => {
    if (!resizeRef.current.active) return;
    e.stopPropagation();
    const { scale } = getContainerScale();
    const dx = (e.clientX - resizeRef.current.sx) / scale;
    const dy = (e.clientY - resizeRef.current.sy) / scale;
    const nextW = Math.max(72, Math.min(920, Math.round(resizeRef.current.ow + dx)));
    if (isImage) {
      const nextH = e.shiftKey
        ? Math.max(56, Math.round(resizeRef.current.oh + dy))
        : Math.max(56, Math.round(nextW / resizeRef.current.aspect));
      setSize({ w: nextW, h: nextH });
    } else {
      setSize({ w: nextW, h: undefined });
    }
  };

  const endResize = (e: React.PointerEvent) => {
    if (!resizeRef.current.active) return;
    resizeRef.current.active = false;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer
    }
    commitAtt({ width: size.w, ...(isImage && size.h ? { height: size.h } : {}) });
  };

  return (
    <div
      ref={rootElRef}
      data-attachment-id={att.id}
      style={{
        left: pos.x,
        top: pos.y,
        width: size.w,
        ...(isImage && size.h ? { height: size.h } : {}),
        zIndex: selected ? Math.max(zIndex, 28) : zIndex,
        transform: att.rotation ? `rotate(${att.rotation}deg)` : undefined,
      }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={(e) => {
        if (!canInteract) return;
        e.stopPropagation();
        onSelect(att.id);
      }}
      className={`absolute select-none touch-none ${
        canInteract ? 'cursor-move' : 'pointer-events-auto'
      } ${
        isImage
          ? 'bg-transparent'
          : 'rounded-2xl bg-dark-surface-container/88 backdrop-blur-xl px-3 py-2 shadow-lg ring-1 ring-white/12'
      } ${selected && canInteract ? 'ring-2 ring-ink-blue rounded-sm' : ''}`}
    >
      {/* Android / Samsung Notes-style Floating Selection Action Pill */}
      {selected && canInteract && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute -top-11 left-0 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.55)] z-40 whitespace-nowrap animate-menu-in"
        >
          {onCutAttachment && (
            <button
              type="button"
              title="Cut"
              aria-label="Cut attachment"
              onClick={() => onCutAttachment(pageIndex, att)}
              className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {onCopyAttachment && (
            <button
              type="button"
              title="Copy"
              aria-label="Copy attachment"
              onClick={() => onCopyAttachment(att)}
              className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {onDuplicateAttachment && (
            <button
              type="button"
              title="Duplicate"
              aria-label="Duplicate attachment"
              onClick={() => onDuplicateAttachment(pageIndex, att)}
              className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {isImage && onCropAttachment && (
            <button
              type="button"
              title="Crop image"
              aria-label="Crop attachment"
              onClick={() => onCropAttachment(pageIndex, att)}
              className="w-7 h-7 rounded-full flex items-center justify-center text-ink-blue hover:bg-white/12"
            >
              <Crop className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {totalCount > 1 && (
            <>
              <span className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                title="Bring to front"
                aria-label="Bring to front"
                onClick={() => onReorderZ(att.id, 'front')}
                className="w-6 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
              >
                <ChevronsUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Bring forward"
                aria-label="Bring forward"
                onClick={() => onReorderZ(att.id, 'forward')}
                className="w-6 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Send backward"
                aria-label="Send backward"
                onClick={() => onReorderZ(att.id, 'backward')}
                className="w-6 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Send to back"
                aria-label="Send to back"
                onClick={() => onReorderZ(att.id, 'back')}
                className="w-6 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
              >
                <ChevronsDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}
          <span className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />
          <button
            type="button"
            title="Delete"
            aria-label={`Remove ${att.name}`}
            onClick={() => {
              onSelect(null);
              onRemoveAttachment(pageIndex, att.id);
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-red hover:bg-ink-red/15"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Borderless Image / Scan content */}
      {isImage && url && (
        <img
          src={url}
          alt={att.name}
          draggable={false}
          className="w-full h-full object-contain block pointer-events-none"
        />
      )}

      {/* Compact Audio pill */}
      {isAudio && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-dark-primary truncate flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-ink-blue shrink-0" aria-hidden="true" />
              {att.name}
            </span>
          </div>
          {url && (
            <audio
              ref={(el) => {
                if (el) audioElsRef.current.set(att.id, el);
                else audioElsRef.current.delete(att.id);
              }}
              controls
              preload="metadata"
              src={url}
              onPlay={(e) => onAudioPlaybackUpdate(att.id, e.currentTarget.currentTime * 1000)}
              onTimeUpdate={(e) => {
                if (!e.currentTarget.paused) {
                  onAudioPlaybackUpdate(att.id, e.currentTarget.currentTime * 1000);
                }
              }}
              onSeeked={(e) => {
                if (!e.currentTarget.paused) {
                  onAudioPlaybackUpdate(att.id, e.currentTarget.currentTime * 1000);
                }
              }}
              onPause={() => onAudioPlaybackUpdate(null, 0)}
              onEnded={() => onAudioPlaybackUpdate(null, 0)}
              className="w-full h-8"
            />
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-dark-on-surface-variant">
            <span>{typeof att.durationMs === 'number' ? formatDurationMs(att.durationMs) : 'Audio'}</span>
            {(() => {
              const syncedCount = countSyncedStrokesForRecording(pageStrokes, att.id);
              if (syncedCount === 0) return null;
              return (
                <span className="px-1.5 py-0.5 rounded-full bg-ink-blue/20 text-ink-blue font-label text-[10px]">
                  {syncedCount} synced
                </span>
              );
            })()}
          </div>
        </div>
      )}

      {/* Compact PDF pill */}
      {att.kind === 'pdf' && (
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-label-md text-dark-primary truncate flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-ink-red shrink-0" aria-hidden="true" />
            {att.name}
          </span>
          {url && (
            <a
              href={url}
              download={att.name}
              onClick={(e) => e.stopPropagation()}
              className="font-label text-[11px] text-ink-blue underline shrink-0"
            >
              {Math.round(att.size / 1024)} KB
            </a>
          )}
        </div>
      )}

      {/* Subtle corner resize handle when selected */}
      {selected && canInteract && (
        <button
          type="button"
          aria-label="Resize attachment"
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-ink-blue border-2 border-white shadow-md cursor-nwse-resize touch-none"
        />
      )}
    </div>
  );
}

function PageSheetInner({
  note,
  page,
  pageIndex,
  totalPages,
  isActive,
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
  canvasLocked,
  inkLayerVisible,
  fontFamily,
  fontSize,
  lineHeight,
  stylusSettings,
  saveStatus,
  attachmentUrls,
  activeRecording,
  playingAudio,
  onAudioPlaybackUpdate,
  onActivatePage,
  onUpdateNote,
  onRemoveAttachment,
  onSwitchMode,
  onBarrelUndo,
  onAddPage,
  onDrawingStateChange,
  onToast,
  onRegisterHandle,
  editorZoom = 1,
  selectedAttachmentId = null,
  onSelectAttachment,
  onCropAttachment,
  onCopyAttachment,
  onCutAttachment,
  onDuplicateAttachment,
  onActiveTableChange,
  onActiveLinkChange,
  eyedropperActive = false,
  onEyedropperPick,
  onCopyStrokes,
  onCutStrokes,
  onEditEquation,
  onTypingSnapshot,
  appSettings,
  onQuickSelectTool,
  onQuickSelectColor,
  onConvertStrokesToText,
  allNoteBlocks,
  onSaveBlockTemplate,
  onSlashTrigger,
  isPageless = false,
}: PageSheetProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfVectorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const typingRef = useRef<HTMLDivElement | null>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 1000 });
  const [pdfVisible, setPdfVisible] = useState(false);
  const [pdfVectorReady, setPdfVectorReady] = useState(false);
  const [lassoBounds, setLassoBounds] = useState<{ minX: number; minY: number; maxX: number; maxY: number; count: number } | null>(null);
  const [selectedEqId, setSelectedEqId] = useState<string | null>(null);
  const [quickToolsPopup, setQuickToolsPopup] = useState<{ x: number; y: number } | null>(null);
  const prevHoverBtnRef = useRef(false);

  const inputMgrRef = useRef(new StylusInputManager());
  const rendererRef = useRef(new StrokeRenderer());

  const strokesRef = useRef<Stroke[]>(page.strokes);
  const undoStackRef = useRef<Stroke[][]>([]);
  const redoStackRef = useRef<Stroke[][]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const predictedPointsRef = useRef<StrokePoint[]>([]);
  const smoothedPtRef = useRef<{ x: number; y: number } | null>(null);
  const cachedBoundsRef = useRef<DOMRect | null>(null);
  const activePenPointerIdRef = useRef<number | null>(null);

  const lassoPathRef = useRef<StrokePoint[]>([]);
  const selectedIdsRef = useRef<Set<string>>(new Set());
  const dragModeRef = useRef<'none' | 'move' | 'resize'>('none');
  const lastDragPtRef = useRef<{ x: number; y: number } | null>(null);
  const hoverPtRef = useRef<NormalizedInputPoint | null>(null);
  const eraserCursorRef = useRef<{ x: number; y: number } | null>(null);
  const eraserActiveRef = useRef(false);
  const eraserDirtyRef = useRef(false);
  const laserTrailRef = useRef<LaserTrailPoint[]>([]);
  const laserFadeRafRef = useRef<number | null>(null);
  const tapeDownPtRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const isDrawingRef = useRef(false);
  const overlayRafRef = useRef<number | null>(null);
  const buttonToolOverrideRef = useRef<DrawingTool | null>(null);
  const buttonPenOverrideRef = useRef<PenType | null>(null);
  const buttonShortcutRef = useRef<ButtonShortcut>('none');

  // Smooth finger-scroll state (when touch scrolling over the touch-none stylus canvas)
  const fingerScrollRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    scroller: HTMLElement | null;
  } | null>(null);
  const activeTouchPointersRef = useRef<Set<number>>(new Set());
  const momentumRafRef = useRef<number | null>(null);

  const stopMomentum = useCallback(() => {
    if (momentumRafRef.current !== null) {
      window.cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }
  }, []);

  const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

  const redrawCommitted = useCallback(() => {
    const canvas = committedCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = getDpr();
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rendererRef.current.renderCommitted(ctx, cssW, cssH, strokesRef.current);
    ctx.restore();
  }, []);

  const flushOverlayNow = useCallback(() => {
    overlayRafRef.current = null;
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = getDpr();
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;
    const selectedBounds =
      selectedIdsRef.current.size > 0
        ? getSelectionBounds(strokesRef.current, selectedIdsRef.current)
        : null;
    const now = performance.now();
    // Prune faded laser trail points automatically
    if (laserTrailRef.current.length > 0) {
      const maxAge = laserConfig.style === 'dot' ? 900 : 1350;
      laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.t < maxAge);
    }

    const effectiveTool = buttonToolOverrideRef.current ?? drawingTool;
    const showEraserCircle =
      mode === 'stylus' &&
      !canvasLocked &&
      eraserCursorRef.current !== null &&
      (eraserActiveRef.current || effectiveTool === 'eraser');

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rendererRef.current.renderOverlay(ctx, cssW, cssH, {
      activeStroke: activeStrokeRef.current,
      predictedPoints: predictedPointsRef.current,
      selectedBounds,
      lassoPath: lassoPathRef.current,
      laserTrail: laserTrailRef.current,
      laserConfig,
      laserNow: now,
      hoverPoint: isDrawingRef.current ? null : hoverPtRef.current,
      hoverColor:
        effectiveTool === 'highlighter'
          ? highlighterConfig.color
          : effectiveTool === 'tape'
            ? tapeConfig.color
            : effectiveTool === 'laser'
              ? laserConfig.color
              : currentColor,
      hoverWidth:
        effectiveTool === 'highlighter'
          ? highlighterConfig.width * 2
          : effectiveTool === 'tape'
            ? tapeConfig.width * 0.5
            : strokeWidth,
      showHover: stylusSettings.hoverPreview && mode === 'stylus' && isActive,
      eraserCursor: showEraserCircle && eraserCursorRef.current
        ? {
            x: eraserCursorRef.current.x,
            y: eraserCursorRef.current.y,
            radius: Math.max(6, eraserConfig.size * 0.5),
          }
        : null,
      audioSync: playingAudio
        ? {
            recordingId: playingAudio.id,
            playbackMs: playingAudio.currentTimeMs,
            strokes: strokesRef.current,
          }
        : null,
    });
    ctx.restore();
  }, [
    canvasLocked,
    currentColor,
    drawingTool,
    eraserConfig.size,
    highlighterConfig.color,
    highlighterConfig.width,
    isActive,
    laserConfig,
    mode,
    playingAudio,
    strokeWidth,
    stylusSettings.hoverPreview,
    tapeConfig.color,
    tapeConfig.width,
  ]);

  const scheduleOverlayRedraw = useCallback(() => {
    if (overlayRafRef.current !== null) return;
    overlayRafRef.current = window.requestAnimationFrame(flushOverlayNow);
  }, [flushOverlayNow]);

  const ensureLaserFadeLoop = useCallback(() => {
    if (laserFadeRafRef.current !== null) return;
    const tick = () => {
      flushOverlayNow();
      if (laserTrailRef.current.length > 0) {
        laserFadeRafRef.current = window.requestAnimationFrame(tick);
      } else {
        laserFadeRafRef.current = null;
      }
    };
    laserFadeRafRef.current = window.requestAnimationFrame(tick);
  }, [flushOverlayNow]);

  // Cleanup pending rAF timers on unmount
  useEffect(() => {
    return () => {
      if (overlayRafRef.current !== null) window.cancelAnimationFrame(overlayRafRef.current);
      if (laserFadeRafRef.current !== null) window.cancelAnimationFrame(laserFadeRafRef.current);
      stopMomentum();
    };
  }, [stopMomentum]);

  // Native non-passive touch guard: guarantees S Pen / active stylus NEVER triggers WebView scrolling
  useEffect(() => {
    const live = liveCanvasRef.current;
    if (!live) return;

    const onTouchStart = (ev: TouchEvent) => {
      if (mode !== 'stylus') return;
      for (let i = 0; i < ev.touches.length; i++) {
        if (isStylusTouch(ev.touches[i])) {
          ev.preventDefault();
          return;
        }
      }
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (mode !== 'stylus') return;
      if (activePenPointerIdRef.current !== null) {
        ev.preventDefault();
        return;
      }
      for (let i = 0; i < ev.touches.length; i++) {
        if (isStylusTouch(ev.touches[i])) {
          ev.preventDefault();
          return;
        }
      }
    };

    live.addEventListener('touchstart', onTouchStart, { passive: false });
    live.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      live.removeEventListener('touchstart', onTouchStart);
      live.removeEventListener('touchmove', onTouchMove);
    };
  }, [mode]);

  // Report active table context when selection moves inside the editable sheet
  useEffect(() => {
    if (!onActiveTableChange || mode !== 'typing') return;
    const handleSelection = () => {
      const el = typingRef.current;
      if (!el) return;
      const sel = window.getSelection();
      if (!sel || !sel.anchorNode || !el.contains(sel.anchorNode)) {
        return;
      }
      onActiveTableChange(findEnclosingTableCell(sel.anchorNode));
    };
    document.addEventListener('selectionchange', handleSelection);
    return () => document.removeEventListener('selectionchange', handleSelection);
  }, [mode, onActiveTableChange]);

  // Sync external stroke changes (e.g., page reset or reload) without disturbing active strokes
  useEffect(() => {
    if (!isDrawingRef.current && page.strokes !== strokesRef.current) {
      strokesRef.current = page.strokes;
      redrawCommitted();
      scheduleOverlayRedraw();
    }
  }, [page.strokes, redrawCommitted, scheduleOverlayRedraw]);

  // Sync typing HTML when unfocused or changed externally
  useEffect(() => {
    const el = typingRef.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerHTML !== page.html) {
      el.innerHTML = page.html;
    }
  }, [page.html, page.id]);

  // Redraw overlay smoothly whenever synced audio playback ticks
  useEffect(() => {
    if (playingAudio) {
      scheduleOverlayRedraw();
    } else {
      scheduleOverlayRedraw();
    }
  }, [playingAudio, scheduleOverlayRedraw]);

  // Resize DPR-aware committed + live canvases using unscaled layout dimensions (zoom-invariant)
  useEffect(() => {
    const resize = () => {
      const committed = committedCanvasRef.current;
      const live = liveCanvasRef.current;
      const sheet = sheetRef.current;
      if (!committed || !live || !sheet) return;
      const cssW = Math.max(1, sheet.offsetWidth || Math.round(sheet.getBoundingClientRect().width));
      const cssH = Math.max(1, sheet.offsetHeight || Math.round(sheet.getBoundingClientRect().height));
      logicalSizeRef.current = { width: cssW, height: cssH };
      const dpr = getDpr();
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));
      if (committed.width === nextW && committed.height === nextH) return;
      committed.width = nextW;
      committed.height = nextH;
      live.width = nextW;
      live.height = nextH;
      cachedBoundsRef.current = null;
      redrawCommitted();
      flushOverlayNow();
    };
    resize();
    window.addEventListener('resize', resize);
    const ro = new ResizeObserver(resize);
    if (sheetRef.current) ro.observe(sheetRef.current);
    return () => {
      window.removeEventListener('resize', resize);
      ro.disconnect();
    };
  }, [flushOverlayNow, note.scrollDirection, page.id, redrawCommitted]);

  // Gate vector PDF rendering to sheets near the viewport
  useEffect(() => {
    if (!page.pdfSourceBlobId || !page.pdfPageNumber) return;
    const el = sheetRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setPdfVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPdfVisible(true);
        } else {
          setPdfVisible(false);
        }
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [page.pdfPageNumber, page.pdfSourceBlobId]);

  // Reset vector fade-in whenever the underlying PDF source or page changes
  useEffect(() => {
    setPdfVectorReady(false);
  }, [page.pdfPageNumber, page.pdfSourceBlobId]);

  // Re-render lossless vector PDF page at exact screen DPI × current editorZoom
  useEffect(() => {
    const sourceId = page.pdfSourceBlobId;
    const pageNum = page.pdfPageNumber;
    if (!pdfVisible || !sourceId || !pageNum) return;

    let disposed = false;
    let activeHandle: ReturnType<typeof renderPdfPageVector> | null = null;
    const timer = window.setTimeout(() => {
      const sheet = sheetRef.current;
      const canvas = pdfVectorCanvasRef.current;
      if (!sheet || !canvas || disposed) return;
      const cssW = Math.max(120, sheet.offsetWidth || Math.round(sheet.getBoundingClientRect().width));
      const cssH = Math.max(120, sheet.offsetHeight || Math.round(sheet.getBoundingClientRect().height));
      activeHandle = renderPdfPageVector(sourceId, pageNum, canvas, cssW, cssH, editorZoom);
      void activeHandle.promise.then((ok) => {
        if (!disposed && ok) setPdfVectorReady(true);
      });
    }, 90);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      activeHandle?.cancel();
    };
  }, [editorZoom, note.pageOrientation, note.pageSize, page.pdfPageNumber, page.pdfSourceBlobId, pdfVisible]);

  const commitStrokes = useCallback(
    (nextStrokes: Stroke[]) => {
      strokesRef.current = nextStrokes;
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        mode: prev.mode.includes('Stylus') ? prev.mode : 'Typing + Stylus',
        pages: prev.pages.map((p, i) => (i === pageIndex ? { ...p, strokes: nextStrokes } : p)),
      }));
    },
    [note.id, onUpdateNote, pageIndex],
  );

  const pushUndoSnapshot = useCallback(() => {
    undoStackRef.current = pushHistorySnapshot(
      undoStackRef.current,
      cloneStrokes(strokesRef.current),
      MAX_UNDO_HISTORY,
    );
    redoStackRef.current = [];
  }, []);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current = pushHistorySnapshot(
      redoStackRef.current,
      cloneStrokes(strokesRef.current),
      MAX_UNDO_HISTORY,
    );
    commitStrokes(prev);
    redrawCommitted();
    scheduleOverlayRedraw();
  }, [commitStrokes, redrawCommitted, scheduleOverlayRedraw]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current = pushHistorySnapshot(
      undoStackRef.current,
      cloneStrokes(strokesRef.current),
      MAX_UNDO_HISTORY,
    );
    commitStrokes(next);
    redrawCommitted();
    scheduleOverlayRedraw();
  }, [commitStrokes, redrawCommitted, scheduleOverlayRedraw]);

  const deleteSelectedStrokes = useCallback(() => {
    if (selectedIdsRef.current.size === 0) return false;
    pushUndoSnapshot();
    const filtered = strokesRef.current.filter((s) => !selectedIdsRef.current.has(s.id));
    selectedIdsRef.current.clear();
    setLassoBounds(null);
    commitStrokes(filtered);
    redrawCommitted();
    scheduleOverlayRedraw();
    return true;
  }, [commitStrokes, pushUndoSnapshot, redrawCommitted, scheduleOverlayRedraw]);

  const syncLassoBounds = useCallback(() => {
    if (selectedIdsRef.current.size === 0) {
      setLassoBounds(null);
      return;
    }
    const b = getSelectionBounds(strokesRef.current, selectedIdsRef.current);
    setLassoBounds(b ? { ...b, count: selectedIdsRef.current.size } : null);
  }, []);

  const handleReorderAttachmentZ = useCallback(
    (attId: string, dir: 'forward' | 'backward' | 'front' | 'back') => {
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p, i) => {
            if (i !== pageIndex) return p;
            const list = p.attachments.map((a, idx) => ({
              att: a,
              z: a.zIndex ?? 12 + idx,
            }));
            const target = list.find((item) => item.att.id === attId);
            if (!target) return p;
            const zs = list.map((item) => item.z);
            const maxZ = Math.max(...zs, 12);
            const minZ = Math.min(...zs, 12);
            if (dir === 'front') target.z = maxZ + 1;
            else if (dir === 'back') target.z = Math.max(1, minZ - 1);
            else if (dir === 'forward') target.z = target.z + 2;
            else target.z = Math.max(1, target.z - 2);
            return {
              ...p,
              attachments: list.map((item) => ({ ...item.att, zIndex: item.z })),
            };
          }),
        }),
        { immediate: true },
      );
    },
    [note.id, onUpdateNote, pageIndex],
  );

  const samplePageColorAtClientPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      const sheet = sheetRef.current;
      if (!sheet) return null;
      const rect = sheet.getBoundingClientRect();
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      const normX = relX / Math.max(1, rect.width);
      const normY = relY / Math.max(1, rect.height);
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(rect.width));
      off.height = Math.max(1, Math.round(rect.height));
      const ctx = off.getContext('2d');
      if (!ctx) return null;
      // Fill base page background color
      const bgStyle = window.getComputedStyle(sheet).backgroundColor;
      ctx.fillStyle = bgStyle || '#1C1B1B';
      ctx.fillRect(0, 0, off.width, off.height);
      try {
        if (pdfVectorCanvasRef.current && pdfVectorReady) {
          ctx.drawImage(pdfVectorCanvasRef.current, 0, 0, off.width, off.height);
        }
        // Draw visible image attachments
        const imgs = sheet.querySelectorAll<HTMLImageElement>('img');
        imgs.forEach((img) => {
          if (!img.complete || img.naturalWidth === 0) return;
          const ir = img.getBoundingClientRect();
          ctx.drawImage(img, ir.left - rect.left, ir.top - rect.top, ir.width, ir.height);
        });
        if (committedCanvasRef.current) {
          ctx.drawImage(committedCanvasRef.current, 0, 0, off.width, off.height);
        }
        const px = Math.min(off.width - 1, Math.max(0, Math.round(normX * off.width)));
        const py = Math.min(off.height - 1, Math.max(0, Math.round(normY * off.height)));
        const [r, g, b] = ctx.getImageData(px, py, 1, 1).data;
        const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
      } catch {
        return null;
      }
    },
    [pdfVectorReady],
  );

  const saveTypingHtml = useCallback(
    (immediate = false) => {
      const el = typingRef.current;
      if (!el) return;
      let html = el.innerHTML;
      if (immediate && (appSettings?.showLinksInNotes ?? true)) {
        const linked = autoLinkifyHtml(html);
        if (linked !== html) {
          html = linked;
          el.innerHTML = linked;
        }
      }
      if (html === page.html) return;
      onTypingSnapshot?.(page.id, page.html);
      onUpdateNote(
        note.id,
        (prev) => ({
          ...prev,
          excerpt: pageIndex === 0 ? stripHtmlToExcerpt(html) : prev.excerpt,
          pages: prev.pages.map((p) => (p.id === page.id ? { ...p, html } : p)),
        }),
        immediate ? { immediate: true } : undefined,
      );
    },
    [appSettings?.showLinksInNotes, note.id, onTypingSnapshot, onUpdateNote, page.html, page.id, pageIndex],
  );

  useEffect(() => {
    onRegisterHandle(page.id, {
      undo: handleUndo,
      redo: handleRedo,
      deleteSelectedStrokes,
      flushTypingHtml: () => saveTypingHtml(true),
      getTypingEl: () => typingRef.current,
      getRootEl: () => sheetRef.current,
    });
    return () => onRegisterHandle(page.id, null);
  }, [deleteSelectedStrokes, handleRedo, handleUndo, onRegisterHandle, page.id, saveTypingHtml]);

  const eraseAtPoint = useCallback(
    (x: number, y: number) => {
      const behavior: EraserBehavior = stylusSettings.eraserBehavior;
      const radius = Math.max(6, eraserConfig.size * 0.5);
      const filter = {
        highlighterOnly: eraserConfig.highlighterOnly,
        tapeOnly: eraserConfig.tapeOnly,
      };
      if (behavior === 'stroke') {
        const next = strokesRef.current.filter((s) => {
          const matchesFilter =
            (!filter.highlighterOnly || s.tool === 'highlighter') &&
            (!filter.tapeOnly || s.tool === 'tape');
          if (!matchesFilter) return true;
          return !pointHitsStroke(x, y, s, radius);
        });
        if (next.length !== strokesRef.current.length) {
          strokesRef.current = next;
          eraserDirtyRef.current = true;
          redrawCommitted();
        }
      } else {
        const res = eraseAreaFromStrokes(strokesRef.current, x, y, radius, filter);
        if (res.changed) {
          strokesRef.current = res.strokes;
          eraserDirtyRef.current = true;
          redrawCommitted();
        }
      }
    },
    [
      eraserConfig.highlighterOnly,
      eraserConfig.size,
      eraserConfig.tapeOnly,
      redrawCommitted,
      stylusSettings.eraserBehavior,
    ],
  );

  const appendSmoothedPoint = (pt: NormalizedInputPoint) => {
    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    const prev = smoothedPtRef.current;
    if (!prev) {
      smoothedPtRef.current = { x: pt.x, y: pt.y };
      stroke.points.push({
        x: pt.x,
        y: pt.y,
        p: pt.pressure,
        tiltX: pt.tiltX,
        tiltY: pt.tiltY,
        twist: pt.twist,
        t: pt.timestamp,
      });
      return;
    }
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    if (dist < 0.7) return;
    // Velocity-adaptive exponential filter: calmer on slow/tiny letters, instant on fast strokes
    const alpha = Math.min(0.92, Math.max(0.42, 0.36 + dist * 0.048));
    const sx = prev.x + (pt.x - prev.x) * alpha;
    const sy = prev.y + (pt.y - prev.y) * alpha;
    smoothedPtRef.current = { x: sx, y: sy };
    stroke.points.push({
      x: sx,
      y: sy,
      p: pt.pressure,
      tiltX: pt.tiltX,
      tiltY: pt.tiltY,
      twist: pt.twist,
      t: pt.timestamp,
    });
  };

  const startMomentum = useCallback(
    (scroller: HTMLElement, vxInit: number, vyInit: number) => {
      stopMomentum();
      const horizontal = note.scrollDirection === 'horizontal';
      let vx = vxInit;
      let vy = vyInit;
      let lastTs = performance.now();

      const step = (now: number) => {
        const dt = Math.min(32, Math.max(4, now - lastTs));
        lastTs = now;
        const decay = Math.pow(0.925, dt / 16);
        vx *= decay;
        vy *= decay;

        if (horizontal) {
          if (Math.abs(vx) < 0.04) {
            momentumRafRef.current = null;
            return;
          }
          scroller.scrollLeft -= vx * dt;
        } else {
          if (Math.abs(vy) < 0.04) {
            momentumRafRef.current = null;
            return;
          }
          scroller.scrollTop -= vy * dt;
        }
        momentumRafRef.current = window.requestAnimationFrame(step);
      };

      if ((horizontal && Math.abs(vx) > 0.12) || (!horizontal && Math.abs(vy) > 0.12)) {
        momentumRafRef.current = window.requestAnimationFrame(step);
      }
    },
    [note.scrollDirection, stopMomentum],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Canvas Lock strictly locks zoom & scroll — stylus drawing ALWAYS stays enabled!
    if (mode !== 'stylus' || !inkLayerVisible) return;
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    onActivatePage(pageIndex);
    if (selectedAttachmentId && onSelectAttachment) onSelectAttachment(null);

    const isPen = e.pointerType === 'pen';
    const isTouch = e.pointerType === 'touch';

    if (isTouch) {
      activeTouchPointersRef.current.add(e.pointerId);
      // Two+ fingers: cancel single-finger scroll momentum cleanly
      if (activeTouchPointersRef.current.size > 1) {
        fingerScrollRef.current = null;
        stopMomentum();
        return;
      }
    }

    const allowFingerDraw = note.fingerDrawing && stylusSettings.fingerDrawing;

    // Dedicated Finger-Scroll path: when stylus is active OR finger drawing is disabled,
    // single-finger drags smoothly scroll the page (unless canvasLocked pins scroll/zoom).
    if (isTouch && (!allowFingerDraw || activePenPointerIdRef.current !== null)) {
      if (activePenPointerIdRef.current !== null || canvasLocked) return;
      // Ignore very large palm contacts silently
      const contactSize = Math.max(e.width || 0, e.height || 0);
      if (contactSize > 65) return;
      stopMomentum();
      const scroller = canvas.closest('[data-editor-scroll]') as HTMLElement | null;
      if (scroller) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore when synthetic/cancelled pointer is not active
        }
        fingerScrollRef.current = {
          pointerId: e.pointerId,
          lastX: e.clientX,
          lastY: e.clientY,
          lastTime: e.timeStamp || performance.now(),
          vx: 0,
          vy: 0,
          scroller,
        };
      }
      return;
    }

    if (isPen) {
      e.preventDefault();
      stopMomentum();
      fingerScrollRef.current = null;
      activePenPointerIdRef.current = e.pointerId;
    }

    const bounds = canvas.getBoundingClientRect();
    cachedBoundsRef.current = bounds;

    const mergedSettings: StylusSettings = {
      ...stylusSettings,
      fingerDrawing: allowFingerDraw,
    };

    const bundle = inputMgrRef.current.normalizeEvent(
      e.nativeEvent,
      'down',
      bounds,
      mergedSettings,
      false,
      logicalSizeRef.current,
    );
    const pt = bundle.points[0];
    if (!pt || !bundle.decision.allowDraw) {
      if (isPen) activePenPointerIdRef.current = null;
      return;
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore when synthetic/cancelled pointer is not active
    }

    const shortcut: ButtonShortcut = pt.activeButtonId
      ? resolveButtonShortcut(pt.activeButtonId, stylusSettings)
      : 'none';
    buttonShortcutRef.current = shortcut;
    buttonToolOverrideRef.current = null;
    buttonPenOverrideRef.current = null;

    if (shortcut === 'undo') {
      if (isPen) activePenPointerIdRef.current = null;
      buttonShortcutRef.current = 'none';
      onBarrelUndo();
      return;
    }
    if (shortcut === 'toggle-mode') {
      if (isPen) activePenPointerIdRef.current = null;
      buttonShortcutRef.current = 'none';
      onSwitchMode('typing');
      return;
    }

    if (shortcut === 'eraser') buttonToolOverrideRef.current = 'eraser';
    else if (shortcut === 'laser') buttonToolOverrideRef.current = 'laser';
    else if (shortcut === 'tape') buttonToolOverrideRef.current = 'tape';
    else if (shortcut === 'highlighter') buttonToolOverrideRef.current = 'highlighter';
    else if (shortcut === 'lasso') buttonToolOverrideRef.current = 'lasso';
    else if (shortcut === 'brush') {
      buttonToolOverrideRef.current = 'pen';
      buttonPenOverrideRef.current = 'brush';
    } else if (shortcut === 'pen') {
      buttonToolOverrideRef.current = 'pen';
      buttonPenOverrideRef.current = 'fountain';
    }

    const effectiveTool = buttonToolOverrideRef.current ?? drawingTool;
    const effectivePenType = buttonPenOverrideRef.current ?? penType;

    if (effectiveTool === 'eraser') {
      pushUndoSnapshot();
      eraserActiveRef.current = true;
      eraserDirtyRef.current = false;
      eraserCursorRef.current = { x: pt.x, y: pt.y };
      isDrawingRef.current = true;
      onDrawingStateChange(true);
      eraseAtPoint(pt.x, pt.y);
      scheduleOverlayRedraw();
      return;
    }

    // Laser pointer mode (fades live on overlay — never committed to strokes or PDF)
    if (effectiveTool === 'laser') {
      isDrawingRef.current = true;
      onDrawingStateChange(true);
      laserTrailRef.current = [{ x: pt.x, y: pt.y, t: performance.now() }];
      ensureLaserFadeLoop();
      return;
    }

    // Allow tapping any existing tape strip to peel/peek underneath in any drawing mode except eraser/lasso
    if (effectiveTool !== 'lasso') {
      const hitTapeIdx = [...strokesRef.current]
        .reverse()
        .findIndex((s) => s.tool === 'tape' && pointHitsStroke(pt.x, pt.y, s, 4));
      if (hitTapeIdx !== -1 && effectiveTool !== 'tape') {
        const realIdx = strokesRef.current.length - 1 - hitTapeIdx;
        const target = strokesRef.current[realIdx];
        const nextStrokes = strokesRef.current.map((s, i) =>
          i === realIdx ? { ...s, peeled: !target.peeled } : s,
        );
        commitStrokes(nextStrokes);
        redrawCommitted();
        buttonToolOverrideRef.current = null;
        buttonPenOverrideRef.current = null;
        buttonShortcutRef.current = 'none';
        if (isPen) activePenPointerIdRef.current = null;
        return;
      }
    }

    if (effectiveTool === 'lasso') {
      if (selectedIdsRef.current.size > 0) {
        const box = getSelectionBounds(strokesRef.current, selectedIdsRef.current);
        if (box) {
          if (Math.hypot(pt.x - box.maxX, pt.y - box.maxY) <= 14) {
            pushUndoSnapshot();
            dragModeRef.current = 'resize';
            lastDragPtRef.current = { x: pt.x, y: pt.y };
            isDrawingRef.current = true;
            onDrawingStateChange(true);
            return;
          }
          if (pt.x >= box.minX && pt.x <= box.maxX && pt.y >= box.minY && pt.y <= box.maxY) {
            pushUndoSnapshot();
            dragModeRef.current = 'move';
            lastDragPtRef.current = { x: pt.x, y: pt.y };
            isDrawingRef.current = true;
            onDrawingStateChange(true);
            return;
          }
        }
      }
      selectedIdsRef.current.clear();
      setLassoBounds(null);
      lassoPathRef.current = [{ x: pt.x, y: pt.y }];
      isDrawingRef.current = true;
      onDrawingStateChange(true);
      scheduleOverlayRedraw();
      return;
    }

    pushUndoSnapshot();
    isDrawingRef.current = true;
    onDrawingStateChange(true);
    const strokeTool: Stroke['tool'] =
      effectiveTool === 'shape'
        ? 'shape'
        : effectiveTool === 'highlighter'
          ? 'highlighter'
          : effectiveTool === 'tape'
            ? 'tape'
            : effectiveTool === 'fineliner'
              ? 'fineliner'
              : 'pen';

    if (strokeTool === 'tape') {
      tapeDownPtRef.current = { x: pt.x, y: pt.y, moved: false };
    } else {
      tapeDownPtRef.current = null;
    }

    smoothedPtRef.current = { x: pt.x, y: pt.y };
    predictedPointsRef.current = [];
    activeStrokeRef.current = {
      id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      color:
        strokeTool === 'highlighter'
          ? highlighterConfig.color
          : strokeTool === 'tape'
            ? tapeConfig.color
            : currentColor,
      tool: strokeTool,
      penType: strokeTool === 'pen' ? effectivePenType : strokeTool === 'fineliner' ? 'fineliner' : undefined,
      shapeKind: strokeTool === 'shape' ? shapeKind : undefined,
      lineStyle: strokeTool === 'pen' || strokeTool === 'fineliner' ? lineStyle : undefined,
      variableThickness:
        strokeTool === 'pen' || strokeTool === 'fineliner' ? variableThickness : undefined,
      highlighterShape: strokeTool === 'highlighter' ? highlighterConfig.shape : undefined,
      tapePattern:
        strokeTool === 'tape'
          ? tapeConfig.mode === 'pattern'
            ? tapeConfig.pattern
            : 'solid'
          : undefined,
      peeled: strokeTool === 'tape' ? false : undefined,
      width:
        strokeTool === 'highlighter'
          ? highlighterConfig.width
          : strokeTool === 'tape'
            ? tapeConfig.width
            : strokeWidth,
      opacity: strokeTool === 'highlighter' ? highlighterConfig.opacity : strokeOpacity,
      ...(activeRecording
        ? {
            audioRecordingId: activeRecording.id,
            audioTimeMs: activeRecording.getElapsedMs(),
          }
        : {}),
      points: [
        {
          x: pt.x,
          y: pt.y,
          p: pt.pressure,
          tiltX: pt.tiltX,
          tiltY: pt.tiltY,
          twist: pt.twist,
          t: pt.timestamp,
        },
      ],
    };

    scheduleOverlayRedraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;

    // Handle active single-finger scroll forwarding
    const fs = fingerScrollRef.current;
    if (fs && e.pointerId === fs.pointerId && e.pointerType === 'touch') {
      const now = e.timeStamp || performance.now();
      const dt = Math.max(4, now - fs.lastTime);
      const dx = e.clientX - fs.lastX;
      const dy = e.clientY - fs.lastY;
      if (fs.scroller) {
        if (note.scrollDirection === 'horizontal') {
          fs.scroller.scrollLeft -= dx;
        } else {
          fs.scroller.scrollTop -= dy;
        }
      }
      fs.vx = fs.vx * 0.4 + (dx / dt) * 0.6;
      fs.vy = fs.vy * 0.4 + (dy / dt) * 0.6;
      fs.lastX = e.clientX;
      fs.lastY = e.clientY;
      fs.lastTime = now;
      return;
    }

    // While a stylus stroke is active, ignore stray touch move events completely
    if (activePenPointerIdRef.current !== null && e.pointerId !== activePenPointerIdRef.current) {
      return;
    }

    // Always read fresh DOM bounds so zooming/panning never warps strokes or shapes
    const bounds = canvas.getBoundingClientRect();
    cachedBoundsRef.current = bounds;

    const phase = isDrawingRef.current ? 'move' : 'hover';
    const bundle = inputMgrRef.current.normalizeEvent(
      e.nativeEvent,
      phase,
      bounds,
      stylusSettings,
      true,
      logicalSizeRef.current,
    );
    const lastPt = bundle.points[bundle.points.length - 1];
    hoverPtRef.current = lastPt ?? null;

    const hoverShortcut = lastPt?.activeButtonId
      ? resolveButtonShortcut(lastPt.activeButtonId, stylusSettings)
      : 'none';

    // Quick tools: Show floating pen palette when hovering S Pen and pressing Pen barrel button
    const isHoverBarrelPressed = Boolean(
      !isDrawingRef.current &&
      lastPt &&
      lastPt.pointerType === 'pen' &&
      (lastPt.isBarrelButton || lastPt.isSecondaryButton),
    );
    if (
      (appSettings?.quickTools ?? true) &&
      mode === 'stylus' &&
      isHoverBarrelPressed &&
      !prevHoverBtnRef.current &&
      lastPt
    ) {
      setQuickToolsPopup({ x: lastPt.x, y: lastPt.y });
    }
    prevHoverBtnRef.current = isHoverBarrelPressed;

    // React dynamically when the S Pen / stylus side button is pressed mid-stroke
    if (
      isDrawingRef.current &&
      e.pointerType === 'pen' &&
      hoverShortcut === 'eraser' &&
      !eraserActiveRef.current &&
      activeStrokeRef.current &&
      activeStrokeRef.current.points.length <= 4
    ) {
      activeStrokeRef.current = null;
      buttonToolOverrideRef.current = 'eraser';
      eraserActiveRef.current = true;
      eraserDirtyRef.current = false;
      if (lastPt) {
        eraserCursorRef.current = { x: lastPt.x, y: lastPt.y };
        eraseAtPoint(lastPt.x, lastPt.y);
      }
      scheduleOverlayRedraw();
      return;
    }

    const effectiveTool =
      buttonToolOverrideRef.current ??
      (!isDrawingRef.current && hoverShortcut !== 'none' && hoverShortcut !== 'undo' && hoverShortcut !== 'toggle-mode'
        ? hoverShortcut === 'brush' || hoverShortcut === 'pen'
          ? 'pen'
          : hoverShortcut
        : drawingTool);

    // Keep eraser pointer ring synced at ALL times (hover AND drag)
    if (lastPt && (effectiveTool === 'eraser' || eraserActiveRef.current)) {
      eraserCursorRef.current = { x: lastPt.x, y: lastPt.y };
    } else if (!eraserActiveRef.current) {
      eraserCursorRef.current = null;
    }

    if (!isDrawingRef.current) {
      if ((stylusSettings.hoverPreview || effectiveTool === 'eraser') && mode === 'stylus' && isActive) {
        scheduleOverlayRedraw();
      }
      return;
    }

    if (e.pointerType === 'pen') {
      e.preventDefault();
    }

    if (eraserActiveRef.current) {
      for (const p of bundle.points) {
        eraserCursorRef.current = { x: p.x, y: p.y };
        eraseAtPoint(p.x, p.y);
      }
      scheduleOverlayRedraw();
      return;
    }

    if (effectiveTool === 'laser') {
      const now = performance.now();
      for (const p of bundle.points) {
        laserTrailRef.current.push({ x: p.x, y: p.y, t: now });
      }
      ensureLaserFadeLoop();
      return;
    }

    if (effectiveTool === 'lasso' && lastPt) {
      if (dragModeRef.current === 'move' && lastDragPtRef.current) {
        const dx = lastPt.x - lastDragPtRef.current.x;
        const dy = lastPt.y - lastDragPtRef.current.y;
        strokesRef.current = strokesRef.current.map((s) =>
          selectedIdsRef.current.has(s.id)
            ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) }
            : s,
        );
        lastDragPtRef.current = { x: lastPt.x, y: lastPt.y };
        redrawCommitted();
        scheduleOverlayRedraw();
        return;
      }
      if (dragModeRef.current === 'resize' && lastDragPtRef.current) {
        const box = getSelectionBounds(strokesRef.current, selectedIdsRef.current);
        if (box) {
          const curW = Math.max(20, box.maxX - box.minX);
          const curH = Math.max(20, box.maxY - box.minY);
          const scaleX = Math.max(0.5, (lastPt.x - box.minX) / curW);
          const scaleY = Math.max(0.5, (lastPt.y - box.minY) / curH);
          const scale = (scaleX + scaleY) / 2;
          strokesRef.current = strokesRef.current.map((s) =>
            selectedIdsRef.current.has(s.id)
              ? {
                  ...s,
                  points: s.points.map((p) => ({
                    ...p,
                    x: box.minX + (p.x - box.minX) * scale,
                    y: box.minY + (p.y - box.minY) * scale,
                  })),
                }
              : s,
          );
          lastDragPtRef.current = { x: lastPt.x, y: lastPt.y };
          redrawCommitted();
          scheduleOverlayRedraw();
        }
        return;
      }
      lassoPathRef.current.push({ x: lastPt.x, y: lastPt.y });
      scheduleOverlayRedraw();
      return;
    }

    if (activeStrokeRef.current) {
      if (activeStrokeRef.current.tool === 'shape' && lastPt) {
        activeStrokeRef.current.points = [
          activeStrokeRef.current.points[0],
          { x: lastPt.x, y: lastPt.y, p: lastPt.pressure },
        ];
        predictedPointsRef.current = [];
      } else {
        if (activeStrokeRef.current.tool === 'tape' && tapeDownPtRef.current && lastPt) {
          if (Math.hypot(lastPt.x - tapeDownPtRef.current.x, lastPt.y - tapeDownPtRef.current.y) > 8) {
            tapeDownPtRef.current.moved = true;
          }
        }
        for (const p of bundle.points) {
          appendSmoothedPoint(p);
        }
        // Use browser-predicted points strictly on the live overlay for low-latency tip tracking
        const native = e.nativeEvent as PointerEvent & {
          getPredictedEvents?: () => PointerEvent[];
        };
        if (typeof native.getPredictedEvents === 'function' && activeStrokeRef.current.points.length > 0) {
          const pred = native.getPredictedEvents();
          const lastP = activeStrokeRef.current.points[activeStrokeRef.current.points.length - 1].p ?? 0.5;
          predictedPointsRef.current = pred.slice(0, 2).map((ev) => {
            const mapped = mapClientPointToLogicalCanvas(
              ev.clientX,
              ev.clientY,
              bounds,
              logicalSizeRef.current,
            );
            return {
              x: mapped.x,
              y: mapped.y,
              p: lastP,
            };
          });
        } else {
          predictedPointsRef.current = [];
        }
      }
      scheduleOverlayRedraw();
    }
  };

  const finishPointer = (pointerId: number, pointerType: string, cancelled = false) => {
    if (pointerType === 'touch') {
      activeTouchPointersRef.current.delete(pointerId);
    }

    // Finish finger-scroll forwarding with smooth inertia
    const fs = fingerScrollRef.current;
    if (fs && pointerId === fs.pointerId) {
      fingerScrollRef.current = null;
      if (!cancelled && fs.scroller) {
        startMomentum(fs.scroller, fs.vx, fs.vy);
      }
      return;
    }

    inputMgrRef.current.palmRejection.releasePointer(pointerId);
    if (cancelled) {
      inputMgrRef.current.palmRejection.cancelAll();
    }
    if (pointerId === activePenPointerIdRef.current) {
      activePenPointerIdRef.current = null;
    }

    if (!isDrawingRef.current) {
      buttonToolOverrideRef.current = null;
      buttonPenOverrideRef.current = null;
      buttonShortcutRef.current = 'none';
      return;
    }
    const effectiveTool = buttonToolOverrideRef.current ?? drawingTool;
    buttonToolOverrideRef.current = null;
    buttonPenOverrideRef.current = null;
    buttonShortcutRef.current = 'none';

    isDrawingRef.current = false;
    cachedBoundsRef.current = null;
    smoothedPtRef.current = null;
    predictedPointsRef.current = [];
    onDrawingStateChange(false);

    if (eraserActiveRef.current) {
      eraserActiveRef.current = false;
      if (eraserDirtyRef.current) {
        eraserDirtyRef.current = false;
        commitStrokes([...strokesRef.current]);
      }
      if (pointerType !== 'pen') {
        eraserCursorRef.current = null;
      }
      scheduleOverlayRedraw();
      return;
    }

    if (effectiveTool === 'laser') {
      ensureLaserFadeLoop();
      return;
    }

    if (effectiveTool === 'lasso') {
      if (dragModeRef.current !== 'none') {
        dragModeRef.current = 'none';
        lastDragPtRef.current = null;
        commitStrokes([...strokesRef.current]);
        syncLassoBounds();
        redrawCommitted();
        scheduleOverlayRedraw();
        return;
      }
      const poly = lassoPathRef.current;
      if (poly.length > 3) {
        const hits = new Set<string>();
        for (const s of strokesRef.current) {
          if (s.points.some((p) => pointInPolygon(p.x, p.y, poly))) {
            hits.add(s.id);
          }
        }
        selectedIdsRef.current = hits;
        syncLassoBounds();
        if (hits.size > 0) onToast(`Selected ${hits.size} stroke(s) — drag to move`);
      }
      lassoPathRef.current = [];
      scheduleOverlayRedraw();
      return;
    }

    if (activeStrokeRef.current) {
      const s = activeStrokeRef.current;
      activeStrokeRef.current = null;

      // Short tap in Tape mode toggles peel/reveal on any existing tape strip underneath
      if (s.tool === 'tape' && tapeDownPtRef.current && !tapeDownPtRef.current.moved) {
        const tap = tapeDownPtRef.current;
        tapeDownPtRef.current = null;
        const hitTapeIdx = [...strokesRef.current]
          .reverse()
          .findIndex((st) => st.tool === 'tape' && pointHitsStroke(tap.x, tap.y, st, 6));
        if (hitTapeIdx !== -1) {
          const realIdx = strokesRef.current.length - 1 - hitTapeIdx;
          const target = strokesRef.current[realIdx];
          undoStackRef.current.pop();
          const nextStrokes = strokesRef.current.map((st, i) =>
            i === realIdx ? { ...st, peeled: !target.peeled } : st,
          );
          commitStrokes(nextStrokes);
          redrawCommitted();
          flushOverlayNow();
          return;
        }
      }
      tapeDownPtRef.current = null;

      const shouldStraighten =
        s.tool === 'highlighter'
          ? highlighterConfig.straighten
          : s.tool === 'tape'
            ? tapeConfig.straighten
            : straightenLines && s.tool !== 'shape';

      if (shouldStraighten && s.points.length > 2) {
        s.points = [s.points[0], s.points[s.points.length - 1]];
        s.straightened = true;
      }

      const nextStrokes = [...strokesRef.current, s];
      commitStrokes(nextStrokes);
      redrawCommitted();
      flushOverlayNow();
    }
  };

  const seekAndPlayAudio = useCallback(
    (recordingId: string, timeMs: number) => {
      const audio = audioElsRef.current.get(recordingId);
      if (!audio) return;
      audio.currentTime = Math.max(0, timeMs / 1000);
      void audio.play().catch(() => {
        // Ignore autoplay restrictions gracefully
      });
      onAudioPlaybackUpdate(recordingId, timeMs);
    },
    [onAudioPlaybackUpdate],
  );

  const bgId: PageBackgroundId = page.background ?? note.pageBackground;
  const bgMeta = PAGE_BACKGROUND_STYLES[bgId] ?? PAGE_BACKGROUND_STYLES.transparent;
  const effectiveTemplate: PageTemplate = page.template ?? note.pageTemplate;
  const pdfBgUrl = page.pdfPageImageId ? attachmentUrls.get(page.pdfPageImageId) : undefined;
  const layoutMetrics = useMemo(
    () => getPageLayoutMetrics(note.pageSize, note.pageOrientation),
    [note.pageSize, note.pageOrientation],
  );
  const templateStyle = useMemo(
    () => getTemplateStyle(effectiveTemplate, bgMeta.isLight),
    [effectiveTemplate, bgMeta.isLight],
  );
  const coverPal = COVER_PALETTES[note.cover.palette] ?? COVER_PALETTES.cobalt;

  const resolvedStyleConfig = useMemo(
    () => (note.styleConfig ? getResolvedStyleConfig(note) : null),
    [note.styleConfig, note.pageBackground, note.adjustDarkMode],
  );
  const styleCssVars = useMemo(
    () => (resolvedStyleConfig ? styleConfigToCssVars(resolvedStyleConfig) : undefined),
    [resolvedStyleConfig],
  );

  // Canvas Lock only locks zoom & scroll — stylus drawing ALWAYS stays active in stylus mode!
  const stylusInteractive = mode === 'stylus';

  return (
    <article
      ref={sheetRef}
      data-page-index={pageIndex}
      data-page-size={layoutMetrics.pageSize}
      data-page-orientation={layoutMetrics.orientation}
      data-page-mode={isPageless ? 'pageless' : 'paged'}
      aria-label={`Page ${pageIndex + 1} of ${totalPages}`}
      onPointerDown={() => onActivatePage(pageIndex)}
      onClick={(e) => {
        if (mode !== 'reading') return;
        const sheet = sheetRef.current;
        if (!sheet) return;
        const bounds = sheet.getBoundingClientRect();
        const pt = mapClientPointToLogicalCanvas(
          e.clientX,
          e.clientY,
          bounds,
          logicalSizeRef.current,
        );
        const syncedHit = [...strokesRef.current]
          .reverse()
          .find(
            (s) =>
              Boolean(s.audioRecordingId) &&
              typeof s.audioTimeMs === 'number' &&
              pointHitsStroke(pt.x, pt.y, s, 14),
          );
        if (syncedHit?.audioRecordingId && typeof syncedHit.audioTimeMs === 'number') {
          seekAndPlayAudio(syncedHit.audioRecordingId, syncedHit.audioTimeMs);
        }
      }}
      className={`w-full relative ${isPageless ? 'rounded-2xl' : 'rounded-xl'} ${
        resolvedStyleConfig ? 'note-themed-page' : `${bgMeta.bgClass} ${bgMeta.textClass}`
      } border overflow-visible ${
        isPageless
          ? 'min-h-[420px]'
          : layoutMetrics.cssAspectRatio
            ? 'min-h-[320px]'
            : 'min-h-[680px] sm:min-h-[760px]'
      } shadow-md transition-[border-color] duration-150 ${
        isActive ? 'border-dark-outline-variant/80' : 'border-dark-outline-variant/45'
      } ${note.scrollDirection === 'horizontal' && !isPageless ? 'shrink-0 snap-center' : ''} ${
        !resolvedStyleConfig && note.adjustDarkMode && bgMeta.isLight ? 'invert-[0.88] hue-rotate-180' : ''
      }`}
      style={{
        ...templateStyle,
        ...(!isPageless && layoutMetrics.cssAspectRatio
          ? { minHeight: 'min(100%, 520px)', aspectRatio: layoutMetrics.cssAspectRatio }
          : {}),
        ...(styleCssVars as React.CSSProperties | undefined),
      }}
    >
      {/* Clipped Backdrop Container so PDF & Template stay rounded without clipping tall text/equations */}
      <div className="pointer-events-none absolute inset-0 rounded-xl overflow-hidden z-0">
        {/* Imported PDF Page Backdrop (lossless PNG instant paint + zoom-adaptive vector PDF canvas) */}
        {pdfBgUrl && (
          <img
            src={pdfBgUrl}
            alt={`Imported ${page.label}`}
            draggable={false}
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-contain bg-white"
          />
        )}
        {page.pdfSourceBlobId && page.pdfPageNumber && (
          <canvas
            ref={pdfVectorCanvasRef}
            aria-hidden="true"
            className={`pointer-events-none select-none absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
              pdfVectorReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>

      {/* Optional Cover Banner on Page 1 */}
      {note.cover.enabled && pageIndex === 0 && (
        <div
          className="h-14 w-full flex items-center justify-between px-gutter-lg"
          style={{ backgroundColor: coverPal.accent }}
        >
          <span className="font-label text-label-md text-dark-primary/90">{note.title}</span>
          {note.cover.sticker !== 'none' && (
            <div className="w-11 h-7 rounded-full bg-dark-primary/95 flex items-center justify-center">
              <StickerIcon id={note.cover.sticker} className="w-4 h-4 text-ink-red" />
            </div>
          )}
        </div>
      )}

      {/* Clean page indicator when multi-page document (title is separated in top header) */}
      {totalPages > 1 && (
        <div className="absolute top-3.5 right-4 z-20 pointer-events-none select-none px-2.5 py-0.5 rounded-full bg-black/25 text-white/50 font-mono text-[11px] backdrop-blur-xs">
          Page {pageIndex + 1} of {totalPages}
        </div>
      )}

      {/* Layer 1: Rich-Text Typing Sheet */}
      <div
        ref={typingRef}
        contentEditable={mode === 'typing'}
        suppressContentEditableWarning
        data-style-active={resolvedStyleConfig ? 'true' : undefined}
        data-heading-numbering={resolvedStyleConfig?.headingNumbering ? 'true' : undefined}
        onFocus={() => onActivatePage(pageIndex)}
        onInput={() => saveTypingHtml(false)}
        onBlur={() => saveTypingHtml(true)}
        onCompositionEnd={() => saveTypingHtml(true)}
        onKeyDown={(e) => {
          if (mode !== 'typing' || e.nativeEvent.isComposing) return;
          const sheet = typingRef.current;
          if (!sheet) return;
          if (e.key === ' ') {
            const prevHtml = sheet.innerHTML;
            const action = tryApplyMarkdownSpaceShortcut(sheet);
            if (action) {
              e.preventDefault();
              onTypingSnapshot?.(page.id, prevHtml);
              saveTypingHtml(true);
            }
          } else if (e.key === 'Enter' && !e.shiftKey) {
            const prevHtml = sheet.innerHTML;
            if (tryApplyMarkdownDivider(sheet)) {
              e.preventDefault();
              onTypingSnapshot?.(page.id, prevHtml);
              saveTypingHtml(true);
            }
          }
        }}
        onKeyUp={(e) => {
          if (mode !== 'typing' || e.nativeEvent.isComposing) return;
          const sheet = typingRef.current;
          if (!sheet) return;
          if (e.key === '*' || e.key === '~' || e.key === '`') {
            const prevHtml = sheet.innerHTML;
            const tag = tryApplyInlineMarkdownShortcut(sheet);
            if (tag) {
              onTypingSnapshot?.(page.id, prevHtml);
              saveTypingHtml(true);
            }
          } else if (e.key === '/' && onSlashTrigger && detectSlashMenuAtCaret(sheet)) {
            onSlashTrigger();
          }
        }}
        onPaste={(e) => {
          if (!appSettings?.matchStyleWhenPasting) return;
          const plain = e.clipboardData?.getData('text/plain');
          if (typeof plain !== 'string' || !plain) return;
          e.preventDefault();
          const normalized = normalizePastePlainText(plain);
          const inserted = document.execCommand('insertText', false, normalized);
          if (!inserted) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
              const range = sel.getRangeAt(0);
              range.deleteContents();
              range.insertNode(document.createTextNode(normalized));
              range.collapse(false);
            }
          }
          saveTypingHtml(true);
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.tagName === 'LI' && target.hasAttribute('data-checked')) {
            const next = target.getAttribute('data-checked') === 'true' ? 'false' : 'true';
            target.setAttribute('data-checked', next);
            saveTypingHtml(true);
            return;
          }
          const anchor = target.closest('a') as HTMLAnchorElement | null;
          if (anchor) {
            if (!(appSettings?.showLinksInNotes ?? true)) {
              e.preventDefault();
              return;
            }
            if (mode === 'typing' && onActiveLinkChange) {
              e.preventDefault();
              onActiveLinkChange(anchor);
              return;
            }
            if (mode === 'reading') {
              const safe = sanitizeHrefUrl(anchor.getAttribute('href') ?? '');
              if (!safe) e.preventDefault();
              else anchor.setAttribute('href', safe);
            }
          } else if (onActiveLinkChange) {
            onActiveLinkChange(null);
          }
          if (onSelectAttachment) onSelectAttachment(null);
          setSelectedEqId(null);
        }}
        style={
          resolvedStyleConfig
            ? undefined
            : {
                fontFamily,
                fontSize: `${fontSize}px`,
                lineHeight,
              }
        }
        className={`editor-sheet relative z-0 px-gutter-md sm:px-gutter-xl py-gutter-md ${
          (page.blocks?.length ?? 0) > 0 ? 'pb-6 min-h-[180px]' : 'pb-16 min-h-[520px]'
        } max-w-full flex flex-col gap-gutter-md [&_h1]:font-headline [&_h1]:text-headline-lg [&_h1]:font-bold [&_h1]:mb-2 [&_h2]:font-headline [&_h2]:text-headline-md [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1 [&_h3]:font-headline [&_h3]:text-title-md [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li[data-checked]]:list-none [&_li[data-checked]]:-ml-5 [&_li[data-checked]]:cursor-pointer [&_li[data-checked=true]]:before:content-['☑_'] [&_li[data-checked=false]]:before:content-['☐_'] [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-x-auto [&_th]:border [&_th]:border-dark-outline-variant/60 [&_th]:bg-white/5 [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-dark-outline-variant/60 [&_td]:px-3 [&_td]:py-1.5 ${
          (appSettings?.showLinksInNotes ?? true)
            ? '[&_a]:text-ink-blue [&_a]:underline [&_a]:cursor-pointer'
            : '[&_a]:no-underline [&_a]:text-inherit [&_a]:cursor-text'
        }`}
      />

      {/* Structured Content Blocks (in reading flow beneath rich text so mobile never clips or overlaps) */}
      {(page.blocks?.length ?? 0) > 0 && (
        <div
          style={styleCssVars as React.CSSProperties | undefined}
          className="relative z-[1]"
        >
          <BlockRenderer
            blocks={page.blocks!}
            allNoteBlocks={allNoteBlocks ?? page.blocks}
            readOnly={mode === 'reading'}
            onUpdateBlocks={(nextBlocks) =>
              onUpdateNote(
                note.id,
                (prev) => ({
                  ...prev,
                  pages: prev.pages.map((p, i) =>
                    i === pageIndex ? { ...p, blocks: nextBlocks } : p,
                  ),
                }),
                { immediate: false },
              )
            }
            onSaveBlockTemplate={onSaveBlockTemplate}
          />
        </div>
      )}

      {/* Borderless Floating Attachment Layers (drag, resize, crop, z-order, cut/copy/delete) */}
      {page.attachments.map((att, attIdx) => (
        <FloatingAttachmentLayer
          key={att.id}
          att={att}
          url={attachmentUrls.get(att.id)}
          idx={attIdx}
          totalCount={page.attachments.length}
          pageIndex={pageIndex}
          noteId={note.id}
          mode={mode}
          selected={selectedAttachmentId === att.id}
          audioElsRef={audioElsRef}
          pageStrokes={page.strokes}
          getContainerScale={() => {
            const el = sheetRef.current;
            if (!el) return { scale: 1, width: 800, height: 1000 };
            const rect = el.getBoundingClientRect();
            const scale = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
            return {
              scale: scale > 0 ? scale : 1,
              width: el.offsetWidth || 800,
              height: el.offsetHeight || 1000,
            };
          }}
          onSelect={(id) => onSelectAttachment?.(id)}
          onActivatePage={onActivatePage}
          onUpdateNote={onUpdateNote}
          onAudioPlaybackUpdate={onAudioPlaybackUpdate}
          onRemoveAttachment={onRemoveAttachment}
          onCropAttachment={onCropAttachment}
          onCopyAttachment={onCopyAttachment}
          onCutAttachment={onCutAttachment}
          onDuplicateAttachment={onDuplicateAttachment}
          onReorderZ={handleReorderAttachmentZ}
        />
      ))}

      {/* Draggable & Editable KaTeX LaTeX Equations */}
      {(page.equations ?? []).map((eq) => (
        <FloatingEquationLayer
          key={eq.id}
          eq={eq}
          mode={mode}
          selected={selectedEqId === eq.id}
          sheetRef={sheetRef}
          editorZoom={editorZoom}
          onSelect={() => {
            onActivatePage(pageIndex);
            setSelectedEqId(eq.id);
            if (onSelectAttachment) onSelectAttachment(null);
          }}
          onMove={(x, y, immediate) =>
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  i === pageIndex
                    ? {
                        ...p,
                        equations: (p.equations ?? []).map((item) =>
                          item.id === eq.id ? { ...item, x, y } : item,
                        ),
                      }
                    : p,
                ),
              }),
              immediate ? { immediate: true } : undefined,
            )
          }
          onResizeFont={(nextSize) =>
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  i === pageIndex
                    ? {
                        ...p,
                        equations: (p.equations ?? []).map((item) =>
                          item.id === eq.id ? { ...item, fontSize: nextSize } : item,
                        ),
                      }
                    : p,
                ),
              }),
              { immediate: true },
            )
          }
          onEdit={() => onEditEquation?.(pageIndex, eq)}
          onDelete={() => {
            setSelectedEqId(null);
            onUpdateNote(
              note.id,
              (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  i === pageIndex
                    ? { ...p, equations: (p.equations ?? []).filter((item) => item.id !== eq.id) }
                    : p,
                ),
              }),
              { immediate: true },
            );
          }}
        />
      ))}

      {/* Interactive Sticky Notes (Movable & Resizable) */}
      {page.stickyNotes.map((st) => (
        <StickyNoteWidget
          key={st.id}
          st={st}
          pageIndex={pageIndex}
          noteId={note.id}
          mode={mode}
          getContainerScale={() => {
            const el = sheetRef.current;
            if (!el) return { scale: 1, width: 800, height: 1000 };
            const rect = el.getBoundingClientRect();
            const scale = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
            return {
              scale: scale > 0 ? scale : 1,
              width: el.offsetWidth || 800,
              height: el.offsetHeight || 1000,
            };
          }}
          onUpdateNote={onUpdateNote}
          onActivatePage={onActivatePage}
        />
      ))}

      {/* Editable Floating Text Boxes */}
      {page.textBoxes.map((tb) => (
        <div
          key={tb.id}
          style={{ left: tb.x, top: tb.y, width: tb.width }}
          className="absolute z-20 rounded-sm border border-dashed border-dark-outline bg-dark-surface-container/60 backdrop-blur-sm p-gutter-xs flex flex-col gap-1"
        >
          {mode !== 'reading' && (
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Remove text box"
                onClick={() =>
                  onUpdateNote(
                    note.id,
                    (prev) => ({
                      ...prev,
                      pages: prev.pages.map((p, i) =>
                        i === pageIndex
                          ? { ...p, textBoxes: p.textBoxes.filter((x) => x.id !== tb.id) }
                          : p,
                      ),
                    }),
                    { immediate: true },
                  )
                }
                className="text-dark-on-surface-variant hover:text-ink-red"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          )}
          <textarea
            readOnly={mode === 'reading'}
            value={tb.text}
            onFocus={() => onActivatePage(pageIndex)}
            onChange={(e) =>
              onUpdateNote(note.id, (prev) => ({
                ...prev,
                pages: prev.pages.map((p, i) =>
                  i === pageIndex
                    ? {
                        ...p,
                        textBoxes: p.textBoxes.map((x) =>
                          x.id === tb.id ? { ...x, text: e.target.value } : x,
                        ),
                      }
                    : p,
                ),
              }))
            }
            onBlur={(e) =>
              onUpdateNote(
                note.id,
                (prev) => ({
                  ...prev,
                  pages: prev.pages.map((p, i) =>
                    i === pageIndex
                      ? {
                          ...p,
                          textBoxes: p.textBoxes.map((x) =>
                            x.id === tb.id ? { ...x, text: e.target.value } : x,
                          ),
                        }
                      : p,
                  ),
                }),
                { immediate: true },
              )
            }
            rows={2}
            className="w-full bg-transparent border-0 p-1 text-body-md text-dark-primary resize focus:outline-none"
          />
        </div>
      ))}

      {/* Layer 2A: Committed Stylus Ink Canvas (zero redraws while writing!) */}
      <canvas
        ref={committedCanvasRef}
        className={`pointer-events-none absolute inset-0 w-full h-full z-10 rounded-xl ${
          inkLayerVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Layer 2B: Live Active Stroke & Hover Overlay (120Hz rAF, touch-none so S Pen NEVER scrolls) */}
      <canvas
        ref={liveCanvasRef}
        onContextMenu={(e) => e.preventDefault()}
        onAuxClick={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          setSelectedEqId(null);
          handlePointerDown(e);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e.pointerId, e.pointerType, false)}
        onPointerCancel={(e) => finishPointer(e.pointerId, e.pointerType, true)}
        onPointerLeave={() => {
          if (!isDrawingRef.current) {
            hoverPtRef.current = null;
            eraserCursorRef.current = null;
            scheduleOverlayRedraw();
          }
        }}
        className={`absolute inset-0 w-full h-full z-10 ${
          inkLayerVisible ? 'opacity-100' : 'opacity-0'
        } ${
          stylusInteractive
            ? `touch-none ${drawingTool === 'lasso' ? 'cursor-default' : 'cursor-crosshair'}`
            : 'pointer-events-none'
        }`}
      />

      {/* S Pen Hover + Button Quick Tools Popup */}
      {quickToolsPopup && (appSettings?.quickTools ?? true) && mode === 'stylus' && (
        <div
          role="dialog"
          aria-label="Quick pen tools"
          style={{
            left: Math.min(Math.max(12, quickToolsPopup.x - 110), 560),
            top: Math.max(12, quickToolsPopup.y - 68),
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-40 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-white/15 shadow-[0_14px_34px_rgba(0,0,0,0.65)] animate-ring-pop"
        >
          {(
            [
              { id: 'pen' as DrawingTool, label: 'Pen', Icon: PenTool },
              { id: 'highlighter' as DrawingTool, label: 'Highlighter', Icon: Highlighter },
              { id: 'eraser' as DrawingTool, label: 'Eraser', Icon: Eraser },
            ]
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={`Quick ${label}`}
              onClick={() => {
                onQuickSelectTool?.(id);
                setQuickToolsPopup(null);
              }}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                drawingTool === id
                  ? 'bg-ink-blue/25 text-ink-blue'
                  : 'text-dark-on-surface hover:bg-white/12'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </button>
          ))}
          <span className="h-4 w-px bg-white/15" aria-hidden="true" />
          {['#FFFFFF', '#8EA8FF', '#F7E28C', '#EF4444'].map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Quick color ${hex}`}
              onClick={() => {
                onQuickSelectColor?.(hex);
                setQuickToolsPopup(null);
              }}
              className="w-5 h-5 rounded-full border border-white/30 hover:scale-110 transition-transform"
              style={{ backgroundColor: hex }}
            />
          ))}
          <button
            type="button"
            aria-label="Close quick tools"
            onClick={() => setQuickToolsPopup(null)}
            className="w-6 h-6 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Lasso Selection Action Pill (action shortcuts + handwriting recognition) */}
      {lassoBounds && mode === 'stylus' && drawingTool === 'lasso' && (
        <div
          style={{
            left: Math.max(8, lassoBounds.minX),
            top: Math.max(8, lassoBounds.minY - 46),
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute z-40 flex items-center gap-0.5 px-2 py-1 rounded-full bg-dark-surface-container/95 backdrop-blur-2xl border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.55)] whitespace-nowrap animate-menu-in"
        >
          <span className="font-mono text-[10px] text-dark-on-surface-variant px-1">
            {lassoBounds.count}
          </span>
          {(appSettings?.showActionShortcutsNextToHandwriting ?? true) && (
            <>
              {(appSettings?.handwritingRecognition ?? true) && onConvertStrokesToText && (
                <button
                  type="button"
                  aria-label="Recognize handwriting to text"
                  title="Convert handwriting to text"
                  onClick={() => {
                    const sel = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id));
                    const res = recognizeHandwritingStrokes(
                      sel,
                      appSettings?.handwritingLanguage ?? 'en-US',
                    );
                    if (res.text) {
                      onConvertStrokesToText(pageIndex, res.text);
                      onToast(`Converted (${res.languageLabel}): ${res.text}`);
                    } else {
                      onToast('Select handwritten strokes first');
                    }
                  }}
                  className="px-2 h-7 rounded-full flex items-center gap-1 text-[11px] font-label text-ink-blue hover:bg-ink-blue/15"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Text</span>
                </button>
              )}
              {onCutStrokes && (
                <button
                  type="button"
                  aria-label="Cut selected strokes"
                  onClick={() => {
                    const sel = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id));
                    onCutStrokes(sel);
                    deleteSelectedStrokes();
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
                >
                  <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {onCopyStrokes && (
                <button
                  type="button"
                  aria-label="Copy selected strokes"
                  onClick={() => {
                    const sel = strokesRef.current.filter((s) => selectedIdsRef.current.has(s.id));
                    onCopyStrokes(sel);
                    onToast(`Copied ${sel.length} stroke(s)`);
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label="Duplicate selected strokes"
                onClick={() => {
                  pushUndoSnapshot();
                  const dup = strokesRef.current
                    .filter((s) => selectedIdsRef.current.has(s.id))
                    .map((s) => ({
                      ...s,
                      id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      points: s.points.map((pt) => ({ ...pt, x: pt.x + 18, y: pt.y + 18 })),
                    }));
                  selectedIdsRef.current = new Set(dup.map((d) => d.id));
                  commitStrokes([...strokesRef.current, ...dup]);
                  redrawCommitted();
                  syncLassoBounds();
                  scheduleOverlayRedraw();
                }}
                className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface hover:bg-white/12"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Delete selected strokes"
                onClick={() => {
                  deleteSelectedStrokes();
                  onToast('Deleted selected strokes');
                }}
                className="w-7 h-7 rounded-full flex items-center justify-center text-ink-red hover:bg-ink-red/15"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => {
              selectedIdsRef.current.clear();
              setLassoBounds(null);
              scheduleOverlayRedraw();
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:bg-white/12"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* In-App Canvas Eyedropper Sampling Overlay */}
      {eyedropperActive && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Tap anywhere on page to sample color"
          onClick={(e) => {
            e.stopPropagation();
            const picked = samplePageColorAtClientPoint(e.clientX, e.clientY);
            if (picked && onEyedropperPick) onEyedropperPick(picked);
          }}
          className="absolute inset-0 z-50 cursor-crosshair bg-black/5"
        />
      )}

      {/* Minimal Samsung Notes-style Page Counter (bottom-right) */}
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute bottom-3 right-4 z-20 font-mono text-label-md tabular-nums opacity-45"
      >
        {pageIndex + 1}/{totalPages}
      </span>
    </article>
  );
}

export const PageSheet = memo(PageSheetInner);
