import type { HandwritingLanguageId, Stroke } from '../../types';
import { getHandwritingLanguageLabel } from '../../utils/linkAndPaste';

export interface RecognitionResult {
  text: string;
  language: HandwritingLanguageId;
  languageLabel: string;
  confidenceLabel: 'offline-geometric';
  clusterCount: number;
}

interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  strokes: Stroke[];
}

function strokeBounds(stroke: Stroke): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of stroke.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

function boxesOverlapOrClose(a: BBox, b: { minX: number; minY: number; maxX: number; maxY: number }, gap = 12): boolean {
  return !(
    b.maxX + gap < a.minX ||
    b.minX - gap > a.maxX ||
    b.maxY + gap < a.minY ||
    b.minY - gap > a.maxY
  );
}

function classifyCluster(cluster: BBox): string {
  const width = Math.max(1, cluster.maxX - cluster.minX);
  const height = Math.max(1, cluster.maxY - cluster.minY);
  const aspect = width / height;
  const strokeCount = cluster.strokes.length;

  const first = cluster.strokes[0];
  const pts = first?.points ?? [];
  const start = pts[0];
  const end = pts[pts.length - 1];

  if (strokeCount === 1 && pts.length >= 2 && start && end) {
    const netDist = Math.hypot(end.x - start.x, end.y - start.y);
    const diag = Math.hypot(width, height);
    let pathLen = 0;
    for (let i = 1; i < pts.length; i++) {
      pathLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }

    // Flat horizontal dash / minus
    if (aspect > 2.6 && height < 18) {
      return '-';
    }
    // Tall thin vertical bar / digit 1
    if (aspect < 0.35 && height > 14 && pathLen / Math.max(1, netDist) < 1.3) {
      return '1';
    }
    // Closed single loop -> 0 / O
    if (netDist < Math.max(14, diag * 0.3) && pathLen > diag * 1.9 && aspect >= 0.45 && aspect <= 1.55) {
      return 'O';
    }
    // Slash / 7-like open stroke going down-left
    if (pts.length >= 4 && end.y > start.y + height * 0.6 && aspect < 0.85 && pathLen / Math.max(1, netDist) < 1.25) {
      return '/';
    }
    // Dot
    if (width < 8 && height < 8) {
      return '.';
    }
  }

  // Two strokes intersecting roughly orthogonally -> + or x or t, or parallel horizontal -> =
  if (strokeCount === 2) {
    const b1 = strokeBounds(cluster.strokes[0]);
    const b2 = strokeBounds(cluster.strokes[1]);
    const h1 = Math.max(1, b1.maxY - b1.minY);
    const w1 = Math.max(1, b1.maxX - b1.minX);
    const h2 = Math.max(1, b2.maxY - b2.minY);
    const w2 = Math.max(1, b2.maxX - b2.minX);
    const isHoriz1 = w1 > h1 * 2.2;
    const isHoriz2 = w2 > h2 * 2.2;
    const isVert1 = h1 > w1 * 2.2;
    const isVert2 = h2 > w2 * 2.2;

    if (isHoriz1 && isHoriz2) return '=';
    if ((isHoriz1 && isVert2) || (isVert1 && isHoriz2)) return '+';
  }

  // Multi-stroke wider glyph or word block
  return strokeCount > 1 ? `[Handwritten note (${strokeCount} strokes)]` : '[Handwritten glyph]';
}

export function recognizeHandwritingStrokes(
  strokes: Stroke[],
  language: HandwritingLanguageId = 'en-US',
): RecognitionResult {
  const valid = strokes.filter((s) => s.points && s.points.length > 0 && s.tool !== 'tape');
  const languageLabel = getHandwritingLanguageLabel(language);
  if (valid.length === 0) {
    return {
      text: '',
      language,
      languageLabel,
      confidenceLabel: 'offline-geometric',
      clusterCount: 0,
    };
  }

  const ordered = valid
    .map((s) => ({ stroke: s, box: strokeBounds(s) }))
    .sort((a, b) => a.box.minX - b.box.minX);

  const clusters: BBox[] = [];
  for (const item of ordered) {
    const target = clusters.find((c) => boxesOverlapOrClose(c, item.box, 10));
    if (target) {
      target.minX = Math.min(target.minX, item.box.minX);
      target.minY = Math.min(target.minY, item.box.minY);
      target.maxX = Math.max(target.maxX, item.box.maxX);
      target.maxY = Math.max(target.maxY, item.box.maxY);
      target.strokes.push(item.stroke);
    } else {
      clusters.push({ ...item.box, strokes: [item.stroke] });
    }
  }

  clusters.sort((a, b) => {
    const rowDiff = Math.abs(a.minY - b.minY);
    if (rowDiff > 32) return a.minY - b.minY;
    return a.minX - b.minX;
  });

  const tokens = clusters.map(classifyCluster);
  const text = tokens.join(' ').replace(/\s+/g, ' ').trim();

  return {
    text,
    language,
    languageLabel,
    confidenceLabel: 'offline-geometric',
    clusterCount: clusters.length,
  };
}
