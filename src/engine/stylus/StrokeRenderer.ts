import { isStrokeSyncedAtPlayback } from '../audio/voiceRecorder';
import type {
  LaserConfig,
  LineStyle,
  NormalizedInputPoint,
  ShapeKind,
  Stroke,
  StrokePoint,
  TapePattern,
} from '../../types';

export interface StrokeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface LaserTrailPoint {
  x: number;
  y: number;
  t: number;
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

export function getStrokeEffectiveHalfWidth(s: Stroke): number {
  if (s.tool === 'highlighter') return s.width * 1.7;
  if (s.tool === 'tape') return Math.max(10, s.width * 0.5);
  return s.width * 0.6;
}

export function pointHitsStroke(x: number, y: number, stroke: Stroke, radius = 12): boolean {
  const tol = radius + getStrokeEffectiveHalfWidth(stroke);
  for (let i = 1; i < stroke.points.length; i++) {
    if (distToSegment(x, y, stroke.points[i - 1], stroke.points[i]) <= tol) {
      return true;
    }
  }
  return (
    stroke.points.length === 1 &&
    Math.hypot(x - stroke.points[0].x, y - stroke.points[0].y) <= tol
  );
}

/**
 * Segment-subdividing area eraser: subdivides long segments cleanly so fast strokes
 * split smoothly around the eraser circle without leaving jagged orphan fragments.
 */
export function eraseAreaFromStrokes(
  strokes: Stroke[],
  x: number,
  y: number,
  radius: number,
  filter?: { highlighterOnly?: boolean; tapeOnly?: boolean },
): { strokes: Stroke[]; changed: boolean } {
  let changed = false;
  const result: Stroke[] = [];
  const stepDist = Math.max(4, Math.min(8, radius * 0.35));

  for (const s of strokes) {
    const matchesFilter =
      (!filter?.highlighterOnly || s.tool === 'highlighter') &&
      (!filter?.tapeOnly || s.tool === 'tape');

    if (!matchesFilter || s.points.length === 0) {
      result.push(s);
      continue;
    }

    // Fast bounding-box rejection
    const b = getStrokeBounds(s);
    const pad = radius + getStrokeEffectiveHalfWidth(s);
    if (x < b.minX - pad || x > b.maxX + pad || y < b.minY - pad || y > b.maxY + pad) {
      result.push(s);
      continue;
    }

    // Shapes & straightened lines are erased as whole objects if touched by the circle
    if (s.tool === 'shape' || s.straightened || s.tool === 'tape') {
      if (pointHitsStroke(x, y, s, radius)) {
        changed = true;
      } else {
        result.push(s);
      }
      continue;
    }

    // Single dot stroke
    if (s.points.length === 1) {
      if (Math.hypot(s.points[0].x - x, s.points[0].y - y) <= radius + getStrokeEffectiveHalfWidth(s)) {
        changed = true;
      } else {
        result.push(s);
      }
      continue;
    }

    // Densify segments near the eraser circle for accurate splitting
    const dense: StrokePoint[] = [s.points[0]];
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1];
      const pt = s.points[i];
      const d = Math.hypot(pt.x - a.x, pt.y - a.y);
      if (d > stepDist && distToSegment(x, y, a, pt) <= radius + stepDist) {
        const segs = Math.ceil(d / stepDist);
        for (let k = 1; k < segs; k++) {
          const t = k / segs;
          dense.push({
            x: a.x + (pt.x - a.x) * t,
            y: a.y + (pt.y - a.y) * t,
            p: (a.p ?? 0.5) + ((pt.p ?? 0.5) - (a.p ?? 0.5)) * t,
            tiltX: a.tiltX,
            tiltY: a.tiltY,
            t: a.t,
          });
        }
      }
      dense.push(pt);
    }

    let currentPts: StrokePoint[] = [];
    let strokeModified = false;
    const hitR = radius + Math.min(4, s.width * 0.25);

