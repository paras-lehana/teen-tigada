/**
 * Recording a spoken question with MediaRecorder.
 *
 * Responsibility: ask for the microphone, record in the best format the browser has, show the
 * seconds as they pass, stop by itself at 40 s, and hand back the clip as base64 with core's
 * format name. A browser without MediaRecorder, a refused microphone, silence or an over-long
 * clip each become one plain sentence in `problem`; typing keeps working. Boundary: recording
 * only; sending the clip is the caller's, and unmounting drops a clip in progress unsent.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { MS_PER_SECOND } from '../../../core/dates.js';
import { MAX_VOICE_BASE64_CHARS } from '../../../core/schemas/index.js';
import {
  VOICE_DENIED,
  VOICE_EMPTY,
  VOICE_TOO_LONG,
  VOICE_UNSUPPORTED,
} from '../assistant-words.js';
import {
  MAX_RECORDING_SECONDS,
  type VoiceClip,
  blobToBase64,
  pickRecordingType,
  schemaMime,
  voiceSupported,
} from './voice.js';

export interface Recorder {
  readonly supported: boolean;
  readonly recording: boolean;
  /** Whole seconds recorded so far. */
  readonly seconds: number;
  /** Why voice did not work just now, in plain words. */
  readonly problem: string | undefined;
  readonly start: () => void;
  /** Stops and sends the clip. */
  readonly stop: () => void;
}

interface LiveRecording {
  readonly recorder: MediaRecorder;
  readonly stream: MediaStream;
  readonly timer: number;
  /** True when the clip must not be sent (the widget went away). */
  dropped: boolean;
}

const TICK_MS = 250;
/** What to call a clip when the recorder names no format. */
const FALLBACK_TYPE = 'audio/webm';

/**
 * The microphone as a recorder; `onClip` gets each finished question.
 * @example
 * const recorder = useRecorder((clip) => { askVoice(clip); });
 */
export function useRecorder(onClip: (clip: VoiceClip) => void): Recorder {
  const [supported] = useState(voiceSupported);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const live = useRef<LiveRecording | null>(null);
  const onClipRef = useRef(onClip);

  useEffect(() => {
    onClipRef.current = onClip;
  });

  const stop = useCallback(() => {
    const current = live.current;
    if (current === null) return;
    window.clearInterval(current.timer);
    if (current.recorder.state !== 'inactive') current.recorder.stop();
  }, []);

  const finish = useCallback(async (chunks: readonly Blob[], type: string) => {
    const mime = schemaMime(type);
    const blob = new Blob([...chunks], { type });
    if (blob.size === 0 || mime === undefined) {
      setProblem(mime === undefined ? VOICE_UNSUPPORTED : VOICE_EMPTY);
      return;
    }
    const audio = await blobToBase64(blob);
    if (audio.length > MAX_VOICE_BASE64_CHARS) {
      setProblem(VOICE_TOO_LONG);
      return;
    }
    onClipRef.current({ audio, mime });
  }, []);

  const begin = useCallback(async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem(VOICE_DENIED);
      return;
    }
    const type = pickRecordingType();
    const recorder = new MediaRecorder(stream, type === undefined ? {} : { mimeType: type });
    const chunks: Blob[] = [];
    const began = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - began) / MS_PER_SECOND);
      setSeconds(elapsed);
      if (elapsed >= MAX_RECORDING_SECONDS) stop();
    }, TICK_MS);
    const current: LiveRecording = { recorder, stream, timer, dropped: false };
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      for (const track of stream.getTracks()) track.stop();
      live.current = null;
      setRecording(false);
      const named = recorder.mimeType === '' ? (type ?? FALLBACK_TYPE) : recorder.mimeType;
      if (!current.dropped) void finish(chunks, named);
    });
    live.current = current;
    setSeconds(0);
    setRecording(true);
    recorder.start();
  }, [finish, stop]);

  const start = useCallback(() => {
    setProblem(undefined);
    if (!supported) {
      setProblem(VOICE_UNSUPPORTED);
      return;
    }
    if (live.current === null) void begin();
  }, [begin, supported]);

  useEffect(
    () => () => {
      if (live.current === null) return;
      live.current.dropped = true;
      stop();
    },
    [stop],
  );

  return { supported, recording, seconds, problem, start, stop };
}
