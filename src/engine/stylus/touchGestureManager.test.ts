import test from 'node:test';
import assert from 'node:assert/strict';
import { TouchGestureManager } from './TouchGestureManager';

test('TouchGestureManager accumulates small incremental pinch steps from baseline without stalling', () => {
  const mgr = new TouchGestureManager();
  let state = { scale: 1, translateX: 0, translateY: 0 };

  mgr.beginTwoFinger(100, 100, 300, 100, 1);
  // Start distance is 200px. Simulate 20 small frames expanding 2px per frame (+40px -> 1.2x).
  for (let i = 1; i <= 20; i++) {
    const upd = mgr.updateTwoFinger(100, 100, 300 + i * 2, 100, state);
    assert.ok(upd);
    state = { scale: upd.scale, translateX: upd.translateX, translateY: upd.translateY };
  }
  assert.equal(state.scale, 1.2);
});

test('TouchGestureManager tracks midpoint pan delta and clamps scale boundaries', () => {
  const mgr = new TouchGestureManager();
  mgr.onPointerDown(1, 100, 100, 1);
  mgr.onPointerDown(2, 200, 100, 1);

  const upd = mgr.onPointerMove(2, 600, 120, { scale: 1, translateX: 0, translateY: 0 });
  assert.ok(upd);
  assert.equal(upd.scale, 3); // Clamped to MAX_EDITOR_ZOOM
  assert.equal(upd.dx, 200);
  assert.equal(upd.dy, 10);

  mgr.onPointerUp(2);
  assert.equal(mgr.isPinching(), false);
});
