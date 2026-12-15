/**
 * The WhatsApp door: the team group is the assistant's chat, answered by the same brain as the
 * website.
 *
 * Responsibility: take one message WhatAsk handed in and answer every message with words in the
 * configured group, from anyone but the number itself (a voice note is transcribed first); keep
 * today's answers under the daily cap (one polite line when it is reached), show typing dots while
 * the assistant thinks, send the answer, and remember the group's thread and plan so a follow-up
 * ("what if 50 more come?") works. Answers go one at a time, in order. A message it does not
 * answer comes back with the reason, so the route can log why. Boundary: the answer itself is the
 * brain's; sending is notify.ts's. The group's plan is saved like any other (a restart picks it up
 * again); what people write is never stored or logged.
 */
import { z } from 'zod';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import { type AssistantTurn, MAX_ASSISTANT_HISTORY } from '../../core/schemas/assistant.js';
import { clipText } from '../../core/text.js';
import { type BrainDeps, converse } from '../assistant/brain.js';
import { memoryOf } from '../assistant/saved-plans.js';
import { type ChatMemory, EMPTY_MEMORY } from '../assistant/types.js';
import type { WhatsAppConfig } from '../config-services.js';
import type { PlanStore } from '../plans/plan-store.js';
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
  /** True for the number's own messages, when WhatAsk says so. */
  from_me: z.boolean().nullish(),
  media_b64: z.string().max(MAX_INBOUND_AUDIO_CHARS).nullish(),
  media_mime: z.string().max(80).nullish(),
});
export type InboundMessage = z.infer<typeof inboundSchema>;

/** Why a message got no answer: never its text, so the log stays free of what people wrote. */
export type SkipReason = 'other_chat' | 'own_message' | 'not_text' | 'no_words' | 'unheard';

export type DoorResult =
  | { readonly outcome: 'answered' | 'limited' | 'failed' }
  | { readonly outcome: 'ignored'; readonly reason: SkipReason };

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
  handle(message: InboundMessage): Promise<DoorResult>;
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
/** Types that carry typed words (a message with a link arrives as a link preview). */
const TEXT_TYPES: ReadonlySet<string> = new Set(['text', 'link_preview']);

/** The store's name for the group's current plan. */
const PLACE = 'whatsapp';

/** The plan the group was on before the server restarted, if it is still saved. */
function lastMemory(plans: PlanStore): ChatMemory {
  const id = plans.placeOf(PLACE);
  const saved = id === undefined ? undefined : plans.read(id);
  return saved === undefined ? EMPTY_MEMORY : memoryOf(saved);
}

function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

function skipped(reason: SkipReason): DoorResult {
  return { outcome: 'ignored', reason };
}

/**
 * Why a message is not for the door before reading it, or undefined when it may be answered:
 * another chat, the number's own messages (its phone, its web app or its own answers coming
 * back), or a kind with no words (a photo, a sticker, a reaction).
 */
function notForDoor(message: InboundMessage, whatsapp: WhatsAppConfig): SkipReason | undefined {
  if (message.chat_id !== whatsapp.groupId) return 'other_chat';
  const own =
    message.event === 'owner_reply' ||
    message.from_me === true ||
    message.from === whatsapp.selfNumber;
  if (own) return 'own_message';
  if (!TEXT_TYPES.has(message.type) && !VOICE_TYPES.has(message.type)) return 'not_text';
  return undefined;
}

/**
 * The door for the configured group.
 * @example
 * const door = createWhatsAppDoor({ whatsapp, brain, notify, voice, now: Date.now, siteUrl });
 * await door.handle(inboundSchema.parse(body)); // { outcome: 'answered' }
 */
export function createWhatsAppDoor(deps: DoorDeps): WhatsAppDoor {
  const { whatsapp, notify } = deps;
  const { plans } = deps.brain;
  const state: GroupState = {
    memory: lastMemory(plans),
    history: [],
    day: '',
    answers: 0,
    warned: false,
  };
  let queue: Promise<unknown> = Promise.resolve();

  /** The question in a message with words or a voice note, or why there is none. */
  const askedIn = async (message: InboundMessage): Promise<Asked | SkipReason> => {
    if (!VOICE_TYPES.has(message.type)) {
      const question = questionIn(message.text ?? '');
      return question === undefined ? 'no_words' : { question };
    }
    const media = message.media_b64 ?? '';
    if (media === '' || !deps.voice.configured) return 'unheard';
    const audio = Uint8Array.from(Buffer.from(media, 'base64'));
    const heard = await deps.voice.transcribe(audio, message.media_mime ?? 'audio/ogg');
    if (!heard.ok) return 'unheard';
    const question = questionIn(heard.value);
    return question === undefined ? 'unheard' : { question, transcript: heard.value };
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

  const answer = async (message: InboundMessage): Promise<DoorResult> => {
    const away = notForDoor(message, whatsapp);
    if (away !== undefined) return skipped(away);
    const asked = await askedIn(message);
    if (typeof asked === 'string') return skipped(asked);
    const today = localDate(deps.now(), INDIA_TIME_ZONE);
    if (!(await withinCap(today))) return { outcome: 'limited' };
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
      const { planId } = result.memory;
      if (planId !== undefined && planId !== state.memory.planId) plans.setPlace(PLACE, planId);
      state.memory = result.memory;
      state.history = [
        ...state.history,
        { role: 'user' as const, text: clipText(`${asker}: ${asked.question}`, TURN_CHARS) },
        { role: 'assistant' as const, text: clipText(result.reply.reply, TURN_CHARS) },
      ].slice(-MAX_ASSISTANT_HISTORY);
      return { outcome: sent ? 'answered' : 'failed' };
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
