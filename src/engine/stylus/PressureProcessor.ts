import type { InputSourceKind, PressureCurve } from '../../types';

export interface ProcessedPressure {
  raw: number;
  value: number;
  available: boolean;
}

export class PressureProcessor {
  private lastSmoothed = 0.5;
  private hasSample = false;

  reset(): void {
    this.lastSmoothed = 0.5;
    this.hasSample = false;
  }

  process(
    rawPressure: number,
    pointerType: InputSourceKind,
    sensitivity: number, // 0..100
    curve: PressureCurve,
  ): ProcessedPressure {
    const clampedRaw = Number.isFinite(rawPressure) ? Math.max(0, Math.min(1, rawPressure)) : 0.5;
    const available = pointerType === 'pen' ? clampedRaw > 0 : clampedRaw > 0 && clampedRaw !== 0.5;

    if (!available) {
      return { raw: clampedRaw, value: 0.5, available: false };
    }

    // Apply sensitivity gain (50 = neutral 1.0x)
    const gain = 0.45 + (sensitivity / 100) * 1.15;
    let p = Math.max(0.04, Math.min(1, clampedRaw * gain));

    switch (curve) {
      case 'soft':
        p = Math.pow(p, 0.68);
        break;
      case 'firm':
        p = Math.pow(p, 1.48);
        break;
      case 's-curve':
        p = p * p * (3 - 2 * p);
        break;
      default:
        break;
    }

    // Seed directly on the first sample to prevent thick start-of-stroke blobs,
    // then apply gentle exponential smoothing to suppress digitizer noise.
    if (!this.hasSample) {
      this.lastSmoothed = p;
      this.hasSample = true;
    } else {
      this.lastSmoothed = this.lastSmoothed * 0.42 + p * 0.58;
    }

    return {
      raw: clampedRaw,
      value: Math.max(0.05, Math.min(1, this.lastSmoothed)),
      available: true,
    };
  }
}
