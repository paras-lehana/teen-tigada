/**
 * Tests for the cases the real-model run found after the first merge: a hot menu at an outdoor
 * midday, a double-booked venue and hungry guests with no one late.
 *
 * Responsibility: "lunch outside on the lawn at 1 pm with hot soup" on a hot day brings cold
 * drinks; "the venue double-booked our hall" is a problem (a general Plan B, not "which
 * problem?"); "kids are hungry and dinner is an hour away" is about hunger, so nothing in the
 * programme moves and the Plan B is named for the guests' need. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { seasonIssues } from '../planner/season.js';
import { readSituation, situationDrill } from '../tools/drills/drills.js';
import { normalsFor } from '../tools/reality/india-climate.js';
import { placeLike } from '../tools/reality/india-places.js';
import { weatherAdvice } from '../tools/reality/weather.js';
import { eventOf, goodPlan } from './planner-fixtures.js';

const TODAY = '2026-12-16';

describe('a hot menu in the midday heat', () => {
  const lunch = eventOf({
    eventType: 'office_party',
    date: '2027-05-14',
    venue: 'outdoor',
    startTime: '12:00',
    city: 'Jaipur',
  });

  it('asks for cold drinks beside hot soup at 1 PM in a Jaipur May', () => {
    const said = 'lunch outside on the lawn at 1 pm with hot soup';
    const issue = seasonIssues({ event: lunch, plan: goodPlan(lunch), said }).find(
      (found) => found.id === 'season-hot-menu',
    );
    expect(issue?.message).toMatch(/^Hot soup at 1 PM in the open/);
    expect(issue?.fix).toMatch(/nimbu pani/);
  });

  it('stays quiet on a cool day and indoors', () => {
    const cool = { ...lunch, date: '2027-01-14' };
    const said = 'serve hot soup at 1 pm';
    const ids = (event: typeof lunch) =>
      seasonIssues({ event, plan: goodPlan(event), said }).map((found) => found.id);
    expect(ids(cool)).not.toContain('season-hot-menu');
    expect(ids({ ...lunch, venue: 'indoor' })).not.toContain('season-hot-menu');
  });
});

describe('problems no standard drill covers', () => {
  const party = eventOf({ eventType: 'birthday_party', date: '2027-02-20', startTime: '18:00' });

  it.each([
    'the venue double-booked our hall',
    'the hall is not available tonight',
    'hall nahi mila',
  ])('%s is a problem that gets a general Plan B', (words) => {
    const read = readSituation(words);
    expect(read.problem).toBe(true);
    expect(situationDrill(party, goodPlan(party), read, TODAY)?.title).toMatch(/^Plan B: /);
  });

  it('hungry guests with dinner an hour away: nothing moves, the Plan B is about hunger', () => {
    const read = readSituation('kids are hungry and dinner is an hour away');
    expect(read.details.delayMinutes).toBeUndefined();
    const plan = goodPlan(party);
    const drill = situationDrill(party, plan, read, TODAY);
    expect(drill?.title).toBe('Plan B: the guests are hungry before the meal');
    expect(drill?.after.map((item) => item.start)).toEqual(plan.schedule.map((item) => item.start));
  });

  it('names what the problem is about, with a concrete first step', () => {
    const plan = goodPlan(party);
    const drill = situationDrill(party, plan, readSituation('the cake fell on the floor'), TODAY);
    expect(drill?.title).toBe('Plan B: the cake is damaged or missing');
    expect(drill?.recovery[0]).toMatch(/bakery/);
    const venue = situationDrill(
      party,
      plan,
      readSituation('the venue double-booked our hall'),
      TODAY,
    );
    expect(venue?.title).toBe('Plan B: the venue is not available');
  });

  it('the meal moves up for hungry guests even when the host runs both the cake and dinner', () => {
    const plan = goodPlan(party);
    const hostRuns = {
      ...plan,
      schedule: plan.schedule.map((item) => ({ ...item, owner: 'Host' })),
    };
    const words =
      'Birthday person is stuck in traffic, arriving 45 mins late, and 25 guests are already hungry';
    const drill = situationDrill(party, hostRuns, readSituation(words), TODAY);
    const order = (drill?.after ?? []).map((item) => item.title);
    const meal = order.findIndex((title) => /dinner|meal|lunch/i.test(title));
    const cake = order.findIndex((title) => /cake/i.test(title));
    expect(meal).toBeGreaterThanOrEqual(0);
    expect(meal).toBeLessThan(cake);
  });

  it('a late subject still reads its minutes', () => {
    expect(
      readSituation('the bride is stuck in traffic, 30 minutes late').input?.delayMinutes,
    ).toBe(30);
  });
});

describe('weather the plan already covers', () => {
  it('a cool February evening with heaters on the checklist is "covered", not "mild"', () => {
    const party = eventOf({ date: '2027-02-12', venue: 'outdoor', startTime: '18:00' });
    const plan = goodPlan(party);
    const heaters = {
      ...plan,
      checklist: plan.checklist.map((item, index) =>
        index === 0 ? { ...item, task: 'Book two patio heaters and shawls' } : item,
      ),
    };
    const facts = normalsFor('north', party.date, { start: 18 * 60, end: 21 * 60 + 30 });
    const [advice] = weatherAdvice(facts, party, heaters);
    expect(advice?.text).toMatch(
      /^Cold during the event \(.*\): your plan already has cover for it; keep it in place\.$/,
    );
  });
});

describe('the live check round', () => {
  it('reads a misspelt city as the place it means, and leaves nonsense alone', () => {
    expect(placeLike('Bangalor')?.name).toBe('Bengaluru');
    expect(placeLike('Hydrabad')?.name).toBe('Hyderabad');
    expect(placeLike('asdfghjk')).toBeUndefined();
    expect(placeLike('Goa')).toBeUndefined();
  });

  it('a late groom holds the ceremony, never the vendor setup before the guests come', () => {
    const wedding = eventOf({
      eventType: 'family_function',
      date: '2027-02-20',
      startTime: '18:00',
    });
    const plan = goodPlan(wedding);
    const setupFirst = {
      ...plan,
      // As in the tester's plan: a long setup block first, and no block named for a ceremony.
      schedule: plan.schedule.map((item, index) =>
        index === 0
          ? { ...item, title: 'Vendor setup and arrival', owner: 'Host', start: '12:00' }
          : { ...item, title: item.title.replace(/puja|pooja|ceremony|blessing/gi, 'programme') },
      ),
    };
    const drill = situationDrill(
      wedding,
      setupFirst,
      readSituation('dulha 40 minute late hai'),
      TODAY,
    );
    expect(drill?.title).toMatch(/groom is 40 minutes late/i);
    expect(drill?.cascade.join(' ')).not.toMatch(/Vendor setup/);
  });
});
