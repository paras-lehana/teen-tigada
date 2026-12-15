/**
 * The Sarvam client: the requests it sends (model, mode, speaker, the key in a header), the next
 * key on a refused or rate-limited key or a dead connection, silence as an empty transcript, and
 * hints that never carry a key.
 */
import { describe, expect, it } from 'vitest';
import { SARVAM_URL, VOICE_SPEAKER, createSarvamClient, speakableText } from '../voice/sarvam.js';
import { requestUrl } from './helpers.js';

const KEYS = { keys: ['key-one', 'key-two'] };
const AUDIO = new Uint8Array([79, 103, 103, 83]);

interface Seen {
  readonly url: string;
  readonly key: string | null;
  readonly body: RequestInit['body'];
}

/** A fetch that answers from a list, one reply per call, and records what was sent. */
function scripted(...replies: readonly (Response | Error)[]) {
  const seen: Seen[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    seen.push({
      url: requestUrl(input),
      key: new Headers(init?.headers).get('api-subscription-key'),
      body: init?.body,
    });
    const reply = replies[seen.length - 1] ?? new Response('{}', { status: 500 });
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  };
  return { seen, fetchFn };
}

const json = (body: object, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

describe('createSarvamClient', () => {
  it('is off without keys', () => {
    expect(createSarvamClient(undefined, scripted().fetchFn).configured).toBe(false);
  });

  it('transcribes with saaras in code-mix mode, the file named for its type', async () => {
    const { seen, fetchFn } = scripted(json({ transcript: ' Trishund, plan a fest ' }));
    const heard = await createSarvamClient(KEYS, fetchFn).transcribe(
      AUDIO,
      'audio/ogg; codecs=opus',
    );
    expect(heard).toEqual({ ok: true, value: 'Trishund, plan a fest' });
    expect(seen[0]?.url).toBe(`${SARVAM_URL}/speech-to-text`);
    expect(seen[0]?.key).toBe('key-one');
    const form = seen[0]?.body;
    expect(form).toBeInstanceOf(FormData);
    if (!(form instanceof FormData)) return;
    expect([form.get('model'), form.get('mode')]).toEqual(['saaras:v4', 'codemix']);
    const file = form.get('file');
    expect(file instanceof File ? [file.name, file.type] : []).toEqual([
      'question.ogg',
      'audio/ogg',
    ]);
  });

  it('reads silence as an empty transcript, not a failure', async () => {
    const { fetchFn } = scripted(json({ transcript: '' }));
    expect(await createSarvamClient(KEYS, fetchFn).transcribe(AUDIO, 'audio/webm')).toEqual({
      ok: true,
      value: '',
    });
  });

  it('moves to the next key on 429 or a dead connection, and stops on a bad request', async () => {
    const limited = scripted(json({}, 429), json({ transcript: 'ok' }));
    expect(await createSarvamClient(KEYS, limited.fetchFn).transcribe(AUDIO, 'audio/webm')).toEqual(
      { ok: true, value: 'ok' },
    );
    expect(limited.seen.map((call) => call.key)).toEqual(['key-one', 'key-two']);
    const down = scripted(new Error('ECONNRESET'), json({ transcript: 'ok' }));
    expect((await createSarvamClient(KEYS, down.fetchFn).transcribe(AUDIO, 'audio/webm')).ok).toBe(
      true,
    );
    const bad = scripted(json({}, 400), json({ transcript: 'never' }));
    const refused = await createSarvamClient(KEYS, bad.fetchFn).transcribe(AUDIO, 'audio/webm');
    expect(refused).toEqual({ ok: false, error: { hint: 'stt: status 400' } });
    expect(bad.seen).toHaveLength(1);
  });

  it('speaks with bulbul in the chosen voice and returns the MP3', async () => {
    const { seen, fetchFn } = scripted(json({ audios: ['SUQz'] }));
    const spoken = await createSarvamClient(KEYS, fetchFn).speak('**Hello** there', 'hi-IN');
    expect(spoken).toEqual({ ok: true, value: 'SUQz' });
    const sent = seen[0]?.body;
    const body: unknown = JSON.parse(typeof sent === 'string' ? sent : '{}');
    expect(body).toMatchObject({
      text: 'Hello there',
      target_language_code: 'hi-IN',
      speaker: VOICE_SPEAKER,
      model: 'bulbul:v4-flash',
    });
    const silent = scripted(json({ audios: [] }));
    expect(await createSarvamClient(KEYS, silent.fetchFn).speak('Hi', 'en-IN')).toEqual({
      ok: false,
      error: { hint: 'tts: no audio' },
    });
  });

  it('never puts a key in a failure hint', async () => {
    const { fetchFn } = scripted(json({}, 401), json({}, 403));
    const failed = await createSarvamClient(KEYS, fetchFn).speak('Hi', 'en-IN');
    expect(JSON.stringify(failed)).not.toMatch(/key-one|key-two/);
  });
});

describe('speakableText', () => {
  it('drops markdown and cuts a long reply at a sentence', () => {
    expect(speakableText('**Yes**, *all* `good`.')).toBe('Yes, all good.');
    const long = 'This is one sentence. '.repeat(80);
    const spoken = speakableText(long);
    expect(spoken.length).toBeLessThanOrEqual(1_400);
    expect(spoken.endsWith('.')).toBe(true);
  });
});
