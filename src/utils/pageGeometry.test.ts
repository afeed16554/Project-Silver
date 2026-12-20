import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampEditorZoom,
  computeZoomAnchoredScroll,
  getPageLayoutMetrics,
  inferPageMetricsFromDimensions,
  mapClientPointToLogicalCanvas,
  MAX_EDITOR_ZOOM,
  MIN_EDITOR_ZOOM,
  PAGE_SIZE_PRESETS,
  pruneMissingSelectedIds,
  replaceColorSwatchSlot,
  resolveZoomBaseWidth,
  stepEditorZoom,
  toggleSelectedNoteId,
} from './pageGeometry';

test('PAGE_SIZE_PRESETS exposes Auto, A4, A5, Letter, Legal, and 16:9 presets', () => {
  const ids = PAGE_SIZE_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['auto', 'a4', 'a5', 'letter', 'legal', 'wide']);
});

test('getPageLayoutMetrics flips dimensions cleanly between vertical and horizontal orientations', () => {
  const a4Vertical = getPageLayoutMetrics('a4', 'vertical');
  assert.equal(a4Vertical.pdfOrientation, 'portrait');
  assert.equal(a4Vertical.pdfFormat, 'a4');
  assert.ok(a4Vertical.logicalHeight > a4Vertical.logicalWidth);
  assert.ok(a4Vertical.aspectRatioValue < 1);
  assert.ok(a4Vertical.cssAspectRatio);

  const a4Horizontal = getPageLayoutMetrics('a4', 'horizontal');
  assert.equal(a4Horizontal.pdfOrientation, 'landscape');
  assert.equal(a4Horizontal.pdfFormat, 'a4');
  assert.equal(a4Horizontal.logicalWidth, a4Vertical.logicalHeight);
  assert.equal(a4Horizontal.logicalHeight, a4Vertical.logicalWidth);
  assert.ok(a4Horizontal.aspectRatioValue > 1);
});

test('auto vertical leaves cssAspectRatio flexible while auto horizontal enforces landscape ratio', () => {
  const autoVert = getPageLayoutMetrics('auto', 'vertical');
  assert.equal(autoVert.cssAspectRatio, undefined);

  const autoHoriz = getPageLayoutMetrics('auto', 'horizontal');
  assert.ok(autoHoriz.cssAspectRatio);
  assert.ok(autoHoriz.logicalWidth > autoHoriz.logicalHeight);
});

test('toggleSelectedNoteId and pruneMissingSelectedIds manage multi-select state cleanly', () => {
  let selected: string[] = [];
  selected = toggleSelectedNoteId(selected, 'n1');
  selected = toggleSelectedNoteId(selected, 'n2');
  assert.deepEqual(selected, ['n1', 'n2']);

  selected = toggleSelectedNoteId(selected, 'n1');
  assert.deepEqual(selected, ['n2']);

  const pruned = pruneMissingSelectedIds(['n2', 'deleted-id'], [{ id: 'n2' }, { id: 'n3' }]);
  assert.deepEqual(pruned, ['n2']);
});

test('inferPageMetricsFromDimensions detects A4 vertical, Letter, and 16:9 horizontal PDFs', () => {
  assert.deepEqual(inferPageMetricsFromDimensions(595, 842), {
    pageSize: 'a4',
    pageOrientation: 'vertical',
  });
  assert.deepEqual(inferPageMetricsFromDimensions(1920, 1080), {
    pageSize: 'wide',
    pageOrientation: 'horizontal',
  });
  assert.deepEqual(inferPageMetricsFromDimensions(612, 792), {
    pageSize: 'letter',
    pageOrientation: 'vertical',
  });
});

test('clampEditorZoom and stepEditorZoom enforce zoom boundaries and clean increments', () => {
  assert.equal(clampEditorZoom(0.1), MIN_EDITOR_ZOOM);
  assert.equal(clampEditorZoom(9), MAX_EDITOR_ZOOM);
  assert.equal(clampEditorZoom(NaN), 1);

  assert.equal(stepEditorZoom(1, 'in'), 1.15);
  assert.equal(stepEditorZoom(1, 'out'), 0.85);
  assert.equal(stepEditorZoom(MAX_EDITOR_ZOOM, 'in'), MAX_EDITOR_ZOOM);
  assert.equal(stepEditorZoom(MIN_EDITOR_ZOOM, 'out'), MIN_EDITOR_ZOOM);
});

test('computeZoomAnchoredScroll keeps focal content point pinned when zooming in and out', () => {
  // Desktop 1280px viewport, centered 896px page, zoom 1.0 -> 1.5 around viewport center (640, 400)
  const zoomedIn = computeZoomAnchoredScroll({
    oldScale: 1,
    newScale: 1.5,
    scrollLeft: 0,
    scrollTop: 500,
    viewportClientWidth: 1280,
    viewportClientHeight: 800,
    unscaledContentWidth: 896,
    padLeft: 0,
    padTop: 80,
  });
  assert.equal(zoomedIn.scrollLeft, 32);
  assert.equal(zoomedIn.scrollTop, 910);

  // Zooming back out returns cleanly to exact original scrollLeft/scrollTop
  const zoomedOut = computeZoomAnchoredScroll({
    oldScale: 1.5,
    newScale: 1,
    scrollLeft: zoomedIn.scrollLeft,
    scrollTop: zoomedIn.scrollTop,
    viewportClientWidth: 1280,
    viewportClientHeight: 800,
    unscaledContentWidth: 896,
    padLeft: 0,
    padTop: 80,
  });
  assert.equal(zoomedOut.scrollLeft, 0);
  assert.equal(zoomedOut.scrollTop, 500);
});

test('resolveZoomBaseWidth clamps available width cleanly to page max-width cap', () => {
  assert.equal(resolveZoomBaseWidth(1256, 896), 896);
  assert.equal(resolveZoomBaseWidth(366, 896), 366);
});

test('mapClientPointToLogicalCanvas unscales CSS zoomed coordinates back into canvas coordinates', () => {
  // Logical canvas 800x1000 rendered at 1.5x zoom (1200x1500) offset at (100, 50)
  const pt = mapClientPointToLogicalCanvas(
    700,
    800,
    { left: 100, top: 50, width: 1200, height: 1500 },
    { width: 800, height: 1000 },
  );
  assert.equal(pt.x, 400);
  assert.equal(pt.y, 500);
});

test('replaceColorSwatchSlot replaces targeted toolbar color slot with normalized uppercase hex', () => {
  const initial = ['#FFFFFF', '#8EA8FF', '#F7E28C', '#F97316'];
  const updated = replaceColorSwatchSlot(initial, 1, ' #10b981 ');
  assert.deepEqual(updated, ['#FFFFFF', '#10B981', '#F7E28C', '#F97316']);
  assert.equal(initial[1], '#8EA8FF');
});

