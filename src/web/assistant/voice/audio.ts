/**
 * Playing a spoken reply: base64 MP3 → Blob URL → an <audio> element.
 *
 * Responsibility: play one reply at a time (a new one stops the last), and free each Blob URL
 * when its clip ends or is replaced. The page's CSP allows `media-src 'self' blob:` for this.
 * Boundary: playback only; a browser that blocks autoplay or cannot make Blob URLs simply stays
 * quiet, and the reply's words are on screen anyway.
 */
import { base64ToBytes } from './voice.js';

interface Playing {
  readonly audio: HTMLAudioElement;
  readonly url: string;
}

let playing: Playing | null = null;

/**
 * Stops the clip that is playing, if any.
 * @example
 * stopSpeech();
 */
export function stopSpeech(): void {
  if (playing === null) return;
  playing.audio.pause();
  URL.revokeObjectURL(playing.url);
  playing = null;
}

/**
 * Plays a base64 MP3; false when this browser cannot make a Blob URL.
 * @example
 * playSpeech(reply.audio);
 */
export function playSpeech(base64: string): boolean {
  if (typeof URL.createObjectURL !== 'function') return false;
  stopSpeech();
  const url = URL.createObjectURL(new Blob([base64ToBytes(base64)], { type: 'audio/mpeg' }));
  const audio = new Audio(url);
  const current: Playing = { audio, url };
  playing = current;
  audio.addEventListener('ended', () => {
    if (playing === current) stopSpeech();
  });
  // play() rejects when autoplay is blocked; older engines return nothing at all.
  Promise.resolve()
    .then(() => audio.play())
    .catch(() => undefined);
  return true;
}
