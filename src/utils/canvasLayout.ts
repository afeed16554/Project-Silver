import type { NoteItem, NotePageMode, NoteStyleConfig, PagelessWidthId } from '../types';

export interface PagelessWidthPreset {
  id: PagelessWidthId;
  label: string;
  shortLabel: string;
  maxWidthPx: number | null;
  cssMaxWidth: string;
}

export const PAGELESS_WIDTH_PRESETS: PagelessWidthPreset[] = [
  { id: 'narrow', label: 'Narrow (680px)', shortLabel: 'Narrow', maxWidthPx: 680, cssMaxWidth: '680px' },
  { id: 'standard', label: 'Standard (860px)', shortLabel: 'Standard', maxWidthPx: 860, cssMaxWidth: '860px' },
  { id: 'wide', label: 'Wide (1080px)', shortLabel: 'Wide', maxWidthPx: 1080, cssMaxWidth: '1080px' },
  { id: 'full', label: 'Full width', shortLabel: 'Full', maxWidthPx: null, cssMaxWidth: '100%' },
];

export function getPagelessWidthPreset(id?: PagelessWidthId): PagelessWidthPreset {
  return (
    PAGELESS_WIDTH_PRESETS.find((preset) => preset.id === id) ??
    PAGELESS_WIDTH_PRESETS[1]
  );
}

export function resolveNotePageMode(
  styleConfig?: Pick<NoteStyleConfig, 'pageMode'> | null,
): NotePageMode {
  return styleConfig?.pageMode === 'pageless' ? 'pageless' : 'paged';
}

export function getPagelessMaxWidthPx(
  styleConfig?: Pick<NoteStyleConfig, 'pagelessWidth'> | null,
  viewportMaxPx = 1400,
): number {
  const preset = getPagelessWidthPreset(styleConfig?.pagelessWidth);
  if (preset.maxWidthPx === null) return viewportMaxPx;
  return preset.maxWidthPx;
}

/**
 * Checks whether a note contains ink strokes across more than one page or any
 * ink annotations that users should be aware of when switching to pageless view.
 */
export function inspectInkForPagelessSwitch(
  note: Pick<NoteItem, 'pages'>,
): { totalStrokes: number; pagesWithInk: number; shouldWarn: boolean } {
  let totalStrokes = 0;
  let pagesWithInk = 0;
  for (const page of note.pages ?? []) {
    const count = page.strokes?.length ?? 0;
    if (count > 0) {
      totalStrokes += count;
      pagesWithInk += 1;
    }
  }
  return {
    totalStrokes,
    pagesWithInk,
    shouldWarn: totalStrokes > 0 && pagesWithInk > 1,
  };
}
