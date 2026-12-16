/**
 * The assistant's cards on real engine results: within the card limits, figures copied from the
 * engine, and the tone that matches the result. Expected values come from the engines.
 */
import { describe, expect, it } from 'vitest';
import {
  blockLine,
  passportCard,
  planCard,
  realityCard,
  riskCard,
  whatIfCard,
} from '../assistant/cards.js';
import { drillCard, planBName } from '../assistant/cards-drill.js';
import {
  arenaCard,
  kitCard,
  kitPieceIn,
  kitText,
  rulesCard,
  tasksCard,
} from '../assistant/cards-more.js';
import { formatInr } from '../format.js';
import { RULE_CHECKS } from '../planner/check-catalogue.js';
import { reviewPlan } from '../planner/checks.js';
import { MAX_ASSISTANT_REPLY_CHARS, type ToolCard, toolCardSchema } from '../schemas/assistant.js';
import { scorePlan } from '../tools/arena.js';
import { defaultAssumptions, simulateBudget } from '../tools/budget-risk.js';
import { runDrill } from '../tools/drills/drills.js';
import { buildEventKit } from '../tools/event-kit.js';
import { realityCheck } from '../tools/reality/reality-check.js';
import { taskAlerts, tasksFromPlan } from '../tools/tasks.js';
import { whatIfReport } from '../tools/what-if/what-if-report.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const EVENT = eventOf({
  eventType: 'college_fest',
  guests: 300,
  budget: 200_000,
  venue: 'outdoor',
});
const PLAN = goodPlan(EVENT);

/** Every card must pass the reply schema the website reads. */
const valid = (card: ToolCard): ToolCard => toolCardSchema.parse(card);

describe('plan cards', () => {
  it('says how many fix rounds only when it knows, and a first-draft approval in words', () => {
    const verdictOf = (rounds?: number): string | undefined =>
      planCard(EVENT, PLAN, { verdict: 'approved', issues: [] }, rounds).lines[0];
    expect(verdictOf(1)).toBe('Approved by the Devil’s Advocate after 1 fix round.');
    expect(verdictOf(0)).toBe('Approved by the Devil’s Advocate on the first draft.');
    expect(verdictOf()).toBe('Approved by the Devil’s Advocate.');
  });

  it('keeps the minutes of a block, so a half hour never reads as a whole one', () => {
    expect(blockLine({ start: '18:30', end: '19:00', title: 'Guests arrive' })).toBe(
      '6:30 PM–7:00 PM Guests arrive',
    );
    expect(blockLine({ start: '09:05', end: '12:00', title: 'Setup' })).toBe(
      '9:05 AM–12:00 PM Setup',
    );
  });

  it('shows the verdict, the day and the money', () => {
    const card = valid(planCard(EVENT, PLAN, { verdict: 'approved', issues: [] }, 2));
    expect(card.tone).toBe('ok');
    expect(card.lines[0]).toContain('after 2 fix rounds');
    expect(card.lines.join(' ')).toContain(formatInr(EVENT.budget));
  });

  it('turns a what-if, the budget risk, the reality check and the passport into cards', () => {
    const said = 'make it 350 guests';
    const whatIf = whatIfReport({ said, event: EVENT, plan: PLAN, today: TODAY });
    expect(valid(whatIfCard(whatIf)).title).toBe('What changes');
    const report = simulateBudget(EVENT.budget, defaultAssumptions(EVENT, PLAN));
    expect(valid(riskCard(report)).lines[1]).toContain(formatInr(EVENT.budget));
    const check = realityCheck(EVENT, TODAY, PLAN);
    expect(valid(realityCard(check)).lines.at(-1)).toBe(check.notice);
    const passport = valid(
      passportCard('FP-1A2B3C4D5E', [{ name: 'Budget', passed: false, note: 'off' }]),
    );
    expect(passport).toMatchObject({ title: 'Plan passport FP-1A2B3C4D5E', tone: 'warn' });
  });

  it('puts the weather first and the notice last, links the source and takes the worse tone', () => {
    const check = realityCheck(EVENT, TODAY, PLAN);
    const weather = {
      lines: ['Forecast for Delhi: 8–19°C.', 'Rain is likely.'],
      tone: 'risk' as const,
    };
    const card = valid(
      realityCard(check, weather, { label: 'Open-Meteo', url: 'https://open-meteo.com/' }),
    );
    expect(card.lines.slice(0, 2)).toEqual(weather.lines);
    expect(card.lines.at(-1)).toBe(check.notice);
    expect(card.lines.length).toBeLessThanOrEqual(12);
    expect(card).toMatchObject({ tone: 'risk', link: { url: 'https://open-meteo.com/' } });
    const many = {
      lines: Array.from({ length: 14 }, (_, i) => `Line ${String(i)}.`),
      tone: 'ok' as const,
    };
    expect(valid(realityCard(check, many)).lines).toEqual([
      ...many.lines.slice(0, 11),
      check.notice,
    ]);
    expect(
      toolCardSchema.safeParse({ ...card, link: { label: 'x', url: 'javascript:alert(1)' } })
        .success,
    ).toBe(false);
  });
});

