/**
 * WCAG 2.1 luminance & contrast ratio utilities for theme validation and
 * automatic readable text color fixes.
 */

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function parseHexColor(hex: string): RgbColor | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

function channelToLinear(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexColor(hex);
  if (!rgb) return 0;
  return (
    0.2126 * channelToLinear(rgb.r) +
    0.7152 * channelToLinear(rgb.g) +
    0.0722 * channelToLinear(rgb.b)
  );
}

export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = getRelativeLuminance(foregroundHex);
  const l2 = getRelativeLuminance(backgroundHex);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
}

export function getContrastGrade(ratio: number): 'AAA' | 'AA' | 'AA-Large' | 'Low' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA-Large';
  return 'Low';
}

export function isReadableTextContrast(
  foregroundHex: string,
  backgroundHex: string,
  minRatio = 4.5,
): boolean {
  return getContrastRatio(foregroundHex, backgroundHex) >= minRatio;
}

/**
 * Picks a low-glare high-contrast text color (soft ink or soft off-white)
 * tailored to the supplied background hex.
 */
export function pickReadableTextColor(backgroundHex: string): string {
  const darkInk = '#1E2126';
  const lightInk = '#ECEFF4';
  const darkRatio = getContrastRatio(darkInk, backgroundHex);
  const lightRatio = getContrastRatio(lightInk, backgroundHex);
  return darkRatio >= lightRatio ? darkInk : lightInk;
}

export function pickReadableMutedColor(backgroundHex: string): string {
  const lum = getRelativeLuminance(backgroundHex);
  return lum > 0.35 ? '#555C66' : '#A0A7B4';
}

export function pickReadableHeadingColor(backgroundHex: string): string {
  const lum = getRelativeLuminance(backgroundHex);
  return lum > 0.35 ? '#121519' : '#F4F6FA';
}

export function interpolateHexColor(startHex: string, endHex: string, t: number): string {
  const a = parseHexColor(startHex);
  const b = parseHexColor(endHex);
  if (!a || !b) return startHex;
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a.r + (b.r - a.r) * clamped);
  const g = Math.round(a.g + (b.g - a.g) * clamped);
  const bl = Math.round(a.b + (b.b - a.b) * clamped);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}
