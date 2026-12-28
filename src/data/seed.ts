import type {
  AppAdvancedSettings,
  CoverPaletteId,
  FolderItem,
  NoteItem,
  PageBackgroundId,
  PageTemplate,
  PageTemplateCategory,
  StylusSettings,
} from '../types';

export const DEFAULT_STYLUS_SETTINGS: StylusSettings = {
  autoDetect: true,
  preferredProfile: 'auto',
  palmRejectionMode: 'balanced',
  palmRejectionSensitivity: 60,
  fingerDrawing: false,
  fingerNavigation: true,
  pressureSensitivity: 55,
  pressureCurve: 'linear',
  tiltResponse: true,
  hoverPreview: true,
  buttonShortcut: 'eraser',
  secondaryButtonShortcut: 'lasso',
  eraserButtonShortcut: 'eraser',
  eraserBehavior: 'stroke',
};

export const DEFAULT_APP_ADVANCED_SETTINGS: AppAdvancedSettings = {
  quickTools: true,
  stylusToolbarItems: [
    { id: 'undoRedo', label: 'Undo & Redo', enabled: true },
    { id: 'swatches', label: 'Ink Color Swatches', enabled: true },
    { id: 'pen', label: 'Pen & Pencil', enabled: true },
    { id: 'highlighter', label: 'Highlighter', enabled: true },
    { id: 'laser', label: 'Laser Pointer', enabled: true },
    { id: 'tape', label: 'Masking Tape', enabled: true },
    { id: 'eraser', label: 'Eraser', enabled: true },
    { id: 'width', label: 'Stroke Width', enabled: true },
    { id: 'lasso', label: 'Lasso Selection', enabled: true },
    { id: 'shapes', label: 'Shapes', enabled: true },
    { id: 'equation', label: 'LaTeX Equation', enabled: true },
    { id: 'attach', label: 'Attach Files & Camera', enabled: true },
    { id: 'link', label: 'Hyperlink', enabled: true },
    { id: 'inkLayer', label: 'Ink Layer Visibility', enabled: true },
    { id: 'pageSorter', label: 'Page Sorter', enabled: true },
    { id: 'voice', label: 'Voice Memo & Sync', enabled: true },
    { id: 'canvasLock', label: 'Canvas Zoom & Scroll Lock', enabled: true },
    { id: 'share', label: 'Share Document', enabled: true },
  ],
  typingToolbarItems: [
    { id: 'undoRedo', label: 'Undo & Redo', enabled: true },
    { id: 'textStyle', label: 'Bold, Italic, Underline & Color', enabled: true },
    { id: 'listsAndAlign', label: 'Checklists, Lists & Alignment', enabled: true },
    { id: 'typography', label: 'Headings, Font & Size', enabled: true },
    { id: 'superscript', label: 'Superscript', enabled: true },
    { id: 'equation', label: 'LaTeX Equation', enabled: true },
    { id: 'table', label: 'Insert Table', enabled: true },
    { id: 'attach', label: 'Attach Files & Camera', enabled: true },
    { id: 'link', label: 'Insert Link', enabled: true },
    { id: 'voice', label: 'Voice Recording', enabled: true },
    { id: 'inkLayer', label: 'Ink Layer Visibility', enabled: true },
    { id: 'pageSorter', label: 'Page Sorter', enabled: true },
    { id: 'share', label: 'Share Document', enabled: true },
  ],
  hideScrollBarWhileEditing: false,
  blockBackButtonWhileEditing: false,
  hideNavigationBarWhileHandwriting: true,
  showLinksInNotes: true,
  showWebPreviews: true,
  showActionShortcutsNextToHandwriting: true,
  handwritingRecognition: true,
  handwritingLanguage: 'en-US',
  matchStyleWhenPasting: false,
};

