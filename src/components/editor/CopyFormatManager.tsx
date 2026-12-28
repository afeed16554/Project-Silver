import type { NoteStyleConfig } from '../../types';
import { cloneStyleConfig } from '../../utils/stylePresets';

const FORMAT_CLIPBOARD_KEY = 'silver-note:format-clipboard:v1';

let inMemoryFormatClipboard: NoteStyleConfig | null = null;

/**
 * Lightweight in-app Copy/Paste format manager that transfers typography,
 * theme palette, heading numbering, and table defaults without copying text.
 */
export function copyFormatToClipboard(styleConfig: NoteStyleConfig): NoteStyleConfig {
  const snapshot = cloneStyleConfig(styleConfig);
  inMemoryFormatClipboard = snapshot;
  try {
    sessionStorage.setItem(FORMAT_CLIPBOARD_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors in restricted contexts
  }
  return snapshot;
}

export function readFormatFromClipboard(): NoteStyleConfig | null {
  if (inMemoryFormatClipboard) {
    return cloneStyleConfig(inMemoryFormatClipboard);
  }
  try {
    const raw = sessionStorage.getItem(FORMAT_CLIPBOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NoteStyleConfig;
    if (parsed && parsed.palette && parsed.typography) {
      inMemoryFormatClipboard = parsed;
      return cloneStyleConfig(parsed);
    }
  } catch {
    // ignore
  }
  return null;
}

export function hasCopiedFormat(): boolean {
  return readFormatFromClipboard() !== null;
}
