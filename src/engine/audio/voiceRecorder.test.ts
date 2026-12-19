import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countSyncedStrokesForRecording,
  formatDurationMs,
  isStrokeSyncedAtPlayback,
  resolveAudioBlobMimeType,
  selectSupportedAudioMimeType,
} from './voiceRecorder';

test('selectSupportedAudioMimeType picks first supported recorder MIME type or undefined fallback', () => {
  const mime = selectSupportedAudioMimeType(
    (candidate) => candidate === 'audio/mp4' || candidate === 'audio/ogg;codecs=opus',
  );
  assert.equal(mime, 'audio/mp4');

  const none = selectSupportedAudioMimeType(() => false);
  assert.equal(none, undefined);
});

test('resolveAudioBlobMimeType prefers recorder, then chunk, then selected, then audio/webm', () => {
  assert.equal(
    resolveAudioBlobMimeType('audio/mp4', 'audio/webm', 'audio/ogg'),
    'audio/mp4',
  );
  assert.equal(
    resolveAudioBlobMimeType('', 'audio/webm;codecs=opus', 'audio/ogg'),
    'audio/ogg',
  );
  assert.equal(
    resolveAudioBlobMimeType('', 'audio/webm;codecs=opus'),
    'audio/webm;codecs=opus',
  );
  assert.equal(resolveAudioBlobMimeType('', '', ''), 'audio/webm');
});

test('formatDurationMs renders MM:SS safely including negatives and sub-second values', () => {
  assert.equal(formatDurationMs(-500), '00:00');
  assert.equal(formatDurationMs(950), '00:00');
  assert.equal(formatDurationMs(5000), '00:05');
  assert.equal(formatDurationMs(65_400), '01:05');
});

test('isStrokeSyncedAtPlayback and countSyncedStrokesForRecording track live playback window', () => {
  const strokes = [
    { audioRecordingId: 'rec-1', audioTimeMs: 1200 },
    { audioRecordingId: 'rec-1', audioTimeMs: 4000 },
    { audioRecordingId: 'rec-2', audioTimeMs: 1500 },
    {},
  ];

  assert.equal(countSyncedStrokesForRecording(strokes, 'rec-1'), 2);
  assert.equal(countSyncedStrokesForRecording(strokes, 'rec-2'), 1);

  assert.equal(isStrokeSyncedAtPlayback(strokes[0], 'rec-1', 1500, 1400), true);
  assert.equal(isStrokeSyncedAtPlayback(strokes[1], 'rec-1', 1500, 1400), false);
  assert.equal(isStrokeSyncedAtPlayback(strokes[2], 'rec-1', 1500, 1400), false);
});
