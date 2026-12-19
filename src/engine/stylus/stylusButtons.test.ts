import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STYLUS_SETTINGS } from '../../data/seed.ts';
import { detectStylusButton, resolveButtonShortcut } from './stylusButtons.ts';
import { computeStrokesViewBox, parseHtmlToPreviewBlocks } from '../../utils/previewHtml.ts';

test('detectStylusButton distinguishes primary, secondary, and eraser buttons across bitmasks', () => {
  const primaryHover = detectStylusButton(2, -1);
  assert.equal(primaryHover.buttonId, 'primary');
  assert.equal(primaryHover.isPrimary, true);
  assert.equal(primaryHover.isSecondary, false);

  const primaryPress = detectStylusButton(3, 2); // primary tip (1) + barrel (2)
  assert.equal(primaryPress.buttonId, 'primary');
  assert.equal(primaryPress.isPrimary, true);

  const secondaryAux = detectStylusButton(4, 1); // middle / 2nd barrel button
  assert.equal(secondaryAux.buttonId, 'secondary');
  assert.equal(secondaryAux.isSecondary, true);

  const secondaryX1 = detectStylusButton(8, 3); // Android back / X1 stylus button
  assert.equal(secondaryX1.buttonId, 'secondary');
  assert.equal(secondaryX1.isSecondary, true);

  const eraserTail = detectStylusButton(32, 5);
  assert.equal(eraserTail.buttonId, 'eraser');
  assert.equal(eraserTail.isEraser, true);

  const tipOnly = detectStylusButton(1, 0);
  assert.equal(tipOnly.buttonId, null);
});

test('resolveButtonShortcut returns independent mappings for primary, secondary, and eraser buttons', () => {
  const custom = {
    ...DEFAULT_STYLUS_SETTINGS,
    buttonShortcut: 'laser' as const,
    secondaryButtonShortcut: 'tape' as const,
    eraserButtonShortcut: 'lasso' as const,
  };
  assert.equal(resolveButtonShortcut('primary', custom), 'laser');
  assert.equal(resolveButtonShortcut('secondary', custom), 'tape');
  assert.equal(resolveButtonShortcut('eraser', custom), 'lasso');
  assert.equal(resolveButtonShortcut(null, custom), 'none');
});

test('parseHtmlToPreviewBlocks extracts empty state cleanly and structures headings, checklists, and tables', () => {
  assert.deepEqual(parseHtmlToPreviewBlocks(''), []);
  assert.deepEqual(parseHtmlToPreviewBlocks('<p><br></p>'), []);

  const parsed = parseHtmlToPreviewBlocks(
    '<h1>Lecture 01</h1><ul><li data-checked="true">Done item</li><li data-checked="false">Todo item</li></ul><table><tr><th>Col A</th><th>Col B</th></tr></table><p>Body paragraph</p>',
  );
  assert.equal(parsed[0].kind, 'h1');
  assert.equal(parsed[0].text, 'Lecture 01');
  assert.equal(parsed[1].kind, 'check-done');
  assert.equal(parsed[2].kind, 'check-todo');
  assert.equal(parsed[3].kind, 'table');
  assert.equal(parsed[4].kind, 'p');
});

test('computeStrokesViewBox expands cleanly for wide horizontal strokes', () => {
  const vb = computeStrokesViewBox([
    {
      id: 's1',
      color: '#fff',
      tool: 'pen',
      width: 4,
      points: [
        { x: 100, y: 120 },
        { x: 1120, y: 640 },
      ],
    },
  ]);
  assert.equal(vb.width, 1144);
  assert.equal(vb.height, 760);
  assert.equal(vb.viewBox, '0 0 1144 760');
});
