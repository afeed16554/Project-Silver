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
  Eraser,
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
  Pen,
  PenLine,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Printer,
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
  FolderItem,
  NoteItem,
  NotePage,
  PageBackgroundId,
  PageTemplate,
  PageTemplateCategory,
  PenType,
  ScrollDirection,
} from '../types';
import { StickerIcon } from './NoteThumbnail';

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
      className="fixed top-20 right-6 z-40 w-72 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-xs shadow-2xl"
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
            className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Search
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenNoteStyle();
            }}
            className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Note style
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenPageSettings();
            }}
            className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Page settings
          </button>
          <div className="my-gutter-xs border-t border-dashed border-dark-outline-variant/60" />
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('folder')}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
          >
            <span>Add note to</span>
            <ChevronRight className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('tags')}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
          >
            <span>Add tags</span>
            <span className="font-mono text-label-md text-dark-on-surface-variant">{note.tags.length}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => setSub('export')}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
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
            className="w-full text-left px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest transition-colors"
          >
            Stylus &amp; Input settings
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={onToggleFingerDrawing}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
          >
            <span>{note.fingerDrawing ? 'Turn off finger drawing' : 'Turn on finger drawing'}</span>
            {note.fingerDrawing && <Check className="w-4 h-4 text-ink-blue" aria-hidden="true" />}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={onToggleMathsSolver}
            className="w-full px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-dark-primary hover:bg-dark-surface-container-highest flex items-center justify-between transition-colors"
          >
            <span>{note.mathsSolver ? 'Turn off Maths solver' : 'Turn on Maths solver'}</span>
            {note.mathsSolver && <Check className="w-4 h-4 text-ink-blue" aria-hidden="true" />}
          </button>
          <div className="my-gutter-xs border-t border-dashed border-dark-outline-variant/60" />
          <div className="flex items-center justify-around pt-gutter-xs">
            <button
              type="button"
              aria-label="Favorite"
              onClick={onToggleFavorite}
              className="w-9 h-9 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
            >
              <Star className={`w-5 h-5 ${note.favorite ? 'text-ink-yellow fill-ink-yellow' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Lock"
              onClick={onToggleLock}
              className="w-9 h-9 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
            >
              <Lock className={`w-5 h-5 ${note.locked ? 'text-ink-blue' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Share"
              onClick={() => {
                onClose();
                onShare();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
            >
              <Share2 className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Print"
              onClick={() => {
                onClose();
                onPrint();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
            >
              <Printer className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Delete"
              onClick={() => {
                onClose();
                onDelete();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-ink-red hover:bg-dark-surface-container-highest"
            >
              <Trash2 className="w-5 h-5" aria-hidden="true" />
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
  onSelect: (kind: 'pdf' | 'voice' | 'image' | 'camera' | 'scan' | 'audio' | 'drawing' | 'textbox' | 'sticky' | 'table') => void;
}) {
  return (
    <div
      role="menu"
      aria-label="Insert attachment"
      className="fixed top-20 right-40 z-40 w-64 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-xs shadow-2xl"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => onSelect('pdf')}
        className="w-full px-gutter-md py-gutter-sm rounded-sm text-dark-primary hover:bg-dark-surface-container-highest flex items-center gap-gutter-md"
      >
        <FileText className="w-5 h-5" aria-hidden="true" />
        <span className="font-body text-body-md">PDF</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => onSelect('voice')}
        className="w-full px-gutter-md py-gutter-sm rounded-sm text-dark-primary hover:bg-dark-surface-container-highest flex items-center gap-gutter-md"
      >
        <Mic className="w-5 h-5" aria-hidden="true" />
        <span className="font-body text-body-md">Voice recording</span>
      </button>
      <div className="my-gutter-xs border-t border-dashed border-dark-outline-variant/60" />
      {[
        { id: 'image' as const, label: 'Image', Icon: ImageIcon },
        { id: 'camera' as const, label: 'Camera', Icon: Camera },
        { id: 'scan' as const, label: 'Document scan', Icon: ScanLine },
        { id: 'audio' as const, label: 'Audio file', Icon: Music },
        { id: 'drawing' as const, label: 'Drawing', Icon: Palette },
        { id: 'textbox' as const, label: 'Text box', Icon: Type },
        { id: 'sticky' as const, label: 'Sticky note', Icon: StickyNote },
        { id: 'table' as const, label: 'Table', Icon: Table },
      ].map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="menuitem"
          onClick={() => onSelect(id)}
          className="w-full px-gutter-md py-gutter-sm rounded-sm text-dark-primary hover:bg-dark-surface-container-highest flex items-center gap-gutter-md"
        >
          <Icon className="w-5 h-5" aria-hidden="true" />
          <span className="font-body text-body-md">{label}</span>
        </button>
      ))}
    </div>
  );
}

/* ==================== 3. Page Sorter Drawer ==================== */
export function PageSorterDrawer({
  pages,
  activePageIndex,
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
      className="fixed top-20 left-6 bottom-6 z-40 w-80 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-md shadow-2xl"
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
          const textSnippet = page.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          return (
            <div key={page.id} className="flex flex-col items-center gap-gutter-xs relative">
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectPage(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectPage(idx);
                }}
                className={`relative w-full h-24 rounded-sm bg-dark-surface-container-lowest border-2 cursor-pointer overflow-hidden p-2 flex flex-col justify-between ${
                  isActive ? 'border-ink-blue' : 'border-dark-outline-variant/60'
                }`}
              >
                <p className="text-[9px] leading-tight text-dark-on-surface-variant/80 line-clamp-3 pr-4">
                  {textSnippet || `Page ${idx + 1}`}
                </p>
                {page.strokes.length > 0 && (
                  <svg viewBox="0 0 800 500" className="w-full h-8 opacity-85" fill="none" aria-hidden="true">
                    {page.strokes.slice(0, 8).map((s) => {
                      if (s.points.length < 2) return null;
                      const d = s.points
                        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`)
                        .join(' ');
                      return <path key={s.id} d={d} stroke={s.color} strokeWidth={Math.max(10, s.width * 3)} strokeLinecap="round" />;
                    })}
                  </svg>
                )}
                <button
                  type="button"
                  aria-label="Toggle bookmark"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(idx);
                  }}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center hover:bg-dark-surface-container-high"
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      page.bookmarked ? 'text-ink-yellow fill-ink-yellow' : 'text-dark-on-surface-variant'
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
          className="w-full h-24 rounded-sm bg-dark-surface-container-lowest border border-dark-outline-variant/60 flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:border-dark-primary"
        >
          <Plus className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {menuPageIdx !== null && (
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
      )}
    </aside>
  );
}

/* ==================== 4. Colour Switch Popover ==================== */
export function ColourSwitchPopover({
  initialColor,
  onDone,
  onCancel,
}: {
  initialColor: string;
  onDone: (hex: string) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<'swatches' | 'spectrum'>('swatches');
  const [hex, setHex] = useState(initialColor.startsWith('#') ? initialColor.toUpperCase() : '#FFFA99');
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);
  const rgb = hexToRgb(hex);

  useEffect(() => {
    if (tab !== 'spectrum') return;
    const c = spectrumRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, c.width, 0);
    grad.addColorStop(0, '#FF0000');
    grad.addColorStop(0.17, '#FFFF00');
    grad.addColorStop(0.33, '#00FF00');
    grad.addColorStop(0.5, '#00FFFF');
    grad.addColorStop(0.67, '#0000FF');
    grad.addColorStop(0.83, '#FF00FF');
    grad.addColorStop(1, '#FF0000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);
    const vGrad = ctx.createLinearGradient(0, 0, 0, c.height);
    vGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
    vGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
    vGrad.addColorStop(1, 'rgba(0,0,0,0.9)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, c.width, c.height);
  }, [tab]);

  const pickSpectrum = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = spectrumRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = Math.max(0, Math.min(c.width - 1, Math.round(((e.clientX - rect.left) / rect.width) * c.width)));
    const y = Math.max(0, Math.min(c.height - 1, Math.round(((e.clientY - rect.top) / rect.height) * c.height)));
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const d = ctx.getImageData(x, y, 1, 1).data;
    const toHex = (v: number) => v.toString(16).padStart(2, '0').toUpperCase();
    setHex(`#${toHex(d[0])}${toHex(d[1])}${toHex(d[2])}`);
  };

  return (
    <div
      role="dialog"
      aria-label="Color picker"
      className="fixed top-20 left-1/2 -translate-x-1/2 sm:left-1/3 sm:translate-x-0 z-40 w-80 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-md shadow-2xl"
    >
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
          onClick={() => setTab('spectrum')}
          className={`py-gutter-xs rounded-full font-label text-label-md ${
            tab === 'spectrum' ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
          }`}
        >
          Spectrum
        </button>
      </div>

      {tab === 'swatches' ? (
        <div className="grid grid-cols-10 gap-0.5 rounded-sm overflow-hidden">
          {SWATCH_COLORS.map((sHex) => (
            <button
              key={sHex}
              type="button"
              aria-label={`Color ${sHex}`}
              onClick={() => setHex(sHex)}
              className="h-6 w-full hover:scale-110 transition-transform"
              style={{ backgroundColor: sHex }}
            />
          ))}
        </div>
      ) : (
        <canvas
          ref={spectrumRef}
          width={280}
          height={120}
          onPointerDown={pickSpectrum}
          onPointerMove={(e) => {
            if (e.buttons > 0) pickSpectrum(e);
          }}
          className="w-full h-28 rounded-sm cursor-crosshair touch-none"
        />
      )}

      <div className="flex items-center justify-between gap-gutter-sm">
        <span
          className="w-12 h-8 rounded-sm border border-dark-outline-variant/60 shrink-0"
          style={{ backgroundColor: hex }}
        />
        <div className="flex items-center gap-gutter-md font-mono text-mono-sm tabular-nums">
          <div className="flex flex-col items-center">
            <span className="font-label text-label-md text-dark-on-surface-variant">Hex</span>
            <span className="text-dark-primary">{hex}</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="font-label text-label-md text-dark-on-surface-variant">Red</span>
            <span className="text-dark-primary">{rgb.r}</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="font-label text-label-md text-dark-on-surface-variant">Green</span>
            <span className="text-dark-primary">{rgb.g}</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="font-label text-label-md text-dark-on-surface-variant">Blue</span>
            <span className="text-dark-primary">{rgb.b}</span>
          </div>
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
              onClick={() => setHex(q.hex)}
              className="w-7 h-7 rounded-full border border-dark-outline-variant/60"
              style={{ backgroundColor: q.hex }}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Pick color from screen"
          onClick={async () => {
            const win = window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } };
            if (win.EyeDropper) {
              try {
                const res = await new win.EyeDropper().open();
                setHex(res.sRGBHex.toUpperCase());
              } catch {
                // Cancelled by user
              }
            }
          }}
          className="text-dark-primary hover:text-ink-blue"
        >
          <Pipette className="w-5 h-5" aria-hidden="true" />
        </button>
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
          onClick={() => onDone(hex)}
          className="font-label text-label-lg text-dark-primary hover:text-dark-secondary"
        >
          Done
        </button>
      </div>
    </div>
  );
}

/* ==================== 5. Pen Menu Popover ==================== */
export function PenMenuPopover({
  penType,
  width,
  opacity,
  straighten,
  eraserBehavior,
  color,
  onChangePenType,
  onChangeWidth,
  onChangeOpacity,
  onToggleStraighten,
  onChangeEraserBehavior,
  onChangeColor,
  onClose,
}: {
  penType: PenType;
  width: number;
  opacity: number;
  straighten: boolean;
  eraserBehavior: EraserBehavior;
  color: string;
  onChangePenType: (t: PenType) => void;
  onChangeWidth: (w: number) => void;
  onChangeOpacity: (o: number) => void;
  onToggleStraighten: () => void;
  onChangeEraserBehavior: (b: EraserBehavior) => void;
  onChangeColor: (hex: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Pen settings"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-80 rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-md flex flex-col gap-gutter-md shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <Pencil className="w-5 h-5 text-dark-primary" aria-hidden="true" />
          <span className="font-label text-label-lg text-dark-primary capitalize">{penType}</span>
        </div>
        <button
          type="button"
          aria-label="Close pen menu"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 5 Pen Types */}
      <div className="grid grid-cols-5 gap-gutter-xs">
        {[
          { id: 'fountain' as PenType, label: 'Fountain', Icon: Pen },
          { id: 'calligraphy' as PenType, label: 'Nib', Icon: PenTool },
          { id: 'fineliner' as PenType, label: 'Fine', Icon: Pencil },
          { id: 'pencil' as PenType, label: 'Pencil', Icon: PenLine },
          { id: 'brush' as PenType, label: 'Brush', Icon: Brush },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangePenType(id)}
            className={`py-gutter-sm rounded-md flex flex-col items-center gap-gutter-xs transition-colors ${
              penType === id
                ? 'bg-dark-surface-container-highest text-dark-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high'
            }`}
          >
            <Icon className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-md">{label}</span>
          </button>
        ))}
      </div>

      {/* Thickness Stepper */}
      <div className="flex items-center justify-between gap-gutter-sm">
        <button
          type="button"
          aria-label="Decrease stroke size"
          onClick={() => onChangeWidth(Math.max(1, width - 1))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Minus className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="flex-1 h-7 rounded-full bg-dark-surface-container-highest px-gutter-sm flex items-center justify-between">
          <span className="w-6 h-6 rounded-full bg-dark-outline text-dark-surface-container-lowest font-mono text-mono-sm tabular-nums flex items-center justify-center">
            {width}
          </span>
          <span className="text-dark-on-surface-variant text-label-md tracking-widest">•••••••</span>
        </div>
        <button
          type="button"
          aria-label="Increase stroke size"
          onClick={() => onChangeWidth(Math.min(18, width + 1))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-dark-primary hover:bg-dark-surface-container-highest"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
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

      {/* Straighten Lines Toggle */}
      <div className="flex items-center justify-between">
        <span className="font-body text-body-md text-dark-primary">Straighten lines</span>
        <button
          type="button"
          role="switch"
          aria-checked={straighten}
          onClick={onToggleStraighten}
          className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
            straighten ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
              straighten ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Eraser Mode */}
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="font-body text-body-md text-dark-primary flex items-center gap-1.5">
          <Eraser className="w-4 h-4 text-dark-on-surface-variant" aria-hidden="true" />
          Eraser
        </span>
        <div className="flex p-0.5 rounded-full bg-dark-surface-container-low border border-dark-outline-variant/40">
          {(['stroke', 'area'] as EraserBehavior[]).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onChangeEraserBehavior(b)}
              className={`px-3 py-0.5 rounded-full capitalize font-label text-label-md ${
                eraserBehavior === b ? 'bg-dark-surface-container-highest text-dark-primary' : 'text-dark-on-surface-variant'
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {/* Palette Row */}
      <div className="flex items-center justify-between gap-gutter-xs">
        {PEN_PALETTE_COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            aria-label={c.label}
            onClick={() => onChangeColor(c.hex)}
            className={`w-6 h-6 rounded-full transition-transform ${
              color.toUpperCase() === c.hex.toUpperCase()
                ? 'ring-2 ring-dark-primary ring-offset-2 ring-offset-dark-surface-container scale-105'
                : ''
            }`}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>
    </div>
  );
}

/* ==================== 6. Note Style Modal ==================== */
export function NoteStyleModal({
  template,
  cover,
  onApply,
  onClose,
}: {
  template: PageTemplate;
  cover: CoverConfig;
  onApply: (nextTemplate: PageTemplate, nextCover: CoverConfig) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'page' | 'cover'>('page');
  const [pageCat, setPageCat] = useState<PageTemplateCategory>('basic');
  const [selTemplate, setSelTemplate] = useState<PageTemplate>(template);
  const [selCover, setSelCover] = useState<CoverConfig>(cover);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="noteStyleTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
    >
      <div className="w-full max-w-md rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">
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
              className={`relative w-full h-36 rounded-lg border flex items-center justify-center overflow-hidden ${
                tab === 'cover'
                  ? 'bg-dark-surface-container-highest border-dark-primary/30'
                  : 'bg-dark-surface-container-high border-dark-outline-variant/60'
              }`}
            >
              {selCover.enabled ? (
                <div
                  className="w-24 h-28 rounded-sm flex flex-col overflow-hidden shadow-lg"
                  style={{ backgroundColor: COVER_PALETTES[selCover.palette].base }}
                >
                  <div
                    className="h-9 flex items-center justify-end px-gutter-xs"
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
              className={`w-full h-36 rounded-lg border flex items-center justify-center ${
                tab === 'page'
                  ? 'bg-dark-surface-container-highest border-dark-primary/30'
                  : 'bg-dark-surface-container-high border-dark-outline-variant/60'
              }`}
            >
              <div className="w-24 h-28 rounded-sm bg-dark-surface-container-low border border-dark-outline-variant/60 shadow-lg" />
            </div>
            <span className="font-label text-label-md text-dark-primary">Page</span>
          </button>
        </div>

        {tab === 'page' ? (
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
                      className={`w-full h-24 rounded-sm bg-dark-surface-container-lowest overflow-hidden ${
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
          onClick={() => onApply(selTemplate, selCover)}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/60 backdrop-blur-sm p-gutter-lg"
    >
      <div className="w-full max-w-sm rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-lg shadow-2xl">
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
