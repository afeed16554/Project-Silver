import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  BookOpen,
  CheckSquare,
  FileText,
  GraduationCap,
  Lock,
  Mic,
  NotebookPen,
  ShoppingCart,
  Square,
  Table2,
} from 'lucide-react';
import { COVER_PALETTES, PAGE_BACKGROUND_STYLES } from '../data/seed';
import { getAttachmentFromDB } from '../db/database';
import type { CoverStickerId, NoteItem, PageBackgroundId, PageTemplate } from '../types';
import { computeStrokesViewBox, parseHtmlToPreviewBlocks } from '../utils/previewHtml';

export function StickerIcon({ id, className }: { id: CoverStickerId; className?: string }) {
  switch (id) {
    case 'note':
      return <NotebookPen className={className} aria-hidden="true" />;
    case 'work':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'school':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'list':
      return <ShoppingCart className={className} aria-hidden="true" />;
    default:
      return null;
  }
}

function getMiniTemplateStyle(tpl: PageTemplate, isLight: boolean): React.CSSProperties | undefined {
  const line = isLight ? 'rgba(68, 71, 73, 0.14)' : 'rgba(142, 145, 147, 0.15)';
  const strong = isLight ? 'rgba(68, 71, 73, 0.25)' : 'rgba(142, 145, 147, 0.24)';
  if (tpl === 'lined' || tpl === 'lined-narrow' || tpl === 'lined-wide' || tpl === 'journal') {
    const gap = tpl === 'lined-narrow' ? '12px' : tpl === 'lined-wide' ? '20px' : '16px';
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${gap} - 1px), ${line} ${gap})`,
    };
  }
  if (tpl === 'grid' || tpl === 'grid-narrow' || tpl === 'storyboard') {
    const size = tpl === 'grid-narrow' ? '12px' : tpl === 'storyboard' ? '44px' : '16px';
    return {
      backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
      backgroundSize: `${size} ${size}`,
    };
  }
  if (tpl === 'dot-grid') {
    return {
      backgroundImage: `radial-gradient(${strong} 1px, transparent 1px)`,
      backgroundSize: '12px 12px',
    };
  }
  if (tpl === 'cornell') {
    return {
      backgroundImage: `linear-gradient(to right, transparent 0, transparent 24%, ${strong} 24%, ${strong} calc(24% + 1px), transparent calc(24% + 1px)), repeating-linear-gradient(to bottom, transparent 0, transparent 15px, ${line} 16px)`,
    };
  }
  if (tpl === 'planner' || tpl === 'checklist') {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 17px, ${line} 18px)`,
    };
  }
  return undefined;
}

