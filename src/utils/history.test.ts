import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampEquationPos,
  clampFontSizePx,
  isVoiceNote,
  MAX_UNDO_HISTORY,
  pushHistorySnapshot,
} from './history';

test('MAX_UNDO_HISTORY is exactly 15 previous versions', () => {
  assert.equal(MAX_UNDO_HISTORY, 15);
  let stack: number[] = [];
  for (let i = 1; i <= 25; i++) {
    stack = pushHistorySnapshot(stack, i);
  }
  assert.equal(stack.length, 15);
  assert.equal(stack[0], 11);
  assert.equal(stack[14], 25);
});

test('clampFontSizePx parses numeric text input safely within [8, 120]', () => {
  assert.equal(clampFontSizePx('24'), 24);
  assert.equal(clampFontSizePx('3'), 8);
  assert.equal(clampFontSizePx('200'), 120);
  assert.equal(clampFontSizePx('abc', 15), 15);
  assert.equal(clampFontSizePx(18.6), 19);
});

test('isVoiceNote detects audio and recording attachments on any page', () => {
  assert.equal(
    isVoiceNote({
      pages: [
        {
          id: 'p1',
          label: 'P1',
          bookmarked: false,
          html: '',
          strokes: [],
          attachments: [
            { id: 'a1', kind: 'image', name: 'x.png', mimeType: 'image/png', size: 10, createdAt: 1 },
          ],
          stickyNotes: [],
          textBoxes: [],
        },
      ],
    }),
    false,
  );
  assert.equal(
    isVoiceNote({
      pages: [
        {
          id: 'p1',
          label: 'P1',
          bookmarked: false,
          html: '',
          strokes: [],
          attachments: [
            { id: 'a2', kind: 'recording', name: 'memo.webm', mimeType: 'audio/webm', size: 100, createdAt: 1 },
          ],
          stickyNotes: [],
          textBoxes: [],
        },
      ],
    }),
    true,
  );
});

test('clampEquationPos keeps draggable LaTeX equations within sheet bounds', () => {
  assert.deepEqual(clampEquationPos(-50, 2000, 600, 800, 140, 60), { x: 8, y: 740 });
  assert.deepEqual(clampEquationPos(120, 240, 600, 800, 140, 60), { x: 120, y: 240 });
});
