import {
  Briefcase,
  BookOpen,
  CheckSquare,
  GraduationCap,
  Lock,
  NotebookPen,
  ShoppingCart,
  Square,
} from 'lucide-react';
import { COVER_PALETTES } from '../data/seed';
import type { CoverStickerId, NoteItem } from '../types';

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

export function NoteThumbnail({ item }: { item: NoteItem }) {
  const firstPage = item.pages[0];
  const hasRealStrokes = firstPage && firstPage.strokes && firstPage.strokes.length > 0;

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
            {item.mode}
          </span>
        </div>
      </div>
    );
  }

  if (item.preview === 'sketch' || (hasRealStrokes && item.mode === 'Stylus')) {
    return (
      <div className="w-full h-56 rounded-lg bg-dark-surface-container-low/90 backdrop-blur-2xl border border-dark-primary/15 p-gutter-md flex flex-col justify-between overflow-hidden shadow-lg">
        <div className="flex items-center justify-between">
          <span className="font-label text-label-md text-dark-secondary">Stylus Canvas</span>
          <span className="w-2.5 h-2.5 rounded-full bg-ink-blue" aria-hidden="true" />
        </div>
        {hasRealStrokes ? (
          <svg viewBox="0 0 800 500" className="w-full h-28" fill="none" aria-hidden="true">
            {firstPage.strokes.slice(0, 12).map((s) => {
              if (s.points.length < 2) return null;
              const d = s.points
                .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={s.id}
                  d={d}
                  stroke={s.color}
                  strokeWidth={Math.max(4, s.width * 2)}
                  strokeOpacity={s.tool === 'highlighter' ? 0.35 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </svg>
        ) : (
          <svg viewBox="0 0 200 100" className="w-full h-28" fill="none" aria-hidden="true">
            <path
              d="M18 72 C 48 24, 90 88, 128 34 S 170 42, 184 22"
              stroke="#8EA8FF"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M32 48 L 86 48 L 96 72 L 42 72 Z"
              stroke="#F7E28C"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        )}
        <span className="font-body text-body-md text-dark-on-surface-variant truncate text-left">
          {item.excerpt}
        </span>
      </div>
    );
  }

  return (
    <div className="w-full h-56 rounded-lg bg-light-surface-container-lowest border border-dark-primary/15 p-gutter-md flex flex-col justify-between overflow-hidden shadow-lg text-left">
      <div className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
          <span className="font-title text-title-md text-light-on-surface truncate">
            {item.title}
          </span>
        </div>
        <p className="font-body text-body-md text-light-on-surface-variant line-clamp-3">
          {item.excerpt}
        </p>
      </div>
      <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant/60">
        <div className="flex items-center gap-gutter-xs text-light-secondary">
          <CheckSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-label text-label-md text-light-on-surface">
            Live synced preview
          </span>
        </div>
        <div className="flex items-center gap-gutter-xs text-light-on-surface-variant">
          <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-label text-label-md text-light-on-surface-variant">
            {item.mode}
          </span>
        </div>
      </div>
    </div>
  );
}
