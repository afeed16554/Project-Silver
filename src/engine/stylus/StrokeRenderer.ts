import type { NormalizedInputPoint, ShapeKind, Stroke, StrokePoint } from '../../types';

export interface StrokeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function getStrokeBounds(stroke: Stroke): StrokeBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = Math.max(8, stroke.width * 1.5);
  return {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
  };
}

export function getSelectionBounds(strokes: Stroke[], selectedIds: Set<string>): StrokeBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (const s of strokes) {
    if (!selectedIds.has(s.id)) continue;
    found = true;
    const b = getStrokeBounds(s);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return found ? { minX, minY, maxX, maxY } : null;
}

export function distToSegment(px: number, py: number, a: StrokePoint, b: StrokePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - a.x, py - a.y);
  let t = ((px - a.x) * dx + (py - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function pointHitsStroke(x: number, y: number, stroke: Stroke, radius = 12): boolean {
  const tol = radius + stroke.width * 0.6;
  for (let i = 1; i < stroke.points.length; i++) {
    if (distToSegment(x, y, stroke.points[i - 1], stroke.points[i]) <= tol) {
      return true;
    }
  }
  return stroke.points.length === 1 && Math.hypot(x - stroke.points[0].x, y - stroke.points[0].y) <= tol;
}

export function pointInPolygon(x: number, y: number, poly: StrokePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Trace a smooth quadratic midpoint spline through all stroke points.
 */
function traceSmoothQuadraticPath(ctx: CanvasRenderingContext2D, pts: StrokePoint[]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Render a pressure-modulated variable-width stroke as a continuous filled
 * smooth polygon contour along a quadratic midpoint spline — eliminates
 * polygonal line corners and width-step seams on high-DPI Android tablets.
 */
function renderVariableWidthSpline(
  ctx: CanvasRenderingContext2D,
  pts: StrokePoint[],
  radiusAtPoint: (p: StrokePoint) => number,
): void {
  if (pts.length < 2) return;

  // Build dense smoothed spine samples along quadratic midpoints
  const spine: { x: number; y: number; r: number }[] = [];
  const pushSample = (x: number, y: number, r: number) => {
    const prev = spine[spine.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 0.35) {
      prev.r = (prev.r + r) * 0.5;
      return;
    }
    spine.push({ x, y, r });
  };

  pushSample(pts[0].x, pts[0].y, radiusAtPoint(pts[0]));

  if (pts.length === 2) {
    const r0 = radiusAtPoint(pts[0]);
    const r1 = radiusAtPoint(pts[1]);
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const steps = Math.max(1, Math.min(8, Math.ceil(dist / 4)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      pushSample(
        pts[0].x + (pts[1].x - pts[0].x) * t,
        pts[0].y + (pts[1].y - pts[0].y) * t,
        r0 + (r1 - r0) * t,
      );
    }
  } else {
    let prevX = pts[0].x;
    let prevY = pts[0].y;
    let prevR = radiusAtPoint(pts[0]);

    for (let i = 1; i < pts.length - 1; i++) {
      const c = pts[i];
      const next = pts[i + 1];
      const endX = (c.x + next.x) * 0.5;
      const endY = (c.y + next.y) * 0.5;
      const cR = radiusAtPoint(c);
      const endR = (cR + radiusAtPoint(next)) * 0.5;
      const approxLen = Math.hypot(c.x - prevX, c.y - prevY) + Math.hypot(endX - c.x, endY - c.y);
      const steps = Math.max(2, Math.min(10, Math.ceil(approxLen / 4)));

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const inv = 1 - t;
        const x = inv * inv * prevX + 2 * inv * t * c.x + t * t * endX;
        const y = inv * inv * prevY + 2 * inv * t * c.y + t * t * endY;
        const r = inv * inv * prevR + 2 * inv * t * cR + t * t * endR;
        pushSample(x, y, r);
      }

      prevX = endX;
      prevY = endY;
      prevR = endR;
    }

    const last = pts[pts.length - 1];
    pushSample(last.x, last.y, radiusAtPoint(last));
  }

  if (spine.length < 2) {
    const s0 = spine[0];
    if (s0) {
      ctx.beginPath();
      ctx.arc(s0.x, s0.y, Math.max(0.5, s0.r), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Smooth radii one light pass along the spine for silky tapering
  const n = spine.length;
  const leftX: number[] = new Array(n);
  const leftY: number[] = new Array(n);
  const rightX: number[] = new Array(n);
  const rightY: number[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const nx = -ty;
    const ny = tx;
    const r = Math.max(0.45, spine[i].r);
    leftX[i] = spine[i].x + nx * r;
    leftY[i] = spine[i].y + ny * r;
    rightX[i] = spine[i].x - nx * r;
    rightY[i] = spine[i].y - ny * r;
  }

  // Single continuous filled outline + rounded start/end caps
  ctx.beginPath();
  ctx.moveTo(leftX[0], leftY[0]);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(leftX[i], leftY[i]);
  }
  const end = spine[n - 1];
  const endAngle = Math.atan2(rightY[n - 1] - end.y, rightX[n - 1] - end.x);
  ctx.arc(end.x, end.y, Math.max(0.45, end.r), endAngle + Math.PI, endAngle, false);
  for (let i = n - 2; i >= 0; i--) {
    ctx.lineTo(rightX[i], rightY[i]);
  }
  const start = spine[0];
  const startAngle = Math.atan2(leftY[0] - start.y, leftX[0] - start.x);
  ctx.arc(start.x, start.y, Math.max(0.45, start.r), startAngle + Math.PI, startAngle, false);
  ctx.closePath();
  ctx.fill();
}

export function renderSingleStroke(ctx: CanvasRenderingContext2D, s: Stroke): void {
  if (!s.points || s.points.length === 0) return;
  ctx.save();

  const baseAlpha = typeof s.opacity === 'number' ? s.opacity : 1;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.tool === 'shape' && s.points.length >= 2) {
    const a = s.points[0];
    const b = s.points[s.points.length - 1];
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    const kind: ShapeKind = s.shapeKind ?? 'line';
    if (kind === 'line') {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (kind === 'rect') {
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    } else if (kind === 'ellipse') {
      const rx = Math.abs(b.x - a.x) / 2;
      const ry = Math.abs(b.y - a.y) / 2;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'arrow') {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const head = Math.max(10, s.width * 3.2);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 6), b.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 6), b.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (s.tool === 'highlighter') {
    ctx.globalAlpha = baseAlpha * 0.32;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = s.width * 3.4;
    traceSmoothQuadraticPath(ctx, s.points);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.points.length === 1) {
    ctx.globalAlpha = s.penType === 'pencil' ? baseAlpha * 0.72 : baseAlpha;
    const p = s.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.9, s.width * (0.4 + (p.p ?? 0.5) * 0.5)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const penType = s.penType ?? (s.tool === 'fineliner' ? 'fineliner' : 'fountain');

  if (s.straightened) {
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    ctx.lineTo(s.points[s.points.length - 1].x, s.points[s.points.length - 1].y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (penType === 'fineliner') {
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    traceSmoothQuadraticPath(ctx, s.points);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (penType === 'calligraphy') {
    ctx.globalAlpha = baseAlpha * 0.96;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1];
      const b = s.points[i];
      const pressure = b.p ?? 0.6;
      const angle = Math.PI / 4 + ((b.tiltX ?? 0) * Math.PI) / 180 * 0.3;
      const nibLen = Math.max(2, s.width * (0.85 + pressure * 1.1));
      const dx = Math.cos(angle) * nibLen;
      const dy = Math.sin(angle) * nibLen;
      ctx.beginPath();
      ctx.moveTo(a.x - dx, a.y - dy);
      ctx.lineTo(a.x + dx, a.y + dy);
      ctx.lineTo(b.x + dx, b.y + dy);
      ctx.lineTo(b.x - dx, b.y - dy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (penType === 'pencil') {
    ctx.globalAlpha = baseAlpha * 0.68;
    renderVariableWidthSpline(ctx, s.points, (p) => {
      const tiltMag = Math.min(1, Math.hypot(p.tiltX ?? 0, p.tiltY ?? 0) / 60);
      const pressure = p.p ?? 0.5;
      return Math.max(0.5, s.width * 0.5 * (0.6 + pressure * 0.72 + tiltMag * 0.9));
    });
    ctx.restore();
    return;
  }

  // Fountain / Brush silky-smooth variable-width spline stroke
  ctx.globalAlpha = baseAlpha;
  renderVariableWidthSpline(ctx, s.points, (p) => {
    const pressure = p.p ?? 0.5;
    const mult = penType === 'brush' ? 0.32 + pressure * 1.75 : 0.45 + pressure * 0.95;
    return Math.max(0.45, s.width * 0.5 * mult);
  });

  ctx.restore();
}

export class StrokeRenderer {
  renderCommitted(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    strokes: Stroke[],
  ): void {
    ctx.clearRect(0, 0, width, height);
    for (const s of strokes) {
      renderSingleStroke(ctx, s);
    }
  }

  renderOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    opts: {
      activeStroke?: Stroke | null;
      predictedPoints?: StrokePoint[];
      selectedBounds?: StrokeBounds | null;
      lassoPath?: StrokePoint[];
      hoverPoint?: NormalizedInputPoint | null;
      hoverColor?: string;
      hoverWidth?: number;
      showHover?: boolean;
    },
  ): void {
    ctx.clearRect(0, 0, width, height);

    if (opts.activeStroke) {
      if (opts.predictedPoints && opts.predictedPoints.length > 0 && opts.activeStroke.tool !== 'shape') {
        const preview: Stroke = {
          ...opts.activeStroke,
          points: opts.activeStroke.points.concat(opts.predictedPoints),
        };
        renderSingleStroke(ctx, preview);
      } else {
        renderSingleStroke(ctx, opts.activeStroke);
      }
    }

    // Lasso selection outline
    if (opts.lassoPath && opts.lassoPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#8EA8FF';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([6, 5]);
      traceSmoothQuadraticPath(ctx, opts.lassoPath);
      ctx.stroke();
      ctx.restore();
    }

    // Selected strokes bounding box with resize handle
    if (opts.selectedBounds) {
      const box = opts.selectedBounds;
      ctx.save();
      ctx.strokeStyle = '#8EA8FF';
      ctx.fillStyle = 'rgba(142, 168, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
      ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
      ctx.setLineDash([]);
      ctx.fillStyle = '#8EA8FF';
      ctx.beginPath();
      ctx.arc(box.maxX, box.maxY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Stylus hover preview cursor
    if (opts.showHover && opts.hoverPoint && opts.hoverPoint.isHover) {
      const hp = opts.hoverPoint;
      const r = Math.max(4, (opts.hoverWidth ?? 4) * 0.9);
      ctx.save();
      ctx.strokeStyle = opts.hoverColor ?? '#8EA8FF';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderScene(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    strokes: Stroke[],
    opts?: {
      selectedIds?: Set<string>;
      lassoPath?: StrokePoint[];
      hoverPoint?: NormalizedInputPoint | null;
      hoverColor?: string;
      hoverWidth?: number;
      showHover?: boolean;
    },
  ): void {
    this.renderCommitted(ctx, width, height, strokes);
    const selectedBounds =
      opts?.selectedIds && opts.selectedIds.size > 0
        ? getSelectionBounds(strokes, opts.selectedIds)
        : null;
    if (opts?.lassoPath?.length || selectedBounds || (opts?.showHover && opts.hoverPoint?.isHover)) {
      ctx.save();
      if (opts?.lassoPath && opts.lassoPath.length > 1) {
        ctx.strokeStyle = '#8EA8FF';
        ctx.lineWidth = 1.75;
        ctx.setLineDash([6, 5]);
        traceSmoothQuadraticPath(ctx, opts.lassoPath);
        ctx.stroke();
      }
      if (selectedBounds) {
        ctx.strokeStyle = '#8EA8FF';
        ctx.fillStyle = 'rgba(142, 168, 255, 0.08)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.fillRect(
          selectedBounds.minX,
          selectedBounds.minY,
          selectedBounds.maxX - selectedBounds.minX,
          selectedBounds.maxY - selectedBounds.minY,
        );
        ctx.strokeRect(
          selectedBounds.minX,
          selectedBounds.minY,
          selectedBounds.maxX - selectedBounds.minX,
          selectedBounds.maxY - selectedBounds.minY,
        );
        ctx.setLineDash([]);
        ctx.fillStyle = '#8EA8FF';
        ctx.beginPath();
        ctx.arc(selectedBounds.maxX, selectedBounds.maxY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (opts?.showHover && opts.hoverPoint && opts.hoverPoint.isHover) {
        const hp = opts.hoverPoint;
        const r = Math.max(4, (opts.hoverWidth ?? 4) * 0.9);
        ctx.strokeStyle = opts.hoverColor ?? '#8EA8FF';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
