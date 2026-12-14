/**
 * The WhatsApp sender: messages and "typing…" dots in the team group through the notify service.
 *
 * Responsibility: post a text to the group by its alias, and keep the typing dots up while the
 * assistant thinks (refreshed every 8 seconds, because WhatsApp drops them after about 25). The
 * answer never waits for the dots: `stop` only raises a flag, the message goes at once, and
 * `settle` sends "pause" after it so the dots end last. Every call is best effort with a timeout;
 * a failed typing call never blocks an answer. Boundary: no reading of messages (WhatAsk hands
 * them in); the app key travels in a header and is never logged.
 */
import type { WhatsAppConfig } from '../config-services.js';

/** WhatsApp hides the dots after about 25 seconds; a refresh every 8 keeps them up. */
export const TYPING_REFRESH_MS = 8_000;
const SEND_TIMEOUT_MS = 20_000;
const PRESENCE_TIMEOUT_MS = 6_000;

export interface NotifySender {
  /** Sends one text to the group; false when notify refused or could not be reached. */
  send(text: string): Promise<boolean>;
  /** Starts the dots (and marks the asker's message read); call `stop` then `settle`. */
  typing(readMessageId: string): TypingDots;
}

export interface TypingDots {
  /** Stops refreshing at once; never waits for a call in flight. */
  stop(): void;
  /** After the answer went out: waits for a call in flight, then sends "pause". */
  settle(): Promise<void>;
}

/** Starts a repeating timer and returns its stop; injected so tests need not wait. */
export type RepeatEvery = (run: () => void, ms: number) => () => void;

const realRepeat: RepeatEvery = (run, ms) => {
  const handle = setInterval(run, ms);
  return () => {
    clearInterval(handle);
  };
};

/**
 * A sender for the configured group.
 * @example
 * const notify = createNotifySender(config.services.whatsapp, fetch);
 * const dots = notify.typing(messageId); await notify.send('Hi!'); dots.stop(); await dots.settle();
 */
export function createNotifySender(
  whatsapp: WhatsAppConfig,
  fetchFn: typeof fetch,
  repeat: RepeatEvery = realRepeat,
): NotifySender {
  const post = async (path: string, body: object, timeoutMs: number): Promise<boolean> => {
    try {
      const response = await fetchFn(`${whatsapp.notifyUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Key': whatsapp.notifyKey },
        body: JSON.stringify({ account: whatsapp.account, ...body }),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      return response.ok;
    } catch {
      return false;
    }
  };
  const to = `group:${whatsapp.groupAlias}`;
  const presence = (state: 'typing' | 'pause', readMessageId = ''): Promise<boolean> =>
    post(
      '/whatsapp/presence',
      { to, presence: state, read_message_id: readMessageId },
      PRESENCE_TIMEOUT_MS,
    );

  return {
    send: (text) => post('/whatsapp/send', { to, message: text }, SEND_TIMEOUT_MS),
    typing(readMessageId) {
      let inFlight: Promise<boolean> = presence('typing', readMessageId);
      let stopped = false;
      const cancel = repeat(() => {
        if (!stopped) inFlight = presence('typing');
      }, TYPING_REFRESH_MS);
      return {
        stop() {
          stopped = true;
          cancel();
        },
        async settle() {
          await inFlight;
          await presence('pause');
        },
      };
    },
  };
}
