import type { NoteItem, PageOrientation, PageSizeId } from '../types';

export interface PageSizePreset {
  id: PageSizeId;
  label: string;
  subtitle: string;
  /** Short edge / Long edge ratio (<= 1) */
  ratioShortOverLong: number;
  pdfFormat: string | [number, number];
  /** Logical canvas short & long pixel dimensions for rendering/export */
  shortPx: number;
  longPx: number;
}

export const PAGE_SIZE_PRESETS: PageSizePreset[] = [
  {
    id: 'auto',
    label: 'Auto',
    subtitle: 'Fit screen',
    ratioShortOverLong: 3 / 4,
    pdfFormat: 'a4',
    shortPx: 960,
    longPx: 1280,
  },
  {
    id: 'a4',
    label: 'A4',
    subtitle: '210 × 297 mm',
    ratioShortOverLong: 210 / 297,
    pdfFormat: 'a4',
    shortPx: 960,
    longPx: 1358,
  },
  {
    id: 'a5',
    label: 'A5',
    subtitle: '148 × 210 mm',
    ratioShortOverLong: 148 / 210,
    pdfFormat: 'a5',
    shortPx: 840,
    longPx: 1192,
  },
  {
    id: 'letter',
    label: 'Letter',
    subtitle: '8.5 × 11 in',
    ratioShortOverLong: 8.5 / 11,
    pdfFormat: 'letter',
    shortPx: 960,
    longPx: 1242,
  },
  {
    id: 'legal',
    label: 'Legal',
    subtitle: '8.5 × 14 in',
    ratioShortOverLong: 8.5 / 14,
    pdfFormat: 'legal',
    shortPx: 960,
    longPx: 1581,
  },
  {
    id: 'wide',
    label: '16:9',
    subtitle: 'Widescreen',
    ratioShortOverLong: 9 / 16,
    pdfFormat: [540, 960],
    shortPx: 720,
    longPx: 1280,
  },
];

export interface PageLayoutMetrics {
  pageSize: PageSizeId;
  orientation: PageOrientation;
  /** CSS aspect-ratio string (e.g. '210 / 297' or '297 / 210'), undefined only when Auto + Vertical */
  cssAspectRatio: string | undefined;
  /** Numeric width/height ratio */
  aspectRatioValue: number;
  pdfFormat: string | [number, number];
  pdfOrientation: 'portrait' | 'landscape';
  logicalWidth: number;
  logicalHeight: number;
}

export function getPageSizePreset(size?: PageSizeId): PageSizePreset {
  return PAGE_SIZE_PRESETS.find((p) => p.id === size) ?? PAGE_SIZE_PRESETS[0];
}

export function getPageLayoutMetrics(
  pageSize: PageSizeId = 'auto',
  orientation: PageOrientation = 'vertical',
): PageLayoutMetrics {
  const preset = getPageSizePreset(pageSize);
  const isHorizontal = orientation === 'horizontal';
  const aspectRatioValue = isHorizontal
    ? 1 / preset.ratioShortOverLong
    : preset.ratioShortOverLong;

  let cssAspectRatio: string | undefined;
  if (preset.id !== 'auto' || isHorizontal) {
    cssAspectRatio = isHorizontal
      ? `${preset.longPx} / ${preset.shortPx}`
      : `${preset.shortPx} / ${preset.longPx}`;
  }

  return {
    pageSize: preset.id,
    orientation,
    cssAspectRatio,
    aspectRatioValue,
    pdfFormat: preset.pdfFormat,
    pdfOrientation: isHorizontal ? 'landscape' : 'portrait',
    logicalWidth: isHorizontal ? preset.longPx : preset.shortPx,
    logicalHeight: isHorizontal ? preset.shortPx : preset.longPx,
  };
}

export function toggleSelectedNoteId(selectedIds: string[], noteId: string): string[] {
  return selectedIds.includes(noteId)
    ? selectedIds.filter((id) => id !== noteId)
    : [...selectedIds, noteId];
}

export function pruneMissingSelectedIds(selectedIds: string[], notes: Pick<NoteItem, 'id'>[]): string[] {
  if (selectedIds.length === 0) return selectedIds;
  const valid = new Set(notes.map((n) => n.id));
  const next = selectedIds.filter((id) => valid.has(id));
  return next.length === selectedIds.length ? selectedIds : next;
}

