/**
 * Tests for code's last word on a Plan B a model wrote for the words.
 *
 * Responsibility: words whose every figure is in the facts are put on code's plan (the schedule,
 * money and rules' review stay code's, the guests' message moves last); a made-up time or rupee
 * amount, a phone number, a link, a missing or doubled recipient, or a change code cannot make
 * is refused; one change code can make is applied and the words are checked against the new
 * times; the prompt fences the message with personal details removed. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import type { PlanBMade, PlanBWords } from '../schemas/plan-b.js';
import { readSituation, situationDrill } from '../tools/drills/drills.js';
import { type PlanBAsk, acceptPlanB, customDrill } from '../tools/drills/plan-b-check.js';
import { codePlanLines, planBFacts } from '../tools/drills/plan-b-facts.js';
import { planBPrompt } from '../tools/drills/plan-b-prompt.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const EVENT = eventOf({ eventType: 'birthday_party', guests: 50 });
const PLAN = goodPlan(EVENT);
const SAID = 'the birthday boy is 45 minutes late and the cake fell';
const READ = readSituation(SAID);
const BASE = situationDrill(EVENT, PLAN, READ, TODAY);
if (BASE === undefined) throw new Error('the words name a Plan B');
const ASK: PlanBAsk = {
  event: EVENT,
  plan: PLAN,
  today: TODAY,
  locks: new Set(),
  base: BASE,
  details: READ.input ?? READ.details,
};
const MADE: PlanBMade = { kind: 'custom', model: 'model-a' };

const TO_GUESTS = {
  to: 'Guests',
  text: 'Dinner is served first, at 7:45 PM; the cake follows at 8:45 PM.',
} as const;
const TO_VOLUNTEERS = {
  to: 'Volunteers',
  text: 'Please serve starters now and keep the guests comfortable.',
} as const;
const WORDS: PlanBWords = {
  title: 'The birthday boy is late and the cake fell',
  cascade: [
    '"Cake cutting" at 7:45 PM cannot happen as planned.',
    'Guests wait for dinner while a new cake is found.',
  ],
  recovery: [
    'Serve starters now and call the birthday boy.',
    'Serve "Dinner" first at 7:45 PM, then cut the new cake at 8:45 PM.',
    'Ask a family helper to fetch a small cake from the nearest bakery.',
  ],
  messages: [TO_GUESTS, TO_VOLUNTEERS],
};

function withStep(step: string): PlanBWords {
  return { ...WORDS, recovery: [WORDS.recovery[0] ?? '', step, WORDS.recovery[2] ?? ''] };
}

describe('acceptPlanB', () => {
  it('reads the words as partly covered by the guest-of-honour drill', () => {
    expect(READ.fit).toBe('partial');
    expect(BASE.made).toEqual({ kind: 'closest', reason: 'unavailable' });
  });

  it('puts grounded words on code’s plan, the guests’ message last', () => {
    const made = acceptPlanB(ASK, WORDS, MADE);
    if (!made.ok) throw new Error(made.error);
    expect(made.value.title).toBe(`Plan B: ${WORDS.title}`);
    expect(made.value.recovery).toHaveLength(3);
    expect(made.value.messages.map((message) => message.to)).toEqual(['Volunteers', 'Guests']);
    expect(made.value.after).toEqual(BASE.after);
    expect(made.value.budgetMoves).toEqual(BASE.budgetMoves);
    expect(made.value.made).toEqual(MADE);
  });

  it.each([
    ['a made-up time', withStep('Cut the cake at 9:15 PM.'), 'figures'],
    ['a made-up amount', withStep('Spend ₹7,777 on a new cake.'), 'figures'],
    ['a phone number', withStep('Call the bakery on 9876543210.'), 'personal'],
    ['a link', withStep('Order a cake from www.cakes.example.com now.'), 'link'],
    ['no message for the guests', { ...WORDS, messages: [TO_VOLUNTEERS] }, 'guests'],
    ['two for the guests', { ...WORDS, messages: [TO_GUESTS, TO_GUESTS] }, 'recipients'],
    ['a change that is not about the programme', { ...WORDS, change: 'budget 1 lakh' }, 'change'],
    ['a change code cannot read', { ...WORDS, change: 'make it lovely' }, 'change'],
  ] as const)('refuses %s', (_what, words, reason) => {
    expect(acceptPlanB(ASK, { ...words, messages: [...words.messages] }, MADE)).toEqual({
      ok: false,
      error: reason,
    });
  });

  it('applies one change and checks the words against the new times', () => {
    const moved: PlanBWords = {
      ...withStep('Serve "Dinner" at 7:30 PM, while the cake is replaced.'),
      change: 'move dinner to 7:30 pm',
    };
    const made = acceptPlanB(ASK, moved, MADE);
    if (!made.ok) throw new Error(made.error);
    expect(made.value.after.find((item) => item.title === 'Dinner')?.start).toBe('19:30');
    const { change: _change, ...unchanged } = moved;
    expect(acceptPlanB(ASK, unchanged, MADE).ok).toBe(false);
  });

  it('keeps code’s Plan B when the words are short of a step', () => {
    const short = { ...WORDS, recovery: WORDS.recovery.slice(0, 2) };
    expect(customDrill(BASE, short, MADE)).toBe(BASE);
  });
});

describe('planBPrompt', () => {
  it('fences the facts, code’s Plan B and the message, without personal details', () => {
    const prompt = planBPrompt(
      {
        facts: planBFacts({ event: EVENT, base: BASE, details: READ.details }),
        codePlan: codePlanLines(BASE),
        message: `${SAID}, call me on 9876543210`,
      },
      'a1b2c3d4',
    );
    expect(prompt.user).toContain('<<<FACTS_a1b2c3d4>>>');
    expect(prompt.user).toContain('<<<CODE_PLAN_a1b2c3d4>>>');
    expect(prompt.user).toContain('[PHONE]');
    expect(prompt.user).not.toContain('9876543210');
    expect(prompt.system).toContain('the last one to Guests');
  });
});
