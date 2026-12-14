/**
 * The WhatsApp door: the team group's questions answered by the same assistant as the website.
 *
 * Responsibility: take one message WhatAsk handed in, keep only the configured group's messages
 * that start with the assistant's name or reply to it (a voice note is transcribed first and must
 * start with the name too), keep today's answers under the daily cap (one polite line when it is
 * reached), show typing dots while the assistant thinks, send the answer, and remember the group's
 * thread and plan so a follow-up ("what if 50 more come?") works. Answers go one at a time, in
 * order. Boundary: the answer itself is the brain's; sending is notify.ts's; nothing is stored on
 * disk and message text is never logged.
 */
import { z } from 'zod';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import { type AssistantTurn, MAX_ASSISTANT_HISTORY } from '../../core/schemas/assistant.js';
import { clipText } from '../../core/text.js';
import { type BrainDeps, converse } from '../assistant/brain.js';
import { type ChatMemory, EMPTY_MEMORY } from '../assistant/types.js';
import type { WhatsAppConfig } from '../config-services.js';
import type { SarvamClient } from '../voice/sarvam.js';
import { groupText, questionIn } from './format.js';
import type { NotifySender } from './notify.js';

/** A voice note of three minutes is about 2 MB as base64. */
export const MAX_INBOUND_AUDIO_CHARS = 2_900_000;
const TURN_CHARS = 2_000;

/** One message as WhatAsk forwards it (extra fields are allowed and ignored). */
export const inboundSchema = z.object({
  event: z.string().max(40).optional(),
  message_id: z.string().min(1).max(160),
  from: z.string().regex(/^\d{6,15}$/),
  name: z.string().max(120).nullish(),
  chat_id: z.string().max(80),
  type: z.string().max(30),
  text: z.string().max(8_000).nullish(),
  quoted_author: z.string().max(20).nullish(),
  media_b64: z.string().max(MAX_INBOUND_AUDIO_CHARS).nullish(),
  media_mime: z.string().max(80).nullish(),
});
export type InboundMessage = z.infer<typeof inboundSchema>;

export type DoorOutcome = 'answered' | 'ignored' | 'limited' | 'failed';

export interface DoorDeps {
  readonly whatsapp: WhatsAppConfig;
  readonly brain: BrainDeps;
  readonly notify: NotifySender;
  readonly voice: SarvamClient;
  readonly now: () => number;
  /** The site's address, named in the daily-limit line. */
  readonly siteUrl: string;
}

export interface WhatsAppDoor {
  /** Answers one message (queued behind earlier ones) and says what happened. */
  handle(message: InboundMessage): Promise<DoorOutcome>;
}

interface Asked {
  readonly question: string;
  readonly transcript?: string;
}

interface GroupState {
  memory: ChatMemory;
  history: AssistantTurn[];
  day: string;
  answers: number;
  warned: boolean;
}

const VOICE_TYPES: ReadonlySet<string> = new Set(['voice', 'audio']);

function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * The door for the configured group.
 * @example
 * const door = createWhatsAppDoor({ whatsapp, brain, notify, voice, now: Date.now, siteUrl });
 * await door.handle(inboundSchema.parse(body)); // 'answered'
 */
export function createWhatsAppDoor(deps: DoorDeps): WhatsAppDoor {
  const { whatsapp, notify } = deps;
  const state: GroupState = {
    memory: EMPTY_MEMORY,
    history: [],
    day: '',
    answers: 0,
    warned: false,
  };
  let queue: Promise<unknown> = Promise.resolve();

  const askedIn = async (message: InboundMessage): Promise<Asked | undefined> => {
    const repliesToUs =
      whatsapp.selfNumber !== undefined && message.quoted_author === whatsapp.selfNumber;
    if (!VOICE_TYPES.has(message.type)) {
      const question = questionIn(message.text ?? '', repliesToUs);
      return question === undefined ? undefined : { question };
    }
    const media = message.media_b64 ?? '';
    if (media === '' || !deps.voice.configured) return undefined;
    const audio = Uint8Array.from(Buffer.from(media, 'base64'));
    const heard = await deps.voice.transcribe(audio, message.media_mime ?? 'audio/ogg');
    if (!heard.ok) return undefined;
    const question = questionIn(heard.value, repliesToUs);
    return question === undefined ? undefined : { question, transcript: heard.value };
  };

  /** True when today's allowance still has room; the first refusal of the day says so once. */
  const withinCap = async (today: string): Promise<boolean> => {
    if (state.day !== today) Object.assign(state, { day: today, answers: 0, warned: false });
    if (state.answers < whatsapp.dailyAnswers) {
      state.answers += 1;
      return true;
    }
    if (!state.warned) {
      state.warned = true;
      await notify.send(
        `That is all the answers the team room has for today. Ask again tomorrow, or use the site: ${deps.siteUrl}`,
      );
    }
    return false;
  };

  const answer = async (message: InboundMessage): Promise<DoorOutcome> => {
    if (message.event === 'owner_reply' || message.chat_id !== whatsapp.groupId) return 'ignored';
    const asked = await askedIn(message);
    if (asked === undefined) return 'ignored';
    const today = localDate(deps.now(), INDIA_TIME_ZONE);
    if (!(await withinCap(today))) return 'limited';
    const dots = notify.typing(message.message_id);
    try {
      const asker = firstName(message.name);
      const result = await converse(deps.brain, {
        message: asked.question,
        history: state.history,
        memory: state.memory,
        source: 'whatsapp',
        today,
      });
      const text = groupText({
        reply: result.reply,
        askerName: asker,
        ...(asked.transcript === undefined ? {} : { transcript: asked.transcript }),
      });
      dots.stop();
      const sent = await notify.send(text);
      state.memory = result.memory;
      state.history = [
        ...state.history,
        { role: 'user' as const, text: clipText(`${asker}: ${asked.question}`, TURN_CHARS) },
        { role: 'assistant' as const, text: clipText(result.reply.reply, TURN_CHARS) },
      ].slice(-MAX_ASSISTANT_HISTORY);
      return sent ? 'answered' : 'failed';
    } finally {
      dots.stop();
      await dots.settle();
    }
  };

  return {
    handle(message) {
      const turn = queue.then(() => answer(message));
      queue = turn.catch(() => undefined);
      return turn;
    },
  };
}
