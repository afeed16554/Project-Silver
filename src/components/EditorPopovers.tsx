import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Bookmark,
  Brush,
  Camera,
  Check,
  ChevronRight,
  Circle,
  CircleDot,
  FileText,
  GalleryHorizontal,
  GalleryVertical,
  Image as ImageIcon,
  Lock,
  Mic,
  Minus,
  MoreVertical,
  Music,
  Palette,
  Pipette,
  Plus,
  Printer,
  RectangleHorizontal,
  RectangleVertical,
  ScanLine,
  Search,
  Share2,
  Smile,
  Star,
  StickyNote,
  Table,
  Trash2,
  Type,
  X,
  BookOpen,
} from 'lucide-react';
import {
  COVER_PALETTES,
  PAGE_BACKGROUND_STYLES,
  PAGE_TEMPLATES_BY_CATEGORY,
  PEN_PALETTE_COLORS,
  QUICK_PICK_COLORS,
  SWATCH_COLORS,
} from '../data/seed';
import type {
  CoverCategory,
  CoverConfig,
  CoverPaletteId,
  CoverStickerId,
  CoverStyleId,
  EraserBehavior,
  EraserConfig,
  FolderItem,
  HighlighterConfig,
  HighlighterShape,
  LaserColorMode,
  LaserConfig,
  LaserStyle,
  LineStyle,
  NoteItem,
  NotePage,
  PageBackgroundId,
  PageOrientation,
  PageSizeId,
  PageTemplate,
  PageTemplateCategory,
  PenType,
  ScrollDirection,
  TapeConfig,
  TapePattern,
} from '../types';
import { PAGE_SIZE_PRESETS } from '../utils/pageGeometry';
import { ColorWheelPicker, type ColorWheelMode } from './ColorWheelPicker';
import { DismissBackdrop } from './DismissBackdrop';
import { StickerIcon } from './NoteThumbnail';
import { PageSorterPreview } from './PageSorterPreview';
import {
  EraserToolIcon,
  HighlighterToolIcon,
  LaserPointerIcon,
  MaskingTapeIcon,
  PdfImportIcon,
  PenStyleIcon,
} from './ToolIcons';

const MINI_HIGHLIGHTER_COLORS = [
  '#F7E28C',
  '#FDE047',
  '#A3E635',
  '#5EEAD4',
  '#93C5FD',
  '#C4B5FD',
  '#F9A8D4',
  '#FDBA74',
];

const MINI_LASER_COLORS = [
  '#FF4D4F',
  '#F97316',
  '#F7E28C',
  '#4ADE80',
  '#38BDF8',
  '#8EA8FF',
  '#E879F9',
  '#FFFFFF',
];

const MINI_TAPE_COLORS = [
  '#F5E6CA',
  '#F3C7A9',
  '#F7CAD0',
  '#C2E7FF',
  '#C8F0D2',
  '#DDD0F5',
  '#E5E2E1',
  '#2E2E30',
];

