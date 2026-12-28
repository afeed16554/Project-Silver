import type {
  NoteColorPalette,
  NoteItem,
  NoteStyleConfig,
  NoteStyleConfigPatch,
  NoteTableDefaults,
  NoteTemplateCategory,
  NoteTemplatePreset,
  NoteTypographyConfig,
  StructuredBlock,
  ThemePresetId,
} from '../types';

export interface StyleThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  description: string;
  isDark: boolean;
  config: NoteStyleConfig;
}

const DEFAULT_TABLE_DEFAULTS: NoteTableDefaults = {
  cardFramed: true,
  zebraRows: true,
  showGridlines: true,
  suppressZeros: false,
};

const BASE_TYPOGRAPHY: NoteTypographyConfig = {
  h1: {
    fontSizePx: 28,
    fontWeight: 700,
    lineHeight: 1.25,
    letterSpacing: '-0.02em',
    fontFamily: '"Mulish", sans-serif',
  },
  h2: {
    fontSizePx: 21,
    fontWeight: 600,
    lineHeight: 1.32,
    letterSpacing: '-0.01em',
    fontFamily: '"Mulish", sans-serif',
  },
  h3: {
    fontSizePx: 17,
    fontWeight: 600,
    lineHeight: 1.4,
    letterSpacing: '0em',
    fontFamily: '"Mulish", sans-serif',
  },
  body: {
    fontSizePx: 15,
    fontWeight: 400,
    lineHeight: 1.62,
    letterSpacing: '0em',
    fontFamily: '"Geist", sans-serif',
  },
  mono: {
    fontSizePx: 13,
    fontWeight: 500,
    lineHeight: 1.5,
    letterSpacing: '0em',
    fontFamily: '"Geist Mono", monospace',
  },
};