describe('day-of cards', () => {
  it('shows a drill as knock-on effects and exactly three steps', () => {
    const result = runDrill(EVENT, PLAN, { disruption: 'heavy_rain' }, TODAY);
    const card = valid(drillCard(result));
    expect(card.title).toBe(`Plan B · ${planBName(result)}`);
    expect(card.title).not.toMatch(/Plan B · Plan B/);
    expect(card.lines.filter((line) => line.startsWith('Step '))).toHaveLength(3);
    expect(card.tone).toBe(result.issues.length === 0 ? 'ok' : 'warn');
  });

  it('lists the tasks soonest first and flags approvals', () => {
    const tasks = tasksFromPlan(EVENT, PLAN, TODAY);
    const card = valid(tasksCard(tasks, taskAlerts(tasks, TODAY)));
    expect(card.title).toBe(`Tasks · ${String(tasks.length)}`);
    const dated = card.lines.filter((line) => line.includes(' · '));
    expect(dated.length).toBeGreaterThan(0);
    if (tasks.some((task) => task.needsApproval))
      expect(card.lines.join(' ')).toContain('needs approval');
  });

  it('pairs the trio with Solo on the same rules, or says Solo had nothing', () => {
    const trio = scorePlan(EVENT, PLAN, TODAY);
    const overspent = {
      ...PLAN,
      budget: PLAN.budget.map((line) => ({ ...line, amount: line.amount * 2 })),
    };
    const solo = scorePlan(EVENT, overspent, TODAY);
    const card = valid(arenaCard(trio, solo, 1));
    expect(card.lines[0]).toContain('1 fix round)');
    expect(card.lines.join(' ')).toContain(`Solo overspends by ${formatInr(solo.overspend)}`);
    expect(card.lines.at(-1)).toContain(String(RULE_CHECKS.length));
    expect(valid(arenaCard(trio, undefined, 0)).tone).toBe('warn');
  });
});

describe('the event kit', () => {
  const kit = buildEventKit(EVENT, PLAN, { today: TODAY });

  it.each([
    ['write the invite', 'invite'],
    ['sponsor email please', 'sponsor'],
    ['poster text', 'poster'],
    ['how many volunteers', 'volunteers'],
    ['registration form', 'registration'],
    ['anything', 'invite'],
  ] as const)('%s → %s', (words, piece) => {
    expect(kitPieceIn(words)).toBe(piece);
  });

  it('keeps each piece whole and within one reply', () => {
    expect(kitText(kit, 'invite')).toBe(kit.invite);
    expect(kitText(kit, 'sponsor')).toContain(kit.sponsorEmail.subject);
    for (const piece of ['poster', 'volunteers', 'registration'] as const) {
      expect(kitText(kit, piece).length).toBeLessThanOrEqual(MAX_ASSISTANT_REPLY_CHARS);
    }
    expect(valid(kitCard(kit)).lines[1]).toContain('Bronze');
  });
});

describe('rulesCard', () => {
  it('lists the rules by group, or the reasons a plan was sent back', () => {
    const rules = valid(rulesCard(undefined));
    expect(rules.lines.map((line) => line.split(':')[0])).toEqual([
      'Code, not the AI, has the last word on money, dates and times.',
      'Money',
      'Time',
      'Tasks',
    ]);
    const late = { ...EVENT, startTime: '21:30' };
    const issues = reviewPlan(late, PLAN, TODAY);
    const sentBack = valid(rulesCard({ verdict: 'send_back', issues }));
    expect(sentBack.lines).toEqual(issues.map((issue) => issue.message).slice(0, 12));
  });
});
