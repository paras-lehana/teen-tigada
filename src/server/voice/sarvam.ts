/**
 * Sarvam client: hear a recorded question and speak an answer, in Indian English or Hindi.
 *
 * Responsibility: speech-to-text with `saaras:v4` in code-mix mode (Hinglish keeps English words in
 * Latin letters and numbers as digits) and text-to-speech with `bulbul:v4-flash` as MP3. The keys
 * are tried in order: a refused, rate-limited or failing key hands the call to the next one, so
 * one exhausted key never silences the bot. Every call has a timeout and follows the caller's
 * abort signal.
 * Boundary: the only module that talks to api.sarvam.ai. A failure carries a fixed hint, never a
 * key or upstream text; callers fall back to text-only answers.
 */
import { type Result, err, ok } from '../../core/result.js';
import type { VoiceLanguage } from '../../core/schemas/assistant.js';
import type { VoiceConfig } from '../config-services.js';

/** Sarvam's API host; the only one this module ever calls. */
export const SARVAM_URL = 'https://api.sarvam.ai';
/** Speech-to-text that keeps English words and digits in a Hindi sentence (measured 0.4 s). */
const STT_MODEL = 'saaras:v4';
/** Bulbul v4 flash: the warmest of the measured voices (platform voice lab, Oct 2026). */
const TTS_MODEL = 'bulbul:v4-flash';
/** Warm, melodic, clear in English and Hinglish: the narrator the voice lab ranked first. */
export const VOICE_SPEAKER = 'ishita_enhi_customer';
/** Bulbul reads up to about 1,500 characters a call; longer replies are cut at a sentence. */
const MAX_SPEECH_CHARS = 1_400;
/** A short reply speaks in about a second; this covers a long one with room to spare. */
const CALL_TIMEOUT_MS = 20_000;
/** Statuses worth trying the next key for: refused, out of credit, rate-limited, or down. */
const NEXT_KEY_STATUSES: ReadonlySet<number> = new Set([401, 402, 403, 429, 500, 502, 503, 504]);

export interface SarvamFailure {
  /** Fixed text for the log ("stt: status 429 on every key"); never a key or upstream text. */
  readonly hint: string;
}

export interface SarvamClient {
  readonly configured: boolean;
  transcribe(
    audio: Uint8Array,
    mime: string,
    signal?: AbortSignal,
  ): Promise<Result<string, SarvamFailure>>;
  speak(
    text: string,
    language: VoiceLanguage,
    signal?: AbortSignal,
  ): Promise<Result<string, SarvamFailure>>;
}

/** The file name Sarvam reads the format from: it refuses MIME types with parameters. */
function fileNameFor(mime: string): string {
  const base = mime.split(';', 1)[0]?.trim() ?? '';
  const extension = {
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/wav': 'wav',
  }[base];
  return `question.${extension ?? 'mp3'}`;
}

/**
 * The text Bulbul reads: markdown marks dropped and cut at a sentence near the limit.
 * @example
 * speakableText('**Yes**, *all* good.'); // 'Yes, all good.'
 */
export function speakableText(text: string): string {
  const plain = text
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= MAX_SPEECH_CHARS) return plain;
  const cut = plain.slice(0, MAX_SPEECH_CHARS);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '), cut.lastIndexOf('? '));
  return stop > MAX_SPEECH_CHARS / 2 ? cut.slice(0, stop + 1) : cut;
}

/** One POST with the timeout and the caller's signal combined. */
async function post(
  fetchFn: typeof fetch,
  path: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
): Promise<Response> {
  const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
  return fetchFn(`${SARVAM_URL}${path}`, {
    ...init,
    method: 'POST',
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
    redirect: 'error',
  });
}

/** Tries each key until one answers 2xx; reads the JSON of the first good answer. */
async function withKeys(
  keys: readonly string[],
  label: string,
  call: (key: string) => Promise<Response>,
): Promise<Result<unknown, SarvamFailure>> {
  let last = 'no key';
  for (const key of keys) {
    const response = await call(key).catch(() => undefined);
    if (response === undefined) {
      // Timed out or unreachable: the next key may be served by a healthier path.
      last = 'unreachable';
      continue;
    }
    if (response.ok) return ok(await response.json());
    await response.body?.cancel();
    last = `status ${String(response.status)}`;
    if (!NEXT_KEY_STATUSES.has(response.status)) break;
  }
  return err({ hint: `${label}: ${last}` });
}

function transcriptOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('transcript' in body)) return '';
  return typeof body.transcript === 'string' ? body.transcript.trim() : '';
}

function audioOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('audios' in body)) return '';
  const { audios } = body;
  return Array.isArray(audios) && typeof audios[0] === 'string' ? audios[0] : '';
}

/**
 * A client over the configured keys, or one that is switched off.
 * @example
 * const sarvam = createSarvamClient(config.services.voice, fetch);
 * const heard = await sarvam.transcribe(bytes, 'audio/webm');
 */
export function createSarvamClient(
  voice: VoiceConfig | undefined,
  fetchFn: typeof fetch,
): SarvamClient {
  const keys = voice?.keys ?? [];
  return {
    configured: keys.length > 0,
    async transcribe(audio, mime, signal) {
      const answer = await withKeys(keys, 'stt', (key) => {
        const form = new FormData();
        const type = mime.split(';', 1)[0] ?? 'audio/webm';
        form.append('file', new Blob([audio], { type }), fileNameFor(mime));
        form.append('model', STT_MODEL);
        form.append('mode', 'codemix');
        form.append('language_code', 'unknown');
        return post(
          fetchFn,
          '/speech-to-text',
          { headers: { 'api-subscription-key': key }, body: form },
          signal,
        );
      });
      // An empty transcript is an answer (silence, or no words heard), not a failure.
      return answer.ok ? ok(transcriptOf(answer.value)) : answer;
    },
    async speak(text, language, signal) {
      const body = JSON.stringify({
        text: speakableText(text),
        target_language_code: language,
        speaker: VOICE_SPEAKER,
        model: TTS_MODEL,
        pace: 1.0,
        speech_sample_rate: 24_000,
        output_audio_codec: 'mp3',
      });
      const headers = { 'Content-Type': 'application/json' };
      const answer = await withKeys(keys, 'tts', (key) =>
        post(
          fetchFn,
          '/text-to-speech',
          { headers: { ...headers, 'api-subscription-key': key }, body },
          signal,
        ),
      );
      if (!answer.ok) return answer;
      const audio = audioOf(answer.value);
      return audio === '' ? err({ hint: 'tts: no audio' }) : ok(audio);
    },
  };
}