export const NOTE_STYLE_PRESETS: StyleThemePresetDefinition[] = [
  {
    id: 'paper-clean',
    name: 'Paper Clean',
    description: 'Low-glare matte white paper with crisp slate ink.',
    isDark: false,
    config: {
      themePresetId: 'paper-clean',
      pageMode: 'paged',
      headingNumbering: false,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1 },
        h2: { ...BASE_TYPOGRAPHY.h2 },
        h3: { ...BASE_TYPOGRAPHY.h3 },
        body: { ...BASE_TYPOGRAPHY.body },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#ECEAE6',
        pageBg: '#F9F8F6',
        surfaceBg: '#F1EFEA',
        textPrimary: '#232528',
        textMuted: '#61666E',
        accent: '#2F5BB7',
        borderSubtle: '#DCDBD6',
        headingColor: '#16181B',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS },
    },
  },
  {
    id: 'warm-cream',
    name: 'Warm Cream',
    description: 'Soft ivory reading sheet designed to reduce eye strain.',
    isDark: false,
    config: {
      themePresetId: 'warm-cream',
      pageMode: 'paged',
      headingNumbering: false,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1, fontSizePx: 29, letterSpacing: '-0.025em' },
        h2: { ...BASE_TYPOGRAPHY.h2, fontSizePx: 22 },
        h3: { ...BASE_TYPOGRAPHY.h3 },
        body: { ...BASE_TYPOGRAPHY.body, lineHeight: 1.68 },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#E6DFD2',
        pageBg: '#F6F0E4',
        surfaceBg: '#EFE7D8',
        textPrimary: '#2F2A22',
        textMuted: '#6B6254',
        accent: '#8B5A2B',
        borderSubtle: '#DDD2BF',
        headingColor: '#1F1B15',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS },
    },
  },
  {
    id: 'soft-slate',
    name: 'Soft Slate',
    description: 'Balanced charcoal canvas with gentle blue-grey contrast.',
    isDark: true,
    config: {
      themePresetId: 'soft-slate',
      pageMode: 'paged',
      headingNumbering: false,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1 },
        h2: { ...BASE_TYPOGRAPHY.h2 },
        h3: { ...BASE_TYPOGRAPHY.h3 },
        body: { ...BASE_TYPOGRAPHY.body },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#16181C',
        pageBg: '#1F2228',
        surfaceBg: '#272B33',
        textPrimary: '#E3E6EC',
        textMuted: '#9AA1AE',
        accent: '#8EA8FF',
        borderSubtle: '#353B46',
        headingColor: '#F3F5F9',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS },
    },
  },
  {
    id: 'blueprint-study',
    name: 'Blueprint Study',
    description: 'Structured indigo study theme tuned for technical notes.',
    isDark: true,
    config: {
      themePresetId: 'blueprint-study',
      pageMode: 'paged',
      headingNumbering: true,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1, fontSizePx: 27, letterSpacing: '-0.015em' },
        h2: { ...BASE_TYPOGRAPHY.h2, fontSizePx: 20 },
        h3: { ...BASE_TYPOGRAPHY.h3, fontSizePx: 16 },
        body: { ...BASE_TYPOGRAPHY.body, lineHeight: 1.6 },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#0E1726',
        pageBg: '#132033',
        surfaceBg: '#1A2A42',
        textPrimary: '#DDE7F5',
        textMuted: '#8FA6C4',
        accent: '#6CB2FF',
        borderSubtle: '#283D5C',
        headingColor: '#F2F7FF',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS, showGridlines: true },
    },
  },
  {
    id: 'sage-calm',
    name: 'Sage Calm',
    description: 'Muted botanical paper palette for long writing sessions.',
    isDark: false,
    config: {
      themePresetId: 'sage-calm',
      pageMode: 'paged',
      headingNumbering: false,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1 },
        h2: { ...BASE_TYPOGRAPHY.h2 },
        h3: { ...BASE_TYPOGRAPHY.h3 },
        body: { ...BASE_TYPOGRAPHY.body, lineHeight: 1.66 },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#DCE3DD',
        pageBg: '#EEF2EE',
        surfaceBg: '#E3EAE4',
        textPrimary: '#233028',
        textMuted: '#56695D',
        accent: '#2F6B4F',
        borderSubtle: '#C8D3CA',
        headingColor: '#16211A',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS },
    },
  },
  {
    id: 'midnight-oled',
    name: 'Midnight OLED',
    description: 'True low-emission dark sheet tuned for OLED tablets.',
    isDark: true,
    config: {
      themePresetId: 'midnight-oled',
      pageMode: 'paged',
      headingNumbering: false,
      typography: {
        h1: { ...BASE_TYPOGRAPHY.h1 },
        h2: { ...BASE_TYPOGRAPHY.h2 },
        h3: { ...BASE_TYPOGRAPHY.h3 },
        body: { ...BASE_TYPOGRAPHY.body },
        mono: { ...BASE_TYPOGRAPHY.mono },
      },
      palette: {
        canvasBg: '#09090B',
        pageBg: '#121214',
        surfaceBg: '#1B1B1F',
        textPrimary: '#E4E4E7',
        textMuted: '#91919A',
        accent: '#8EA8FF',
        borderSubtle: '#2A2A30',
        headingColor: '#F4F4F5',
      },
      tableDefaults: { ...DEFAULT_TABLE_DEFAULTS },
    },
  },
];

export const DEFAULT_NOTE_STYLE_CONFIG: NoteStyleConfig = NOTE_STYLE_PRESETS.find(
  (p) => p.id === 'soft-slate',
)!.config;

export function cloneStyleConfig(config: NoteStyleConfig): NoteStyleConfig {
  const cloned: NoteStyleConfig = {
    themePresetId: config.themePresetId,
    pageMode: config.pageMode,
    headingNumbering: Boolean(config.headingNumbering),
    typography: {
      h1: { ...config.typography.h1 },
      h2: { ...config.typography.h2 },
      h3: { ...config.typography.h3 },
      body: { ...config.typography.body },
      mono: { ...config.typography.mono },
    },
    palette: { ...config.palette },
    tableDefaults: { ...config.tableDefaults },
  };
  if (config.pagelessWidth) {
    cloned.pagelessWidth = config.pagelessWidth;
  }
  return cloned;
}

export function getStylePresetById(id?: ThemePresetId | null): StyleThemePresetDefinition | null {
  if (!id || id === 'custom') return null;
  return NOTE_STYLE_PRESETS.find((p) => p.id === id) ?? null;
}

