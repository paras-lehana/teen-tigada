/**
 * Tests for the Plan B made for the situation typed (the testers' round, 16 Dec).
 *
 * Responsibility: the birthday person late with 25 hungry guests already there serves dinner
 * first (never later than planned) and the cake after, tells the caterer about the 25, and names
 * the birthday person; a late chief guest or CEO is named as typed, not as the block's owner; a
 * bride is not "the priest"; drinks running out ask the caterer first, send one volunteer from a
 * small crew and two from a big one, and say what the season needs (a cold evening is not "hot
 * weather"); money never goes below the 5% contingency floor; the swap says how much earlier the
 * next block starts. Boundary: pure; expected values come from the plan and core's tables.
 */
import { describe, expect, it } from 'vitest';
import { countOf } from '../format.js';
import { minContingency } from '../planner/plan-math.js';
import type { EventDetails, EventPlan } from '../schemas/planner.js';
import {
  type DrillResult,
  readSituation,
  runDrill,
  situationDrill,
} from '../tools/drills/drills.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const TESTER =
  'Birthday person is stuck in traffic-arriving 45 mins late, and 25 guests are already hungry at the venue.';
const PARTY = eventOf({ eventType: 'birthday_party', guests: 50 });

function said(event: EventDetails, words: string, plan = goodPlan(event)): DrillResult {
  const made = situationDrill(event, plan, readSituation(words), TODAY);
  if (made === undefined) throw new Error(`no Plan B read in "${words}"`);
  return made;
}

function startOf(items: DrillResult['after'], title: string): string {
  const item = items.find((one) => one.title === title);
  if (item === undefined) throw new Error(`no "${title}" block`);
  return item.start;
}

describe('the guest of honour is late', () => {
  const drill = said(PARTY, TESTER);

  it('serves dinner first, no later than planned, and the cake after', () => {
    expect(drill.disruption).toBe('guest_of_honour_late');
    expect(startOf(drill.after, 'Dinner') < startOf(drill.after, 'Cake cutting')).toBe(true);
    expect(startOf(drill.after, 'Dinner') <= startOf(drill.before, 'Dinner')).toBe(true);
    expect(drill.recovery[1]).toMatch(/^Serve "Dinner" first/);
  });

  it('feeds the 25 already there, tells the caterer and names the birthday person', () => {
    expect(drill.title).toBe(`Plan B: the birthday person is ${countOf(45, 'minute')} late`);
    const caterer = drill.messages.find((message) => message.to === 'Caterer');
    expect(caterer?.text).toContain('25');
    expect(drill.recovery[0]).toContain('25 guests already here');
    expect(drill.made).toEqual({ kind: 'covered' });
    expect(drill.extras).toEqual([]);
  });

  it('names a bride as the bride, and moves lunch up only for hungry guests', () => {
    const family = eventOf({ eventType: 'family_function' });
    const bride = said(family, 'the bride is 30 minutes late');
    expect(bride.title).toContain('the bride');
    expect(bride.title).not.toContain('priest');
    expect(startOf(bride.after, 'Lunch')).toBe(startOf(bride.before, 'Lunch'));
    expect(bride.recovery[1]).toMatch(/^Start "Puja or main ceremony" at/);
    const hungry = said(family, 'the bride is 30 minutes late and the guests are hungry');
    expect(startOf(hungry.after, 'Lunch') < startOf(hungry.before, 'Lunch')).toBe(true);
  });
});

describe('a late speaker named as typed', () => {
  it('says the chief guest, not the host', () => {
    const fest = eventOf({ eventType: 'college_fest' });
    const title = said(fest, 'the chief guest is late by an hour').title;
    expect(title).toContain('the chief guest');
    expect(title).not.toContain('the host');
  });

  it('says the CEO at an office party', () => {
    const office = eventOf({ eventType: 'office_party' });
    expect(said(office, 'the CEO is late by 20 minutes').title).toContain('the CEO');
  });

  it('says how much earlier the next block starts when the two swap', () => {
    const fest = eventOf({ eventType: 'college_fest' });
    const late = runDrill(
      fest,
      goodPlan(fest),
      { disruption: 'speaker_late', delayMinutes: 60 },
      TODAY,
    );
    expect(late.cascade[1]).toBe(
      `"Competitions, first round" must be ready ${countOf(30, 'minute')} earlier than planned.`,
    );
  });
});

describe('the drinks run out', () => {
  const drinks = (event: EventDetails, plan?: EventPlan): DrillResult =>
    runDrill(event, plan ?? goodPlan(event), { disruption: 'drinks_short' }, TODAY);

  it('asks the caterer first and sends one volunteer from a small crew, two from a big one', () => {
    const small = drinks(PARTY);
    expect(small.recovery[0]).toMatch(/^Ask the caterer .* if they cannot bring it within/);
    expect(small.recovery[0]).toContain('one volunteer or a helper');
    expect(small.messages[0]?.text).toContain('if it is not here within');
    const big = drinks(eventOf({ eventType: 'college_fest', guests: 300 }));
    expect(big.recovery[0]).toContain('two volunteers');
  });

  it('fits the season: a cool evening on 31 December, the heat on a June afternoon', () => {
    const winter = drinks(eventOf({ date: '2026-12-31' })).cascade.join(' ');
    expect(winter).toContain('hot water or tea');
    expect(winter).not.toMatch(/hot weather|heat/);
    const june = eventOf({ eventType: 'workshop', date: '2027-06-10', city: 'Delhi' });
    expect(drinks(june).cascade.join(' ')).toContain('It is hot then');
  });

  it('never takes contingency below its 5% floor, then says when no money is spare', () => {
    const plan = goodPlan(PARTY);
    const floor = minContingency(PARTY.budget);
    const zeroed = (plan: EventPlan, emptied: readonly string[]): EventPlan => ({
      ...plan,
      budget: plan.budget.map((line) => {
        if (line.category === 'contingency') return { ...line, amount: floor };
        return emptied.includes(line.category) ? { ...line, amount: 0 } : line;
      }),
    });
    const atFloor = drinks(PARTY, zeroed(plan, []));
    expect(atFloor.budgetMoves.map((move) => move.category)).toEqual(['decor', 'food']);
    expect(atFloor.recovery[1]).toContain('as the contingency is at its 5% floor');
    const none = drinks(PARTY, zeroed(plan, ['decor', 'printing_gifts']));
    expect(none.budgetMoves).toEqual([]);
    expect(none.recovery[1]).toMatch(/^No spare money:/);
  });
});