    for (const p of dense) {
      if (Math.hypot(p.x - x, p.y - y) <= hitR) {
        strokeModified = true;
        changed = true;
        if (currentPts.length >= 2) {
          result.push({
            ...s,
            id: `${s.id}-${Math.random().toString(36).slice(2, 6)}`,
            points: currentPts,
          });
        }
        currentPts = [];
      } else {
        currentPts.push(p);
      }
    }

    if (!strokeModified) {
      result.push(s);
    } else if (currentPts.length >= 2) {
      result.push({
        ...s,
        id: `${s.id}-${Math.random().toString(36).slice(2, 6)}`,
        points: currentPts,
      });
    }
  }

  return { strokes: result, changed };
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

function getDashPattern(style: LineStyle | undefined, width: number): number[] {
  const w = Math.max(1.5, width);
  if (style === 'dashed') return [w * 3.4, w * 2.2];
  if (style === 'dotted') return [0.1, w * 2.2];
  if (style === 'dash-dot') return [w * 3.4, w * 1.9, 0.1, w * 1.9];
  return [];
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
 * Render a pressure-modulated variable-width stroke as a smooth, spike-free,
 * high-speed outline along a quadratic midpoint spline.
 * Filters micro-jitter reversals, caps subdivision for 120Hz Android WebView speed,
 * and stamps rounded joints at sharp hairpin bends so tangent spikes never occur.
 */
function renderVariableWidthSpline(
  ctx: CanvasRenderingContext2D,
  pts: StrokePoint[],
  radiusAtPoint: (p: StrokePoint) => number,
): void {
  if (pts.length < 2) return;

  // Step 1: Reject near-zero jitter samples that destabilize tangents on Android S Pen
  const clean: StrokePoint[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = clean[clean.length - 1];
    const curr = pts[i];
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (d < 0.85 && i < pts.length - 1) continue;
    // Reject single-frame spike reversals when a tiny jump flips sharply backwards
    if (clean.length >= 2 && d < 3.2 && i < pts.length - 1) {
      const pp = clean[clean.length - 2];
      const ax = prev.x - pp.x;
      const ay = prev.y - pp.y;
      const bx = curr.x - prev.x;
      const by = curr.y - prev.y;
      const al = Math.hypot(ax, ay);
      if (al > 1.2) {
        const cos = (ax * bx + ay * by) / (al * (d || 1));
        if (cos < -0.92 && Math.hypot(curr.x - pp.x, curr.y - pp.y) < 2.2) {
          continue;
        }
      }
    }
    clean.push(curr);
  }

  if (clean.length < 2) {
    const p0 = clean[0];
    ctx.beginPath();
    ctx.arc(p0.x, p0.y, Math.max(0.5, radiusAtPoint(p0)), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Step 2: Fast midpoint quadratic sampling with capped steps for low-latency writing
  const spine: { x: number; y: number; r: number }[] = [];
  const pushSample = (x: number, y: number, r: number) => {
    const prev = spine[spine.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 0.9) {
      prev.r = prev.r * 0.55 + r * 0.45;
      return;
    }
    spine.push({ x, y, r });
  };

  pushSample(clean[0].x, clean[0].y, radiusAtPoint(clean[0]));

  if (clean.length === 2) {
    const r0 = radiusAtPoint(clean[0]);
    const r1 = radiusAtPoint(clean[1]);
    const dist = Math.hypot(clean[1].x - clean[0].x, clean[1].y - clean[0].y);
    const steps = Math.max(1, Math.min(4, Math.ceil(dist / 6)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      pushSample(
        clean[0].x + (clean[1].x - clean[0].x) * t,
        clean[0].y + (clean[1].y - clean[0].y) * t,
        r0 + (r1 - r0) * t,
      );
    }
  } else {
    let prevX = clean[0].x;
    let prevY = clean[0].y;
    let prevR = radiusAtPoint(clean[0]);

    for (let i = 1; i < clean.length - 1; i++) {
      const c = clean[i];
      const next = clean[i + 1];
      const endX = (c.x + next.x) * 0.5;
      const endY = (c.y + next.y) * 0.5;
      const cR = radiusAtPoint(c);
      const endR = (cR + radiusAtPoint(next)) * 0.5;
      const approxLen =
        Math.hypot(c.x - prevX, c.y - prevY) + Math.hypot(endX - c.x, endY - c.y);
      const steps = approxLen > 14 ? Math.min(4, Math.ceil(approxLen / 7)) : approxLen > 5 ? 2 : 1;

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const inv = 1 - t;
        pushSample(
          inv * inv * prevX + 2 * inv * t * c.x + t * t * endX,
          inv * inv * prevY + 2 * inv * t * c.y + t * t * endY,
          inv * inv * prevR + 2 * inv * t * cR + t * t * endR,
        );
      }

      prevX = endX;
      prevY = endY;
      prevR = endR;
    }

    const last = clean[clean.length - 1];
    pushSample(last.x, last.y, radiusAtPoint(last));
  }

  const n = spine.length;
  if (n < 2) {
    const s0 = spine[0];
    if (s0) {
      ctx.beginPath();
      ctx.arc(s0.x, s0.y, Math.max(0.5, s0.r), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Step 3: Smooth radii lightly so pressure transitions never bulge abruptly
  const smoothR: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const rPrev = spine[Math.max(0, i - 1)].r;
    const rCur = spine[i].r;
    const rNext = spine[Math.min(n - 1, i + 1)].r;
    smoothR[i] = Math.max(0.45, rPrev * 0.25 + rCur * 0.5 + rNext * 0.25);
  }

  // Step 4: Emit overlapping convex capsule quads between consecutive spine segments
  // + circular joints — 100% immune to self-intersection, bow-tie flips, and tangent spikes!
  for (let i = 0; i < n - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const ra = smoothR[i];
    const rb = smoothR[i + 1];

    if (len < 0.05) {
      ctx.beginPath();
      ctx.arc(a.x, a.y, Math.max(ra, rb), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * ra, a.y + ny * ra);
    ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
    ctx.lineTo(b.x - nx * rb, b.y - ny * rb);
    ctx.lineTo(a.x - nx * ra, a.y - ny * ra);
    ctx.closePath();
    ctx.fill();

    // Smooth round cap at each joint prevents notches on tight cursive bends
    ctx.beginPath();
    ctx.arc(b.x, b.y, rb, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(spine[0].x, spine[0].y, smoothR[0], 0, Math.PI * 2);
  ctx.fill();
}

/* ===== Cached Canvas 2D Tape Patterns ===== */
const patternCache = new Map<string, CanvasPattern | null>();

function getTapeCanvasPattern(
  ctx: CanvasRenderingContext2D,
  pattern: TapePattern,
  baseColor: string,
): CanvasPattern | string {
  if (pattern === 'solid') return baseColor;
  const key = `${pattern}:${baseColor}`;
  if (patternCache.has(key)) {
    return patternCache.get(key) ?? baseColor;
  }

  const tile = document.createElement('canvas');
  tile.width = 24;
  tile.height = 24;
  const tctx = tile.getContext('2d');
  if (!tctx) return baseColor;

  if (pattern === 'stripes-blue') {
    tctx.fillStyle = '#4B72D6';
    tctx.fillRect(0, 0, 24, 24);
    tctx.fillStyle = 'rgba(255,255,255,0.65)';
    tctx.fillRect(0, 0, 4, 24);
    tctx.fillRect(12, 0, 4, 24);
  } else if (pattern === 'stripes-pink') {
    tctx.fillStyle = '#E8A4BA';
    tctx.fillRect(0, 0, 24, 24);
    tctx.fillStyle = 'rgba(255,255,255,0.58)';
    tctx.fillRect(0, 0, 4, 24);
    tctx.fillRect(12, 0, 4, 24);
  } else if (pattern === 'dots') {
    tctx.fillStyle = '#B8726B';
    tctx.fillRect(0, 0, 24, 24);
    tctx.fillStyle = 'rgba(255,255,255,0.72)';
    tctx.beginPath();
    tctx.arc(6, 6, 2.6, 0, Math.PI * 2);
    tctx.arc(18, 18, 2.6, 0, Math.PI * 2);
    tctx.fill();
  } else if (pattern === 'diagonal') {
    tctx.fillStyle = '#6FB59F';
    tctx.fillRect(0, 0, 24, 24);
    tctx.strokeStyle = 'rgba(255,255,255,0.6)';
    tctx.lineWidth = 4;
    tctx.beginPath();
    tctx.moveTo(-6, 24);
    tctx.lineTo(24, -6);
    tctx.moveTo(6, 30);
    tctx.lineTo(30, 6);
    tctx.stroke();
  } else if (pattern === 'grid') {
    tctx.fillStyle = '#D9C5EC';
    tctx.fillRect(0, 0, 24, 24);
    tctx.strokeStyle = 'rgba(255,255,255,0.65)';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(12, 0);
    tctx.lineTo(12, 24);
    tctx.moveTo(0, 12);
    tctx.lineTo(24, 12);
    tctx.stroke();
  } else if (pattern === 'waves') {
    tctx.fillStyle = '#4E57A6';
    tctx.fillRect(0, 0, 24, 24);
    tctx.strokeStyle = '#9BE29A';
    tctx.lineWidth = 3;
    tctx.beginPath();
    tctx.moveTo(0, 12);
    tctx.quadraticCurveTo(6, 4, 12, 12);
    tctx.quadraticCurveTo(18, 20, 24, 12);
    tctx.stroke();
  }

  const pat = ctx.createPattern(tile, 'repeat');
  patternCache.set(key, pat);
  return pat ?? baseColor;
}

export function renderSingleStroke(ctx: CanvasRenderingContext2D, s: Stroke): void {
  if (!s.points || s.points.length === 0) return;
  ctx.save();

  const baseAlpha = typeof s.opacity === 'number' ? s.opacity : 1;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Tape (study masking strip — solid or patterned, peelable to reveal ink underneath)
  if (s.tool === 'tape') {
    const tapeW = Math.max(16, s.width);
    const traceTape = () => {
      if (s.straightened || s.points.length === 2) {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        ctx.lineTo(s.points[s.points.length - 1].x, s.points[s.points.length - 1].y);
      } else {
        traceSmoothQuadraticPath(ctx, s.points);
      }
    };

    if (s.peeled) {
      // Hollow outlined reveal state (matches Samsung Notes peek mode)
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.strokeStyle = s.tapePattern && s.tapePattern !== 'solid' ? '#E5E2E1' : s.color;
      ctx.setLineDash([6, 4]);
      const a = s.points[0];
      const b = s.points[s.points.length - 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (s.straightened && len > 2) {
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(ang);
        ctx.strokeRect(0, -tapeW / 2, len, tapeW);
        ctx.restore();
      } else {
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'round';
        traceTape();
        ctx.lineWidth = tapeW;
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.setLineDash([]);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = s.color;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = 0.98;
      ctx.lineWidth = tapeW;
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = getTapeCanvasPattern(ctx, s.tapePattern ?? 'solid', s.color);
      if (s.points.length === 1) {
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fillRect(s.points[0].x - tapeW * 0.45, s.points[0].y - tapeW * 0.45, tapeW * 0.9, tapeW * 0.9);
      } else {
        traceTape();
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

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

  // Highlighter (Normal chisel flat tip OR Rounded pill capsule)
  if (s.tool === 'highlighter') {
    const isChisel = s.highlighterShape === 'chisel';
    ctx.globalAlpha = Math.min(0.65, baseAlpha * 0.42);
    ctx.lineCap = isChisel ? 'butt' : 'round';
    ctx.lineJoin = isChisel ? 'bevel' : 'round';
    ctx.lineWidth = Math.max(10, s.width * 3.1);
    if (s.points.length === 1) {
      const p = s.points[0];
      if (isChisel) {
        const hw = ctx.lineWidth * 0.5;
        ctx.fillRect(p.x - hw * 0.7, p.y - hw, hw * 1.4, ctx.lineWidth);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, ctx.lineWidth * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.straightened) {
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      ctx.lineTo(s.points[s.points.length - 1].x, s.points[s.points.length - 1].y);
      ctx.stroke();
    } else {
      traceSmoothQuadraticPath(ctx, s.points);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (s.points.length === 1) {
    ctx.globalAlpha = s.penType === 'pencil' ? baseAlpha * 0.75 : baseAlpha;
    const p = s.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.9, s.width * (0.4 + (p.p ?? 0.5) * 0.5)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const penType = s.penType ?? (s.tool === 'fineliner' ? 'fineliner' : 'fountain');
  const dash = getDashPattern(s.lineStyle, s.width);

  if (s.straightened) {
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    ctx.lineTo(s.points[s.points.length - 1].x, s.points[s.points.length - 1].y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Dashed / dotted / dash-dot strokes always use smooth uniform quadratic path
  if (dash.length > 0 || (penType === 'fineliner' && !s.variableThickness)) {
    ctx.globalAlpha = baseAlpha;
    ctx.lineWidth = s.width;
    ctx.setLineDash(dash);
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
      const angle = Math.PI / 4 + (((b.tiltX ?? 0) * Math.PI) / 180) * 0.25;
      const nibLen = Math.max(1.8, s.width * (0.75 + pressure * 0.95));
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
    ctx.globalAlpha = baseAlpha * 0.72;
    renderVariableWidthSpline(ctx, s.points, (p) => {
      const tiltMag = Math.min(1, Math.hypot(p.tiltX ?? 0, p.tiltY ?? 0) / 60);
      const pressure = p.p ?? 0.5;
      return Math.max(0.5, s.width * 0.5 * (0.6 + pressure * 0.78 + tiltMag * 0.85));
    });
    ctx.restore();
    return;
  }

  // Fountain / Brush / Variable-thickness Pen silky-smooth spline
  ctx.globalAlpha = baseAlpha;
  renderVariableWidthSpline(ctx, s.points, (p) => {
    const pressure = p.p ?? 0.5;
    const mult =
      penType === 'brush'
        ? 0.34 + pressure * 1.65
        : s.variableThickness
          ? 0.38 + pressure * 1.3
          : 0.48 + pressure * 0.9;
    return Math.max(0.45, s.width * 0.5 * mult);
  });

  ctx.restore();
}

function renderLaserOverlay(
  ctx: CanvasRenderingContext2D,
  trail: LaserTrailPoint[],
  config: LaserConfig,
  now: number,
  maxAgeMs = 1350,
): void {
  if (trail.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (config.style === 'dot') {
    const head = trail[trail.length - 1];
    const age = now - head.t;
    const alpha = Math.max(0, 1 - age / 900);
    if (alpha <= 0.01) {
      ctx.restore();
      return;
    }
    const col =
      config.colorMode === 'rainbow'
        ? `hsl(${(now * 0.25) % 360}, 95%, 65%)`
        : config.color;
    // Soft glowing halo
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
    ctx.fill();
    // Bright outer ring
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    // Hot core dot
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(head.x, head.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Bordered fill trail (Samsung Notes style thick capsule with border color + fill color)
  if (config.style === 'bordered' && trail.length > 1) {
    const age = now - trail[trail.length - 1].t;
    const alpha = Math.max(0, 1 - age / maxAgeMs);
    if (alpha > 0.02) {
      ctx.globalAlpha = alpha;
      const trace = () => {
        traceSmoothQuadraticPath(ctx, trail);
      };
      // Outer border
      ctx.lineWidth = 10;
      ctx.strokeStyle =
        config.colorMode === 'rainbow'
          ? `hsl(${(now * 0.18) % 360}, 95%, 68%)`
          : config.borderColor;
      trace();
      ctx.stroke();
      // Inner fill
      ctx.lineWidth = 5;
      ctx.strokeStyle = config.colorMode === 'rainbow' ? '#FFFFFF' : config.fillColor;
      trace();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Silky-smooth fading laser line trail using continuous quadratic midpoint curves
  const activeTrail = trail.filter((p) => now - p.t < maxAgeMs);
  if (activeTrail.length >= 2) {
    // Draw in smooth overlapping quadratic bands (tail -> head) for seamless taper & glow
    const bands = 4;
    for (let b = 0; b < bands; b++) {
      const startIdx = Math.floor((b / bands) * (activeTrail.length - 1));
      const endIdx = Math.min(
        activeTrail.length,
        Math.ceil(((b + 1) / bands) * activeTrail.length) + 1,
      );
      const slice = activeTrail.slice(startIdx, endIdx);
      if (slice.length < 2) continue;
      const midPt = slice[Math.floor(slice.length / 2)];
      const life = Math.max(0, 1 - (now - midPt.t) / maxAgeMs);
      if (life <= 0.02) continue;

      const baseCol =
        config.colorMode === 'rainbow'
          ? `hsl(${(b * 48 + now * 0.16) % 360}, 95%, 68%)`
          : config.color;

      // Soft outer glow
      ctx.globalAlpha = life * life * 0.34;
      ctx.strokeStyle = baseCol;
      ctx.lineWidth = 4.5 + life * 7.5;
      traceSmoothQuadraticPath(ctx, slice);
      ctx.stroke();

      // Crisp inner beam
      ctx.globalAlpha = life * 0.96;
      ctx.strokeStyle = config.colorMode === 'rainbow' ? baseCol : '#FFFFFF';
      ctx.lineWidth = 1.6 + life * 2.8;
      traceSmoothQuadraticPath(ctx, slice);
      ctx.stroke();
    }
  }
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
    // Draw ink/highlighter/shapes first, then tape strips on top so tape hides answers underneath
    for (const s of strokes) {
      if (s.tool !== 'tape') renderSingleStroke(ctx, s);
    }
    for (const s of strokes) {
      if (s.tool === 'tape') renderSingleStroke(ctx, s);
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
      laserTrail?: LaserTrailPoint[];
      laserConfig?: LaserConfig;
      laserNow?: number;
      hoverPoint?: NormalizedInputPoint | null;
      hoverColor?: string;
      hoverWidth?: number;
      showHover?: boolean;
      eraserCursor?: { x: number; y: number; radius: number } | null;
      audioSync?: { recordingId: string; playbackMs: number; strokes: Stroke[] } | null;
    },
  ): void {
    ctx.clearRect(0, 0, width, height);

    // Audio-playback synced stroke highlights
    if (opts.audioSync) {
      const { recordingId, playbackMs, strokes } = opts.audioSync;
      for (const s of strokes) {
        if (isStrokeSyncedAtPlayback(s, recordingId, playbackMs, 1600) && s.points.length > 0) {
          ctx.save();
          ctx.strokeStyle = '#8EA8FF';
          ctx.lineWidth = Math.max(8, s.width * 2.4);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.globalAlpha = 0.36;
          traceSmoothQuadraticPath(ctx, s.points);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (opts.activeStroke) {
      if (
        opts.predictedPoints &&
        opts.predictedPoints.length > 0 &&
        opts.activeStroke.tool !== 'shape' &&
        opts.activeStroke.tool !== 'tape'
      ) {
        const preview: Stroke = {
          ...opts.activeStroke,
          points: opts.activeStroke.points.concat(opts.predictedPoints),
        };
        renderSingleStroke(ctx, preview);
      } else {
        renderSingleStroke(ctx, opts.activeStroke);
      }
    }

    // Animated laser pointer overlay (never committed to ink or PDF)
    if (opts.laserTrail && opts.laserTrail.length > 0 && opts.laserConfig) {
      renderLaserOverlay(ctx, opts.laserTrail, opts.laserConfig, opts.laserNow ?? performance.now());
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

    // Always-visible Eraser Pointer Circle (during BOTH hover AND active erase drag!)
    if (opts.eraserCursor) {
      const { x, y, radius } = opts.eraserCursor;
      ctx.save();
      ctx.fillStyle = 'rgba(229, 226, 225, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      // Outer crisp dark ring (visible on light paper)
      ctx.strokeStyle = 'rgba(20, 20, 20, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Inner bright white ring (visible on dark paper)
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    } else if (opts.showHover && opts.hoverPoint && opts.hoverPoint.isHover) {
      // Stylus hover preview cursor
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
