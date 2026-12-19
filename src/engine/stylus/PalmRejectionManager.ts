import type { InputSourceKind, PalmRejectionMode } from '../../types';

interface TrackedPointer {
  pointerId: number;
  pointerType: InputSourceKind;
  width: number;
  height: number;
  startedAt: number;
}

export interface PalmRejectionDecision {
  allowDraw: boolean;
  reason: string;
}

/**
 * Application-level palm rejection manager supplementing native OS rejection.
 * Note: browsers cannot guarantee hardware-level palm rejection on all Android devices.
 */
export class PalmRejectionManager {
  private activePointers = new Map<number, TrackedPointer>();
  private lastPenActivityAt = 0;

  shouldAcceptForDrawing(
    pointerId: number,
    pointerType: InputSourceKind,
    width: number,
    height: number,
    mode: PalmRejectionMode,
    sensitivity: number, // 0..100
    fingerDrawingEnabled: boolean,
  ): PalmRejectionDecision {
    const now = Date.now();

    if (pointerType === 'pen') {
      this.lastPenActivityAt = now;
      this.activePointers.set(pointerId, { pointerId, pointerType, width, height, startedAt: now });
      return { allowDraw: true, reason: 'Active stylus prioritized' };
    }

    if (pointerType === 'mouse') {
      this.activePointers.set(pointerId, { pointerId, pointerType, width, height, startedAt: now });
      return { allowDraw: true, reason: 'Mouse pointer accepted' };
    }

    // Touch handling
    if (!fingerDrawingEnabled) {
      return { allowDraw: false, reason: 'Finger drawing disabled' };
    }

    const activePenPresent = Array.from(this.activePointers.values()).some((p) => p.pointerType === 'pen');
    if (activePenPresent) {
      return { allowDraw: false, reason: 'Ignored touch while stylus is active' };
    }

    const cooldownMs = mode === 'strict' ? 950 : mode === 'balanced' ? 420 : 120;
    if (now - this.lastPenActivityAt < cooldownMs) {
      return { allowDraw: false, reason: `Stylus cooldown (${cooldownMs}ms)` };
    }

    // Contact geometry filter: larger contact patch suggests palm rest
    const contactSize = Math.max(width || 0, height || 0);
    const baseThreshold = mode === 'strict' ? 32 : mode === 'balanced' ? 48 : 72;
    const adjustedThreshold = baseThreshold - ((sensitivity - 50) / 50) * 12;

    if (contactSize > adjustedThreshold && contactSize > 0) {
      return {
        allowDraw: false,
        reason: `Palm-sized contact rejected (${Math.round(contactSize)}px > ${Math.round(adjustedThreshold)}px)`,
      };
    }

    this.activePointers.set(pointerId, { pointerId, pointerType, width, height, startedAt: now });
    return { allowDraw: true, reason: 'Touch contact accepted' };
  }

  releasePointer(pointerId: number): void {
    this.activePointers.delete(pointerId);
  }

  cancelAll(): void {
    this.activePointers.clear();
  }

  getActiveCount(): number {
    return this.activePointers.size;
  }

  isStylusActive(): boolean {
    return Array.from(this.activePointers.values()).some((p) => p.pointerType === 'pen');
  }
}
