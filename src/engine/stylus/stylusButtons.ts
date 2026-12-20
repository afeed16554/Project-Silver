import type { ButtonShortcut, StylusButtonId, StylusSettings } from '../../types';

export interface DetectedStylusButton {
  buttonId: StylusButtonId | null;
  label: string;
  detail: string;
  isPrimary: boolean;
  isSecondary: boolean;
  isEraser: boolean;
  bitmask: number;
  rawButton: number;
}

export const STYLUS_BUTTON_OPTIONS: { value: ButtonShortcut; label: string; group: 'tool' | 'action' }[] = [
  { value: 'eraser', label: 'Eraser', group: 'tool' },
  { value: 'laser', label: 'Laser pointer', group: 'tool' },
  { value: 'tape', label: 'Masking tape', group: 'tool' },
  { value: 'brush', label: 'Brush', group: 'tool' },
  { value: 'pen', label: 'Pen / Fountain', group: 'tool' },
  { value: 'highlighter', label: 'Highlighter', group: 'tool' },
  { value: 'lasso', label: 'Selection tool (Lasso)', group: 'tool' },
  { value: 'undo', label: 'Undo last stroke', group: 'action' },
  { value: 'toggle-mode', label: 'Switch Stylus / Typing', group: 'action' },
  { value: 'none', label: 'Disabled', group: 'action' },
];

/**
 * Pure capability-based detector mapping W3C PointerEvent `buttons` bitmask & `button`
 * onto canonical stylus button slots across S Pen, Xiaomi, OnePlus, and Wacom hardware.
 */
export function detectStylusButton(buttons: number, rawButton: number): DetectedStylusButton {
  const safeButtons = Number.isFinite(buttons) ? buttons : 0;
  const safeRawButton = Number.isFinite(rawButton) ? rawButton : -1;
  // W3C Pointer Events:
  // - Eraser button: bit 32 (buttons & 32) OR button === 5 (tail/inverted stylus OR S Pen mapped eraser)
  // - Primary barrel button: bit 2 (buttons & 2, including 3 = tip + barrel) OR button === 2
  // - Secondary barrel button: bit 4/8/16 OR button === 1/3/4
  const isEraser = (safeButtons & 32) === 32 || safeRawButton === 5;
  const isPrimary = (safeButtons & 2) === 2 || safeRawButton === 2;
  const isSecondary =
    (safeButtons & 4) === 4 ||
    (safeButtons & 8) === 8 ||
    (safeButtons & 16) === 16 ||
    safeRawButton === 1 ||
    safeRawButton === 3 ||
    safeRawButton === 4;

  if (isEraser) {
    return {
      buttonId: 'eraser',
      label: 'Eraser / Tail Button',
      detail: `buttons=${safeButtons} (bit 32), button=${safeRawButton}`,
      isPrimary,
      isSecondary,
      isEraser: true,
      bitmask: safeButtons,
      rawButton: safeRawButton,
    };
  }
  if (isPrimary) {
    return {
      buttonId: 'primary',
      label: 'Primary Button (Barrel 1)',
      detail: `buttons=${safeButtons} (bit 2), button=${safeRawButton}`,
      isPrimary: true,
      isSecondary,
      isEraser: false,
      bitmask: safeButtons,
      rawButton: safeRawButton,
    };
  }
  if (isSecondary) {
    return {
      buttonId: 'secondary',
      label: 'Secondary Button (Barrel 2)',
      detail: `buttons=${safeButtons} (aux/middle), button=${safeRawButton}`,
      isPrimary: false,
      isSecondary: true,
      isEraser: false,
      bitmask: safeButtons,
      rawButton: safeRawButton,
    };
  }
  return {
    buttonId: null,
    label: (safeButtons & 1) === 1 || safeRawButton === 0 ? 'Tip contact (no barrel button)' : 'No button pressed',
    detail: `buttons=${safeButtons}, button=${safeRawButton}`,
    isPrimary: false,
    isSecondary: false,
    isEraser: false,
    bitmask: safeButtons,
    rawButton: safeRawButton,
  };
}

export function resolveButtonShortcut(
  buttonId: StylusButtonId | null,
  settings: StylusSettings,
): ButtonShortcut {
  if (buttonId === 'primary') return settings.buttonShortcut ?? 'eraser';
  if (buttonId === 'secondary') return settings.secondaryButtonShortcut ?? 'lasso';
  if (buttonId === 'eraser') return settings.eraserButtonShortcut ?? 'eraser';
  return 'none';
}

export function getButtonShortcutLabel(shortcut: ButtonShortcut): string {
  return STYLUS_BUTTON_OPTIONS.find((o) => o.value === shortcut)?.label ?? 'Disabled';
}
