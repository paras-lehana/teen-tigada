import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { ok } from '../../core/result.js';
import type { BrainDeps } from '../assistant/brain.js';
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

function brainDeps(): BrainDeps {
  const llm = createOfflineLlmClient();
  const { logger } = collectLogs();
  return {
    llm,
    plannerLlm: llm,
    runner: createJobRunner({ llm, newNonce: () => TEST_NONCE, logger }),
    newNonce: () => TEST_NONCE,
    logger,
    shield: createShieldLog(() => START_MS),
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

function doorWith(voice: SarvamClient = fakeVoice('')) {
  const notify = fakeNotify();
  const door = createWhatsAppDoor({
    whatsapp: WHATSAPP,
    brain: brainDeps(),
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
    ['Tigada, plan a fest', 'plan a fest'],
    ['@Tigada what can you do?', 'what can you do?'],
    ['hey tigada: budget risk', 'budget risk'],
    ['*Tigada* rain drill', 'rain drill'],
    ['तिगाड़ा बजट बताओ', 'बजट बताओ'],
    ['Tigada', 'What can you do?'],
  ])('%s → %s', (text, question) => {
    expect(questionIn(text, false)).toBe(question);
  });

  it('ignores messages that do not name it, unless they reply to it', () => {
    expect(questionIn('lunch at 1?', false)).toBeUndefined();
    expect(questionIn('Tigadaa is a nice name', false)).toBeUndefined();
    expect(questionIn('and with 50 more?', true)).toBe('and with 50 more?');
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
    expect(text).toContain('*Tigada* → Riya');
    expect(text).toContain('*Budget risk*\n• Within budget in 80% of runs.');
    expect(text).toContain('› Tigada Run a rain drill');
    expect(text).toContain('_Answered with gemini-3.1-flash-lite in 1.2 s._');
  });

  it('says when the offline rules or the shield answered', () => {
    expect(provenanceLine({ source: 'offline', reason: 'quota' })).toContain('built-in rules');
    expect(provenanceLine({ source: 'offline', reason: 'rejected' })).toContain('shield');
  });
});

describe('createWhatsAppDoor', () => {
  it('ignores other chats, unnamed messages and the owner typing on the phone', async () => {
    const { door, notify } = doorWith();
    expect(await door.handle(message('Tigada hi', { chat_id: '120363999999999999@g.us' }))).toBe(
      'ignored',
    );
    expect(await door.handle(message('see you at 5'))).toBe('ignored');
    expect(await door.handle(message('Tigada hi', { event: 'owner_reply' }))).toBe('ignored');
    expect(notify.events).toEqual([]);
  });

  it('shows typing, stops it before the answer and pauses after it', async () => {
    const { door, notify } = doorWith();
    expect(await door.handle(message('Tigada, what can you do?'))).toBe('answered');
    expect(notify.events).toEqual([`typing:m${String(seq)}`, 'stop', 'send', 'stop', 'pause']);
    expect(notify.sent[0]).toContain('*Tigada* → Riya');
  });

  it('answers a reply to its own message without the name', async () => {
    const { door } = doorWith();
    expect(await door.handle(message('what can you do?', { quoted_author: SELF }))).toBe(
      'answered',
    );
  });

  it('keeps to the daily cap and says so once', async () => {
    const { door, notify } = doorWith();
    for (let i = 0; i < 2; i += 1) await door.handle(message('Tigada hi'));
    expect(await door.handle(message('Tigada hi'))).toBe('limited');
    expect(await door.handle(message('Tigada hi'))).toBe('limited');
    expect(notify.sent).toHaveLength(3);
    expect(notify.sent[2]).toContain('https://example.test');
  });

  it('answers a voice note that starts with its name and shows what it heard', async () => {
    const { door, notify } = doorWith(fakeVoice('Tigada what can you do'));
    const voice = message('', { type: 'voice', media_b64: 'T2dnUw==', media_mime: 'audio/ogg' });
    expect(await door.handle(voice)).toBe('answered');
    expect(notify.sent[0]).toContain('_Heard:_ “Tigada what can you do”');
    const { door: other } = doorWith(fakeVoice('just a note to the team'));
    expect(await other.handle(message('', { type: 'voice', media_b64: 'T2dnUw==' }))).toBe(
      'ignored',
    );
  });

  it('plans on the server, then builds on that plan', async () => {
    const { door, notify } = doorWith();
    const date = addDaysIso('2026-12-09', 60);
    await door.handle(
      message(`Tigada plan a birthday party on ${date} for 40 people, budget 60000`),
    );
    expect(notify.sent[0]).toContain('Birthday party');
    expect(notify.sent[0]).toContain('40 guests');
    await door.handle(message('Tigada what if 10 more guests come?'));
    expect(notify.sent[1]).toContain('*What changes*');
  });
});
