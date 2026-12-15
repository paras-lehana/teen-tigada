import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { planLink } from '../../core/plans/plan-id.js';
import { ok } from '../../core/result.js';
import type { BrainDeps } from '../assistant/brain.js';
import { type PlanStore, createPlanStore } from '../plans/plan-store.js';
import { createShieldLog } from '../assistant/shield-log.js';
import type { WhatsAppConfig } from '../config-services.js';
import { createJobRunner } from '../genai/job-runner.js';
import { createOfflineLlmClient } from '../genai/llm-client.js';
import type { SarvamClient } from '../voice/sarvam.js';
import { type InboundMessage, createWhatsAppDoor } from '../whatsapp/door.js';
import { groupText, provenanceLine, questionIn } from '../whatsapp/format.js';
import type { NotifySender } from '../whatsapp/notify.js';
import { START_MS, TEST_NONCE, collectLogs } from './helpers.js';

const GROUP = '120363000000000001@g.us';
const SELF = '919999999999';
const WHATSAPP: WhatsAppConfig = {
  notifyUrl: 'http://notify-service:8000',
  notifyKey: 'app-key-for-tests',
  account: 'default',
  groupId: GROUP,
  groupAlias: 'team-room',
  selfNumber: SELF,
  inboundSecret: 'secret-for-tests-0123456789',
  dailyAnswers: 2,
};

function brainDeps(plans: PlanStore): BrainDeps {
  const llm = createOfflineLlmClient();
  const { logger } = collectLogs();
  return {
    llm,
    plannerLlm: llm,
    runner: createJobRunner({ llm, newNonce: () => TEST_NONCE, logger }),
    newNonce: () => TEST_NONCE,
    logger,
    shield: createShieldLog(() => START_MS),
    plans,
  };
}

interface FakeNotify extends NotifySender {
  readonly sent: string[];
  readonly events: string[];
}

function fakeNotify(): FakeNotify {
  const sent: string[] = [];
  const events: string[] = [];
  return {
    sent,
    events,
    send(text) {
      events.push('send');
      sent.push(text);
      return Promise.resolve(true);
    },
    typing(id) {
      events.push(`typing:${id}`);
      return {
        stop: () => events.push('stop'),
        settle: () => {
          events.push('pause');
          return Promise.resolve();
        },
      };
    },
  };
}

function fakeVoice(heard: string): SarvamClient {
  return {
    configured: true,
    transcribe: () => Promise.resolve(ok(heard)),
    speak: () => Promise.resolve(ok('')),
  };
}

function doorWith(
  voice: SarvamClient = fakeVoice(''),
  plans: PlanStore = createPlanStore({ now: () => START_MS }),
) {
  const notify = fakeNotify();
  const door = createWhatsAppDoor({
    whatsapp: WHATSAPP,
    brain: brainDeps(plans),
    notify,
    voice,
    now: () => START_MS,
    siteUrl: 'https://example.test',
  });
  return { door, notify };
}

let seq = 0;
function message(text: string, extra: Partial<InboundMessage> = {}): InboundMessage {
  seq += 1;
  return {
    message_id: `m${String(seq)}`,
    from: '917700000000',
    name: 'Riya Sharma',
    chat_id: GROUP,
    type: 'text',
    text,
    ...extra,
  };
}

describe('questionIn', () => {
  it.each([
    ['Trishund, plan a fest', 'plan a fest'],
    ['*Trishund AI*, rain drill', 'rain drill'],
    ['त्रिशुंड, बजट देखो', 'बजट देखो'],
    ['Trishund aisle decor?', 'aisle decor?'],
    ['Tigada, plan a fest', 'plan a fest'],
    ['hey tigada: budget risk', 'budget risk'],
    ['*Tigada* rain drill', 'rain drill'],
    ['तिगाड़ा बजट बताओ', 'बजट बताओ'],
    ['@919999999999 plan a fest', 'plan a fest'],
    ['@919999999999 Tigada, what if it rains?', 'what if it rains?'],
    ['lunch at 1?', 'lunch at 1?'],
    ['Tigadaa is a nice name', 'Tigadaa is a nice name'],
    ['Trishund', 'What can you do?'],
    ['Tigada', 'What can you do?'],
  ])('%s → %s', (text, question) => {
    expect(questionIn(text)).toBe(question);
  });

  it('skips a message with no words: an emoji, punctuation or nothing', () => {
    for (const text of ['👍', '🙏🎉', '!!!', '...', '', '   '])
      expect(questionIn(text)).toBeUndefined();
  });
});

