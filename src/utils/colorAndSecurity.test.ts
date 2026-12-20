import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHsvTriangleVertices,
  hexToHsv,
  hsvToHex,
  hsvToTrianglePoint,
  trianglePointToSv,
} from './colorWheel';
import {
  hashNotePassword,
  sanitizeHrefUrl,
  verifyNotePassword,
} from './noteSecurity';

test('colorWheel round-trips HSV <-> Hex accurately for primary colors', () => {
  for (const hex of ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000']) {
    const hsv = hexToHsv(hex);
    const out = hsvToHex(hsv.h, hsv.s, hsv.v);
    assert.equal(out, hex);
  }
});

test('HSV triangle coordinates round-trip saturation and value cleanly', () => {
  const verts = getHsvTriangleVertices(100, 100, 80, 0);
  const pt = hsvToTrianglePoint(verts, 0.72, 0.64);
  const sv = trianglePointToSv(verts, pt.x, pt.y);
  assert.ok(Math.abs(sv.s - 0.72) < 0.01);
  assert.ok(Math.abs(sv.v - 0.64) < 0.01);
});

test('sanitizeHrefUrl allows safe schemes and blocks javascript/data URIs', () => {
  assert.equal(sanitizeHrefUrl('https://example.com'), 'https://example.com/');
  assert.equal(sanitizeHrefUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(sanitizeHrefUrl('mailto:test@example.com'), 'mailto:test@example.com');
  assert.equal(sanitizeHrefUrl('#page-2'), '#page-2');
  assert.equal(sanitizeHrefUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHrefUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHrefUrl('   '), null);
});

test('PBKDF2 note password hashing verifies matching password and rejects wrong one', async () => {
  const rec = await hashNotePassword('StudyPass123!', undefined, 10000);
  assert.ok(rec.hash.length > 10);
  assert.ok(rec.salt.length > 10);
  assert.equal(
    await verifyNotePassword('StudyPass123!', {
      passwordHash: rec.hash,
      passwordSalt: rec.salt,
      passwordIterations: rec.iterations,
    }),
    true,
  );
  assert.equal(
    await verifyNotePassword('WrongPassword', {
      passwordHash: rec.hash,
      passwordSalt: rec.salt,
      passwordIterations: rec.iterations,
    }),
    false,
  );
});
