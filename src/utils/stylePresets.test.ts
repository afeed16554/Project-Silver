import assert from 'node:assert/strict';
import test from 'node:test';
import type { StructuredBlock } from '../types/structuredNotes.ts';
import {
  DEFAULT_NOTE_STYLE_CONFIG,
  NOTE_STYLE_PRESETS,
  cloneStyleConfig,
  createStyleTemplatePreset,
  getResolvedStyleConfig,
  getStylePresetById,
  isPaletteMatchingPreset,
  mergeStyleConfig,
  stripUndefinedDeep,
  styleConfigToCssVars,
} from './stylePresets.ts';

test('NOTE_STYLE_PRESETS provides 6 cohesive low-glare presets with full palettes and typography', () => {
  assert.equal(NOTE_STYLE_PRESETS.length, 6);
  const expectedIds = [
    'paper-clean',
    'warm-cream',
    'soft-slate',
    'blueprint-study',
    'sage-calm',
    'midnight-oled',
  ];
  assert.deepEqual(
    NOTE_STYLE_PRESETS.map((p) => p.id),
    expectedIds,
  );

  const hexRe = /^#[0-9A-F]{6}$/i;
  for (const preset of NOTE_STYLE_PRESETS) {
    assert.equal(preset.config.themePresetId, preset.id);
    for (const [k, v] of Object.entries(preset.config.palette)) {
      assert.match(v, hexRe, `${preset.id}.palette.${k} should be a 6-digit hex color`);
    }
    assert.ok(preset.config.typography.h1.fontSizePx > preset.config.typography.h2.fontSizePx);
    assert.ok(preset.config.typography.h2.fontSizePx > preset.config.typography.h3.fontSizePx);
    assert.ok(preset.config.typography.h3.fontSizePx >= preset.config.typography.body.fontSizePx);
    assert.ok(preset.config.typography.mono.fontSizePx > 0);
  }
});

test('styleConfigToCssVars maps semantic palette and typography tokens into CSS custom properties', () => {
  const blueprint = getStylePresetById('blueprint-study')!.config;
  const vars = styleConfigToCssVars(blueprint);

  assert.equal(vars['--note-canvas-bg'], blueprint.palette.canvasBg);
  assert.equal(vars['--note-page-bg'], blueprint.palette.pageBg);
  assert.equal(vars['--note-surface-bg'], blueprint.palette.surfaceBg);
  assert.equal(vars['--note-text'], blueprint.palette.textPrimary);
  assert.equal(vars['--note-muted'], blueprint.palette.textMuted);
  assert.equal(vars['--note-accent'], blueprint.palette.accent);
  assert.equal(vars['--note-border'], blueprint.palette.borderSubtle);
  assert.equal(vars['--note-heading-color'], blueprint.palette.headingColor);

  assert.equal(vars['--note-h1-size'], `${blueprint.typography.h1.fontSizePx}px`);
  assert.equal(vars['--note-h2-size'], `${blueprint.typography.h2.fontSizePx}px`);
  assert.equal(vars['--note-h3-size'], `${blueprint.typography.h3.fontSizePx}px`);
  assert.equal(vars['--note-body-size'], `${blueprint.typography.body.fontSizePx}px`);
  assert.equal(vars['--note-mono-size'], `${blueprint.typography.mono.fontSizePx}px`);
  assert.equal(vars['--note-page-mode'], 'paged');
  assert.equal(vars['--note-table-zebra'], '1');
});

test('getResolvedStyleConfig migrates legacy notes safely and merges partial overrides without mutating presets', () => {
  const legacyWhite = getResolvedStyleConfig({
    pageBackground: 'paper-white',
    adjustDarkMode: false,
  });
  assert.equal(legacyWhite.themePresetId, 'paper-clean');
  assert.equal(legacyWhite.palette.pageBg, '#F9F8F6');

  const legacyCream = getResolvedStyleConfig({
    pageBackground: 'warm-cream',
    adjustDarkMode: false,
  });
  assert.equal(legacyCream.themePresetId, 'warm-cream');

  const legacyDefault = getResolvedStyleConfig(null);
  assert.equal(legacyDefault.themePresetId, DEFAULT_NOTE_STYLE_CONFIG.themePresetId);

  const patched = mergeStyleConfig(legacyWhite, {
    pageMode: 'pageless',
    headingNumbering: true,
    palette: { accent: '#0055CC' },
    tableDefaults: { suppressZeros: true },
  });
  assert.equal(patched.pageMode, 'pageless');
  assert.equal(patched.headingNumbering, true);
  assert.equal(patched.palette.accent, '#0055CC');
  assert.equal(patched.tableDefaults.suppressZeros, true);
  assert.equal(patched.tableDefaults.cardFramed, true);
  // Ensure base preset was not mutated
  assert.equal(getStylePresetById('paper-clean')!.config.pageMode, 'paged');
  assert.equal(getStylePresetById('paper-clean')!.config.palette.accent, '#2F5BB7');
});

test('stripUndefinedDeep removes undefined keys and array holes while preserving primitives and typed arrays', () => {
  const rawDate = new Date('2026-01-01T00:00:00.000Z');
  const bytes = new Uint8Array([1, 2, 3]);
  const input = {
    a: 'keep',
    b: undefined,
    c: null,
    d: false,
    e: 0,
    nested: { x: 1, y: undefined, arr: [1, undefined, { m: 2, n: undefined }] },
    date: rawDate,
    bytes,
  };
  const cleaned = stripUndefinedDeep(input) as Record<string, unknown>;

  assert.equal('b' in cleaned, false);
  assert.equal(cleaned.c, null);
  assert.equal(cleaned.d, false);
  assert.equal(cleaned.e, 0);
  const nested = cleaned.nested as { x: number; arr: Array<number | Record<string, unknown>> };
  assert.equal('y' in nested, false);
  assert.deepEqual(nested.arr, [1, { m: 2 }]);
  assert.equal(cleaned.date, rawDate);
  assert.equal(cleaned.bytes, bytes);
});

test('createStyleTemplatePreset produces serializable cloned snapshot with starter blocks', () => {
  const source = cloneStyleConfig(getStylePresetById('sage-calm')!.config);
  const blocks: StructuredBlock[] = [
    { id: 'b1', type: 'callout', tone: 'tip', title: 'Focus', body: 'Keep notes structured.' },
    {
      id: 'b2',
      type: 'smart_table',
      data: {
        columns: [
          { id: 'c1', label: 'Task', type: 'text' },
          { id: 'c2', label: 'Done', type: 'checkbox', footerAggregation: 'checked_count' },
        ],
        rows: [{ id: 'r1', cells: { c1: 'Read ch. 3', c2: true } }],
        showFooter: true,
      },
    },
  ];

  const tpl = createStyleTemplatePreset({
    name: 'Biology Study Layout',
    category: 'study',
    description: undefined,
    styleConfig: source,
    starterBlocks: blocks,
  });

  assert.equal('description' in tpl, false);
  assert.equal(tpl.category, 'study');
  assert.equal(tpl.starterBlocks?.length, 2);
  // Mutating source must not affect saved template
  source.palette.accent = '#FF0000';
  assert.equal(tpl.styleConfig.palette.accent, '#2F6B4F');
  assert.equal(isPaletteMatchingPreset(tpl.styleConfig.palette, 'sage-calm'), true);
  assert.equal(isPaletteMatchingPreset(source.palette, 'sage-calm'), false);
});
