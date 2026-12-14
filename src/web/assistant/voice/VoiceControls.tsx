/**
 * The voice controls: the mic button and, while recording, a timer with "Stop and send".
 *
 * Responsibility: a pressed/not-pressed mic button (aria-pressed); without MediaRecorder or
 * while an answer is on its way it is announced unavailable (aria-disabled, still focusable, so
 * a press explains why); the recording bar shows the seconds against the 40 s limit. Boundary:
 * markup only; recording is use-recorder.ts's.
 */
import type { ReactElement } from 'react';
import type { Recorder } from './use-recorder.js';
import { MAX_RECORDING_SECONDS } from './voice.js';

const MIC_PATH = 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3';
const SECONDS_PER_MINUTE = 60;

/**
 * Seconds as m:ss.
 * @example
 * recordingClock(7); // '0:07'
 */
export function recordingClock(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${minutes}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
}

export interface VoiceButtonProps {
  readonly recorder: Recorder;
  readonly busy: boolean;
}

export function VoiceButton({ recorder, busy }: VoiceButtonProps): ReactElement {
  const unavailable = !recorder.supported || (busy && !recorder.recording);
  return (
    <button
      type="button"
      className="assistant-icon-button assistant-mic"
      aria-pressed={recorder.recording}
      aria-disabled={unavailable ? true : undefined}
      onClick={() => {
        if (recorder.recording) recorder.stop();
        else if (!busy) recorder.start();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={MIC_PATH} />
      </svg>
      <span className="visually-hidden">Ask by voice</span>
    </button>
  );
}

export interface RecordingBarProps {
  readonly seconds: number;
  readonly onStop: () => void;
}

export function RecordingBar({ seconds, onStop }: RecordingBarProps): ReactElement {
  return (
    <div className="assistant-recording">
      <span className="assistant-recording__dot" aria-hidden="true" />
      <span className="assistant-recording__time">
        Recording {recordingClock(seconds)} of {recordingClock(MAX_RECORDING_SECONDS)}
      </span>
      <button type="button" className="assistant-text-button" onClick={onStop}>
        Stop and send
      </button>
    </div>
  );
}
