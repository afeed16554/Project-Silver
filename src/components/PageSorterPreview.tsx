import { useEffect, useMemo, useState } from 'react';
import { PAGE_BACKGROUND_STYLES } from '../data/seed';
import { getAttachmentFromDB } from '../db/database';
import type { NotePage, PageBackgroundId, PageTemplate } from '../types';
import { computeStrokesViewBox, parseHtmlToPreviewBlocks } from '../utils/previewHtml';

function getPreviewTemplateStyle(tpl: PageTemplate, isLight: boolean): React.CSSProperties | undefined {
  const line = isLight ? 'rgba(68, 71, 73, 0.14)' : 'rgba(142, 145, 147, 0.16)';
  const strong = isLight ? 'rgba(68, 71, 73, 0.25)' : 'rgba(142, 145, 147, 0.26)';
  if (tpl === 'lined' || tpl === 'lined-narrow' || tpl === 'lined-wide' || tpl === 'journal') {
    const gap = tpl === 'lined-narrow' ? '8px' : tpl === 'lined-wide' ? '14px' : '11px';
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${gap} - 1px), ${line} ${gap})`,
    };
  }
  if (tpl === 'grid' || tpl === 'grid-narrow' || tpl === 'storyboard') {
    const size = tpl === 'grid-narrow' ? '8px' : tpl === 'storyboard' ? '32px' : '11px';
    return {
      backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
      backgroundSize: `${size} ${size}`,
    };
  }
  if (tpl === 'dot-grid') {
    return {
      backgroundImage: `radial-gradient(${strong} 0.9px, transparent 0.9px)`,
      backgroundSize: '9px 9px',
    };
  }
  if (tpl === 'cornell') {
    return {
      backgroundImage: `linear-gradient(to right, transparent 0, transparent 25%, ${strong} 25%, ${strong} calc(25% + 1px), transparent calc(25% + 1px)), repeating-linear-gradient(to bottom, transparent 0, transparent 10px, ${line} 11px)`,
    };
  }
  return undefined;
}

/**
 * Renders a faithful live miniature preview of an actual NotePage including
 * its PDF backdrop, inline images, template lines, text blocks, sticky notes, and SVG strokes.
 */
export function PageSorterPreview({
  page,
  fallbackBackground,
  fallbackTemplate,
  attachmentUrls,
}: {
  page: NotePage;
  fallbackBackground?: PageBackgroundId;
  fallbackTemplate?: PageTemplate;
  attachmentUrls?: Map<string, string>;
}) {
  const bgId: PageBackgroundId = page.background ?? fallbackBackground ?? 'transparent';
  const bgMeta = PAGE_BACKGROUND_STYLES[bgId] ?? PAGE_BACKGROUND_STYLES.transparent;
  const tpl: PageTemplate = page.template ?? fallbackTemplate ?? 'blank';
  const tplStyle = useMemo(() => getPreviewTemplateStyle(tpl, bgMeta.isLight), [tpl, bgMeta.isLight]);
  const blocks = useMemo(() => parseHtmlToPreviewBlocks(page.html ?? '', 8), [page.html]);
  const strokeBox = useMemo(() => computeStrokesViewBox(page.strokes, 800, 1000), [page.strokes]);

  const pdfAttId = page.pdfPageImageId;
  const inlineImgAtt = page.attachments.find((a) => a.kind === 'image' || a.kind === 'scan');
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);

  useEffect(() => {
    const targetId = pdfAttId ?? inlineImgAtt?.id;
    if (!targetId) {
      setResolvedUrl(null);
      return;
    }
    const existing = attachmentUrls?.get(targetId);
    if (existing) {
      setResolvedUrl(existing);
      return;
    }
    let cancelled = false;
    let objUrl: string | null = null;
    getAttachmentFromDB(targetId)
      .then((rec) => {
        if (cancelled || !rec?.blob) return;
        objUrl = URL.createObjectURL(rec.blob);
        setResolvedUrl(objUrl);
      })
      .catch(() => {
        if (!cancelled) setResolvedUrl(null);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [attachmentUrls, inlineImgAtt?.id, pdfAttId]);

  const isEmpty =
    !resolvedUrl &&
    blocks.length === 0 &&
    page.strokes.length === 0 &&
    page.stickyNotes.length === 0 &&
    page.textBoxes.length === 0;

  return (
    <div
      className={`absolute inset-0 w-full h-full overflow-hidden ${bgMeta.bgClass} ${bgMeta.textClass}`}
      style={tplStyle}
    >
      {/* Actual PDF backdrop or primary inline image */}
      {resolvedUrl && (
        <img
          src={resolvedUrl}
          alt={page.label}
          draggable={false}
          className={`pointer-events-none select-none absolute inset-0 w-full h-full ${
            pdfAttId ? 'object-contain bg-white' : 'object-contain opacity-95 p-1'
          }`}
        />
      )}

      {/* Text blocks layer */}
      {blocks.length > 0 && (
        <div className="relative z-[1] p-1.5 flex flex-col gap-0.5 overflow-hidden">
          {blocks.map((b, i) => (
            <div
              key={i}
              className={`truncate leading-tight ${
                b.kind === 'h1'
                  ? 'text-[7px] font-bold'
                  : b.kind === 'h2' || b.kind === 'h3'
                    ? 'text-[6px] font-semibold opacity-90'
                    : 'text-[5.5px] opacity-75'
              }`}
            >
              {b.text}
            </div>
          ))}
        </div>
      )}

      {/* Mini sticky notes */}
      {page.stickyNotes.slice(0, 4).map((st) => (
        <div
          key={st.id}
          aria-hidden="true"
          className="absolute z-[2] rounded-[2px] border border-black/15 shadow-xs"
          style={{
            left: `${Math.min(82, (st.x / 800) * 100)}%`,
            top: `${Math.min(82, (st.y / 1000) * 100)}%`,
            width: `${Math.max(12, ((st.width ?? 180) / 800) * 100)}%`,
            height: `${Math.max(10, ((st.height ?? 130) / 1000) * 100)}%`,
            backgroundColor: st.color || '#F7E28C',
          }}
        />
      ))}

      {/* Actual handwritten strokes scaled over full page */}
      {page.strokes.length > 0 && (
        <svg
          viewBox={strokeBox.viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="pointer-events-none absolute inset-0 w-full h-full z-[3]"
          fill="none"
          aria-hidden="true"
        >
          {page.strokes.slice(0, 60).map((s) => {
            if (s.points.length < 2) return null;
            const d = s.points
              .filter((_, i) => i % Math.max(1, Math.floor(s.points.length / 40)) === 0 || i === s.points.length - 1)
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`)
              .join(' ');
            return (
              <path
                key={s.id}
                d={d}
                stroke={s.color}
                strokeOpacity={s.tool === 'highlighter' ? 0.42 : (s.opacity ?? 1)}
                strokeWidth={Math.max(4, s.tool === 'highlighter' ? s.width * 2.5 : s.width * 1.6)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
      )}

      {isEmpty && (
        <div className="absolute inset-0 flex items-center justify-center text-[9px] font-mono opacity-40">
          Empty
        </div>
      )}
    </div>
  );
}
