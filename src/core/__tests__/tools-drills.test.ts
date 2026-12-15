/**
 * Tests for the Plan B drills.
 *
 * Responsibility: English and Hinglish disruption reports read into the right drill; every drill
 * on an indoor and an outdoor event gives a titled card with 2 to 5 knock-on effects, exactly
 * three recovery steps, messages for volunteers, a vendor and guests, budget moves that only
 * shift money (never below zero, total unchanged) and a schedule the Workhorse rules accept; the
 * same input gives the same drill; an event today, a tiny budget and huge inputs stay sane.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { countOf, formatInr } from '../format.js';
import { sendsBack } from '../planner/checks.js';
import { foodFloorTotal } from '../planner/plan-math.js';
import { MIN_BUDGET_INR, type EventDetails, type EventPlan } from '../schemas/planner.js';
import {
  DISRUPTIONS,
  DISRUPTION_LABELS,
  type DrillResult,
  VENDOR_LINES,
  matchDisruption,
  runDrill,
} from '../tools/drills/drills.js';
import { MEAL_PATTERN } from '../tools/plan-words.js';
import { EVERY_TYPE, TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

const INDOOR = eventOf({ eventType: 'workshop' });
const MONSOON_OUTDOOR = eventOf({ venue: 'outdoor', date: '2027-07-10' });

function drill(event: EventDetails, input: Parameters<typeof runDrill>[2]): DrillResult {
  return runDrill(event, goodPlan(event), input, TODAY);
}

function netMove(result: DrillResult): number {
  return result.budgetMoves.reduce((sum, move) => sum + move.to - move.from, 0);
}

/** Every event type, indoors and out, with every disruption and vendor line. */
const SWEEP = EVERY_TYPE.flatMap((base) =>
  (['indoor', 'outdoor'] as const).flatMap((venue) =>
    DISRUPTIONS.flatMap((disruption) =>
      VENDOR_LINES.map((vendor) => ({ event: { ...base, venue }, disruption, vendor })),
    ),
  ),
);

describe('matchDisruption', () => {
  it.each([
    ['speaker is late', { disruption: 'speaker_late' }],
    ['Speaker is 45 minutes late', { disruption: 'speaker_late', delayMinutes: 45 }],
    ['baarish ho rahi hai', { disruption: 'heavy_rain' }],
    ['light chali gayi', { disruption: 'power_cut' }],
    ['projector stopped working', { disruption: 'projector_down' }],
    ['caterer cancelled', { disruption: 'vendor_no_show', vendor: 'food' }],
    ['DJ nahi aaya', { disruption: 'vendor_no_show', vendor: 'entertainment' }],
    ['50 extra people', { disruption: 'guest_surge', extraGuests: 50 }],
    ['khana kam pad gaya', { disruption: 'food_short' }],
    ['juice is running out', { disruption: 'drinks_short' }],
    ['paani khatam ho gaya', { disruption: 'drinks_short' }],
  ])('reads "%s"', (text, input) => {
    expect(matchDisruption(text)).toEqual(input);
  });

  it('reads small talk as nothing', () => {
    expect(matchDisruption('hello, how are you?')).toBeUndefined();
  });

  it('labels every disruption', () => {
    expect(Object.keys(DISRUPTION_LABELS).sort()).toEqual([...DISRUPTIONS].sort());
  });
});