const TAPE_PATTERN_OPTIONS: { id: TapePattern; label: string; css: React.CSSProperties }[] = [
  {
    id: 'stripes-blue',
    label: 'Blue stripes',
    css: {
      background: 'repeating-linear-gradient(90deg, #4B72D6 0 8px, rgba(255,255,255,0.75) 8px 12px)',
    },
  },
  {
    id: 'stripes-pink',
    label: 'Pink stripes',
    css: {
      background: 'repeating-linear-gradient(90deg, #E8A4BA 0 8px, rgba(255,255,255,0.7) 8px 12px)',
    },
  },
  {
    id: 'dots',
    label: 'Polka dots',
    css: {
      backgroundColor: '#B8726B',
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 2px, transparent 2px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'diagonal',
    label: 'Diagonal stripes',
    css: {
      background: 'repeating-linear-gradient(-45deg, #6FB59F 0 7px, rgba(255,255,255,0.7) 7px 11px)',
    },
  },
  {
    id: 'grid',
    label: 'Grid',
    css: {
      backgroundColor: '#D9C5EC',
      backgroundImage:
        'linear-gradient(rgba(255,255,255,0.7) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(255,255,255,0.7) 1.5px, transparent 1.5px)',
      backgroundSize: '10px 10px',
    },
  },
  {
    id: 'waves',
    label: 'Waves',
    css: {
      background: 'repeating-linear-gradient(0deg, #4E57A6 0 5px, #9BE29A 5px 8px, #4E57A6 8px 12px)',
    },
  },
];

function MiniColorRow({
  colors,
  value,
  onChange,
  label,
}: {
  colors: string[];
  value: string;
  onChange: (hex: string) => void;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">
          {label}
        </span>
      )}
      <div className="flex items-center justify-between gap-1">
        {colors.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`Color ${hex}`}
            onClick={() => onChange(hex)}
            className={`w-6 h-6 rounded-full shrink-0 border border-white/15 transition-transform ${
              value.toUpperCase() === hex.toUpperCase()
                ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container scale-105'
                : 'hover:scale-105'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
        <label
          title="Custom color"
          className="w-6 h-6 rounded-full shrink-0 rainbow-swatch cursor-pointer border border-white/20 overflow-hidden relative flex items-center justify-center"
        >
          <input
            type="color"
            aria-label={label ? `Custom ${label}` : 'Custom color'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/* ==================== 1. More Menu Popover ==================== */
export function MoreMenuPopover({
  note,
  folders,
  onClose,
  onSearch,
  onOpenNoteStyle,
  onOpenPageSettings,
  onOpenStylusSettings,
  onOpenAdvancedSettings,
  onMoveToFolder,
  onAddTag,
  onExport,
  onToggleFingerDrawing,
  onToggleMathsSolver,
  onToggleFavorite,
  onToggleLock,
  onShare,
  onPrint,
  onDelete,
}: {
  note: NoteItem;
  folders: FolderItem[];
  onClose: () => void;
  onSearch: () => void;
  onOpenNoteStyle: () => void;
  onOpenPageSettings: () => void;
  onOpenStylusSettings: () => void;
  onOpenAdvancedSettings?: () => void;
  onMoveToFolder: (folderId: string | undefined) => void;
  onAddTag: (tag: string) => void;
  onExport: (format: 'json' | 'md' | 'pdf' | 'png') => void;
  onToggleFingerDrawing: () => void;
  onToggleMathsSolver: () => void;
  onToggleFavorite: () => void;
  onToggleLock: () => void;
  onShare: () => void;
  onPrint: () => void;
  onDelete: () => void;
}) {
  const [sub, setSub] = useState<'none' | 'folder' | 'export' | 'tags'>('none');
  const [tagInput, setTagInput] = useState('');

  return (
    <div
      role="menu"
      aria-label="Note options"
      className="fixed top-[74px] sm:top-[82px] right-4 sm:right-6 z-40 w-[min(92vw,300px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-3 flex flex-col gap-1 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      {sub === 'none' && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onSearch();
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center gap-3 transition-colors"
          >
            <Search className="w-4 h-4 text-dark-on-surface-variant shrink-0" aria-hidden="true" />
            <span>Search in note</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenNoteStyle();
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center gap-3 transition-colors"
          >
            <Palette className="w-4 h-4 text-ink-blue shrink-0" aria-hidden="true" />
            <span>Note style &amp; size</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenPageSettings();
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center gap-3 transition-colors"
          >
            <GalleryVertical className="w-4 h-4 text-dark-on-surface-variant shrink-0" aria-hidden="true" />
            <span>Page settings</span>
          </button>
          <div className="my-1 border-t border-white/[0.08]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('folder')}
            className="w-full px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center justify-between transition-colors"
          >
            <span>Add note to folder</span>
            <ChevronRight className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('tags')}
            className="w-full px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center justify-between transition-colors"
          >
            <span>Tags</span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] font-mono text-[11px] text-dark-on-surface-variant">
              {note.tags.length}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('export')}
            className="w-full px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center justify-between transition-colors"
          >
            <span>Save as / Export</span>
            <ChevronRight className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenStylusSettings();
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] transition-colors"
          >
            Stylus &amp; Input settings
          </button>
          {onOpenAdvancedSettings && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenAdvancedSettings();
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] transition-colors"
            >
              Advanced settings
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={onToggleFingerDrawing}
            className="w-full px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center justify-between transition-colors"
          >
            <span>Finger drawing</span>
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                note.fingerDrawing
                  ? 'bg-ink-blue/20 text-ink-blue'
                  : 'bg-white/[0.06] text-dark-on-surface-variant'
              }`}
            >
              {note.fingerDrawing ? 'On' : 'Off'}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={onToggleMathsSolver}
            className="w-full px-3 py-2.5 rounded-xl font-body text-body-md text-dark-primary hover:bg-white/[0.07] flex items-center justify-between transition-colors"
          >
            <span>Maths solver</span>
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                note.mathsSolver
                  ? 'bg-ink-blue/20 text-ink-blue'
                  : 'bg-white/[0.06] text-dark-on-surface-variant'
              }`}
            >
              {note.mathsSolver ? 'On' : 'Off'}
            </span>
          </button>
          <div className="my-1 border-t border-white/[0.08]" />
          <div className="grid grid-cols-5 gap-1 pt-0.5">
            <button
              type="button"
              aria-label="Favorite"
              onClick={onToggleFavorite}
              className="h-10 rounded-xl flex items-center justify-center text-dark-primary hover:bg-white/[0.08] transition-colors"
            >
              <Star className={`w-4.5 h-4.5 ${note.favorite ? 'text-ink-yellow fill-ink-yellow' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Lock"
              onClick={onToggleLock}
              className="h-10 rounded-xl flex items-center justify-center text-dark-primary hover:bg-white/[0.08] transition-colors"
            >
              <Lock className={`w-4.5 h-4.5 ${note.locked ? 'text-ink-blue' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Share"
              onClick={() => {
                onClose();
                onShare();
              }}
              className="h-10 rounded-xl flex items-center justify-center text-dark-primary hover:bg-white/[0.08] transition-colors"
            >
              <Share2 className="w-4.5 h-4.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Print"
              onClick={() => {
                onClose();
                onPrint();
              }}
              className="h-10 rounded-xl flex items-center justify-center text-dark-primary hover:bg-white/[0.08] transition-colors"
            >
              <Printer className="w-4.5 h-4.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Delete"
              onClick={() => {
                onClose();
                onDelete();
              }}
              className="h-10 rounded-xl flex items-center justify-center text-ink-red hover:bg-ink-red/15 transition-colors"
            >
              <Trash2 className="w-4.5 h-4.5" aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {sub === 'folder' && (
        <div className="flex flex-col gap-gutter-xs">
          <button
            type="button"
            onClick={() => setSub('none')}
            className="text-left px-gutter-sm py-1 font-label text-label-md text-ink-blue"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={() => {
              onMoveToFolder(undefined);
              onClose();
            }}
            className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-on-surface-variant hover:bg-dark-surface-container-highest"
          >
            No folder
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                onMoveToFolder(f.id);
                onClose();
              }}
              className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between"
            >
              <span className="flex items-center gap-gutter-sm">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: f.tab }} />
                {f.name}
              </span>
              {note.folderId === f.id && <Check className="w-4 h-4 text-ink-blue" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}

      {sub === 'export' && (
        <div className="flex flex-col gap-gutter-xs">
          <button
            type="button"
            onClick={() => setSub('none')}
            className="text-left px-gutter-sm py-1 font-label text-label-md text-ink-blue"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={() => {
              onExport('pdf');
              onClose();
            }}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
          >
            <span>Export PDF (all pages)</span>
            <span className="font-mono text-label-md text-ink-blue">PDF</span>
          </button>
          {[
            { id: 'png' as const, label: 'Current page PNG' },
            { id: 'md' as const, label: 'Markdown (.md)' },
            { id: 'json' as const, label: 'Backup JSON (.json)' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled
              aria-disabled="true"
              className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-on-surface-variant/60 flex items-center justify-between cursor-not-allowed"
            >
              <span>{opt.label}</span>
              <span className="font-mono text-[11px] text-dark-on-surface-variant/60">Coming soon</span>
            </button>
          ))}
        </div>
      )}

      {sub === 'tags' && (
        <div className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            onClick={() => setSub('none')}
            className="text-left px-gutter-sm py-1 font-label text-label-md text-ink-blue"
          >
            ← Back
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (tagInput.trim()) {
                onAddTag(tagInput.trim());
                setTagInput('');
              }
            }}
            className="flex gap-gutter-xs"
          >
            <input
              type="text"
              autoFocus
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Add tag..."
              className="flex-1 min-w-0 px-gutter-sm py-1 rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
            />
            <button
              type="submit"
              className="px-gutter-sm py-1 rounded-sm bg-dark-secondary-container text-dark-primary font-label text-label-md"
            >
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5 font-mono text-label-md text-dark-on-surface-variant">
            {note.tags.length === 0 ? 'No tags yet' : note.tags.map((t) => `#${t}`).join('  ')}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 2. Attachment Menu Popover ==================== */
export function AttachMenuPopover({
  onSelect,
}: {
  onSelect: (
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
  ) => void;
}) {
  return (
    <div
      role="menu"
      aria-label="Insert attachment"
      className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-20 z-40 w-[min(92vw,310px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-3.5 flex flex-col gap-3 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between px-1">
        <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">
          Insert into page
        </span>
      </div>

      {/* Primary Media & Document Tiles */}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          { id: 'image' as const, label: 'Image', Icon: ImageIcon, tint: 'text-ink-blue' },
          { id: 'camera' as const, label: 'Camera', Icon: Camera, tint: 'text-dark-primary' },
          { id: 'voice' as const, label: 'Voice', Icon: Mic, tint: 'text-ink-red' },
          { id: 'pdf-import' as const, label: 'Import PDF', Icon: PdfImportIcon, tint: 'text-ink-red' },
          { id: 'pdf' as const, label: 'PDF file', Icon: FileText, tint: 'text-ink-yellow' },
          { id: 'audio' as const, label: 'Audio', Icon: Music, tint: 'text-ink-blue' },
        ].map(({ id, label, Icon, tint }) => (
          <button
            key={id}
            type="button"
            role="menuitem"
            onClick={() => onSelect(id)}
            className="py-2.5 px-1.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            <Icon className={`w-5 h-5 ${tint}`} aria-hidden="true" />
            <span className="font-label text-[11px] text-dark-primary leading-tight text-center">
              {label}
            </span>
          </button>
        ))}
      </div>

      <div className="border-t border-white/[0.08]" />

      {/* Page Elements */}
      <div className="grid grid-cols-2 gap-1.5">
        {[
          { id: 'textbox' as const, label: 'Text box', Icon: Type },
          { id: 'sticky' as const, label: 'Sticky note', Icon: StickyNote },
          { id: 'table' as const, label: 'Table', Icon: Table },
          { id: 'drawing' as const, label: 'Drawing', Icon: Palette },
          { id: 'scan' as const, label: 'Doc scan', Icon: ScanLine },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="menuitem"
            onClick={() => onSelect(id)}
            className="px-3 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-dark-primary flex items-center gap-2.5 transition-colors"
          >
            <Icon className="w-4 h-4 text-dark-on-surface-variant shrink-0" aria-hidden="true" />
            <span className="font-body text-body-md truncate">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ==================== 3. Page Sorter Drawer ==================== */
export function PageSorterDrawer({
  pages,
  activePageIndex,
  attachmentUrls,
  pageBackground,
  pageTemplate,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onReorderPage,
  onToggleBookmark,
  onCopyPage,
  onCutPage,
  onPastePage,
  hasClipboard,
  onExportPagePng,
  onClose,
}: {
  pages: NotePage[];
  activePageIndex: number;
  attachmentUrls?: Map<string, string>;
  pageBackground?: PageBackgroundId;
  pageTemplate?: PageTemplate;
  onSelectPage: (index: number) => void;
  onAddPage: () => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onReorderPage: (from: number, to: number) => void;
  onToggleBookmark: (index: number) => void;
  onCopyPage: (index: number) => void;
  onCutPage: (index: number) => void;
  onPastePage: () => void;
  hasClipboard: boolean;
  onExportPagePng: (index: number) => void;
  onClose: () => void;
}) {
  const [menuPageIdx, setMenuPageIdx] = useState<number | null>(null);
  const [filterBookmarked, setFilterBookmarked] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const visibleEntries = pages
    .map((page, idx) => ({ page, idx }))
    .filter(({ page }) => {
      if (filterBookmarked && !page.bookmarked) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return page.label.toLowerCase().includes(q) || page.html.toLowerCase().includes(q);
      }
      return true;
    });

  return (
    <aside
      aria-label="Page sorter"
      className="fixed top-[74px] sm:top-[82px] left-2 right-2 sm:right-auto sm:left-6 bottom-4 sm:bottom-6 z-40 sm:w-[340px] max-w-[calc(100vw-16px)] rounded-[24px] bg-dark-surface-container/94 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <span className="font-mono text-mono-sm tabular-nums text-dark-primary">
          {activePageIndex + 1}/{pages.length}
        </span>
        <div className="flex items-center gap-gutter-xs">
          {hasClipboard && (
            <button
              type="button"
              onClick={onPastePage}
              className="px-gutter-sm py-1 rounded-full bg-dark-secondary-container/70 font-label text-label-md text-dark-primary"
            >
              Paste
            </button>
          )}
          <button
            type="button"
            aria-label="Filter bookmarked pages"
            onClick={() => setFilterBookmarked((v) => !v)}
            className={`w-8 h-8 rounded-full flex items-center justify-center ${
              filterBookmarked
                ? 'bg-dark-surface-container-highest text-ink-yellow'
                : 'text-dark-primary hover:bg-dark-surface-container-highest'
            }`}
          >
            <Bookmark className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Search pages"
            onClick={() => setSearchOpen((v) => !v)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Close page sorter"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-highest"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {searchOpen && (
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search pages..."
          className="w-full px-gutter-sm py-1.5 rounded-sm bg-dark-surface-container-low border border-dark-outline-variant text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
        />
      )}

      <div className="grid grid-cols-2 gap-gutter-md overflow-y-auto pr-gutter-xs flex-1 content-start">
        {visibleEntries.map(({ page, idx }) => {
          const isActive = idx === activePageIndex;
          return (
            <div key={page.id} className="flex flex-col items-center gap-gutter-xs relative">
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectPage(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectPage(idx);
                }}
                className={`relative w-full aspect-[4/5] rounded-md bg-dark-surface-container-lowest border-2 cursor-pointer overflow-hidden shadow-md transition-transform hover:scale-[1.02] ${
                  isActive ? 'border-ink-blue ring-2 ring-ink-blue/40' : 'border-dark-outline-variant/60'
                }`}
              >
                <PageSorterPreview
                  page={page}
                  fallbackBackground={pageBackground}
                  fallbackTemplate={pageTemplate}
                  attachmentUrls={attachmentUrls}
                />
                <button
                  type="button"
                  aria-label="Toggle bookmark"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(idx);
                  }}
                  className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-center hover:bg-black/65"
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      page.bookmarked ? 'text-ink-yellow fill-ink-yellow' : 'text-white/85'
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  aria-label={`Page ${idx + 1} options`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuPageIdx((cur) => (cur === idx ? null : idx));
                  }}
                  className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-dark-surface-container/90 flex items-center justify-center text-dark-primary"
                >
                  <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <span className="font-mono text-mono-sm tabular-nums text-dark-on-surface-variant">
                {idx + 1}
              </span>
            </div>
          );
        })}

        <button
          type="button"
          aria-label="Add page"
          onClick={onAddPage}
          className="w-full aspect-[4/5] rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant/60 flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:border-dark-primary transition-colors self-start"
        >
          <Plus className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {menuPageIdx !== null && (
        <>
          <DismissBackdrop
            className="absolute inset-0 z-40 rounded-xl"
            onDismiss={() => setMenuPageIdx(null)}
          />
          <div
            role="menu"
            aria-label="Page actions"
            className="absolute bottom-6 right-4 w-48 rounded-xl bg-dark-surface-container-high/95 backdrop-blur-2xl border border-dark-primary/15 p-gutter-sm flex flex-col gap-0.5 shadow-2xl z-50"
          >
          <button
            type="button"
            onClick={() => {
              onAddPage();
              setMenuPageIdx(null);
            }}
            className="w-full text-left px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest"
          >
            Add page
          </button>
          <button
            type="button"
            onClick={() => {
              onDuplicatePage(menuPageIdx);
              setMenuPageIdx(null);
            }}
            className="w-full text-left px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => {
              onCopyPage(menuPageIdx);
              setMenuPageIdx(null);
            }}
            className="w-full text-left px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest"
          >
            Copy
          </button>
          <button
            type="button"
            disabled={pages.length <= 1}
            onClick={() => {
              onCutPage(menuPageIdx);
              setMenuPageIdx(null);
            }}
            className="w-full text-left px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest disabled:opacity-40"
          >
            Cut
          </button>
          <div className="flex items-center gap-1 px-gutter-md py-gutter-xs">
            <button
              type="button"
              disabled={menuPageIdx <= 0}
              onClick={() => {
                onReorderPage(menuPageIdx, menuPageIdx - 1);
                setMenuPageIdx(null);
              }}
              className="flex-1 py-1 rounded-sm bg-dark-surface-container flex items-center justify-center text-dark-primary disabled:opacity-40"
              aria-label="Move page up"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={menuPageIdx >= pages.length - 1}
              onClick={() => {
                onReorderPage(menuPageIdx, menuPageIdx + 1);
                setMenuPageIdx(null);
              }}
              className="flex-1 py-1 rounded-sm bg-dark-surface-container flex items-center justify-center text-dark-primary disabled:opacity-40"
              aria-label="Move page down"
            >
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="w-full px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-dark-on-surface-variant/60 flex items-center justify-between cursor-not-allowed"
          >
            <span>Save as PNG</span>
            <span className="font-mono text-[11px] text-dark-on-surface-variant/60">Coming soon</span>
          </button>
          <button
            type="button"
            disabled={pages.length <= 1}
            onClick={() => {
              onDeletePage(menuPageIdx);
              setMenuPageIdx(null);
            }}
            className="w-full text-left px-gutter-md py-gutter-xs rounded-sm font-body text-body-md text-ink-red hover:bg-dark-surface-container-highest disabled:opacity-40"
          >
            Delete
          </button>
          </div>
        </>
      )}
    </aside>
  );
}