export function mergeAppAdvancedSettings(
  stored?: Partial<AppAdvancedSettings> | null,
): AppAdvancedSettings {
  if (!stored) {
    return {
      ...DEFAULT_APP_ADVANCED_SETTINGS,
      stylusToolbarItems: DEFAULT_APP_ADVANCED_SETTINGS.stylusToolbarItems.map((x) => ({ ...x })),
      typingToolbarItems: DEFAULT_APP_ADVANCED_SETTINGS.typingToolbarItems.map((x) => ({ ...x })),
    };
  }
  const mergeList = (
    defaults: { id: string; label: string; enabled: boolean }[],
    custom?: { id: string; label: string; enabled: boolean }[],
  ) => {
    if (!Array.isArray(custom) || custom.length === 0) return defaults.map((x) => ({ ...x }));
    const seen = new Set<string>();
    const byId = new Map(defaults.map((d) => [d.id, d]));
    const result: { id: string; label: string; enabled: boolean }[] = [];
    for (const item of custom) {
      const def = byId.get(item.id);
      if (def && !seen.has(item.id)) {
        seen.add(item.id);
        result.push({ id: def.id, label: def.label, enabled: Boolean(item.enabled) });
      }
    }
    for (const def of defaults) {
      if (!seen.has(def.id)) {
        result.push({ ...def });
      }
    }
    return result;
  };
  return {
    ...DEFAULT_APP_ADVANCED_SETTINGS,
    ...stored,
    stylusToolbarItems: mergeList(
      DEFAULT_APP_ADVANCED_SETTINGS.stylusToolbarItems,
      stored.stylusToolbarItems,
    ),
    typingToolbarItems: mergeList(
      DEFAULT_APP_ADVANCED_SETTINGS.typingToolbarItems,
      stored.typingToolbarItems,
    ),
  };
}

export const SWATCH_COLORS: string[] = [
  '#FFFFFF', '#FFE6E6', '#FFF0CC', '#FFFA99', '#E6FFD9', '#D9FFF5', '#D9EEFF', '#E6DCFF', '#FAD9FF', '#FFD9EC',
  '#D4D4D4', '#FF9999', '#FFD166', '#FFEE55', '#99FF66', '#66FFD9', '#66C2FF', '#9980FF', '#EA80FF', '#FF80BF',
  '#808080', '#FF3333', '#FF9900', '#FFD500', '#33CC33', '#00CC99', '#0088FF', '#5533FF', '#CC00FF', '#FF0080',
  '#404040', '#990000', '#994D00', '#806B00', '#196619', '#00664D', '#004480', '#2B1980', '#660080', '#800040',
];

export const QUICK_PICK_COLORS: { hex: string; label: string }[] = [
  { hex: '#000000', label: 'Black' },
  { hex: '#4D2400', label: 'Brown' },
  { hex: '#FFAA2B', label: 'Amber' },
  { hex: '#3BFF82', label: 'Mint' },
  { hex: '#660000', label: 'Burgundy' },
];

export const PEN_PALETTE_COLORS: { hex: string; label: string }[] = [
  { hex: '#B8C96D', label: 'Sage' },
  { hex: '#96D6C9', label: 'Aqua' },
  { hex: '#F3C778', label: 'Sand' },
  { hex: '#EF865D', label: 'Coral' },
  { hex: '#5C74B8', label: 'Cobalt' },
  { hex: '#8E79D1', label: 'Lavender' },
  { hex: '#C77DC7', label: 'Orchid' },
  { hex: '#D65E4A', label: 'Terracotta' },
  { hex: '#FFFFFF', label: 'White' },
];

export const COVER_PALETTES: Record<CoverPaletteId, { base: string; accent: string; ink: string; label: string }> = {
  cobalt: { base: '#E2E2E3', accent: '#244192', ink: '#1C1B1B', label: 'Cobalt' },
  sage: { base: '#E2E2E3', accent: '#8EA8FF', ink: '#1C1B1B', label: 'Sage' },
  coral: { base: '#FEE2E2', accent: '#EF4444', ink: '#1C1B1B', label: 'Coral' },
  butter: { base: '#F7E28C', accent: '#73641B', ink: '#1C1B1B', label: 'Butter' },
  charcoal: { base: '#E2E2E3', accent: '#444749', ink: '#1C1B1B', label: 'Charcoal' },
  sky: { base: '#B5C4FF', accent: '#00297A', ink: '#1C1B1B', label: 'Sky' },
};

