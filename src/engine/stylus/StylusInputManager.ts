import type {
  DeviceCapabilityProfile,
  InputSourceKind,
  NormalizedInputPoint,
  StylusSettings,
} from '../../types';
import { DeviceCapabilityDetector } from './DeviceCapabilityDetector';
import { PalmRejectionManager, type PalmRejectionDecision } from './PalmRejectionManager';
import { PressureProcessor } from './PressureProcessor';
import { TiltProcessor } from './TiltProcessor';

function mapPointerType(raw: string): InputSourceKind {
  if (raw === 'pen') return 'pen';
  if (raw === 'touch') return 'touch';
  if (raw === 'mouse') return 'mouse';
  return 'unknown';
}

export interface StylusInputEventBundle {
  points: NormalizedInputPoint[];
  decision: PalmRejectionDecision;
  profile: DeviceCapabilityProfile;
}

/**
 * Central manufacturer-independent stylus input hub normalizing Pointer Events
 * (including coalesced high-frequency events when exposed by the browser).
 */
export class StylusInputManager {
  readonly capabilities = new DeviceCapabilityDetector();
  readonly pressure = new PressureProcessor();
  readonly tilt = new TiltProcessor();
  readonly palmRejection = new PalmRejectionManager();

  normalizeEvent(
    e: PointerEvent,
    phase: 'hover' | 'down' | 'move' | 'up' | 'cancel',
    bounds: DOMRect,
    settings: StylusSettings,
    useCoalesced = false,
  ): StylusInputEventBundle {
    const pointerType = mapPointerType(e.pointerType);
    const profile = this.capabilities.observe(e, phase);

    let decision: PalmRejectionDecision = { allowDraw: true, reason: 'Hover/release event' };
    if (phase === 'down') {
      this.pressure.reset();
      decision = this.palmRejection.shouldAcceptForDrawing(
        e.pointerId,
        pointerType,
        e.width,
        e.height,
        settings.palmRejectionMode,
        settings.palmRejectionSensitivity,
        settings.fingerDrawing,
      );
    } else if (phase === 'up' || phase === 'cancel') {
      this.palmRejection.releasePointer(e.pointerId);
    }

    const nativeEvents: PointerEvent[] =
      useCoalesced && typeof e.getCoalescedEvents === 'function'
        ? (() => {
            const list = e.getCoalescedEvents();
            return list && list.length > 0 ? list : [e];
          })()
        : [e];

    const points: NormalizedInputPoint[] = nativeEvents.map((ev) => {
      const pInfo = this.pressure.process(
        ev.pressure,
        pointerType,
        settings.pressureSensitivity,
        settings.pressureCurve,
      );
      const tInfo = this.tilt.process(ev.tiltX, ev.tiltY, ev.twist ?? 0, settings.tiltResponse);
      const isEraserButton = (ev.buttons & 32) === 32 || ev.button === 5;
      const isBarrelButton = (ev.buttons & 2) === 2 || ev.button === 2;
      const isHover = phase === 'hover' || (ev.buttons === 0 && phase === 'move' && pointerType === 'pen');

      return {
        pointerId: ev.pointerId,
        pointerType,
        x: ev.clientX - bounds.left,
        y: ev.clientY - bounds.top,
        rawPressure: pInfo.raw,
        pressure: pInfo.value,
        pressureAvailable: pInfo.available,
        tiltX: tInfo.tiltX,
        tiltY: tInfo.tiltY,
        twist: tInfo.twist,
        azimuth: tInfo.azimuth,
        altitude: tInfo.altitude,
        width: ev.width ?? 1,
        height: ev.height ?? 1,
        buttons: ev.buttons,
        isEraserButton,
        isBarrelButton,
        isHover,
        timestamp: ev.timeStamp || Date.now(),
        phase,
      };
    });

    return { points, decision, profile };
  }
}
