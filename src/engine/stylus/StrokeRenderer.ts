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
    ctx.lineCap = 'butt';
    ctx.lineWidth = s.width * 3.4;
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) {
      ctx.lineTo(s.points[i].x, s.points[i].y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.points.length === 1) {
    ctx.globalAlpha = s.penType === 'pencil' ? baseAlpha * 0.72 : baseAlpha;
    const p = s.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, s.width * (p.p ?? 0.5)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const penType = s.penType ?? (s.tool === 'fineliner' ? 'fineliner' : 'fountain');

  if (penType === 'fineliner' || s.straightened) {
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) {
      ctx.lineTo(s.points[i].x, s.points[i].y);
    }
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
      const nibLen = Math.max(2, s.width * (0.9 + pressure * 1.15));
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
    ctx.globalAlpha = baseAlpha * 0.62;
    ctx.setLineDash([]);
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1];
      const b = s.points[i];
      const tiltMag = Math.min(1, Math.hypot(b.tiltX ?? 0, b.tiltY ?? 0) / 60);
      const pressure = b.p ?? 0.5;
      ctx.lineWidth = Math.max(1, s.width * (0.65 + pressure * 0.75 + tiltMag * 1.1));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Fountain / Brush pressure-modulated smooth stroke
  ctx.globalAlpha = baseAlpha;
  for (let i = 1; i < s.points.length; i++) {
    const a = s.points[i - 1];
    const b = s.points[i];
    const pressure = b.p ?? 0.5;
    const mult = penType === 'brush' ? 0.35 + pressure * 1.9 : 0.55 + pressure * 1.05;
    ctx.lineWidth = Math.max(0.8, s.width * mult);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  ctx.restore();
}

export class StrokeRenderer {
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
    ctx.clearRect(0, 0, width, height);

    for (const s of strokes) {
      renderSingleStroke(ctx, s);
    }

    // Lasso selection outline
    if (opts?.lassoPath && opts.lassoPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#8EA8FF';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(opts.lassoPath[0].x, opts.lassoPath[0].y);
      for (let i = 1; i < opts.lassoPath.length; i++) {
        ctx.lineTo(opts.lassoPath[i].x, opts.lassoPath[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Selected strokes bounding box with resize handle
    if (opts?.selectedIds && opts.selectedIds.size > 0) {
      const box = getSelectionBounds(strokes, opts.selectedIds);
      if (box) {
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
    }

    // Stylus hover preview cursor
    if (opts?.showHover && opts.hoverPoint && opts.hoverPoint.isHover) {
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
}
