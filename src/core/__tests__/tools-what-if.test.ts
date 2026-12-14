/**
 * Tests for the what-if engine.
 *
 * Responsibility: every phrasing the brief names, in English and Hinglish, reads into the right
 * change; steps ("50 more", "by 10%") need the current event; unclear text reads as nothing;
 * applying a change validates it, re-checks and repairs the plan, keeps a moved block's length and
 * writes impact lines whose figures come from the plan maths. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { PAST_DATE_MESSAGE, addDaysIso, minutesOfDay } from '../dates.js';
import { formatInr } from '../format.js';
import { sendsBack } from '../planner/checks.js';
import {
  QUIET_HOURS_START,
  budgetTotal,
  amountsByCategory,
  foodFloorTotal,
} from '../planner/plan-math.js';
import { MIN_BUDGET_INR, type EventPlan } from '../schemas/planner.js';
import {
  type PlanChange,
  applyChange,
  parseChange,
  parseClock,
  parseDay,
} from '../tools/what-if/what-if.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

const CURRENT = { guests: 50, budget: 200_000 };
const guests = (count: number): PlanChange => ({ kind: 'guests', guests: count });
const budget = (amount: number): PlanChange => ({ kind: 'budget', budget: amount });
const move = (match: string, start: string): PlanChange => ({ kind: 'move_block', match, start });
const start = (startTime: string): PlanChange => ({ kind: 'start', startTime });
const date = (day: string): PlanChange => ({ kind: 'date', date: day });
const OUTDOOR: PlanChange = { kind: 'venue', venue: 'outdoor' };

const PHRASES: readonly (readonly [string, PlanChange])[] = [
  ['increase guests to 300', guests(300)],
  ['make it 300 guests', guests(300)],
  ['300 log aayenge', guests(300)],
  ['kam se kam 300 log', guests(300)],
  ['guests 250', guests(250)],
  ['budget 2 lakh', budget(200_000)],
  ['Budget ₹1.5L', budget(150_000)],
  ['budget 50k', budget(50_000)],
  ['budget 75,000', budget(75_000)],
  ['kharcha 80 hazaar', budget(80_000)],
  ['move lunch to 1 PM', move('lunch', '13:00')],
  ['shift the DJ to 21:00', move('dj', '21:00')],
  ['lunch ko dopahar 1 baje kar do', move('lunch', '13:00')],
  ['start at 6pm', start('18:00')],
  ['start 18:30', start('18:30')],
  ['shaam 6 baje shuru', start('18:00')],
  ['move it to 7 pm', start('19:00')],
  ['make it outdoor', OUTDOOR],
  ['bahar', OUTDOOR],
  ['open air', OUTDOOR],
  ['indoors', { kind: 'venue', venue: 'indoor' }],
  ['shift to 20 Jan 2027', date('2027-01-20')],
  ['shift to २० Jan 2027', date('2027-01-20')],
  ['move it to 2027-01-20', date('2027-01-20')],
  ['change date to 5 March', date('2027-03-05')],
];

describe('parseChange', () => {
  it.each(PHRASES)('reads "%s"', (text, change) => {
    expect(parseChange(text, TODAY, CURRENT)).toEqual(change);
  });

  it.each([
    ['add 50 guests', guests(100)],
    ['budget kam karo 20k', budget(180_000)],
    ['reduce budget by 10%', budget(180_000)],
    ['50% more guests', guests(75)],
  ] as const)('steps "%s" from the current event, and needs it', (text, change) => {
    expect(parseChange(text, TODAY, CURRENT)).toEqual(change);
    expect(parseChange(text, TODAY)).toBeUndefined();
  });

  it.each(['hello there', 'make it better', 'inside and outside', '', 'budget 10%'])(
    'reads "%s" as nothing',
    (text) => {
      expect(parseChange(text, TODAY, CURRENT)).toBeUndefined();
    },
  );

  it('needs today for a date without a year', () => {
    expect(parseChange('change date to 5 March')).toBeUndefined();
  });
});

describe('parseClock and parseDay', () => {
  it.each([
    ['6.30 p.m.', '18:30'],
    ['noon', '12:00'],
    ['raat 9 baje', '21:00'],
    ['subah 7 baje', '07:00'],
    ['12 am', '00:00'],
    ['21.45', '21:45'],
    ['at 6', undefined],
  ])('clock "%s" → %s', (text, clock) => {
    expect(parseClock(text)).toBe(clock);
  });

  it.each([
    ['5/3/2027', undefined, '2027-03-05'],
    ['31 Feb 2027', TODAY, undefined],
    ['March 5', TODAY, '2027-03-05'],
    ['5 March', undefined, undefined],
    ['9 Dec', TODAY, TODAY],
    ['8 Dec', TODAY, '2027-12-08'],
  ])('day "%s" from %s → %s', (text, today, day) => {
    expect(parseDay(text, today)).toBe(day);
  });
});

function lengths(plan: EventPlan): Map<string, number> {
  return new Map(
    plan.schedule.map((item) => [item.title, minutesOfDay(item.end) - minutesOfDay(item.start)]),
  );
}

describe('applyChange', () => {
  const event = eventOf();
  const plan = goodPlan(event);

  it('raises the guests, re-splits the budget and names the new food floor', () => {
    const impact = applyChange(event, plan, guests(300), TODAY);
    const floor = foodFloorTotal(impact.event);
    expect(impact.applied).toBe(true);
    expect(impact.event.guests).toBe(300);
    expect(amountsByCategory(impact.plan.budget).food).toBeGreaterThanOrEqual(floor);
    expect(impact.lines[0]).toContain(formatInr(foodFloorTotal(event)));
    expect(impact.lines[0]).toContain(formatInr(floor));
    expect(impact.after.filter(sendsBack)).toEqual([]);
  });

  it('moves a block, keeps its length and leaves no schedule issue', () => {
    const workshop = eventOf({ eventType: 'workshop' });
    const before = goodPlan(workshop);
    const impact = applyChange(workshop, before, move('lunch', '13:00'), TODAY);
    const lunch = impact.plan.schedule.find((item) => item.title === 'Lunch');
    expect(lunch?.start).toBe('13:00');
    expect(lengths(impact.plan).get('Lunch')).toBe(lengths(before).get('Lunch'));
    expect(idsOf(impact.after).filter((id) => id.startsWith('schedule-'))).toEqual([]);
    expect(impact.lines[0]).toContain('1:00 PM');
  });

  it('starts the day at the asked time', () => {
    const workshop = eventOf({ eventType: 'workshop' });
    const impact = applyChange(workshop, goodPlan(workshop), start('18:00'), TODAY);
    expect(impact.plan.schedule[0]?.start).toBe('18:00');
    expect(impact.after.filter(sendsBack)).toEqual([]);
  });

  it('re-lays a start too late for the open air and leaves the call to the host', () => {
    const open = eventOf({ venue: 'outdoor' });
    const impact = applyChange(open, goodPlan(open), start('21:00'), TODAY);
    const ends = impact.plan.schedule.map((item) => minutesOfDay(item.end));
    expect(Math.max(...ends)).toBeLessThanOrEqual(QUIET_HOURS_START);
    expect(idsOf(impact.after)).toEqual(['schedule-late-start']);
  });

  it('splits a block that a moved one lands inside', () => {
    const workshop = eventOf({ eventType: 'workshop' });
    const impact = applyChange(workshop, goodPlan(workshop), move('tea break', '14:00'), TODAY);
    const titles = impact.plan.schedule.map((item) => item.title);
    expect(titles.indexOf('Tea break')).toBe(titles.indexOf('Hands-on session') + 1);
    expect(titles).toContain('Hands-on session (continued)');
    expect(impact.lines.join(' ')).toContain('"Hands-on session (continued)" runs');
    expect(impact.after).toEqual([]);
  });

  it.each([
    [budget(MIN_BUDGET_INR - 1), formatInr(MIN_BUDGET_INR)],
    [guests(6000), '5000'],
    [date(addDaysIso(TODAY, -1)), PAST_DATE_MESSAGE],
    [move('karaoke', '20:00'), '"karaoke"'],
    [move('dinner', '23:30'), 'past midnight'],
  ])('refuses %o with a reason and keeps the plan', (change, reason) => {
    const impact = applyChange(event, plan, change, TODAY);
    expect(impact.applied).toBe(false);
    expect(impact.plan).toEqual(plan);
    expect(impact.after).toEqual(impact.before);
    expect(impact.lines.join(' ')).toContain(reason);
  });

  it('keeps an outdoor event inside the quiet hours', () => {
    const late = eventOf({ startTime: '20:00' });
    const impact = applyChange(late, goodPlan(late), OUTDOOR, TODAY);
    const ends = impact.plan.schedule.map((item) => minutesOfDay(item.end));
    expect(Math.max(...ends)).toBeLessThanOrEqual(QUIET_HOURS_START);
    expect(idsOf(impact.added)).toContain('schedule-late-start');
    expect(impact.lines[0]).toContain('Noise Pollution Rules');
  });

  it('pulls a block asked for after 10 PM in the open back inside the rules', () => {
    const open = eventOf({ venue: 'outdoor' });
    const impact = applyChange(open, goodPlan(open), move('cake', '23:00'), TODAY);
    const cake = impact.plan.schedule.find((item) => item.title.startsWith('Cake'));
    expect(minutesOfDay(cake?.end ?? '23:59')).toBeLessThanOrEqual(QUIET_HOURS_START);
    expect(impact.lines[0]).toContain('the rules put it at');
  });

  it('handles an event today and a short-notice date', () => {
    const today = eventOf({ date: TODAY });
    const impact = applyChange(today, goodPlan(today), guests(80), TODAY);
    expect(impact.applied).toBe(true);
    expect(idsOf(impact.after)).toContain('date-short-notice');
    const sooner = applyChange(event, plan, date(addDaysIso(TODAY, 3)), TODAY);
    expect(idsOf(sooner.added)).toContain('date-short-notice');
  });

  it('flags a tiny budget as the host’s call and keeps the total exact', () => {
    const impact = applyChange(event, plan, budget(MIN_BUDGET_INR), TODAY);
    expect(idsOf(impact.added)).toContain('budget-too-small');
    expect(budgetTotal(impact.plan.budget)).toBe(MIN_BUDGET_INR);
    expect(impact.lines.some((line) => line.startsWith('Your call:'))).toBe(true);
  });

  it('says so when nothing else changes, and is deterministic', () => {
    const same = applyChange(event, plan, guests(event.guests), TODAY);
    expect(same.lines.at(-1)).toBe('Nothing else in the plan needs to change.');
    expect(applyChange(event, plan, guests(120), TODAY)).toEqual(
      applyChange(event, plan, guests(120), TODAY),
    );
  });
});