/* ==================== 4. Colour Switch Popover ==================== */
function normalizeHexColor(raw: string, fallback = '#FFFFFF'): string {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return fallback;
}

export function ColourSwitchPopover({
  initialColor,
  title = 'Color picker',
  toolbarSwatches,
  onReplaceToolbarSwatch,
  activeSlotIndex = 0,
  onSelectSlot,
  typingColorTarget,
  onChangeTypingColorTarget,
  onRequestCanvasEyedropper,
  onDone,
  onCancel,
}: {
  initialColor: string;
  title?: string;
  toolbarSwatches?: string[];
  onReplaceToolbarSwatch?: (slotIdx: number, hex: string) => void;
  activeSlotIndex?: number;
  onSelectSlot?: (slotIdx: number) => void;
  typingColorTarget?: 'text' | 'highlight';
  onChangeTypingColorTarget?: (target: 'text' | 'highlight') => void;
  onRequestCanvasEyedropper?: () => void;
  onDone: (hex: string) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<'swatches' | 'wheel'>('swatches');
  const [wheelMode, setWheelMode] = useState<ColorWheelMode>('square');
  const [currentSlot, setCurrentSlot] = useState<number>(activeSlotIndex);
  const [hex, setHex] = useState(normalizeHexColor(initialColor, '#FFFA99'));
  const [hexDraft, setHexDraft] = useState(normalizeHexColor(initialColor, '#FFFA99'));
  const rgb = hexToRgb(hex);

  useEffect(() => {
    setCurrentSlot(activeSlotIndex);
  }, [activeSlotIndex]);

  useEffect(() => {
    const normalized = normalizeHexColor(initialColor, '#FFFA99');
    setHex(normalized);
    setHexDraft(normalized);
  }, [initialColor]);

  const commitHex = (next: string) => {
    const normalized = normalizeHexColor(next, hex);
    setHex(normalized);
    setHexDraft(normalized);
    if (onReplaceToolbarSwatch) {
      onReplaceToolbarSwatch(currentSlot, normalized);
    }
  };

  const updateRgbChannel = (channel: 'r' | 'g' | 'b', rawVal: string) => {
    const num = Math.max(0, Math.min(255, Number.parseInt(rawVal || '0', 10) || 0));
    const next = { ...rgb, [channel]: num };
    const toHex = (v: number) => v.toString(16).padStart(2, '0').toUpperCase();
    commitHex(`#${toHex(next.r)}${toHex(next.g)}${toHex(next.b)}`);
  };

  return (
    <div
      role="dialog"
      aria-label={title}
      className="fixed top-[74px] sm:top-[82px] left-3 sm:left-24 z-40 w-[min(92vw,350px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[28px] bg-[#1d1d20]/95 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="w-4 h-4 rounded-full border border-white/30"
            style={{ backgroundColor: hex }}
          />
          <span className="font-label text-label-lg text-dark-primary">{title}</span>
        </div>
        <button
          type="button"
          aria-label="Close color picker"
          onClick={onCancel}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Prominent Toolbar Button Slot Selector */}
      {toolbarSwatches && toolbarSwatches.length > 0 && onReplaceToolbarSwatch && (
        <div className="flex flex-col gap-1.5 p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs text-white/80 font-medium">
              Change toolbar button color
            </span>
            <span className="font-mono text-[11px] text-ink-blue font-semibold">
              Slot {currentSlot + 1}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {toolbarSwatches.map((slotHex, idx) => {
              const isSelectedSlot = currentSlot === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Customize toolbar button ${idx + 1}`}
                  onClick={() => {
                    setCurrentSlot(idx);
                    onSelectSlot?.(idx);
                    setHex(normalizeHexColor(slotHex, '#FFFFFF'));
                    setHexDraft(normalizeHexColor(slotHex, '#FFFFFF'));
                  }}
                  className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${
                    isSelectedSlot
                      ? 'bg-white/15 border-white ring-2 ring-white/60 scale-[1.03]'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-black/30 shadow-xs"
                    style={{ backgroundColor: slotHex }}
                  />
                  <span className="font-mono text-[10px] text-white/70">Button {idx + 1}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {typingColorTarget && onChangeTypingColorTarget && (
        <div className="grid grid-cols-2 p-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60">
          {(
            [
              { id: 'text', label: 'Text colour' },
              { id: 'highlight', label: 'Highlight colour' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeTypingColorTarget(opt.id)}
              className={`py-1 rounded-full font-label text-label-md transition-colors ${
                typingColorTarget === opt.id
                  ? 'bg-dark-surface-container-highest text-dark-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-primary'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 p-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60">
        <button
          type="button"
          onClick={() => setTab('swatches')}
          className={`py-gutter-xs rounded-full font-label text-label-md ${
            tab === 'swatches' ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
          }`}
        >
          Swatches
        </button>
        <button
          type="button"
          onClick={() => setTab('wheel')}
          className={`py-gutter-xs rounded-full font-label text-label-md ${
            tab === 'wheel' ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
          }`}
        >
          Color Wheel
        </button>
      </div>

      {tab === 'swatches' ? (
        <div className="grid grid-cols-10 gap-0.5 rounded-sm overflow-hidden">
          {SWATCH_COLORS.map((sHex) => (
            <button
              key={sHex}
              type="button"
              aria-label={`Color ${sHex}`}
              onClick={() => commitHex(sHex)}
              className={`h-6 w-full hover:scale-110 transition-transform ${
                hex === sHex ? 'ring-2 ring-dark-primary z-10' : ''
              }`}
              style={{ backgroundColor: sHex }}
            />
          ))}
        </div>
      ) : (
        <ColorWheelPicker
          color={hex}
          wheelMode={wheelMode}
          onChangeMode={setWheelMode}
          onChangeColor={commitHex}
        />
      )}

      <div className="flex items-center justify-between gap-gutter-sm">
        <span
          className="w-11 h-9 rounded-md border border-dark-outline-variant/60 shrink-0 shadow-inner"
          style={{ backgroundColor: hex }}
        />
        <div className="flex items-center gap-1.5 font-mono text-mono-sm tabular-nums flex-1 min-w-0">
          <label className="flex flex-col items-center flex-1 min-w-[74px]">
            <span className="font-label text-[10px] text-dark-on-surface-variant">Hex</span>
            <input
              type="text"
              aria-label="Hex color"
              value={hexDraft}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setHexDraft(v);
                if (/^#?([0-9A-F]{6}|[0-9A-F]{3})$/i.test(v.trim())) {
                  setHex(normalizeHexColor(v, hex));
                }
              }}
              onBlur={() => setHexDraft(hex)}
              className="w-full text-center px-1 py-0.5 rounded bg-dark-surface-container-low border border-dark-outline-variant/50 text-dark-primary text-[12px] focus:outline-none focus:border-ink-blue"
            />
          </label>
          {(
            [
              { key: 'r', label: 'R', val: rgb.r },
              { key: 'g', label: 'G', val: rgb.g },
              { key: 'b', label: 'B', val: rgb.b },
            ] as const
          ).map((ch) => (
            <label key={ch.key} className="flex flex-col items-center w-11">
              <span className="font-label text-[10px] text-dark-on-surface-variant">{ch.label}</span>
              <input
                type="number"
                min={0}
                max={255}
                aria-label={`${ch.label} channel`}
                value={ch.val}
                onChange={(e) => updateRgbChannel(ch.key, e.target.value)}
                className="w-full text-center px-1 py-0.5 rounded bg-dark-surface-container-low border border-dark-outline-variant/50 text-dark-primary font-mono text-[12px] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:border-ink-blue"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="border-t border-dashed border-dark-outline-variant/60" />

      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          {QUICK_PICK_COLORS.map((q) => (
            <button
              key={q.hex}
              type="button"
              aria-label={q.label}
              onClick={() => commitHex(q.hex)}
              className="w-7 h-7 rounded-full border border-dark-outline-variant/60 hover:scale-105 transition-transform"
              style={{ backgroundColor: q.hex }}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label
            title="System color wheel"
            className="w-7 h-7 rounded-full rainbow-swatch cursor-pointer border border-white/25 relative overflow-hidden flex items-center justify-center"
          >
            <input
              type="color"
              aria-label="System color wheel"
              value={hex}
              onChange={(e) => commitHex(e.target.value)}
              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
            />
          </label>
          <button
            type="button"
            aria-label="Pick color from screen"
            title="Pick color from screen or page"
            onClick={async () => {
              const win = window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } };
              if (win.EyeDropper) {
                try {
                  const res = await new win.EyeDropper().open();
                  commitHex(res.sRGBHex);
                  return;
                } catch {
                  // Cancelled or blocked inside WebView — fall back to in-app page dropper
                }
              }
              onRequestCanvasEyedropper?.();
            }}
            className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-ink-blue/20 flex items-center justify-center text-dark-primary hover:text-ink-blue transition-colors"
          >
            <Pipette className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-around pt-gutter-xs border-t border-dark-outline-variant/40">
        <button
          type="button"
          onClick={onCancel}
          className="font-label text-label-lg text-dark-on-surface-variant hover:text-dark-primary"
        >
          Cancel
        </button>
        <span className="h-4 w-px bg-dark-outline-variant/60" aria-hidden="true" />
        <button
          type="button"
          onClick={() => {
            if (toolbarSwatches && onReplaceToolbarSwatch) {
              onReplaceToolbarSwatch(currentSlot, hex);
            }
            onDone(hex);
          }}
          className="font-label text-label-lg text-dark-primary hover:text-dark-secondary"
        >
          Done
        </button>
      </div>
    </div>
  );
}

/* ==================== 5. Pen Menu Popover (Samsung-style) ==================== */
export function PenMenuPopover({
  penType,
  width,
  opacity,
  lineStyle,
  variableThickness,
  straighten,
  color,
  onChangePenType,
  onChangeWidth,
  onChangeOpacity,
  onChangeLineStyle,
  onToggleVariableThickness,
  onToggleStraighten,
  onChangeColor,
  onClose,
}: {
  penType: PenType;
  width: number;
  opacity: number;
  lineStyle: LineStyle;
  variableThickness: boolean;
  straighten: boolean;
  color: string;
  onChangePenType: (t: PenType) => void;
  onChangeWidth: (w: number) => void;
  onChangeOpacity: (o: number) => void;
  onChangeLineStyle: (s: LineStyle) => void;
  onToggleVariableThickness: () => void;
  onToggleStraighten: () => void;
  onChangeColor: (hex: string) => void;
  onClose: () => void;
}) {
  const dashArray =
    lineStyle === 'dashed'
      ? `${width * 2.6} ${width * 1.6}`
      : lineStyle === 'dotted'
        ? `0.1 ${width * 1.8}`
        : lineStyle === 'dash-dot'
          ? `${width * 2.6} ${width * 1.4} 0.1 ${width * 1.4}`
          : undefined;

  return (
    <div
      role="dialog"
      aria-label="Pen settings"
      className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,344px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-7 h-7 rounded-full bg-ink-blue/15 flex items-center justify-center">
            <PenStyleIcon penType={penType} className="w-4 h-4 text-ink-blue" />
          </span>
          <span className="font-label text-label-lg text-dark-primary capitalize">
            {penType === 'fineliner' ? 'Pen' : penType === 'pencil' ? 'Pencil / Var' : penType}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close pen menu"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live Stroke Preview */}
      <div className="h-12 w-full rounded-xl bg-dark-surface-container-lowest/80 border border-dark-outline-variant/40 flex items-center justify-center px-4">
        <svg viewBox="0 0 240 44" className="w-full h-10 overflow-visible">
          <path
            d="M 12 28 C 60 6, 108 38, 156 18 C 186 6, 208 26, 228 20"
            fill="none"
            stroke={color}
            strokeWidth={Math.max(1.5, Math.min(18, width))}
            strokeOpacity={opacity}
            strokeLinecap="round"
            strokeDasharray={dashArray}
          />
        </svg>
      </div>

      {/* 5 Pen Nibs */}
      <div className="grid grid-cols-5 gap-1">
        {[
          { id: 'fountain' as PenType, label: 'Fountain' },
          { id: 'calligraphy' as PenType, label: 'Callig' },
          { id: 'fineliner' as PenType, label: 'Pen' },
          { id: 'pencil' as PenType, label: 'Pencil' },
          { id: 'brush' as PenType, label: 'Brush' },
        ].map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangePenType(id)}
            className={`py-2 rounded-lg flex flex-col items-center gap-1 transition-colors ${
              penType === id
                ? 'bg-dark-surface-container-highest text-dark-primary ring-1 ring-dark-primary/20'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high'
            }`}
          >
            <PenStyleIcon penType={id} className="w-4 h-4" />
            <span className="font-label text-[11px]">{label}</span>
          </button>
        ))}
      </div>

      {/* Line Style Picker (Normal / Dashed / Dotted / Dotted-Dash) */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">
          Line style
        </span>
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'solid' as LineStyle, label: 'Normal', dash: undefined },
            { id: 'dashed' as LineStyle, label: 'Dash', dash: '6 4' },
            { id: 'dotted' as LineStyle, label: 'Dot', dash: '0.1 5' },
            { id: 'dash-dot' as LineStyle, label: 'Dash-Dot', dash: '7 3.5 0.1 3.5' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeLineStyle(opt.id)}
              title={opt.label}
              className={`h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors border ${
                lineStyle === opt.id
                  ? 'bg-dark-surface-container-highest border-dark-primary/30 text-dark-primary'
                  : 'bg-dark-surface-container-low border-transparent text-dark-on-surface-variant hover:bg-dark-surface-container-high'
              }`}
            >
              <svg viewBox="0 0 36 8" className="w-8 h-2">
                <line
                  x1="2"
                  y1="4"
                  x2="34"
                  y2="4"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={opt.dash}
                />
              </svg>
              <span className="font-label text-[9px] leading-none">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Thickness Slider */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Decrease stroke size"
          onClick={() => onChangeWidth(Math.max(1, width - 1))}
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <input
          type="range"
          min={1}
          max={24}
          value={width}
          onChange={(e) => onChangeWidth(Number(e.target.value))}
          className="flex-1 accent-ink-blue"
        />
        <span className="w-7 text-center font-mono text-mono-sm tabular-nums text-dark-primary">
          {width}
        </span>
        <button
          type="button"
          aria-label="Increase stroke size"
          onClick={() => onChangeWidth(Math.min(24, width + 1))}
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Opacity Slider */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between font-label text-label-md text-dark-on-surface-variant">
          <span>Opacity</span>
          <span className="font-mono tabular-nums text-dark-primary">{Math.round(opacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={20}
          max={100}
          value={Math.round(opacity * 100)}
          onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
          className="w-full accent-ink-blue"
        />
      </div>

      {/* Toggles */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-body text-body-md text-dark-primary">Variable thickness</span>
          <button
            type="button"
            role="switch"
            aria-checked={variableThickness}
            onClick={onToggleVariableThickness}
            className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
              variableThickness ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                variableThickness ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-body text-body-md text-dark-primary">Straighten lines</span>
          <button
            type="button"
            role="switch"
            aria-checked={straighten}
            onClick={onToggleStraighten}
            className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
              straighten ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                straighten ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Mini Color Picker */}
      <MiniColorRow
        colors={PEN_PALETTE_COLORS.slice(0, 7).map((c) => c.hex)}
        value={color}
        onChange={onChangeColor}
      />
    </div>
  );
}

/* ==================== 5b. Highlighter Popover ==================== */
export function HighlighterPopover({
  config,
  onChange,
  onClose,
}: {
  config: HighlighterConfig;
  onChange: (patch: Partial<HighlighterConfig>) => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Highlighter settings"
      className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,328px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-ink-yellow/15 flex items-center justify-center">
            <HighlighterToolIcon className="w-4 h-4 text-ink-yellow" />
          </span>
          <span className="font-label text-label-lg text-dark-primary">Highlighter</span>
        </div>
        <button
          type="button"
          aria-label="Close highlighter menu"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live Preview */}
      <div className="h-12 w-full rounded-xl bg-dark-surface-container-lowest/80 border border-dark-outline-variant/40 flex items-center justify-center px-4">
        <div
          className="w-full max-w-[210px] transition-all"
          style={{
            height: `${Math.max(10, Math.min(34, config.width * 2.6))}px`,
            backgroundColor: config.color,
            opacity: Math.max(0.2, Math.min(0.85, config.opacity * 0.6)),
            borderRadius: config.shape === 'rounded' ? '9999px' : '2px',
          }}
        />
      </div>

      {/* 2 Shapes: Normal (Chisel) / Rounded Pill */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { id: 'chisel' as HighlighterShape, label: 'Normal (Flat)' },
          { id: 'rounded' as HighlighterShape, label: 'Rounded Pill' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange({ shape: opt.id })}
            className={`py-2.5 px-2 rounded-xl flex flex-col items-center gap-1.5 border transition-colors ${
              config.shape === opt.id
                ? 'bg-dark-surface-container-highest border-dark-primary/30 text-dark-primary'
                : 'bg-dark-surface-container-low border-transparent text-dark-on-surface-variant hover:bg-dark-surface-container-high'
            }`}
          >
            <span
              className="w-12 h-3.5 block"
              style={{
                backgroundColor: config.color,
                opacity: 0.72,
                borderRadius: opt.id === 'rounded' ? '9999px' : '1px',
              }}
            />
            <span className="font-label text-[11px]">{opt.label}</span>
          </button>
        ))}
      </div>

      {/* Thickness */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Decrease highlighter size"
          onClick={() => onChange({ width: Math.max(3, config.width - 1) })}
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <input
          type="range"
          min={3}
          max={16}
          value={config.width}
          onChange={(e) => onChange({ width: Number(e.target.value) })}
          className="flex-1 accent-ink-yellow"
        />
        <span className="w-7 text-center font-mono text-mono-sm tabular-nums text-dark-primary">
          {config.width}
        </span>
        <button
          type="button"
          aria-label="Increase highlighter size"
          onClick={() => onChange({ width: Math.min(16, config.width + 1) })}
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Opacity */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between font-label text-label-md text-dark-on-surface-variant">
          <span>Opacity</span>
          <span className="font-mono tabular-nums text-dark-primary">
            {Math.round(config.opacity * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={25}
          max={100}
          value={Math.round(config.opacity * 100)}
          onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
          className="w-full accent-ink-yellow"
        />
      </div>

      {/* Straighten lines */}
      <div className="flex items-center justify-between">
        <span className="font-body text-body-md text-dark-primary">Straighten lines</span>
        <button
          type="button"
          role="switch"
          aria-checked={config.straighten}
          onClick={() => onChange({ straighten: !config.straighten })}
          className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
            config.straighten ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
              config.straighten ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      <MiniColorRow
        colors={MINI_HIGHLIGHTER_COLORS.slice(0, 7)}
        value={config.color}
        onChange={(hex) => onChange({ color: hex })}
      />
    </div>
  );
}

/* ==================== 5c. Laser Pointer Popover ==================== */
export function LaserPointerPopover({
  config,
  onChange,
  onClose,
}: {
  config: LaserConfig;
  onChange: (patch: Partial<LaserConfig>) => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Laser pointer settings"
      className="fixed top-[74px] sm:top-[82px] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,328px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-ink-red/15 flex items-center justify-center">
            <LaserPointerIcon className="w-4 h-4 text-ink-red" />
          </span>
          <span className="font-label text-label-lg text-dark-primary">Laser pointer</span>
        </div>
        <button
          type="button"
          aria-label="Close laser menu"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 3 Pointer Styles */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'line' as LaserStyle, label: 'Trail' },
          { id: 'bordered' as LaserStyle, label: 'Bordered' },
          { id: 'dot' as LaserStyle, label: 'Dot' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange({ style: opt.id })}
            className={`py-2.5 px-2 rounded-xl flex flex-col items-center gap-1.5 border transition-colors ${
              config.style === opt.id
                ? 'bg-dark-surface-container-highest border-dark-primary/30 text-dark-primary'
                : 'bg-dark-surface-container-low border-transparent text-dark-on-surface-variant hover:bg-dark-surface-container-high'
            }`}
          >
            {opt.id === 'line' && (
              <span
                className="w-9 h-1.5 rounded-full block"
                style={{
                  background:
                    config.colorMode === 'rainbow'
                      ? 'linear-gradient(90deg, #ff6b6b, #ffd93d, #6bcb77, #4d96ff, #c77dff)'
                      : config.color,
                }}
              />
            )}
            {opt.id === 'bordered' && (
              <span
                className="w-9 h-3 rounded-full block border-2"
                style={{
                  borderColor: config.colorMode === 'rainbow' ? '#ff6b6b' : config.borderColor,
                  backgroundColor: config.colorMode === 'rainbow' ? '#FFFFFF' : config.fillColor,
                }}
              />
            )}
            {opt.id === 'dot' && (
              <span
                className="w-4 h-4 rounded-full block border-2 bg-white shadow-sm"
                style={{
                  borderColor: config.colorMode === 'rainbow' ? '#ff6b6b' : config.color,
                }}
              />
            )}
            <span className="font-label text-[11px]">{opt.label}</span>
          </button>
        ))}
      </div>

      {/* Rainbow / Single colour radio */}
      <div className="flex flex-col gap-2">
        {[
          { id: 'rainbow' as LaserColorMode, label: 'Rainbow' },
          { id: 'single' as LaserColorMode, label: 'Single colour' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange({ colorMode: opt.id })}
            className="flex items-center gap-2.5 py-1 text-left"
          >
            <span
              className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center ${
                config.colorMode === opt.id ? 'border-ink-blue' : 'border-dark-outline-variant'
              }`}
            >
              {config.colorMode === opt.id && (
                <span className="w-2 h-2 rounded-full bg-ink-blue" />
              )}
            </span>
            <span className="font-body text-body-md text-dark-primary">{opt.label}</span>
          </button>
        ))}
      </div>

      {/* Single color pickers (Border + Fill for Bordered mode, or single color for Trail/Dot) */}
      {config.colorMode === 'single' &&
        (config.style === 'bordered' ? (
          <div className="flex flex-col gap-3">
            <MiniColorRow
              label="Border colour"
              colors={MINI_LASER_COLORS.slice(0, 7)}
              value={config.borderColor}
              onChange={(hex) => onChange({ borderColor: hex })}
            />
            <MiniColorRow
              label="Fill colour"
              colors={['#FFFFFF', '#FEE2E2', '#FEF9C3', '#DCFCE7', '#DBEAFE', '#F3E8FF', '#1C1B1B']}
              value={config.fillColor}
              onChange={(hex) => onChange({ fillColor: hex })}
            />
          </div>
        ) : (
          <MiniColorRow
            colors={MINI_LASER_COLORS.slice(0, 7)}
            value={config.color}
            onChange={(hex) => onChange({ color: hex })}
          />
        ))}
    </div>
  );
}

/* ==================== Shared One UI 10 Slider ==================== */
function OneUiSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  label,
  unit = '',
}: {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  label: string;
  unit?: string;
}) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between font-label text-label-md text-dark-on-surface-variant">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-dark-primary">
          {value}
          {unit}
        </span>
      </div>
      <div className="relative h-7 flex items-center gap-2">
        <button
          type="button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          onClick={() => onChange(Math.max(min, value - step))}
          className="w-6 h-6 rounded-full flex items-center justify-center text-dark-primary/80 hover:bg-dark-surface-container-highest transition-colors shrink-0"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <div className="relative flex-1 flex items-center">
          <div className="w-full h-1.5 rounded-full bg-dark-surface-container-highest overflow-hidden pointer-events-none">
            <div
              className="h-full rounded-full bg-ink-blue"
              style={{ width: `${pct}%` }}
            />
          </div>
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute w-4 h-4 rounded-full bg-dark-primary shadow-md border-2 border-ink-blue -translate-x-1/2"
            style={{ left: `${pct}%` }}
          />
        </div>
        <button
          type="button"
          aria-label={`Increase ${label.toLowerCase()}`}
          onClick={() => onChange(Math.min(max, value + step))}
          className="w-6 h-6 rounded-full flex items-center justify-center text-dark-primary/80 hover:bg-dark-surface-container-highest transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/* ==================== 5d. Tape Popover (Samsung-style masking tape) ==================== */
export function TapePopover({
  config,
  onChange,
  onRemoveAllTape,
  onClose,
}: {
  config: TapeConfig;
  onChange: (patch: Partial<TapeConfig>) => void;
  onRemoveAllTape: (scope: 'page' | 'all') => void;
  onClose: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div
      role="dialog"
      aria-label="Tape settings"
      className="fixed top-[74px] sm:top-[82px] left-3 sm:left-44 z-40 w-[min(92vw,340px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[28px] bg-[#1d1d20]/95 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-ink-blue/15 flex items-center justify-center">
            <MaskingTapeIcon className="w-4 h-4 text-ink-blue" />
          </span>
          <span className="font-label text-label-lg text-dark-primary">Tape</span>
        </div>
        <button
          type="button"
          aria-label="Close tape menu"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live Tape Preview */}
      <div className="h-12 w-full rounded-xl bg-dark-surface-container-lowest/80 border border-dark-outline-variant/40 flex items-center justify-center px-4">
        <div
          className="w-44 rounded-sm transition-all"
          style={{
            height: `${Math.max(14, Math.min(34, config.width * 0.72))}px`,
            ...(config.mode === 'pattern' && config.pattern !== 'solid'
              ? TAPE_PATTERN_OPTIONS.find((p) => p.id === config.pattern)?.css
              : { backgroundColor: config.color }),
          }}
        />
      </div>

      {/* Thickness Slider with OneUiSlider */}
      <OneUiSlider
        min={16}
        max={64}
        step={2}
        value={config.width}
        onChange={(val) => onChange({ width: val })}
        label="Tape width"
        unit="px"
      />

      {/* Quick Text-size tape presets (T / T / T) */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { w: 20, label: 'Small' },
          { w: 30, label: 'Medium' },
          { w: 44, label: 'Large' },
        ].map((preset) => (
          <button
            key={preset.w}
            type="button"
            title={`${preset.label} tape`}
            onClick={() => onChange({ width: preset.w })}
            className={`h-8 rounded-lg border font-headline transition-colors ${
              config.width === preset.w
                ? 'bg-dark-surface-container-highest border-dark-primary/30 text-ink-blue'
                : 'bg-dark-surface-container-low border-transparent text-dark-primary/80 hover:bg-dark-surface-container-high'
            }`}
            style={{ fontSize: preset.w === 20 ? '12px' : preset.w === 30 ? '15px' : '19px' }}
          >
            T
          </button>
        ))}
      </div>

      {/* Straighten lines */}
      <div className="flex items-center justify-between">
        <span className="font-body text-body-md text-dark-primary">Straighten lines</span>
        <button
          type="button"
          role="switch"
          aria-checked={config.straighten}
          onClick={() => onChange({ straighten: !config.straighten })}
          className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
            config.straighten ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
              config.straighten ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Colour / Patterns Tabs */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant/40">
        {(['color', 'pattern'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onChange({ mode: tab, ...(tab === 'color' ? { pattern: 'solid' as TapePattern } : config.pattern === 'solid' ? { pattern: 'stripes-blue' as TapePattern } : {}) })}
            className={`py-1 rounded-full font-label text-label-md capitalize transition-colors ${
              config.mode === tab
                ? 'bg-dark-surface-container-highest text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            {tab === 'color' ? 'Colour' : 'Patterns'}
          </button>
        ))}
      </div>

      {config.mode === 'color' ? (
        <MiniColorRow
          colors={MINI_TAPE_COLORS.slice(0, 7)}
          value={config.color}
          onChange={(hex) => onChange({ color: hex, pattern: 'solid', mode: 'color' })}
        />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {TAPE_PATTERN_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-label={p.label}
              onClick={() => onChange({ mode: 'pattern', pattern: p.id })}
              className={`h-8 rounded-md border transition-transform ${
                config.pattern === p.id
                  ? 'border-dark-primary ring-2 ring-ink-blue/80 scale-[1.03]'
                  : 'border-white/15 hover:scale-[1.02]'
              }`}
              style={p.css}
            />
          ))}
        </div>
      )}

      <p className="font-body text-[11px] text-dark-on-surface-variant">
        Tip: tap any tape strip on the page to peel &amp; peek underneath.
      </p>

      {/* Remove all tape */}
      <div className="pt-1 border-t border-dark-outline-variant/40">
        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full py-2 rounded-lg font-label text-label-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Remove all tape
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onRemoveAllTape('page');
                setConfirmClear(false);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-dark-surface-container-highest font-label text-label-md text-dark-primary"
            >
              This page
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveAllTape('all');
                setConfirmClear(false);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-ink-red/20 border border-ink-red/40 font-label text-label-md text-ink-red"
            >
              All pages
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 5e. Eraser Popover (Samsung-style Handwriting Eraser) ==================== */
export function EraserPopover({
  behavior,
  config,
  onChangeBehavior,
  onChangeConfig,
  onEraseAll,
  onClose,
}: {
  behavior: EraserBehavior;
  config: EraserConfig;
  onChangeBehavior: (b: EraserBehavior) => void;
  onChangeConfig: (patch: Partial<EraserConfig>) => void;
  onEraseAll: (scope: 'page' | 'all') => void;
  onClose: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div
      role="dialog"
      aria-label="Handwriting eraser settings"
      className="fixed top-[74px] sm:top-[82px] left-3 sm:left-52 z-40 w-[min(92vw,330px)] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[28px] bg-[#1d1d20]/95 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-4 flex flex-col gap-3.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-ink-red/15 flex items-center justify-center">
            <EraserToolIcon className="w-4 h-4 text-ink-red" />
          </span>
          <span className="font-label text-label-lg text-dark-primary">Handwriting eraser</span>
        </div>
        <button
          type="button"
          aria-label="Close eraser menu"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Stroke vs Area radios */}
      <div className="flex flex-col gap-2">
        {[
          { id: 'stroke' as EraserBehavior, label: 'Stroke eraser' },
          { id: 'area' as EraserBehavior, label: 'Area eraser' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChangeBehavior(opt.id)}
            className="flex items-center gap-2.5 py-1 text-left"
          >
            <span
              className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center ${
                behavior === opt.id ? 'border-ink-blue' : 'border-dark-outline-variant'
              }`}
            >
              {behavior === opt.id && <span className="w-2 h-2 rounded-full bg-ink-blue" />}
            </span>
            <span className="font-body text-body-md text-dark-primary">{opt.label}</span>
          </button>
        ))}
      </div>

      {/* Eraser Size Preview + OneUiSlider */}
      <div className="flex flex-col gap-2">
        <div className="h-14 w-full rounded-xl bg-dark-surface-container-lowest/80 border border-dark-outline-variant/40 flex items-center justify-center">
          <span
            className="rounded-full bg-dark-primary/20 border-2 border-dark-primary transition-all"
            style={{
              width: `${Math.min(48, Math.max(12, config.size * 0.9))}px`,
              height: `${Math.min(48, Math.max(12, config.size * 0.9))}px`,
            }}
          />
        </div>
        <OneUiSlider
          min={8}
          max={64}
          step={2}
          value={config.size}
          onChange={(val) => onChangeConfig({ size: val })}
          label="Eraser size"
          unit="px"
        />
      </div>

      {/* Filters: Highlighter only / Tape only */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-body text-body-md text-dark-primary">Erase highlighter only</span>
          <button
            type="button"
            role="switch"
            aria-checked={config.highlighterOnly}
            onClick={() =>
              onChangeConfig({
                highlighterOnly: !config.highlighterOnly,
                tapeOnly: !config.highlighterOnly ? false : config.tapeOnly,
              })
            }
            className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
              config.highlighterOnly ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                config.highlighterOnly ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-body text-body-md text-dark-primary">Erase tape only</span>
          <button
            type="button"
            role="switch"
            aria-checked={config.tapeOnly}
            onClick={() =>
              onChangeConfig({
                tapeOnly: !config.tapeOnly,
                highlighterOnly: !config.tapeOnly ? false : config.highlighterOnly,
              })
            }
            className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
              config.tapeOnly ? 'bg-ink-blue' : 'bg-dark-surface-container-highest'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                config.tapeOnly ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Erase all handwriting */}
      <div className="pt-1 border-t border-dark-outline-variant/40">
        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full py-2 rounded-lg font-label text-label-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Erase all handwriting
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onEraseAll('page');
                setConfirmClear(false);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-dark-surface-container-highest font-label text-label-md text-dark-primary"
            >
              Current page
            </button>
            <button
              type="button"
              onClick={() => {
                onEraseAll('all');
                setConfirmClear(false);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-ink-red/20 border border-ink-red/40 font-label text-label-md text-ink-red"
            >
              All pages
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 6. Note Style Modal ==================== */
export function NoteStyleModal({
  template,
  cover,
  pageSize = 'auto',
  pageOrientation = 'vertical',
  onApply,
  onClose,
}: {
  template: PageTemplate;
  cover: CoverConfig;
  pageSize?: PageSizeId;
  pageOrientation?: PageOrientation;
  onApply: (
    nextTemplate: PageTemplate,
    nextCover: CoverConfig,
    nextPageSize: PageSizeId,
    nextOrientation: PageOrientation,
  ) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'page' | 'cover'>('page');
  const [pageCat, setPageCat] = useState<PageTemplateCategory>('basic');
  const [selTemplate, setSelTemplate] = useState<PageTemplate>(template);
  const [selCover, setSelCover] = useState<CoverConfig>(cover);
  const [selSize, setSelSize] = useState<PageSizeId>(pageSize);
  const [selOrientation, setSelOrientation] = useState<PageOrientation>(pageOrientation);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="noteStyleTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/65 backdrop-blur-md p-gutter-md sm:p-gutter-lg"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-5 flex flex-col gap-gutter-md shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in">
        <header className="flex items-center justify-between">
          <h2 id="noteStyleTitle" className="font-headline text-headline-md text-dark-primary">
            Note style
          </h2>
          <button
            type="button"
            aria-label="Close note style"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="grid grid-cols-2 gap-gutter-md">
          <button
            type="button"
            aria-pressed={tab === 'cover'}
            onClick={() => {
              setTab('cover');
              setSelCover((c) => ({ ...c, enabled: true }));
            }}
            className="flex flex-col items-center gap-gutter-xs"
          >
            <div
              className={`relative w-full h-32 rounded-lg border flex items-center justify-center overflow-hidden ${
                tab === 'cover'
                  ? 'bg-dark-surface-container-highest border-dark-primary/30'
                  : 'bg-dark-surface-container-high border-dark-outline-variant/60'
              }`}
            >
              {selCover.enabled ? (
                <div
                  className="w-22 h-26 rounded-sm flex flex-col overflow-hidden shadow-lg"
                  style={{ backgroundColor: COVER_PALETTES[selCover.palette].base }}
                >
                  <div
                    className="h-8 flex items-center justify-end px-gutter-xs"
                    style={{ backgroundColor: COVER_PALETTES[selCover.palette].accent }}
                  >
                    {selCover.sticker !== 'none' ? (
                      <StickerIcon id={selCover.sticker} className="w-3.5 h-3.5 text-dark-primary" />
                    ) : (
                      <Smile className="w-3.5 h-3.5 text-dark-primary" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex-1 p-gutter-xs flex items-center">
                    <span className="font-label text-label-md text-light-on-surface">Cover</span>
                  </div>
                </div>
              ) : (
                <div className="w-9 h-9 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-on-surface-variant">
                  <Plus className="w-5 h-5" aria-hidden="true" />
                </div>
              )}
            </div>
            <span className="font-label text-label-md text-dark-on-surface-variant">
              {selCover.enabled ? 'Cover' : 'Add cover'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={tab === 'page'}
            onClick={() => setTab('page')}
            className="flex flex-col items-center gap-gutter-xs"
          >
            <div
              className={`w-full h-32 rounded-lg border flex items-center justify-center ${
                tab === 'page'
                  ? 'bg-dark-surface-container-highest border-dark-primary/30'
                  : 'bg-dark-surface-container-high border-dark-outline-variant/60'
              }`}
            >
              <div
                className={`rounded-sm bg-dark-surface-container-low border border-dark-outline-variant/60 shadow-lg transition-all duration-150 ${
                  selOrientation === 'horizontal' ? 'w-28 h-20' : 'w-20 h-26'
                }`}
              />
            </div>
            <span className="font-label text-label-md text-dark-primary">Page</span>
          </button>
        </div>

        {tab === 'page' ? (
          <div className="flex flex-col gap-gutter-md">
            {/* Page Orientation & Paper Size */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Page orientation
                </span>
                <div className="grid grid-cols-2 gap-gutter-sm" role="radiogroup" aria-label="Page orientation">
                  {(
                    [
                      { id: 'vertical' as PageOrientation, label: 'Vertical', Icon: RectangleVertical },
                      { id: 'horizontal' as PageOrientation, label: 'Horizontal', Icon: RectangleHorizontal },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = selOrientation === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelOrientation(id)}
                        className={`py-2 px-gutter-md rounded-full border flex items-center justify-center gap-gutter-xs font-label text-label-md transition-colors ${
                          active
                            ? 'bg-dark-surface-container-highest border-ink-blue text-dark-primary'
                            : 'bg-dark-surface-container/60 border-dark-outline-variant/50 text-dark-on-surface-variant hover:text-dark-primary'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${active ? 'text-ink-blue' : ''}`} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Page size
                </span>
                <div className="grid grid-cols-3 gap-gutter-xs" role="radiogroup" aria-label="Page size">
                  {PAGE_SIZE_PRESETS.map((preset) => {
                    const active = selSize === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelSize(preset.id)}
                        className={`py-1.5 px-gutter-sm rounded-lg border flex flex-col items-center justify-center text-center transition-colors ${
                          active
                            ? 'bg-dark-surface-container-highest border-ink-blue text-dark-primary'
                            : 'bg-dark-surface-container/60 border-dark-outline-variant/50 text-dark-on-surface-variant hover:text-dark-primary'
                        }`}
                      >
                        <span className="font-label text-label-md leading-tight">{preset.label}</span>
                        <span className="font-mono text-[10px] opacity-70 leading-tight">
                          {preset.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Page Templates */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-xs overflow-x-auto no-scrollbar">
                {(['basic', 'academic', 'planners', 'journals', 'creative'] as PageTemplateCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPageCat(cat)}
                    className={`px-gutter-sm py-gutter-xs rounded-full capitalize font-label text-label-md whitespace-nowrap ${
                      pageCat === cat
                        ? 'bg-dark-surface-container-highest text-dark-primary'
                        : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-gutter-md">
                {PAGE_TEMPLATES_BY_CATEGORY[pageCat].map((tpl) => {
                  const selected = selTemplate === tpl.id;
                  return (
                    <button
                      key={`${pageCat}-${tpl.label}`}
                      type="button"
                      onClick={() => setSelTemplate(tpl.id)}
                      className="flex flex-col items-center gap-gutter-xs"
                    >
                      <div
                        className={`w-full h-20 rounded-sm bg-dark-surface-container-lowest overflow-hidden ${
                          selected ? 'border-2 border-ink-blue' : 'border border-dark-outline-variant/60'
                        }`}
                        style={
                          tpl.id === 'lined' || tpl.id === 'lined-narrow' || tpl.id === 'lined-wide' || tpl.id === 'journal'
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(to bottom, transparent 0, transparent 14px, rgba(142,145,147,0.35) 15px)',
                              }
                            : tpl.id === 'grid' || tpl.id === 'grid-narrow' || tpl.id === 'storyboard'
                              ? {
                                  backgroundImage:
                                    'linear-gradient(to right, rgba(142,145,147,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(142,145,147,0.28) 1px, transparent 1px)',
                                  backgroundSize: tpl.id === 'grid-narrow' ? '10px 10px' : '16px 16px',
                                }
                              : tpl.id === 'dot-grid'
                                ? {
                                    backgroundImage: 'radial-gradient(rgba(142,145,147,0.45) 1px, transparent 1px)',
                                    backgroundSize: '12px 12px',
                                  }
                                : undefined
                        }
                      />
                      <span className="font-label text-label-md text-dark-on-surface-variant text-center leading-tight">
                        {tpl.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
            <div className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-full bg-dark-surface-container border border-dark-outline-variant/40">
              {(['pattern', 'illustration', 'text'] as CoverCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelCover((c) => ({ ...c, category: cat }))}
                  className={`py-gutter-xs rounded-full capitalize font-label text-label-md ${
                    selCover.category === cat
                      ? 'bg-dark-surface-container-highest text-dark-primary'
                      : 'text-dark-on-surface-variant'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-gutter-xs">
              {(Object.keys(COVER_PALETTES) as CoverPaletteId[]).map((pid) => {
                const pal = COVER_PALETTES[pid];
                return (
                  <button
                    key={pid}
                    type="button"
                    aria-label={`${pal.label} palette`}
                    onClick={() => setSelCover((c) => ({ ...c, palette: pid }))}
                    className={`w-7 h-7 rounded-full overflow-hidden flex ${
                      selCover.palette === pid
                        ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container-low'
                        : 'opacity-85'
                    }`}
                  >
                    <span className="w-1/2 h-full" style={{ backgroundColor: pal.base }} />
                    <span className="w-1/2 h-full" style={{ backgroundColor: pal.accent }} />
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-gutter-sm">
              {(['minimal', 'spiral', 'spine', 'summary', 'wave', 'band', 'frame', 'split'] as CoverStyleId[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    aria-label={`${st} cover`}
                    onClick={() => setSelCover((c) => ({ ...c, style: st }))}
                    className={`h-14 rounded-sm overflow-hidden flex flex-col ${
                      selCover.style === st ? 'border-2 border-dark-primary' : 'border border-dark-outline-variant/60'
                    }`}
                    style={{ backgroundColor: COVER_PALETTES[selCover.palette].base }}
                  >
                    <span
                      className="h-4 w-full block"
                      style={{ backgroundColor: COVER_PALETTES[selCover.palette].accent }}
                    />
                  </button>
                ),
              )}
            </div>

            <div className="flex items-center justify-between gap-gutter-xs">
              {(['none', 'note', 'work', 'school', 'book', 'list'] as CoverStickerId[]).map((sid) => (
                <button
                  key={sid}
                  type="button"
                  aria-label={`${sid} sticker`}
                  onClick={() => setSelCover((c) => ({ ...c, sticker: sid }))}
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    selCover.sticker === sid ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
                  }`}
                >
                  {sid === 'none' ? (
                    <Ban className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <StickerIcon id={sid} className="w-4 h-4" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => onApply(selTemplate, selCover, selSize, selOrientation)}
          className="w-full py-gutter-sm rounded-full bg-dark-surface-container-highest text-dark-primary hover:bg-dark-primary hover:text-dark-on-primary transition-colors font-label text-label-lg"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

/* ==================== 7. Page Settings Modal ==================== */
export function PageSettingsModal({
  scrollDirection,
  pageBackground,
  adjustDarkMode,
  onChangeScrollDirection,
  onChangeBackground,
  onToggleAdjustDarkMode,
  onClose,
}: {
  scrollDirection: ScrollDirection;
  pageBackground: PageBackgroundId;
  adjustDarkMode: boolean;
  onChangeScrollDirection: (d: ScrollDirection) => void;
  onChangeBackground: (b: PageBackgroundId) => void;
  onToggleAdjustDarkMode: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pageSettingsTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/65 backdrop-blur-md p-gutter-lg"
    >
      <div className="w-full max-w-sm rounded-[24px] bg-dark-surface-container/92 backdrop-blur-3xl backdrop-saturate-150 border border-white/12 ring-1 ring-black/25 p-5 flex flex-col gap-gutter-lg shadow-[0_24px_60px_-12px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] animate-menu-in">
        <header className="flex items-center justify-between">
          <h2 id="pageSettingsTitle" className="font-headline text-headline-md text-dark-primary">
            Page settings
          </h2>
          <button
            type="button"
            aria-label="Close page settings"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-col gap-gutter-md">
          <span className="font-label text-label-md text-dark-on-surface-variant">
            Scrolling direction
          </span>
          <div className="flex flex-col gap-gutter-sm" role="radiogroup" aria-label="Scrolling direction">
            {[
              { id: 'vertical' as ScrollDirection, label: 'Vertical', Icon: GalleryVertical },
              { id: 'horizontal' as ScrollDirection, label: 'Horizontal', Icon: GalleryHorizontal },
              { id: 'two-page' as ScrollDirection, label: '2-page horizontal', Icon: BookOpen },
            ].map(({ id, label, Icon }) => {
              const active = scrollDirection === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeScrollDirection(id)}
                  className="w-full py-gutter-xs flex items-center justify-between text-left"
                >
                  <span className="flex items-center gap-gutter-md">
                    {active ? (
                      <CircleDot className="w-5 h-5 text-ink-blue" aria-hidden="true" />
                    ) : (
                      <Circle className="w-5 h-5 text-dark-on-surface-variant" aria-hidden="true" />
                    )}
                    <span className="font-body text-body-md text-dark-primary">{label}</span>
                  </span>
                  <Icon
                    className={`w-5 h-5 ${active ? 'text-ink-blue' : 'text-dark-on-surface-variant'}`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md text-dark-on-surface-variant">
            Background colour
          </span>
          <div className="grid grid-cols-6 h-16 rounded-lg overflow-hidden border border-dark-outline-variant/60">
            {(Object.keys(PAGE_BACKGROUND_STYLES) as PageBackgroundId[]).map((bgId) => {
              const meta = PAGE_BACKGROUND_STYLES[bgId];
              const active = pageBackground === bgId;
              return (
                <button
                  key={bgId}
                  type="button"
                  aria-label={meta.label}
                  onClick={() => onChangeBackground(bgId)}
                  className={`${meta.swatchClass} flex items-center justify-center transition-all ${
                    active ? 'ring-2 ring-inset ring-dark-primary' : ''
                  }`}
                >
                  {active && (
                    <Check
                      className={`w-5 h-5 ${meta.isLight ? 'text-light-on-surface' : 'text-dark-primary'}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-gutter-xs border-t border-dark-outline-variant/40">
          <span className="font-body text-body-md text-dark-on-surface-variant">
            Adjust colour in Dark mode
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={adjustDarkMode}
            onClick={onToggleAdjustDarkMode}
            className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
              adjustDarkMode ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                adjustDarkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
