import { clampEditorZoom } from '../../utils/pageGeometry';

export interface GestureState {
  scale: number;
  translateX: number;
  translateY: number;
}

export interface PinchGestureUpdate extends GestureState {
  dx: number;
  dy: number;
  centerX: number;
  centerY: number;
}

interface TouchPoint {
  x: number;
  y: number;
}

const MIN_PINCH_DIST = 12;

/**
 * Manages deliberate two-finger pan/zoom gestures without interfering with active stylus input.
 * Uses cumulative baseline tracking (startScale * dist / startDist) so slow incremental pinches
 * never stall on 2-decimal zoom quantization.
 */
export class TouchGestureManager {
  private touches = new Map<number, TouchPoint>();
  private startDist = 0;
  private startScale = 1;
  private lastCenter: TouchPoint | null = null;
  private activeTwoFinger = false;

  beginTwoFinger(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    currentScale = 1,
  ): void {
    this.startDist = Math.max(MIN_PINCH_DIST, Math.hypot(x2 - x1, y2 - y1));
    this.startScale = clampEditorZoom(currentScale);
    this.lastCenter = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    this.activeTwoFinger = true;
  }

  updateTwoFinger(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    current: GestureState,
  ): PinchGestureUpdate | null {
    if (!this.activeTwoFinger || !this.lastCenter || this.startDist <= 0) {
      return null;
    }
    const dist = Math.max(MIN_PINCH_DIST, Math.hypot(x2 - x1, y2 - y1));
    const center = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    const ratio = dist / this.startDist;
    const nextScale = clampEditorZoom(this.startScale * ratio);
    const dx = center.x - this.lastCenter.x;
    const dy = center.y - this.lastCenter.y;
    this.lastCenter = center;

    return {
      scale: nextScale,
      translateX: current.translateX + dx,
      translateY: current.translateY + dy,
      dx,
      dy,
      centerX: center.x,
      centerY: center.y,
    };
  }

  endTwoFinger(): void {
    this.startDist = 0;
    this.lastCenter = null;
    this.activeTwoFinger = false;
  }

  onPointerDown(pointerId: number, x: number, y: number, currentScale = 1): void {
    this.touches.set(pointerId, { x, y });
    if (this.touches.size === 2) {
      const [a, b] = Array.from(this.touches.values());
      this.beginTwoFinger(a.x, a.y, b.x, b.y, currentScale);
    }
  }

  onPointerMove(
    pointerId: number,
    x: number,
    y: number,
    current: GestureState,
  ): PinchGestureUpdate | null {
    if (!this.touches.has(pointerId)) return null;
    this.touches.set(pointerId, { x, y });
    if (this.touches.size !== 2) return null;
    const [a, b] = Array.from(this.touches.values());
    return this.updateTwoFinger(a.x, a.y, b.x, b.y, current);
  }

  onPointerUp(pointerId: number): void {
    this.touches.delete(pointerId);
    if (this.touches.size < 2) {
      this.endTwoFinger();
    }
  }

  getTouchCount(): number {
    return this.touches.size;
  }

  isPinching(): boolean {
    return this.activeTwoFinger;
  }

  reset(): void {
    this.touches.clear();
    this.endTwoFinger();
  }
}
