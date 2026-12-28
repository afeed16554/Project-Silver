import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractOutlineFromPages,
  isMarkdownDividerTrigger,
  isSlashMenuTrigger,
  matchInlineMarkdownWrapper,
  matchMarkdownBlockPrefix,
  resolveEditorKeyboardShortcut,
} from './markdownShortcuts';
import { getPagelessWidthPreset, inspectInkForPagelessSwitch } from './canvasLayout';
import { getContrastGrade, getContrastRatio, pickReadableTextColor } from './contrast';
import { looksLikeMermaidSource, sanitizeSvgMarkup } from './svgSanitizer';
import {
  cloneBlockWithFreshIds,
  convertBlockType,
  createDefaultBlock,
  serializeBlocksToMarkdown,
} from './blockSerializers';

test('markdown block prefix and divider triggers', () => {
  assert.equal(matchMarkdownBlockPrefix('#'), 'h1');
  assert.equal(matchMarkdownBlockPrefix('##'), 'h2');
  assert.equal(matchMarkdownBlockPrefix('###'), 'h3');
  assert.equal(matchMarkdownBlockPrefix('-'), 'bullet_list');
  assert.equal(matchMarkdownBlockPrefix('*'), 'bullet_list');
  assert.equal(matchMarkdownBlockPrefix('1.'), 'numbered_list');
  assert.equal(matchMarkdownBlockPrefix('[]'), 'checklist');
  assert.equal(matchMarkdownBlockPrefix('[ ]'), 'checklist');
  assert.equal(matchMarkdownBlockPrefix('>'), 'blockquote');
  assert.equal(matchMarkdownBlockPrefix('hello'), null);
  assert.equal(isMarkdownDividerTrigger('---'), true);
  assert.equal(isMarkdownDividerTrigger('--'), false);
  assert.equal(isSlashMenuTrigger('/'), true);
  assert.equal(isSlashMenuTrigger('hello /'), true);
  assert.equal(isSlashMenuTrigger('a/b'), false);
});

test('inline markdown wrapper matching', () => {
  assert.deepEqual(matchInlineMarkdownWrapper('say **bold**'), {
    tag: 'strong',
    innerText: 'bold',
    startIndex: 4,
    endIndex: 12,
  });
  assert.deepEqual(matchInlineMarkdownWrapper('say *ital*'), {
    tag: 'em',
    innerText: 'ital',
    startIndex: 4,
    endIndex: 10,
  });
  assert.deepEqual(matchInlineMarkdownWrapper('~~old~~'), {
    tag: 's',
    innerText: 'old',
    startIndex: 0,
    endIndex: 7,
  });
  assert.deepEqual(matchInlineMarkdownWrapper('run `npm test`'), {
    tag: 'code',
    innerText: 'npm test',
    startIndex: 4,
    endIndex: 14,
  });
});

test('keyboard shortcuts skip IME composing events', () => {
  assert.deepEqual(
    resolveEditorKeyboardShortcut({ key: 'B', ctrlKey: true, metaKey: false, shiftKey: false }),
    { type: 'format', command: 'bold' },
  );
  assert.deepEqual(
    resolveEditorKeyboardShortcut({ key: 'k', ctrlKey: false, metaKey: true, shiftKey: false }),
    { type: 'link' },
  );
  assert.deepEqual(
    resolveEditorKeyboardShortcut({ key: '!', code: 'Digit1', ctrlKey: true, metaKey: false, shiftKey: true }),
    { type: 'block', tag: 'h1' },
  );
  assert.deepEqual(
    resolveEditorKeyboardShortcut({ key: ')', code: 'Digit0', ctrlKey: true, metaKey: false, shiftKey: true }),
    { type: 'block', tag: 'p' },
  );
  assert.equal(
    resolveEditorKeyboardShortcut({ key: 'b', ctrlKey: true, metaKey: false, shiftKey: false, isComposing: true }),
    null,
  );
});

test('extractOutlineFromPages extracts H1-H3 headings across pages', () => {
  const headings = extractOutlineFromPages([
    { id: 'p1', html: '<h1>Intro &amp; Goals</h1><p>Body</p><h2>Scope</h2>' },
    { id: 'p2', html: '<h3>Details</h3>' },
  ]);
  assert.equal(headings.length, 3);
  assert.equal(headings[0].text, 'Intro & Goals');
  assert.equal(headings[0].level, 1);
  assert.equal(headings[1].level, 2);
  assert.equal(headings[2].pageIndex, 1);
});

test('canvasLayout pageless widths and multi-page ink warning', () => {
  assert.equal(getPagelessWidthPreset('narrow').cssMaxWidth, '680px');
  assert.equal(getPagelessWidthPreset('full').cssMaxWidth, '100%');
  const warn = inspectInkForPagelessSwitch({
    pages: [
      { id: 'a', label: '1', bookmarked: false, html: '', strokes: [{ id: 's1' } as never], stickyNotes: [], textBoxes: [], attachments: [] },
      { id: 'b', label: '2', bookmarked: false, html: '', strokes: [{ id: 's2' } as never], stickyNotes: [], textBoxes: [], attachments: [] },
    ],
  });
  assert.equal(warn.shouldWarn, true);
  assert.equal(warn.totalStrokes, 2);
});

test('WCAG contrast calculation and auto-fix color picker', () => {
  assert.ok(getContrastRatio('#FFFFFF', '#000000') >= 20);
  assert.equal(getContrastGrade(8), 'AAA');
  assert.equal(getContrastGrade(5), 'AA');
  assert.equal(getContrastGrade(2), 'Low');
  assert.equal(pickReadableTextColor('#F9F8F6'), '#1E2126');
  assert.equal(pickReadableTextColor('#121214'), '#ECEFF4');
});

test('sanitizeSvgMarkup strips scripts, event handlers, foreignObject, and unsafe URLs', () => {
  const dirty = `<svg viewBox="0 0 100 50" onload="alert(1)"><script>alert(2)</script><foreignObject><div>xss</div></foreignObject><rect x="0" y="0" width="80" height="40" fill="url(https://evil.test/x)" onclick="bad()"/><text x="10" y="25">Safe</text></svg>`;
  const clean = sanitizeSvgMarkup(dirty);
  assert.ok(clean.includes('<svg'));
  assert.ok(clean.includes('<text'));
  assert.ok(!/script|foreignObject|onload|onclick|evil\.test/i.test(clean));
  assert.equal(looksLikeMermaidSource('flowchart LR\nA --> B'), true);
  assert.equal(looksLikeMermaidSource('<svg></svg>'), false);
});

test('structured block factories, clone, convert, and Markdown export round-trip', () => {
  const types = [
    'callout',
    'decision_log',
    'checklist',
    'smart_table',
    'kpi_strip',
    'divider',
    'badge_row',
    'diagram_embed',
  ] as const;
  const all = types.map((t) => createDefaultBlock(t));
  const md = serializeBlocksToMarkdown(all);
  assert.ok(md.includes('Key Note'));
  assert.ok(md.includes('Decision Log'));
  assert.ok(md.includes('Budget & Tracker'));
  assert.ok(md.includes('Process Flow'));

  const cloned = cloneBlockWithFreshIds(all[0]);
  assert.notEqual(cloned.id, all[0].id);

  const converted = convertBlockType(all[2], 'callout');
  assert.equal(converted.type, 'callout');
});
