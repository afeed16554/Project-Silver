import type { DeviceCapabilityProfile, InputSourceKind } from '../../types';

function normalizePointerType(raw: string): InputSourceKind {
  if (raw === 'pen') return 'pen';
  if (raw === 'touch') return 'touch';
  if (raw === 'mouse') return 'mouse';
  return 'unknown';
}

/**
 * Honestly detects exposed PointerEvent capabilities without fabricating
 * stylus brands from pointerType alone.
 */
export class DeviceCapabilityDetector {
  private profiles = new Map<string, DeviceCapabilityProfile>();

  observe(e: PointerEvent, phase: 'hover' | 'down' | 'move' | 'up' | 'cancel'): DeviceCapabilityProfile {
    const pointerType = normalizePointerType(e.pointerType);
    const id = `${pointerType}`;
    const existing = this.profiles.get(id);

    const hasPressure =
      pointerType === 'pen'
        ? e.pressure !== 0.5 && e.pressure > 0 && e.pressure <= 1
        : e.pressure > 0 && e.pressure !== 0.5 && e.pressure < 1;
    const hasTilt = e.tiltX !== 0 || e.tiltY !== 0;
    const hasTwist = typeof e.twist === 'number' && e.twist !== 0;
    const isHover = phase === 'hover' || (e.buttons === 0 && phase === 'move' && pointerType === 'pen');
    const hasBarrel = (e.buttons & 2) === 2 || e.button === 2;
    const hasEraser = (e.buttons & 32) === 32 || e.button === 5;

    const label =
      pointerType === 'pen'
        ? 'Unknown Active Stylus'
        : pointerType === 'touch'
          ? 'Generic Touch / Capacitive'
          : pointerType === 'mouse'
            ? 'Mouse / Trackpad Pointer'
            : 'Unknown Pointer';

    const features = new Set<string>(existing?.observedFeatures ?? []);
    if (hasPressure || existing?.pressureSupported) features.add('Pressure');
    if (hasTilt || existing?.tiltSupported) features.add('Tilt');
    if (hasTwist || existing?.twistSupported) features.add('Twist');
    if (isHover || existing?.hoverSupported) features.add('Hover');
    if (hasBarrel || existing?.barrelButtonSupported) features.add('Barrel button');
    if (hasEraser || existing?.eraserButtonSupported) features.add('Eraser tip');

    const profile: DeviceCapabilityProfile = {
      id,
      label,
      pointerType,
      pressureSupported: Boolean(existing?.pressureSupported || hasPressure),
      pressureMin: existing ? Math.min(existing.pressureMin, e.pressure) : e.pressure,
      pressureMax: existing ? Math.max(existing.pressureMax, e.pressure) : e.pressure,
      tiltSupported: Boolean(existing?.tiltSupported || hasTilt),
      twistSupported: Boolean(existing?.twistSupported || hasTwist),
      hoverSupported: Boolean(existing?.hoverSupported || isHover),
      barrelButtonSupported: Boolean(existing?.barrelButtonSupported || hasBarrel),
      eraserButtonSupported: Boolean(existing?.eraserButtonSupported || hasEraser),
      palmRejectionLevel: pointerType === 'pen' ? 'os-and-app' : pointerType === 'touch' ? 'app-only' : 'none',
      observedFeatures: Array.from(features),
      lastSeenAt: Date.now(),
    };

    this.profiles.set(id, profile);
    return profile;
  }

  getProfiles(): DeviceCapabilityProfile[] {
    return Array.from(this.profiles.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  getActiveProfile(pointerType: InputSourceKind): DeviceCapabilityProfile | null {
    return this.profiles.get(pointerType) ?? null;
  }
}