export function NoteThumbnail({ item }: { item: NoteItem }) {
  const firstPage = item.pages[0];
  const strokes = firstPage?.strokes ?? [];
  const hasStrokes = strokes.length > 0;
  const stickyNotes = firstPage?.stickyNotes ?? [];
  const attachments = firstPage?.attachments ?? [];

  const primaryImageAttId =
    firstPage?.pdfPageImageId ??
    attachments.find((a) => a.kind === 'image' || a.kind === 'scan')?.id ??
    null;

  const [thumbImageUrl, setThumbImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!primaryImageAttId || item.locked) {
      setThumbImageUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    getAttachmentFromDB(primaryImageAttId)
      .then((rec) => {
        if (cancelled || !rec?.blob) return;
        objectUrl = URL.createObjectURL(rec.blob);
        setThumbImageUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setThumbImageUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [primaryImageAttId, item.locked]);

  const blocks = useMemo(
    () => parseHtmlToPreviewBlocks(firstPage?.html ?? '', 7),
    [firstPage?.html],
  );

  const strokeBox = useMemo(
    () => computeStrokesViewBox(strokes, (item.pageOrientation ?? 'vertical') === 'horizontal' ? 1050 : 780, 720),
    [strokes, item.pageOrientation],
  );

  if (item.locked) {
    return (
      <div className="w-full h-56 rounded-lg bg-dark-surface-container/75 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 flex items-center justify-center shadow-lg">
        <Lock className="w-9 h-9 text-dark-on-surface-variant" aria-hidden="true" />
      </div>
    );
  }

  if (item.cover.enabled || item.preview === 'cover') {
    const pal = COVER_PALETTES[item.cover.palette] ?? COVER_PALETTES.cobalt;
    const stickerId: CoverStickerId = item.cover.sticker !== 'none' ? item.cover.sticker : 'school';
    return (
      <div
        className="w-full h-56 rounded-lg overflow-hidden border border-dark-primary/15 flex flex-col shadow-lg"
        style={{ backgroundColor: pal.base }}
      >
        <div
          className="h-16 relative flex items-center justify-end px-gutter-md"
          style={{ backgroundColor: pal.accent }}
        >
          <div className="w-14 h-9 rounded-full bg-dark-primary/95 flex items-center justify-center shadow-sm">
            <StickerIcon id={stickerId} className="w-5 h-5 text-ink-red" />
          </div>
        </div>
        <div className="flex-1 p-gutter-md flex flex-col justify-between">
          <span className="font-title text-title-md text-light-on-surface line-clamp-2 text-left">
            {item.title}
          </span>
          <span className="font-label text-label-md text-light-on-surface-variant text-left">
            {item.mode} · {item.pages.length} {item.pages.length === 1 ? 'page' : 'pages'}
          </span>
        </div>
      </div>
    );
  }

  const isPdfNote = Boolean(firstPage?.pdfPageImageId);
  const bgId: PageBackgroundId = firstPage?.background ?? item.pageBackground ?? 'transparent';
  const bgMeta = PAGE_BACKGROUND_STYLES[bgId] ?? PAGE_BACKGROUND_STYLES.transparent;
  const tpl: PageTemplate = firstPage?.template ?? item.pageTemplate ?? 'blank';
  const tplStyle = getMiniTemplateStyle(tpl, bgMeta.isLight);
  const isHorizontal = (item.pageOrientation ?? 'vertical') === 'horizontal';
  const sizeBadge =
    item.pageSize && item.pageSize !== 'auto'
      ? `${item.pageSize.toUpperCase()}${isHorizontal ? ' · H' : ''}`
      : isHorizontal
        ? 'Landscape'
        : null;

  const isCompletelyEmpty =
    blocks.length === 0 &&
    !hasStrokes &&
    !thumbImageUrl &&
    stickyNotes.length === 0 &&
    attachments.length === 0 &&
    (firstPage?.textBoxes?.length ?? 0) === 0;

  return (
    <div
      className={`w-full h-56 rounded-lg border border-dark-primary/15 relative overflow-hidden shadow-lg text-left flex flex-col justify-between ${bgMeta.bgClass} ${bgMeta.textClass}`}
      style={tplStyle}
    >
      {/* Real PDF / Image Page 1 Backdrop */}
      {thumbImageUrl && (
        <img
          src={thumbImageUrl}
          alt={item.title}
          draggable={false}
          className={`pointer-events-none select-none absolute inset-0 w-full h-full ${
            isPdfNote ? 'object-contain bg-white' : 'object-cover opacity-90'
          }`}
        />
      )}

      {/* Structured Document Blocks Layer */}
      {!isPdfNote && (
        <div className="relative z-10 p-3 flex flex-col gap-1 overflow-hidden flex-1">
          {blocks.map((blk, i) => {
            if (blk.kind === 'h1') {
              return (
                <div
                  key={i}
                  className="font-headline text-[13px] font-bold leading-snug line-clamp-1"
                >
                  {blk.text}
                </div>
              );
            }
            if (blk.kind === 'h2' || blk.kind === 'h3') {
              return (
                <div
                  key={i}
                  className="font-title text-[11px] font-semibold leading-snug opacity-90 line-clamp-1"
                >
                  {blk.text}
                </div>
              );
            }
            if (blk.kind === 'check-done' || blk.kind === 'check-todo') {
              return (
                <div key={i} className="flex items-center gap-1.5 text-[10px] opacity-85">
                  {blk.kind === 'check-done' ? (
                    <CheckSquare className="w-3 h-3 shrink-0 text-ink-blue" aria-hidden="true" />
                  ) : (
                    <Square className="w-3 h-3 shrink-0 opacity-65" aria-hidden="true" />
                  )}
                  <span className={`truncate ${blk.kind === 'check-done' ? 'line-through opacity-65' : ''}`}>
                    {blk.text}
                  </span>
                </div>
              );
            }
            if (blk.kind === 'bullet') {
              return (
                <div key={i} className="flex items-center gap-1.5 text-[10px] opacity-85">
                  <span className="w-1 h-1 rounded-full bg-current shrink-0" aria-hidden="true" />
                  <span className="truncate">{blk.text}</span>
                </div>
              );
            }
            if (blk.kind === 'table') {
              return (
                <div
                  key={i}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-current/25 text-[9px] opacity-85 w-fit max-w-full"
                >
                  <Table2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{blk.text}</span>
                </div>
              );
            }
            return (
              <p key={i} className="font-body text-[10px] leading-snug opacity-80 line-clamp-2">
                {blk.text}
              </p>
            );
          })}

          {/* Sticky note mini badges */}
          {stickyNotes.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {stickyNotes.slice(0, 2).map((st) => (
                <span
                  key={st.id}
                  className="px-1.5 py-0.5 rounded text-[9px] text-light-on-surface font-medium truncate max-w-[110px] shadow-xs"
                  style={{ backgroundColor: st.color }}
                >
                  {st.text || 'Sticky note'}
                </span>
              ))}
            </div>
          )}

          {/* Non-image attachments badge */}
          {attachments.some((a) => a.kind === 'pdf' || a.kind === 'audio' || a.kind === 'recording') && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {attachments
                .filter((a) => a.kind !== 'image' && a.kind !== 'scan')
                .slice(0, 2)
                .map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-dark-surface-container/75 text-dark-primary text-[9px] max-w-[120px]"
                  >
                    {att.kind === 'pdf' ? (
                      <FileText className="w-2.5 h-2.5 text-ink-red shrink-0" aria-hidden="true" />
                    ) : (
                      <Mic className="w-2.5 h-2.5 text-ink-blue shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{att.name}</span>
                  </span>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Real Stylus Ink Overlay for ALL notes (both Stylus and Typing + Stylus documents) */}
      {hasStrokes && (
        <svg
          viewBox={strokeBox.viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="pointer-events-none absolute inset-0 z-15 w-full h-full p-2"
          fill="none"
          aria-hidden="true"
        >
          {strokes.slice(0, 40).map((s) => {
            if (s.points.length < 2) return null;
            const d = s.points
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(' ');
            const isHighlighter = s.tool === 'highlighter';
            const isTape = s.tool === 'tape';
            return (
              <path
                key={s.id}
                d={d}
                stroke={s.color}
                strokeWidth={Math.max(4, s.width * 2.1)}
                strokeOpacity={
                  isTape ? (s.peeled ? 0.25 : 0.92) : isHighlighter ? 0.38 : s.opacity ?? 1
                }
                strokeLinecap={isHighlighter && s.highlighterShape === 'chisel' ? 'square' : 'round'}
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
      )}

      {/* Clean Subtle Bottom Metadata Pill Bar (no fake hardcoded labels) */}
      <div className="relative z-20 mt-auto px-2.5 py-2 bg-gradient-to-t from-black/45 via-black/20 to-transparent flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          {isPdfNote && (
            <span className="px-1.5 py-0.5 rounded bg-ink-red/85 text-white font-mono text-[9px] font-semibold shrink-0">
              PDF · {item.pages.length}p
            </span>
          )}
          {!isPdfNote && item.pages.length > 1 && (
            <span className="px-1.5 py-0.5 rounded bg-black/50 text-white/90 font-mono text-[9px] shrink-0">
              {item.pages.length}p
            </span>
          )}
          {sizeBadge && (
            <span className="px-1.5 py-0.5 rounded bg-black/45 text-white/85 font-mono text-[9px] shrink-0">
              {sizeBadge}
            </span>
          )}
          {isCompletelyEmpty && (
            <span className="px-1.5 py-0.5 rounded bg-black/35 text-white/70 font-label text-[9px]">
              Blank page
            </span>
          )}
        </div>
        <span className="px-1.5 py-0.5 rounded bg-black/45 text-white/85 font-label text-[9px] truncate">
          {item.mode}
        </span>
      </div>
    </div>
  );
}
