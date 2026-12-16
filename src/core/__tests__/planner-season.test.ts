/**
 * Tests for the season check: cold food on a cold night, gear in dew, fog or rain, cold guests,
 * midday heat and a rainy spell.
 *
 * Responsibility: each caution fires only when the weather on the date and the words (or the
 * plan) call for it, a live forecast counts only for the event's own date, a known city brings
 * its own averages, the words are short enough to show whole, and no caution ever sends a plan
 * back. Every expected temperature comes from the climate table. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { minutesOfDay } from '../dates.js';
import { verdictFor } from '../planner/checks.js';
import { seasonFacts, seasonIssues } from '../planner/season.js';
import { servedAt } from '../planner/season-words.js';
import { ELLIPSIS } from '../text.js';
import { type EventDetails, type EventPlan, MAX_PLAN_TEXT_CHARS } from '../schemas/planner.js';
import type { WeatherFacts } from '../schemas/weather.js';
import { CLIMATE_NORMALS } from '../tools/reality/india-climate.js';
import { programmeWindow } from '../tools/reality/permission-letters.js';
import { eventOf, goodPlan, idsOf, issueById } from './planner-fixtures.js';

const NEW_YEAR = '2027-01-01';
const SAID =
  'place the main led wall and audio mixing console in the open lawn with no canopy, and serve only chilled shakes and ice-cream 9:00 pm.';
const PARTY = eventOf({
  eventType: 'office_party',
  date: NEW_YEAR,
  venue: 'outdoor',
  startTime: '19:00',
});
const PLAN = goodPlan(PARTY);

function check(event: EventDetails, said?: string, weather?: WeatherFacts) {
  return seasonIssues({
    event,
    plan: goodPlan(event),
    ...(said === undefined ? {} : { said }),
    ...(weather === undefined ? {} : { weather }),
  });
}

function forecast(date: string, overrides: Partial<WeatherFacts> = {}): WeatherFacts {
  return {
    basis: 'forecast',
    place: 'Delhi',
    date,
    lowC: 6,
    highC: 18,
    fog: true,
    storm: false,
    source: { label: 'Forecast by Open-Meteo.com', url: 'https://open-meteo.com/' },
    ...overrides,
  };
}

describe('the season on a January night', () => {
  it('flags a cold-only menu and uncovered gear from the words, with the averages', () => {
    const issues = check(PARTY, SAID);
    expect(idsOf(issues)).toEqual(['season-cold-menu', 'season-gear-cover', 'season-cold-guests']);
    const menu = issueById(issues, 'season-cold-menu');
    expect(menu).toMatchObject({ severity: 'medium', fixBy: 'you', source: 'rule' });
    const low = seasonFacts(PARTY, PLAN).eventLowC;
    expect(menu?.message).toBe(
      `Only chilled shakes and ice-cream at 9 PM on Fri, 1 Jan 2027: nights in north India fall to about ${String(low)}°C.`,
    );
    expect(menu?.fix).toContain('masala chai');
    expect(issueById(issues, 'season-gear-cover')?.message).toBe(
      'LED wall and sound desk in the open at night in January: dew and fog wet screens and mixers.',
    );
  });

  it('stays quiet when the menu has something hot and the gear is covered', () => {
    const covered =
      'put the led wall and mixing console under a shamiana on the lawn, and serve chilled shakes with masala chai and soup at 9 pm';
    expect(idsOf(check(PARTY, covered))).toEqual(['season-cold-guests']);
  });

  it('keeps the menu caution low indoors, and reads the plan without words', () => {
    const indoor = { ...PARTY, venue: 'indoor' as const };
    const issues = check(indoor, 'serve only ice-cream at 9 pm');
    expect(issues.map((issue) => [issue.id, issue.severity])).toEqual([
      ['season-cold-menu', 'low'],
    ]);
    expect(idsOf(check(PARTY))).toEqual(['season-gear-cover', 'season-cold-guests']);
    expect(issueById(check(PARTY), 'season-gear-cover')?.severity).toBe('low');
  });

  it('reads a cold block title on a review, and says so without a time', () => {
    const plan: EventPlan = {
      ...PLAN,
      schedule: PLAN.schedule.map((item, index) =>
        index === 1 ? { ...item, title: 'Kulfi and shakes counter' } : item,
      ),
    };
    const issue = issueById(seasonIssues({ event: PARTY, plan }), 'season-cold-menu');
    const at = servedAt(minutesOfDay(plan.schedule[1]?.start ?? ''));
    expect(issue?.message).toMatch(new RegExp(`^Kulfi and shakes at ${at} on Fri, 1 Jan 2027`));
    const untimed = check(PARTY, 'only cold drinks and ice creams');
    expect(issueById(untimed, 'season-cold-menu')?.message).toContain('at an evening event on');
  });
});

describe('heat, rain and the forecast', () => {
  it('shades an outdoor midday in May', () => {
    const may = eventOf({ eventType: 'workshop', date: '2027-05-15', venue: 'outdoor' });
    const heat = issueById(check(may), 'season-heat');
    expect(heat).toMatchObject({ severity: 'medium', area: 'schedule' });
    expect(heat?.message).toContain(`${String(CLIMATE_NORMALS.north.max[4])}°C`);
    expect(check({ ...may, venue: 'indoor' })).toEqual([]);
  });

  it('replaces the monsoon note with the share of wet days', () => {
    const july = eventOf({ date: '2027-07-10', venue: 'outdoor' });
    const rain = issueById(check(july), 'season-rain');
    const tenths = Math.round((CLIMATE_NORMALS.north.wetShare[6] ?? 0) * 10);
    expect(rain).toMatchObject({ severity: 'low', fixBy: 'you' });
    expect(rain?.message).toBe(
      `About ${String(tenths)} in 10 days in July bring rain in north India for an outdoor event on Sat, 10 Jul 2027.`,
    );
  });

  it('uses a forecast for the date, and the averages for any other date', () => {
    const feb = eventOf({ date: '2027-02-20', venue: 'outdoor' });
    const wet = forecast(feb.date, { rainChance: 70, fog: false, lowC: 14 });
    const rain = issueById(check(feb, undefined, wet), 'season-rain');
    expect(rain?.severity).toBe('medium');
    expect(rain?.message).toContain('The forecast for Delhi gives a 70% chance of rain');
    const stale = forecast('2027-02-21', { rainChance: 70 });
    expect(seasonFacts(feb, goodPlan(feb), stale).basis).toBe('normals');
    const cold = check(PARTY, SAID, forecast(NEW_YEAR));
    expect(issueById(cold, 'season-cold-menu')?.message).toContain(
      'the forecast for Delhi says about 6°C',
    );
  });

  it('takes a known city’s own averages', () => {
    const chennai = { ...PARTY, city: 'Madras' };
    const facts = seasonFacts(chennai, PLAN);
    const hours = programmeWindow(chennai, PLAN);
    expect(facts.place).toBe('Chennai');
    expect(hours.end).toBeGreaterThan(hours.start);
    expect(check(chennai, SAID)).toEqual([]);
  });
});

describe('every caution', () => {
  const cases: readonly EventDetails[] = [
    PARTY,
    eventOf({ eventType: 'workshop', date: '2027-05-15', venue: 'outdoor' }),
    eventOf({ date: '2027-07-10', venue: 'outdoor' }),
  ];

  it('is the person’s call, never sends a plan back, and fits without clipping', () => {
    const issues = cases.flatMap((event) => [...check(event, SAID), ...check(event)]);
    expect(issues.length).toBeGreaterThan(5);
    expect(verdictFor(issues)).toBe('approved');
    for (const issue of issues) {
      expect(issue).toMatchObject({ fixBy: 'you', source: 'rule' });
      expect(issue.message.length).toBeLessThanOrEqual(MAX_PLAN_TEXT_CHARS);
      expect(issue.fix.length).toBeLessThanOrEqual(MAX_PLAN_TEXT_CHARS);
      expect(`${issue.message}${issue.fix}`).not.toContain(ELLIPSIS);
    }
  });
});