export function inferPageMetricsFromDimensions(
  width: number,
  height: number,
): { pageSize: PageSizeId; pageOrientation: PageOrientation } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const pageOrientation: PageOrientation = safeW > safeH ? 'horizontal' : 'vertical';
  const ratio = Math.min(safeW, safeH) / Math.max(safeW, safeH);

  const candidates = PAGE_SIZE_PRESETS.filter((p) => p.id !== 'auto');
  let best = candidates[0];
  let bestDiff = Infinity;
  for (const preset of candidates) {
    const diff = Math.abs(preset.ratioShortOverLong - ratio);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = preset;
    }
  }
  return {
    pageSize: best?.id ?? 'a4',
    pageOrientation,
  };
}

export const MIN_EDITOR_ZOOM = 0.5;
export const MAX_EDITOR_ZOOM = 3.0;
export const EDITOR_ZOOM_STEP = 0.15;

export function clampEditorZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.round(Math.max(MIN_EDITOR_ZOOM, Math.min(MAX_EDITOR_ZOOM, scale)) * 100) / 100;
}

export function stepEditorZoom(
  current: number,
  direction: 'in' | 'out',
  step = EDITOR_ZOOM_STEP,
): number {
  const delta = direction === 'in' ? step : -step;
  return clampEditorZoom(current + delta);
}

/**
 * Computes new scrollLeft/scrollTop after a zoom transition so the visual point
 * beneath (focalViewportX, focalViewportY) stays anchored in place without jumping.
 */
export function computeZoomAnchoredScroll(params: {
  oldScale: number;
  newScale: number;
  scrollLeft: number;
  scrollTop: number;
  viewportClientWidth: number;
  viewportClientHeight: number;
  unscaledContentWidth: number;
  padLeft?: number;
  padRight?: number;
  padTop?: number;
  focalViewportX?: number;
  focalViewportY?: number;
}): { scrollLeft: number; scrollTop: number } {
  const oldScale = params.oldScale > 0.05 ? params.oldScale : 1;
  const newScale = params.newScale > 0.05 ? params.newScale : 1;
  const padLeft = params.padLeft ?? 0;
  const padRight = params.padRight ?? padLeft;
  const padTop = params.padTop ?? 0;
  const innerW = Math.max(1, params.viewportClientWidth - padLeft - padRight);
  const fx = params.focalViewportX ?? params.viewportClientWidth / 2;
  const fy = params.focalViewportY ?? params.viewportClientHeight / 2;

  const oldOffsetX =
    padLeft + Math.max(0, (innerW - params.unscaledContentWidth * oldScale) / 2);
  const newOffsetX =
    padLeft + Math.max(0, (innerW - params.unscaledContentWidth * newScale) / 2);

  const contentX = (params.scrollLeft + fx - oldOffsetX) / oldScale;
  const contentY = (params.scrollTop + fy - padTop) / oldScale;

  return {
    scrollLeft: Math.max(0, Math.round(newOffsetX + contentX * newScale - fx)),
    scrollTop: Math.max(0, Math.round(padTop + contentY * newScale - fy)),
  };
}

export function resolveZoomBaseWidth(
  viewportInnerWidth: number,
  maxCapPx: number,
): number {
  const safeInner = Math.max(240, Math.round(viewportInnerWidth));
  return Math.min(safeInner, maxCapPx);
}

export function mapClientPointToLogicalCanvas(
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number; width: number; height: number },
  logicalSize?: { width: number; height: number },
): { x: number; y: number } {
  const scaleX =
    logicalSize && bounds.width > 0 && logicalSize.width > 0
      ? logicalSize.width / bounds.width
      : 1;
  const scaleY =
    logicalSize && bounds.height > 0 && logicalSize.height > 0
      ? logicalSize.height / bounds.height
      : 1;
  return {
    x: (clientX - bounds.left) * scaleX,
    y: (clientY - bounds.top) * scaleY,
  };
}

export function replaceColorSwatchSlot(
  swatches: string[],
  slotIndex: number,
  nextHex: string,
): string[] {
  const normalized = nextHex.trim().toUpperCase();
  if (!/^#([0-9A-F]{6}|[0-9A-F]{3})$/i.test(normalized)) return swatches;
  const next = swatches.slice();
  if (slotIndex < 0 || slotIndex >= next.length) return next;
  next[slotIndex] = normalized;
  return next;
}

