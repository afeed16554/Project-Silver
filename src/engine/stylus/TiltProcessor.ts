export interface ProcessedTilt {
  tiltX: number;
  tiltY: number;
  twist: number;
  azimuth: number; // radians
  altitude: number; // radians (PI/2 = vertical, 0 = flat)
  shadingFactor: number; // 1 = upright, up to ~2.4 when tilted flat
}

export class TiltProcessor {
  process(tiltX: number, tiltY: number, twist: number, enabled: boolean): ProcessedTilt {
    const tx = Number.isFinite(tiltX) ? tiltX : 0;
    const ty = Number.isFinite(tiltY) ? tiltY : 0;
    const tw = Number.isFinite(twist) ? twist : 0;

    if (!enabled || (tx === 0 && ty === 0)) {
      return {
        tiltX: tx,
        tiltY: ty,
        twist: tw,
        azimuth: 0,
        altitude: Math.PI / 2,
        shadingFactor: 1,
      };
    }

    const txRad = (tx * Math.PI) / 180;
    const tyRad = (ty * Math.PI) / 180;
    const magnitude = Math.min(1, Math.hypot(Math.sin(txRad), Math.sin(tyRad)));
    const altitude = Math.acos(Math.max(0, Math.min(1, Math.sqrt(1 - magnitude * magnitude))));
    const azimuth = Math.atan2(tyRad, txRad);
    const shadingFactor = 1 + (1 - altitude / (Math.PI / 2)) * 1.4;

    return { tiltX: tx, tiltY: ty, twist: tw, azimuth, altitude, shadingFactor };
  }
}
