/**
 * The notify sender: what it posts, that the key stays in a header, that a failure is a plain
 * false, and that the typing dots never hold the answer (stop is instant; pause comes last).
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { WhatsAppConfig } from '../config-services.js';
import { type RepeatEvery, TYPING_REFRESH_MS, createNotifySender } from '../whatsapp/notify.js';
import { requestUrl } from './helpers.js';

const WHATSAPP: WhatsAppConfig = {
  notifyUrl: 'http://notify-service:8000',
  notifyKey: 'app-key-for-tests',
  account: 'default',
  groupId: '120363000000000001@g.us',
  groupAlias: 'team-room',
  selfNumber: undefined,
  inboundSecret: 'secret-for-tests-0123456789',
  dailyAnswers: 60,
};

interface Call {
  readonly url: string;
  readonly key: string | null;
  readonly body: Record<string, unknown>;
}

const bodySchema = z.record(z.string(), z.unknown());

function recorder(answer: () => Promise<Response> = () => Promise.resolve(new Response('{}'))) {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    const headers = new Headers(init?.headers);
    const text = typeof init?.body === 'string' ? init.body : '{}';
    calls.push({
      url: requestUrl(input),
      key: headers.get('x-app-key'),
      body: bodySchema.parse(JSON.parse(text)),
    });
    return answer();
  };
  return { calls, fetchFn };
}

/** A timer the test fires by hand. */
function manualRepeat() {
  let tick: (() => void) | undefined;
  let stopped = false;
  const repeat: RepeatEvery = (run, ms) => {
    expect(ms).toBe(TYPING_REFRESH_MS);
    tick = run;
    return () => {
      stopped = true;
    };
  };
  return { repeat, fire: () => tick?.(), isStopped: () => stopped };
}

describe('createNotifySender', () => {
  it('sends to the group by its alias with the key in a header', async () => {
    const { calls, fetchFn } = recorder();
    expect(await createNotifySender(WHATSAPP, fetchFn).send('Hello team')).toBe(true);
    expect(calls).toEqual([
      {
        url: 'http://notify-service:8000/whatsapp/send',
        key: 'app-key-for-tests',
        body: { account: 'default', to: 'group:team-room', message: 'Hello team' },
      },
    ]);
  });

  it('turns a refusal or a network error into false', async () => {
    const refused = recorder(() => Promise.resolve(new Response('no', { status: 403 })));
    expect(await createNotifySender(WHATSAPP, refused.fetchFn).send('x')).toBe(false);
    const down = recorder(() => Promise.reject(new Error('ECONNREFUSED')));
    expect(await createNotifySender(WHATSAPP, down.fetchFn).send('x')).toBe(false);
  });

  it('marks the message read, refreshes the dots and pauses after the answer', async () => {
    const { calls, fetchFn } = recorder();
    const timer = manualRepeat();
    const notify = createNotifySender(WHATSAPP, fetchFn, timer.repeat);
    const dots = notify.typing('m1');
    timer.fire();
    dots.stop();
    timer.fire();
    await notify.send('Answer');
    await dots.settle();
    expect(timer.isStopped()).toBe(true);
    expect(calls.map((call) => call.body.presence ?? 'send')).toEqual([
      'typing',
      'typing',
      'send',
      'pause',
    ]);
    expect(calls[0]?.body.read_message_id).toBe('m1');
  });

  it('never makes the answer wait for a slow typing call', async () => {
    let release: (() => void) | undefined;
    const slow = new Promise<Response>((resolve) => {
      release = () => resolve(new Response('{}'));
    });
    const { calls, fetchFn } = recorder(() =>
      calls.length === 1 ? slow : Promise.resolve(new Response('{}')),
    );
    const notify = createNotifySender(WHATSAPP, fetchFn, manualRepeat().repeat);
    const dots = notify.typing('m1');
    dots.stop();
    expect(await notify.send('Answer')).toBe(true);
    const settled = dots.settle();
    release?.();
    await settled;
    expect(calls.map((call) => call.body.presence ?? 'send')).toEqual(['typing', 'send', 'pause']);
  });
});
