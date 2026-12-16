/**
 * Tests for changes to one block of the day: longer, shorter, ended or started at another time.
 *
 * Responsibility: the sentence a tester typed on event day ("extend games time to 8pm from
 * 7:30pm") and its everyday variants, in English and Hinglish, read into the right block and time;
 * a bare hour takes the half of the day that fits the block; things that are not blocks read as
 * nothing; applying the change moves later blocks only as far as needed and refuses, in plain
 * words, an end before the start or past the day's limit. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import type { EventPlan } from '../schemas/planner.js';
import {
  type ChangeImpact,
  type PlanChange,
  applyChange,
  parseChange,
} from '../tools/what-if/what-if.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

const EVENT = eventOf({
  eventType: 'birthday_party',
  startTime: '18:30',
  guests: 30,
  budget: 25_000,
  venue: 'indoor',
});
/** 18:30 arrival, 19:00 games, 19:45 cake, 20:00 dinner, 21:00 to 21:30 music. */
const PLAN = goodPlan(EVENT);
const GAMES = 'Games and activities';

const endsAt = (match: string, end: string): PlanChange => ({ kind: 'end_block', match, end });
const startsAt = (match: string, start: string): PlanChange => ({
  kind: 'move_block',
  match,
  start,
});

function read(text: string): PlanChange | undefined {
  return parseChange(text, TODAY, EVENT, PLAN);
}

function applied(text: string, event = EVENT, plan: EventPlan = PLAN): ChangeImpact {
  const change = parseChange(text, TODAY, event, plan);
  if (change === undefined) throw new Error(`"${text}" read as nothing`);
  return applyChange(event, plan, change, TODAY);
}

describe('reading when a block ends', () => {
  it.each([
    'guest are telling to extend games time to 8pm from 7:30pm',
    'extend the games to 8',
    'extend games from 7:30 to 8',
    'games 8 baje tak',
    'games ko 8 baje tak badha do',
    'guests want games till 8pm',
    'keep the games going until 8:00 pm',
    'the games should end at 8pm instead of 7:45',
  ])('reads "%s" as the games ending at 8 PM', (text) => {
    expect(read(text)).toEqual(endsAt(GAMES, '20:00'));
  });

  it.each([
    ['extend dinner by 30 minutes', endsAt('Dinner', '21:30')],
    ['30 more minutes for dinner', endsAt('Dinner', '21:30')],
    ['give dinner half an hour more', endsAt('Dinner', '21:30')],
    ['shorten the games by 10 minutes', endsAt(GAMES, '19:35')],
    ['extend games to midnight', endsAt(GAMES, '23:59')],
    ['extend karaoke to 8pm', endsAt('karaoke', '20:00')],
  ] as const)('reads "%s"', (text, change) => {
    expect(read(text)).toEqual(change);
  });

  it('lengthens the main block when the whole day should run longer', () => {
    for (const text of [
      'extend till 10 pm',
      'extend the party to 10 pm',
      'finish the event by 10',
    ]) {
      expect(read(text)).toEqual(endsAt(GAMES, '20:15'));
    }
  });

  it.each(['rain till 8 pm', 'power cut till 8'])('finds no block in "%s"', (text) => {
    expect(read(text)).toBeUndefined();
  });

  it('needs the schedule', () => {
    expect(parseChange('extend games to 8pm', TODAY, EVENT)).toBeUndefined();
  });
});

describe('reading when a block starts', () => {
  it.each([
    ['move dinner to 9', startsAt('dinner', '21:00')],
    ['start the games at 7:15 pm', startsAt('games', '19:15')],
    ['serve dinner at 8:30', startsAt('dinner', '20:30')],
    ['food should start at 8:30 pm', startsAt('dinner', '20:30')],
    ['guests are asking for dinner at 9 pm', startsAt('dinner', '21:00')],
    ['we start at 7', { kind: 'start', startTime: '19:00' }],
    ['the birthday should start at 7 pm', { kind: 'start', startTime: '19:00' }],
  ] as const)('reads "%s"', (text, change) => {
    expect(read(text)).toEqual(change);
  });
});

describe('applying a new end', () => {
  it('moves the blocks after it by the overlap and leaves no schedule issue', () => {
    const impact = applied('extend games time to 8pm from 7:30pm');
    const at = new Map(impact.plan.schedule.map((item) => [item.title, item]));
    expect(impact.applied).toBe(true);
    expect(impact.lines[0]).toBe(`"${GAMES}" now ends at 8:00 PM (was 7:45 PM).`);
    expect(at.get(GAMES)).toMatchObject({ start: '19:00', end: '20:00' });
    expect(at.get('Cake cutting')).toMatchObject({ start: '20:00', end: '20:15' });
    expect(at.get('Dinner')).toMatchObject({ start: '20:15', end: '21:15' });
    expect(idsOf(impact.after).filter((id) => id.startsWith('schedule-'))).toEqual([]);
  });

  it('leaves the other blocks alone when a block ends early', () => {
    const impact = applied('shorten the games by 10 minutes');
    expect(impact.lines[1]).toContain('Free time from 7:35 PM to 7:45 PM');
    expect(impact.plan.schedule[2]).toEqual(PLAN.schedule[2]);
  });

  it('says so when the block already ends then', () => {
    expect(applied('games till 7:45 pm').lines[0]).toBe(`"${GAMES}" already ends at 7:45 PM.`);
  });

  it.each([
    ['extend games to 6 pm', `"${GAMES}" starts at 7:00 PM, so it cannot end at 6:00 PM.`],
    ['extend karaoke to 8pm', 'No block in the schedule matches "karaoke".'],
    ['extend games to midnight', 'the day ends at midnight and 3 blocks still follow it.'],
  ])('refuses "%s" in plain words', (text, words) => {
    const impact = applied(text);
    expect(impact.applied).toBe(false);
    expect(impact.plan).toBe(PLAN);
    expect(impact.lines.join(' ')).toContain(words);
  });

  it('holds an outdoor day to 10 PM and says how much more fits', () => {
    const outdoor = { ...EVENT, venue: 'outdoor' as const };
    const impact = applied('extend music to 11 pm', outdoor, goodPlan(outdoor));
    expect(impact.lines[0]).toBe(
      '"Music and dancing" can run to 10:00 PM at most: an outdoor day must end by 10 PM, so 30 more minutes fit.',
    );
  });

  it('runs the whole party longer at its end indoors, and says what fits outdoors', () => {
    const text = 'Guests are insisting to extend party time by more 30min';
    expect(read(text)).toEqual(endsAt('Music and dancing', '22:00'));
    const indoors = applied(text);
    expect(indoors.applied).toBe(true);
    expect(indoors.lines[0]).toBe('"Music and dancing" now ends at 10:00 PM (was 9:30 PM).');
    const outdoor = { ...EVENT, venue: 'outdoor' as const };
    const late = applied('extend the party by 1 hour', outdoor, goodPlan(outdoor));
    expect(late.applied).toBe(false);
    expect(late.lines[0]).toContain('so 30 more minutes fit');
  });
});
