import type { NoteItem } from '../types';

/** Exact version count preserved for Undo/Redo history across Stylus & Typing modes. */
export const MAX_UNDO_HISTORY = 15;

export const MIN_FONT_SIZE_PX = 8;
export const MAX_FONT_SIZE_PX = 120;

/**
 * Append a snapshot onto an undo/redo stack while capping length at `max` (default 15).
 * Returns a new bounded array without mutating the caller's array.
 */
export function pushHistorySnapshot<T>(
  stack: readonly T[],
  snapshot: T,
  max: number = MAX_UNDO_HISTORY,
): T[] {
  const safeMax = Math.max(1, Math.floor(max));
  const next = [...stack, snapshot];
  if (next.length > safeMax) {
    return next.slice(next.length - safeMax);
  }
  return next;
}

/**
 * Parse and clamp user-typed numeric font size in pixels (8px – 120px).
 */
export function clampFontSizePx(raw: number | string, fallback = 15): number {
  const parsed = typeof raw === 'number' ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(parsed)) return fallback;
  return Math.round(Math.max(MIN_FONT_SIZE_PX, Math.min(MAX_FONT_SIZE_PX, parsed)));
}

/**
 * Returns true when a note contains at least one audio/recording attachment on any page.
 */
export function isVoiceNote(note: Pick<NoteItem, 'pages'>): boolean {
  return note.pages.some((p) =>
    p.attachments.some((a) => a.kind === 'audio' || a.kind === 'recording'),
  );
}

/**
 * Convert an arbitrary page coordinate into clamped bounds within a page sheet.
 */
export function clampEquationPos(
  x: number,
  y: number,
  sheetW: number,
  sheetH: number,
  itemW = 140,
  itemH = 56,
): { x: number; y: number } {
  const maxX = Math.max(8, sheetW - Math.min(sheetW - 16, itemW));
  const maxY = Math.max(8, sheetH - Math.min(sheetH - 16, itemH));
  return {
    x: Math.round(Math.max(8, Math.min(maxX, x))),
    y: Math.round(Math.max(8, Math.min(maxY, y))),
  };
}