export const PAGE_BACKGROUND_STYLES: Record<PageBackgroundId, { bgClass: string; bgHex: string; textHex: string; textClass: string; label: string; isLight: boolean; swatchClass: string }> = {
  transparent: {
    bgClass: 'bg-dark-surface-container-low',
    bgHex: '#1C1B1B',
    textHex: '#E5E2E1',
    textClass: 'text-dark-on-surface',
    label: 'Transparent background',
    isLight: false,
    swatchClass: 'bg-dark-surface-container-highest/60',
  },
  'paper-white': {
    bgClass: 'bg-light-surface-container',
    bgHex: '#F0EDED',
    textHex: '#1C1B1B',
    textClass: 'text-light-on-surface',
    label: 'Paper white background',
    isLight: true,
    swatchClass: 'bg-light-surface-container',
  },
  'warm-cream': {
    bgClass: 'bg-light-tertiary-container',
    bgHex: '#F7E28C',
    textHex: '#1C1B1B',
    textClass: 'text-light-on-surface',
    label: 'Warm cream background',
    isLight: true,
    swatchClass: 'bg-light-tertiary-container',
  },
  'soft-blush': {
    bgClass: 'bg-light-error-container',
    bgHex: '#FFDAD6',
    textHex: '#1C1B1B',
    textClass: 'text-light-on-surface',
    label: 'Soft blush background',
    isLight: true,
    swatchClass: 'bg-light-error-container',
  },
  'pale-ice': {
    bgClass: 'bg-light-surface-variant',
    bgHex: '#E0E3E5',
    textHex: '#1C1B1B',
    textClass: 'text-light-on-surface',
    label: 'Pale ice background',
    isLight: true,
    swatchClass: 'bg-light-surface-variant',
  },
  'dark-ink': {
    bgClass: 'bg-dark-surface-container-lowest',
    bgHex: '#0E0E0E',
    textHex: '#E5E2E1',
    textClass: 'text-dark-on-surface',
    label: 'Dark charcoal background',
    isLight: false,
    swatchClass: 'bg-dark-surface-container-lowest',
  },
};

export const PAGE_TEMPLATES_BY_CATEGORY: Record<PageTemplateCategory, { id: PageTemplate; label: string }[]> = {
  basic: [
    { id: 'blank', label: 'Blank page' },
    { id: 'lined', label: 'Lined' },
    { id: 'lined-narrow', label: 'Lined (narrow)' },
    { id: 'lined-wide', label: 'Lined (wide)' },
    { id: 'grid', label: 'Grid' },
    { id: 'grid-narrow', label: 'Grid (narrow)' },
  ],
  academic: [
    { id: 'cornell', label: 'Cornell notes' },
    { id: 'grid', label: 'Graph sheet' },
    { id: 'lined-narrow', label: 'Lecture ruled' },
    { id: 'grid-narrow', label: 'Engineering' },
    { id: 'dot-grid', label: 'Lab dot grid' },
    { id: 'blank', label: 'Proof canvas' },
  ],
  planners: [
    { id: 'planner', label: 'Daily schedule' },
    { id: 'checklist', label: 'Task checklist' },
    { id: 'lined-wide', label: 'Meeting log' },
    { id: 'dot-grid', label: 'Weekly dots' },
    { id: 'lined', label: 'Sprint notes' },
    { id: 'grid', label: 'Time block' },
  ],
  journals: [
    { id: 'journal', label: 'Daily journal' },
    { id: 'lined-wide', label: 'Wide reflection' },
    { id: 'blank', label: 'Freeform diary' },
    { id: 'dot-grid', label: 'Bullet log' },
    { id: 'lined', label: 'Reading log' },
    { id: 'checklist', label: 'Habit tracker' },
  ],
  creative: [
    { id: 'storyboard', label: 'Storyboard' },
    { id: 'dot-grid', label: 'Wireframe dots' },
    { id: 'grid', label: 'Layout grid' },
    { id: 'blank', label: 'Sketch blank' },
    { id: 'grid-narrow', label: 'Pixel grid' },
    { id: 'cornell', label: 'Margin sketch' },
  ],
};

export const INITIAL_FOLDERS: FolderItem[] = [];

export const INITIAL_NOTES: NoteItem[] = [];

