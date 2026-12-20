export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export function normalizeHex(input: string, fallback = '#FFFFFF'): string {
  const cleaned = input.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(cleaned)) return `#${cleaned}`;
  if (/^[0-9A-F]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
  }
  return fallback;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex, '#FFFFFF');
  const num = Number.parseInt(norm.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toH = (n: number) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h: (h + 360) % 360, s, v };
}

export function hsvToRgb(h: number, s: number, v: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

export function hexToHsv(hex: string): HsvColor {
  const rgb = hexToRgb(hex);
  return rgbToHsv(rgb.r, rgb.g, rgb.b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const rgb = hsvToRgb(h, s, v);
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

export interface TriangleVertices {
  pHue: { x: number; y: number };
  pWhite: { x: number; y: number };
  pBlack: { x: number; y: number };
}

/**
 * Returns vertices of an equilateral HSV triangle inscribed inside a circle of radius `r`
 * rotated so the pure-hue corner sits at angle `hueDeg` (degrees).
 */
export function getHsvTriangleVertices(
  cx: number,
  cy: number,
  r: number,
  hueDeg: number,
): TriangleVertices {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const aHue = toRad(hueDeg);
  const aWhite = toRad(hueDeg + 120);
  const aBlack = toRad(hueDeg + 240);
  return {
    pHue: { x: cx + Math.cos(aHue) * r, y: cy + Math.sin(aHue) * r },
    pWhite: { x: cx + Math.cos(aWhite) * r, y: cy + Math.sin(aWhite) * r },
    pBlack: { x: cx + Math.cos(aBlack) * r, y: cy + Math.sin(aBlack) * r },
  };
}

/**
 * Converts HSV saturation & value into Cartesian coordinates inside the inscribed triangle.
 */
export function hsvToTrianglePoint(
  verts: TriangleVertices,
  s: number,
  v: number,
): { x: number; y: number } {
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const wHue = sat * val;
  const wWhite = (1 - sat) * val;
  const wBlack = 1 - val;
  return {
    x: verts.pHue.x * wHue + verts.pWhite.x * wWhite + verts.pBlack.x * wBlack,
    y: verts.pHue.y * wHue + verts.pWhite.y * wWhite + verts.pBlack.y * wBlack,
  };
}

/**
 * Computes clamped barycentric coordinates inside the HSV triangle and converts back to (s, v).
 */
export function trianglePointToSv(
  verts: TriangleVertices,
  px: number,
  py: number,
): { s: number; v: number } {
  const { pHue: A, pWhite: B, pBlack: C } = verts;
  const denom = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
  if (Math.abs(denom) < 1e-6) return { s: 0, v: 1 };
  let wHue = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / denom;
  let wWhite = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / denom;
  let wBlack = 1 - wHue - wWhite;

  // Project onto simplex when pointer drags slightly outside triangle edges
  wHue = Math.max(0, wHue);
  wWhite = Math.max(0, wWhite);
  wBlack = Math.max(0, wBlack);
  const sum = wHue + wWhite + wBlack || 1;
  wHue /= sum;
  wWhite /= sum;

  const v = Math.max(0, Math.min(1, wHue + wWhite));
  const s = v <= 1e-5 ? 0 : Math.max(0, Math.min(1, wHue / v));
  return { s, v };
}
