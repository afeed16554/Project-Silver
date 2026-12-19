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
  const isEraser = (buttons & 32) === 32 || rawButton === 5;
  const isPrimary = (buttons & 2) === 2 || rawButton === 2;
  const isSecondary =
    (buttons & 4) === 4 ||
    (buttons & 8) === 8 ||
    (buttons & 16) === 16 ||
    rawButton === 1 ||
    rawButton === 3 ||
    rawButton === 4;

  if (isEraser) {
    return {
      buttonId: 'eraser',
      label: 'Eraser / Tail Button',
      detail: `buttons=${buttons} (bit 32), button=${rawButton}`,
      isPrimary,
      isSecondary,
      isEraser: true,
      bitmask: buttons,
      rawButton,
    };
  }
  if (isSecondary) {
    return {
      buttonId: 'secondary',
      label: 'Secondary Button (Barrel 2)',
      detail: `buttons=${buttons} (aux/middle), button=${rawButton}`,
      isPrimary,
      isSecondary: true,
      isEraser: false,
      bitmask: buttons,
      rawButton,
    };
  }
  if (isPrimary) {
    return {
      buttonId: 'primary',
      label: 'Primary Button (Barrel 1)',
      detail: `buttons=${buttons} (bit 2), button=${rawButton}`,
      isPrimary: true,
      isSecondary: false,
      isEraser: false,
      bitmask: buttons,
      rawButton,
    };
  }
  return {
    buttonId: null,
    label: (buttons & 1) === 1 || rawButton === 0 ? 'Tip contact (no barrel button)' : 'No button pressed',
    detail: `buttons=${buttons}, button=${rawButton}`,
    isPrimary: false,
    isSecondary: false,
    isEraser: false,
    bitmask: buttons,
    rawButton,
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
