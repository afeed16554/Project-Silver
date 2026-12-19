import { clampEditorZoom } from '../../utils/pageGeometry';

export interface GestureState {
  scale: number;
  translateX: number;
  translateY: number;
}

interface TouchPoint {
  x: number;
  y: number;
}

/**
 * Manages deliberate two-finger pan/zoom gestures without interfering with active stylus input.
 */
export class TouchGestureManager {
  private touches = new Map<number, TouchPoint>();
  private lastDist = 0;
  private lastCenter: TouchPoint | null = null;

  onPointerDown(pointerId: number, x: number, y: number): void {
    this.touches.set(pointerId, { x, y });
    if (this.touches.size === 2) {
      const [a, b] = Array.from(this.touches.values());
      this.lastDist = Math.hypot(b.x - a.x, b.y - a.y);
      this.lastCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }

  onPointerMove(
    pointerId: number,
    x: number,
    y: number,
    current: GestureState,
  ): GestureState | null {
    if (!this.touches.has(pointerId)) return null;
    this.touches.set(pointerId, { x, y });
    if (this.touches.size !== 2 || !this.lastCenter || this.lastDist === 0) return null;

    const [a, b] = Array.from(this.touches.values());
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    const ratio = dist / this.lastDist;
    const nextScale = clampEditorZoom(current.scale * ratio);
    const dx = center.x - this.lastCenter.x;
    const dy = center.y - this.lastCenter.y;

    this.lastDist = dist;
    this.lastCenter = center;

    return {
      scale: nextScale,
      translateX: current.translateX + dx,
      translateY: current.translateY + dy,
    };
  }

  onPointerUp(pointerId: number): void {
    this.touches.delete(pointerId);
    if (this.touches.size < 2) {
      this.lastDist = 0;
      this.lastCenter = null;
    }
  }

  getTouchCount(): number {
    return this.touches.size;
  }

  reset(): void {
    this.touches.clear();
    this.lastDist = 0;
    this.lastCenter = null;
  }
}
