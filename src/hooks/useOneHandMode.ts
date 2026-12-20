import { useEffect, useState } from 'react';

export const COMPACT_VIEWPORT_MAX_PX = 639;
export const LANDSCAPE_COMPACT_MAX_HEIGHT_PX = 500;

/**
 * True when viewport width represents bar-sized mobile portrait / ultra-narrow window.
 */
export function isCompactWidth(width: number): boolean {
  return width <= COMPACT_VIEWPORT_MAX_PX;
}

/**
 * True when viewport is a phone held horizontally (landscape mobile with short height).
 */
export function isCompactLandscape(width: number, height: number): boolean {
  return width > height && height <= LANDSCAPE_COMPACT_MAX_HEIGHT_PX;
}

export function resolveThumbDockActive(isCompactViewport: boolean, oneHandMode = false): boolean {
  return isCompactViewport || oneHandMode;
}

/**
 * Responsive viewport helper for bar-sized mobile portrait vs. landscape mobile vs. tablet/desktop.
 * Manual One-Hand toggle has been removed in favor of automatic responsive layout adaptation.
 */
export function useResponsiveViewport() {
  const [size, setSize] = useState<{ w: number; h: number }>(() => {
    if (typeof window === 'undefined') return { w: 1280, h: 800 };
    return { w: window.innerWidth, h: window.innerHeight };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const isCompactViewport = isCompactWidth(size.w);
  const isLandscapeMobile = isCompactLandscape(size.w, size.h);
  const useThumbDock = isCompactViewport && !isLandscapeMobile;

  return {
    width: size.w,
    height: size.h,
    isCompactViewport,
    isLandscapeMobile,
    useThumbDock,
    oneHandMode: false,
    toggleOneHandMode: () => {},
  };
}

/** Backwards-compatible alias for existing imports. */
export function useOneHandMode() {
  return useResponsiveViewport();
}