export function mergeStyleConfig(
  base: NoteStyleConfig,
  patch?: NoteStyleConfigPatch | Partial<NoteStyleConfig> | null,
): NoteStyleConfig {
  if (!patch) return cloneStyleConfig(base);
  const typo = patch.typography;
  const pal = patch.palette;
  const tbl = patch.tableDefaults;
  const nextPagelessWidth = patch.pagelessWidth ?? base.pagelessWidth;
  const merged: NoteStyleConfig = {
    themePresetId: patch.themePresetId ?? base.themePresetId,
    pageMode: patch.pageMode === 'pageless' ? 'pageless' : patch.pageMode === 'paged' ? 'paged' : base.pageMode,
    headingNumbering:
      typeof patch.headingNumbering === 'boolean'
        ? patch.headingNumbering
        : base.headingNumbering,
    typography: {
      h1: { ...base.typography.h1, ...(typo?.h1 ?? {}) },
      h2: { ...base.typography.h2, ...(typo?.h2 ?? {}) },
      h3: { ...base.typography.h3, ...(typo?.h3 ?? {}) },
      body: { ...base.typography.body, ...(typo?.body ?? {}) },
      mono: { ...base.typography.mono, ...(typo?.mono ?? {}) },
    },
    palette: { ...base.palette, ...(pal ?? {}) },
    tableDefaults: { ...base.tableDefaults, ...(tbl ?? {}) },
  };
  if (nextPagelessWidth) {
    merged.pagelessWidth = nextPagelessWidth;
  }
  return merged;
}

function legacyBackgroundToPresetId(
  pageBackground?: NoteItem['pageBackground'],
): Exclude<ThemePresetId, 'custom'> {
  switch (pageBackground) {
    case 'paper-white':
      return 'paper-clean';
    case 'warm-cream':
      return 'warm-cream';
    case 'soft-blush':
    case 'pale-ice':
      return 'sage-calm';
    case 'dark-ink':
      return 'midnight-oled';
    case 'transparent':
    default:
      return 'soft-slate';
  }
}

/**
 * Safely resolves a complete, valid NoteStyleConfig for both new notes with
 * `styleConfig` and legacy saved notes that only carry `pageBackground`.
 */
export function getResolvedStyleConfig(
  note?: Pick<NoteItem, 'styleConfig' | 'pageBackground' | 'adjustDarkMode'> | null,
): NoteStyleConfig {
  if (!note) return cloneStyleConfig(DEFAULT_NOTE_STYLE_CONFIG);

  const presetId =
    note.styleConfig?.themePresetId && note.styleConfig.themePresetId !== 'custom'
      ? note.styleConfig.themePresetId
      : legacyBackgroundToPresetId(note.pageBackground);

  const basePreset = getStylePresetById(presetId) ?? {
    config: DEFAULT_NOTE_STYLE_CONFIG,
  };

  if (!note.styleConfig) {
    return cloneStyleConfig(basePreset.config);
  }

  return mergeStyleConfig(basePreset.config, note.styleConfig);
}

/**
 * Converts a resolved NoteStyleConfig into CSS custom properties consumable by
 * `.editor-sheet`, page containers, and structured block surfaces.
 */
