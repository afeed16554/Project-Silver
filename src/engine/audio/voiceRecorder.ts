import type { Stroke } from '../../types';

export const SUPPORTED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

export function selectSupportedAudioMimeType(
  isTypeSupported?: (mime: string) => boolean,
): string | undefined {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : undefined);
  if (!checker) return undefined;
  for (const candidate of SUPPORTED_AUDIO_MIME_TYPES) {
    try {
      if (checker(candidate)) return candidate;
    } catch {
      // Ignore browser quirks
    }
  }
  return undefined;
}

export function resolveAudioBlobMimeType(
  recordedMime: string | undefined,
  selectedMime: string | undefined,
  firstChunkType?: string,
): string {
  const candidates = [recordedMime, firstChunkType, selectedMime];
  for (const c of candidates) {
    const clean = c?.trim();
    if (clean) return clean;
  }
  return 'audio/webm';
}

export function formatDurationMs(ms: number): string {
  const safeSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isStrokeSyncedAtPlayback(
  stroke: Pick<Stroke, 'audioRecordingId' | 'audioTimeMs'>,
  activeRecordingId: string | null,
  playbackMs: number,
  windowMs = 1500,
): boolean {
  if (!activeRecordingId || stroke.audioRecordingId !== activeRecordingId) return false;
  if (typeof stroke.audioTimeMs !== 'number' || !Number.isFinite(stroke.audioTimeMs)) return false;
  return Math.abs(playbackMs - stroke.audioTimeMs) <= windowMs;
}

export function countSyncedStrokesForRecording(
  strokes: Pick<Stroke, 'audioRecordingId'>[],
  recordingId: string,
): number {
  let count = 0;
  for (const s of strokes) {
    if (s.audioRecordingId === recordingId) count++;
  }
  return count;
}