describe('groupText', () => {
  it('names the asker, shows the card and offers copyable follow-ups', () => {
    const text = groupText({
      askerName: 'Riya',
      reply: {
        reply: 'Here is the risk.',
        card: { title: 'Budget risk', lines: ['Within budget in 80% of runs.'] },
        suggestions: ['Run a rain drill'],
        provenance: { source: 'gemini', model: 'gemini-3.1-flash-lite', latencyMs: 1234 },
      },
    });
    expect(text).toContain('*Trishund* → Riya');
    expect(text).toContain('*Budget risk*\n• Within budget in 80% of runs.');
    expect(text).toContain('› Run a rain drill');
    expect(text).toContain('_Answered with gemini-3.1-flash-lite in 1.2 s._');
  });

  it('says when the offline rules or the shield answered', () => {
    expect(provenanceLine({ source: 'offline', reason: 'quota' })).toContain('built-in rules');
    expect(provenanceLine({ source: 'offline', reason: 'rejected' })).toContain('shield');
  });
});

describe('createWhatsAppDoor', () => {
  it('skips other chats, the number itself and messages with no words, saying why', async () => {
    const { door, notify } = doorWith();
    const cases: readonly [InboundMessage, string][] = [
      [message('hi', { chat_id: '120363999999999999@g.us' }), 'other_chat'],
      [message('hi', { event: 'owner_reply' }), 'own_message'],
      [message('hi', { from_me: true }), 'own_message'],
      [message('hi', { from: SELF }), 'own_message'],
      [message('', { type: 'image' }), 'not_text'],
      [message('👍', { type: 'reaction' }), 'not_text'],
      [message('🙏'), 'no_words'],
    ];
    for (const [inbound, reason] of cases) {
      expect(await door.handle(inbound)).toEqual({ outcome: 'ignored', reason });
    }
    expect(notify.events).toEqual([]);
  });

  it('answers any message with words from a person, no name needed', async () => {
    const { door, notify } = doorWith();
    expect(await door.handle(message('what can you do?'))).toEqual({ outcome: 'answered' });
    expect(
      await door.handle(message('https://example.test is our venue', { type: 'link_preview' })),
    ).toEqual({
      outcome: 'answered',
    });
    expect(notify.sent).toHaveLength(2);
  });

  it('shows typing, stops it before the answer and pauses after it', async () => {
    const { door, notify } = doorWith();
    expect(await door.handle(message('Trishund, what can you do?'))).toEqual({
      outcome: 'answered',
    });
    expect(notify.events).toEqual([`typing:m${String(seq)}`, 'stop', 'send', 'stop', 'pause']);
    expect(notify.sent[0]).toContain('*Trishund* → Riya');
  });

  it('keeps to the daily cap and says so once', async () => {
    const { door, notify } = doorWith();
    for (let i = 0; i < 2; i += 1) await door.handle(message('hi'));
    expect(await door.handle(message('hi'))).toEqual({ outcome: 'limited' });
    expect(await door.handle(message('hi'))).toEqual({ outcome: 'limited' });
    expect(notify.sent).toHaveLength(3);
    expect(notify.sent[2]).toContain('https://example.test');
  });

  it('answers a voice note and shows what it heard; a silent one is skipped', async () => {
    const { door, notify } = doorWith(fakeVoice('what can you do'));
    const voice = message('', { type: 'voice', media_b64: 'T2dnUw==', media_mime: 'audio/ogg' });
    expect(await door.handle(voice)).toEqual({ outcome: 'answered' });
    expect(notify.sent[0]).toContain('_Heard:_ “what can you do”');
    const { door: other } = doorWith(fakeVoice('…'));
    expect(await other.handle(message('', { type: 'voice', media_b64: 'T2dnUw==' }))).toEqual({
      outcome: 'ignored',
      reason: 'unheard',
    });
    expect(await other.handle(message('', { type: 'voice' }))).toEqual({
      outcome: 'ignored',
      reason: 'unheard',
    });
  });

  it('plans on the server, then builds on that plan', async () => {
    const { door, notify } = doorWith();
    const date = addDaysIso('2026-12-09', 60);
    await door.handle(message(`plan a birthday party on ${date} for 40 people, budget 60000`));
    expect(notify.sent[0]).toContain('Birthday party');
    expect(notify.sent[0]).toContain('40 guests');
    await door.handle(message('what if 10 more guests come?'));
    expect(notify.sent[1]).toContain('*What changes*');
  });

  it('names the plan’s ID and website link, and picks the plan up after a restart', async () => {
    const plans = createPlanStore({ now: () => START_MS });
    const { door, notify } = doorWith(fakeVoice(''), plans);
    const date = addDaysIso('2026-12-09', 60);
    await door.handle(message(`plan a birthday party on ${date} for 40 people, budget 60000`));
    const id = /\*Plan ID:\* (TT-\S+)/.exec(notify.sent[0] ?? '')?.[1] ?? '';
    expect(notify.sent[0]).toContain(planLink(id));
    const restarted = doorWith(fakeVoice(''), plans);
    await restarted.door.handle(message('what if 10 more guests come?'));
    expect(restarted.notify.sent[0]).toContain('*What changes*');
    expect(plans.read(id)?.shared.event.guests).toBe(50);
  });
});
