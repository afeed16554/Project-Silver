import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoLinkifyHtml,
  getHandwritingLanguageLabel,
  isToolbarItemVisible,
  moveToolbarItem,
  normalizePastePlainText,
  parseWebPreviewMeta,
} from './linkAndPaste';
import { markdownToEditorHtml, parseImportedNoteFiles } from '../engine/import/notesImporter';
import { recognizeHandwritingStrokes } from '../engine/stylus/handwritingRecognizer';
import { DEFAULT_APP_ADVANCED_SETTINGS, mergeAppAdvancedSettings } from '../data/seed';
import type { Stroke } from '../types';

test('autoLinkifyHtml wraps bare URLs and emails without corrupting existing anchors', () => {
  const input =
    '<p>Visit https://example.com/docs and email hi@silvernote.app, skip <a href="https://keep.me">keep.me</a> and <code>www.skip-code.io</code>.</p>';
  const output = autoLinkifyHtml(input);
  assert.match(output, /<a href="https:\/\/example\.com\/docs"[^>]*>https:\/\/example\.com\/docs<\/a>/);
  assert.match(output, /<a href="mailto:hi@silvernote\.app"[^>]*>hi@silvernote\.app<\/a>/);
  assert.match(output, /<a href="https:\/\/keep\.me">keep\.me<\/a>/);
  assert.ok(!output.includes('href="http://www.skip-code.io"'));
});

test('parseWebPreviewMeta extracts domain, title guess, email, and anchor metadata safely', () => {
  const web = parseWebPreviewMeta('https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events');
  assert.ok(web);
  assert.equal(web.kind, 'web');
  assert.equal(web.host, 'developer.mozilla.org');
  assert.equal(web.titleGuess, 'Pointer events');

  const email = parseWebPreviewMeta('mailto:team@silvernote.app');
  assert.ok(email);
  assert.equal(email.kind, 'email');
  assert.equal(email.host, 'silvernote.app');

  const invalid = parseWebPreviewMeta('javascript:alert(1)');
  assert.equal(invalid, null);
});

test('normalizePastePlainText normalizes line endings and removes null characters', () => {
  assert.equal(normalizePastePlainText('Hello\r\nWorld\0!'), 'Hello\nWorld!');
});

test('toolbar customization merge, visibility, and reordering work predictably', () => {
  const merged = mergeAppAdvancedSettings({
    handwritingLanguage: 'bn-BD',
    stylusToolbarItems: [
      { id: 'eraser', label: 'Eraser', enabled: false },
      { id: 'pen', label: 'Pen & Pencil', enabled: true },
    ],
  });
  assert.equal(getHandwritingLanguageLabel(merged.handwritingLanguage), 'Bangla (Bangladesh)');
  assert.equal(isToolbarItemVisible(merged.stylusToolbarItems, 'eraser'), false);
  assert.equal(isToolbarItemVisible(merged.stylusToolbarItems, 'pen'), true);
  assert.equal(merged.stylusToolbarItems.length, DEFAULT_APP_ADVANCED_SETTINGS.stylusToolbarItems.length);

  const reordered = moveToolbarItem(merged.stylusToolbarItems, 1, 'up');
  assert.equal(reordered[0].id, 'pen');
  assert.equal(reordered[1].id, 'eraser');
});

test('parseImportedNoteFiles imports Markdown, plain text, HTML, and Silver Note JSON backups', () => {
  const mdHtml = markdownToEditorHtml('# Physics\n- [x] Read chapter 1\n- Formula **E=mc2**');
  assert.equal(mdHtml.title, 'Physics');
  assert.match(mdHtml.html, /<h1>Physics<\/h1>/);
  assert.match(mdHtml.html, /data-checked="true"/);

  const imported = parseImportedNoteFiles([
    { name: 'Study.md', content: '# Study Plan\nReview notes daily.' },
    { name: 'Quick.txt', content: 'First paragraph\n\nSecond line\nnext' },
    {
      name: 'Backup.json',
      content: JSON.stringify({
        notes: [
          {
            title: 'From JSON',
            pages: [{ label: 'Page 1', html: '<p>Restored content</p>', strokes: [] }],
          },
        ],
      }),
    },
  ]);

  assert.equal(imported.length, 3);
  assert.equal(imported[0].title, 'Study Plan');
  assert.equal(imported[1].title, 'Quick');
  assert.match(imported[1].pages[0].html, /<p>First paragraph<\/p>/);
  assert.equal(imported[2].title, 'From JSON');
  assert.match(imported[2].pages[0].html, /Restored content/);
});

test('recognizeHandwritingStrokes clusters and recognizes simple symbols with language tag', () => {
  const plusStrokes: Stroke[] = [
    {
      id: 's1',
      color: '#FFFFFF',
      tool: 'pen',
      width: 3,
      points: [
        { x: 20, y: 50, p: 0.5 },
        { x: 70, y: 50, p: 0.5 },
      ],
    },
    {
      id: 's2',
      color: '#FFFFFF',
      tool: 'pen',
      width: 3,
      points: [
        { x: 45, y: 25, p: 0.5 },
        { x: 45, y: 75, p: 0.5 },
      ],
    },
  ];
  const res = recognizeHandwritingStrokes(plusStrokes, 'bn-BD');
  assert.equal(res.language, 'bn-BD');
  assert.equal(res.languageLabel, 'Bangla (Bangladesh)');
  assert.equal(res.clusterCount, 1);
  assert.equal(res.text, '+');
});
