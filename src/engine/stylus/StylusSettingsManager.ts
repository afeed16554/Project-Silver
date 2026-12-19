import { DEFAULT_STYLUS_SETTINGS } from '../../data/seed';
import type { PreferredStylusProfile, StylusSettings } from '../../types';

export const STYLUS_PROFILE_PRESETS: Record<
  PreferredStylusProfile,
  { label: string; note: string; defaults?: Partial<StylusSettings> }
> = {
  auto: {
    label: 'Auto-detect (Capability-based)',
    note: 'Uses browser Pointer Events feature detection without assuming brand.',
  },
  'samsung-spen': {
    label: 'Samsung S Pen',
    note: 'Uses pressure, tilt, hover, and barrel/eraser buttons when exposed by Android/browser. Air Actions are not accessible from standard web apps.',
    defaults: { palmRejectionMode: 'strict', tiltResponse: true, hoverPreview: true, buttonShortcut: 'eraser' },
  },
  'xiaomi-smart-pen': {
    label: 'Xiaomi Smart Pen',
    note: 'Standard Android pointer input with pressure, tilt, and hover previews where exposed.',
    defaults: { palmRejectionMode: 'balanced', tiltResponse: true, hoverPreview: true, buttonShortcut: 'eraser' },
  },
  'oneplus-stylo': {
    label: 'OnePlus Stylo',
    note: 'Standard Android pointer input with pressure and tilt sensitivity where exposed.',
    defaults: { palmRejectionMode: 'balanced', tiltResponse: true, hoverPreview: true, buttonShortcut: 'toggle-mode' },
  },
  wacom: {
    label: 'Wacom-compatible (EMR / AES / MPP)',
    note: 'Supports pressure, tilt, twist, and eraser tail where exposed by the device driver.',
    defaults: { palmRejectionMode: 'strict', tiltResponse: true, hoverPreview: true, buttonShortcut: 'eraser' },
  },
  'generic-active': {
    label: 'Generic Active Stylus',
    note: 'Capability-based input for other Android or tablet active styluses.',
    defaults: { palmRejectionMode: 'balanced', hoverPreview: true },
  },
  capacitive: {
    label: 'Capacitive Stylus / Touch',
    note: 'Relaxes palm rejection and enables finger drawing fallback for passive styluses.',
    defaults: { palmRejectionMode: 'relaxed', fingerDrawing: true, hoverPreview: false },
  },
};

export class StylusSettingsManager {
  private settings: StylusSettings;

  constructor(initial?: Partial<StylusSettings>) {
    this.settings = { ...DEFAULT_STYLUS_SETTINGS, ...(initial ?? {}) };
  }

  get(): StylusSettings {
    return this.settings;
  }

  update(patch: Partial<StylusSettings>): StylusSettings {
    this.settings = { ...this.settings, ...patch };
    return this.settings;
  }

  applyPreset(profile: PreferredStylusProfile): StylusSettings {
    const preset = STYLUS_PROFILE_PRESETS[profile];
    this.settings = {
      ...this.settings,
      preferredProfile: profile,
      ...(preset.defaults ?? {}),
    };
    return this.settings;
  }
}