describe('runDrill', () => {
  const cases = DISRUPTIONS.flatMap((disruption) => [
    [disruption, 'indoor', INDOOR] as const,
    [disruption, 'outdoor', MONSOON_OUTDOOR] as const,
  ]);

  it.each(cases)('%s (%s) gives a full, fixable Plan B', (disruption, _venue, event) => {
    const result = drill(event, { disruption });
    expect(result.disruption).toBe(disruption);
    expect(result.title.startsWith('Plan B:')).toBe(true);
    expect(result.cascade.length).toBeGreaterThanOrEqual(2);
    expect(result.cascade.length).toBeLessThanOrEqual(5);
    expect(result.recovery).toHaveLength(3);
    expect(result.messages.map((message) => message.to)).toContain('Volunteers');
    expect(result.messages.at(-1)?.to).toBe('Guests');
    expect(result.messages).toHaveLength(3);
    expect(result.before).toEqual(goodPlan(event).schedule);
    expect(netMove(result)).toBe(0);
    expect(result.budgetMoves.every((move) => move.to >= 0)).toBe(true);
    expect(result.issues.filter(sendsBack)).toEqual([]);
  });

  it('is deterministic', () => {
    for (const disruption of DISRUPTIONS) {
      expect(drill(INDOOR, { disruption })).toEqual(drill(INDOOR, { disruption }));
    }
  });

  it('uses the given delay', () => {
    const late = drill(INDOOR, { disruption: 'speaker_late', delayMinutes: 45 });
    expect(late.title).toContain(countOf(45, 'minute'));
    expect(late.after).not.toEqual(late.before);
  });

  it('covers an open-air event in the rain from the contingency, with a monsoon warning', () => {
    const rain = drill(MONSOON_OUTDOOR, { disruption: 'heavy_rain' });
    const logistics = rain.budgetMoves.find((move) => move.category === 'logistics');
    expect(logistics === undefined ? 0 : logistics.to - logistics.from).toBeGreaterThan(0);
    expect(rain.cascade.join(' ')).toContain('monsoon');
  });

  it('re-checks the food floor for a guest surge and moves money into food', () => {
    const extra = 200;
    const surge = drill(INDOOR, { disruption: 'guest_surge', extraGuests: extra });
    const floor = foodFloorTotal({ ...INDOOR, guests: INDOOR.guests + extra });
    expect(surge.cascade[0]).toContain(`${INDOOR.guests + extra} in all`);
    expect(surge.cascade.join(' ')).toContain(formatInr(floor));
    const food = surge.budgetMoves.find((move) => move.category === 'food');
    expect(food?.to).toBe(floor);
    expect(netMove(surge)).toBe(0);
  });

  it('funds a stand-in for the named vendor line', () => {
    const decor = drill(INDOOR, { disruption: 'vendor_no_show', vendor: 'decor' });
    expect(decor.title).toContain('decorator');
    expect(decor.budgetMoves.map((move) => move.category)).toContain('decor');
    expect(decor.after).toEqual(decor.before);
  });

  it('stays sane for an event today, a tiny budget and huge inputs', () => {
    const today = eventOf({ date: TODAY });
    for (const disruption of DISRUPTIONS) {
      const result = drill(today, { disruption });
      expect(result.recovery).toHaveLength(3);
      expect(idsOf(result.issues)).toContain('date-short-notice');
    }
    const tiny = eventOf({ budget: MIN_BUDGET_INR });
    for (const disruption of DISRUPTIONS) {
      const result = drill(tiny, { disruption });
      expect(result.budgetMoves.every((move) => move.to >= 0)).toBe(true);
      expect(netMove(result)).toBe(0);
    }
    const huge = drill(INDOOR, { disruption: 'speaker_late', delayMinutes: 10_000 });
    expect(huge.issues.filter(sendsBack)).toEqual([]);
  });

  it('holds for every event type, venue, disruption and vendor line', () => {
    for (const { event, disruption, vendor } of SWEEP) {
      const result = drill(event, { disruption, vendor });
      expect(result.recovery).toHaveLength(3);
      expect(netMove(result)).toBe(0);
      expect(result.issues.filter(sendsBack)).toEqual([]);
    }
  });

  it('copes with a plan that has no meal and no food money', () => {
    const event = eventOf({ eventType: 'meetup' });
    const good = goodPlan(event);
    const plan: EventPlan = {
      ...good,
      schedule: good.schedule.filter((item) => !MEAL_PATTERN.test(item.title)),
      budget: good.budget.map((line) => (line.category === 'food' ? { ...line, amount: 0 } : line)),
    };
    for (const disruption of DISRUPTIONS) {
      const result = runDrill(event, plan, { disruption }, TODAY);
      expect(result.recovery).toHaveLength(3);
      expect(result.messages).toHaveLength(3);
      expect(netMove(result)).toBe(0);
    }
    const late = runDrill(event, plan, { disruption: 'speaker_late' }, TODAY);
    expect(late.messages.map((message) => message.to)).toContain('Stage and sound team');
  });

  it('repairs a schedule that already overlapped', () => {
    const good = goodPlan(INDOOR);
    const first = good.schedule[0];
    const plan: EventPlan = {
      ...good,
      schedule: good.schedule.map((item, index) =>
        index === 1 && first !== undefined ? { ...item, start: first.start } : item,
      ),
    };
    const result = runDrill(INDOOR, plan, { disruption: 'projector_down' }, TODAY);
    expect(idsOf(result.issues).filter((id) => id.startsWith('schedule-'))).toEqual([]);
  });
});