export function styleConfigToCssVars(config: NoteStyleConfig): Record<string, string> {
  const vars: Record<string, string> = {
    '--note-canvas-bg': config.palette.canvasBg,
    '--note-page-bg': config.palette.pageBg,
    '--note-surface-bg': config.palette.surfaceBg,
    '--note-text': config.palette.textPrimary,
    '--note-muted': config.palette.textMuted,
    '--note-accent': config.palette.accent,
    '--note-border': config.palette.borderSubtle,
    '--note-heading-color': config.palette.headingColor,

    '--note-h1-size': `${config.typography.h1.fontSizePx}px`,
    '--note-h1-weight': String(config.typography.h1.fontWeight),
    '--note-h1-line-height': String(config.typography.h1.lineHeight),
    '--note-h1-tracking': config.typography.h1.letterSpacing,

    '--note-h2-size': `${config.typography.h2.fontSizePx}px`,
    '--note-h2-weight': String(config.typography.h2.fontWeight),
    '--note-h2-line-height': String(config.typography.h2.lineHeight),
    '--note-h2-tracking': config.typography.h2.letterSpacing,

    '--note-h3-size': `${config.typography.h3.fontSizePx}px`,
    '--note-h3-weight': String(config.typography.h3.fontWeight),
    '--note-h3-line-height': String(config.typography.h3.lineHeight),
    '--note-h3-tracking': config.typography.h3.letterSpacing,

    '--note-body-size': `${config.typography.body.fontSizePx}px`,
    '--note-body-weight': String(config.typography.body.fontWeight),
    '--note-body-line-height': String(config.typography.body.lineHeight),
    '--note-body-tracking': config.typography.body.letterSpacing,

    '--note-mono-size': `${config.typography.mono.fontSizePx}px`,
    '--note-mono-weight': String(config.typography.mono.fontWeight),
    '--note-mono-line-height': String(config.typography.mono.lineHeight),
    '--note-mono-tracking': config.typography.mono.letterSpacing,

    '--note-page-mode': config.pageMode,
    '--note-table-zebra': config.tableDefaults.zebraRows ? '1' : '0',
    '--note-table-gridlines': config.tableDefaults.showGridlines ? '1' : '0',
    '--note-table-card': config.tableDefaults.cardFramed ? '1' : '0',
  };

  if (config.typography.h1.fontFamily) vars['--note-h1-font'] = config.typography.h1.fontFamily;
  if (config.typography.h2.fontFamily) vars['--note-h2-font'] = config.typography.h2.fontFamily;
  if (config.typography.h3.fontFamily) vars['--note-h3-font'] = config.typography.h3.fontFamily;
  if (config.typography.body.fontFamily) vars['--note-body-font'] = config.typography.body.fontFamily;
  if (config.typography.mono.fontFamily) vars['--note-mono-font'] = config.typography.mono.fontFamily;

  return vars;
}

/**
 * Recursively removes `undefined` properties from plain objects (and drops
 * `undefined` entries from arrays) so IndexedDB writes stay strictly clean
 * and JSON-serializable without mutating the source value.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  // Preserve binary/date/builtin values stored in IndexedDB untouched
  if (
    value instanceof Date ||
    value instanceof Blob ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    value instanceof RegExp
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    const cleaned = value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item));
    return cleaned as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = stripUndefinedDeep(v);
  }
  return out as T;
}

/**
 * Creates a reusable NoteTemplatePreset snapshot from a note's visual config
 * (optionally including starter blocks for cloning).
 */
export function createStyleTemplatePreset(params: {
  name: string;
  category?: NoteTemplateCategory;
  description?: string;
  styleConfig: NoteStyleConfig;
  starterBlocks?: StructuredBlock[];
  id?: string;
}): NoteTemplatePreset {
  const now = Date.now();
  const safeId =
    params.id ?? `tpl-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const preset: NoteTemplatePreset = {
    id: safeId,
    name: params.name.trim() || 'Untitled Style Preset',
    category: params.category ?? 'custom',
    styleConfig: cloneStyleConfig(params.styleConfig),
    createdAt: now,
    updatedAt: now,
  };
  if (params.description?.trim()) {
    preset.description = params.description.trim();
  }
  if (params.starterBlocks && params.starterBlocks.length > 0) {
    preset.starterBlocks = stripUndefinedDeep(
      params.starterBlocks.map((b) => JSON.parse(JSON.stringify(b)) as StructuredBlock),
    );
  }
  return stripUndefinedDeep(preset);
}

/**
 * Checks whether a palette matches one of the built-in presets.
 */
export function isPaletteMatchingPreset(
  palette: NoteColorPalette,
  presetId: Exclude<ThemePresetId, 'custom'>,
): boolean {
  const preset = getStylePresetById(presetId);
  if (!preset) return false;
  return (Object.keys(preset.config.palette) as Array<keyof NoteColorPalette>).every(
    (key) => preset.config.palette[key].toUpperCase() === palette[key].toUpperCase(),
  );
}
