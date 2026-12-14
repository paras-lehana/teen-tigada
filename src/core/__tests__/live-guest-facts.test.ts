/**
 * Tests for the guest facts: only guest-safe data is taken from a plan, the link packing round
 * trips (Hindi titles and an optional name included) and stays inside its cap for the biggest
 * plan, and every kind of broken link gives an error result, never a throw. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  type GuestFacts,
  MAX_GUEST_FACTS_CHARS,
  guestFactsFrom,
  packGuestFacts,
  unpackGuestFacts,
} from '../live/guest-facts.js';
import { MAX_SCHEDULE_ITEMS, MAX_SHORT_LABEL_CHARS } from '../schemas/planner.js';
import { eventOf, goodPlan } from './planner-fixtures.js';

const EVENT = eventOf({ notes: 'Budget is tight; VIP list with Mr Rao', startTime: '10:00' });
const PLAN = goodPlan(EVENT);

function packedTuple(tuple: unknown[]): string {
  return Buffer.from(JSON.stringify(tuple)).toString('base64url');
}

describe('guestFactsFrom', () => {
  it('keeps the kind, date, venue, start and the schedule’s times and titles only', () => {
    const facts = guestFactsFrom(EVENT, PLAN);
    expect(facts).toEqual({
      kind: EVENT.eventType,
      date: EVENT.date,
      venue: EVENT.venue,
      start: '10:00',
      schedule: PLAN.schedule.map(({ start, end, title }) => ({ start, end, title })),
    });
    const text = JSON.stringify(facts);
    for (const secret of ['Mr Rao', 'budget', 'owner', 'checklist', String(EVENT.budget)]) {
      expect(text).not.toContain(secret);
    }
  });

  it('cleans the name, drops an empty one and starts at the first block without a start time', () => {
    const named = guestFactsFrom(EVENT, PLAN, '  Techno Utsav 9876543210 ');
    expect(named.name).toBe('Techno Utsav [PHONE]');
    expect(guestFactsFrom(EVENT, PLAN, '   ').name).toBeUndefined();
    const { startTime: _dropped, ...rest } = EVENT;
    const reversed = { ...PLAN, schedule: [...PLAN.schedule].reverse() };
    const facts = guestFactsFrom(rest, reversed);
    expect(facts.start).toBe(PLAN.schedule[0]?.start);
    expect(facts.schedule[0]).toEqual(guestFactsFrom(EVENT, PLAN).schedule[0]);
  });
});

describe('packGuestFacts and unpackGuestFacts', () => {
  const facts: GuestFacts = { ...guestFactsFrom(EVENT, PLAN, 'शादी की दावत') };

  it('round-trips the facts, with and without a name or a leading #', () => {
    expect(unpackGuestFacts(packGuestFacts(facts))).toEqual({ ok: true, value: facts });
    const { name: _name, ...unnamed } = facts;
    expect(unpackGuestFacts(`#${packGuestFacts(unnamed)}`)).toEqual({ ok: true, value: unnamed });
    expect(packGuestFacts(facts)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('packs the biggest day inside the cap', () => {
    const title = 'x'.repeat(MAX_SHORT_LABEL_CHARS);
    const schedule = Array.from({ length: MAX_SCHEDULE_ITEMS }, () => ({
      start: '10:00',
      end: '11:00',
      title,
    }));
    const biggest: GuestFacts = { ...facts, name: 'y'.repeat(60), schedule };
    const packed = packGuestFacts(biggest);
    expect(packed.length).toBeLessThanOrEqual(MAX_GUEST_FACTS_CHARS);
    expect(unpackGuestFacts(packed).ok).toBe(true);
  });

  const good = [1, 'meetup', '2027-01-20', 'indoor', '18:00', [['18:00', '19:00', 'Talk']], null];
  it.each([
    ['empty', ''],
    ['too long', 'A'.repeat(MAX_GUEST_FACTS_CHARS + 1)],
    ['not base64url', 'abc def!'],
    ['not JSON', Buffer.from('{not json').toString('base64url')],
    ['bad UTF-8', Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')],
    ['a later format', packedTuple([2, ...good.slice(1)])],
    ['an unknown kind', packedTuple([1, 'wedding', ...good.slice(2)])],
    ['a date that does not exist', packedTuple([1, 'meetup', '2027-02-30', ...good.slice(3)])],
    ['no schedule', packedTuple([...good.slice(0, 5), [], null])],
    ['an object', packedTuple([{ ...facts }])],
  ])('refuses %s with friendly words', (_case, text) => {
    const read = unpackGuestFacts(text);
    expect(read.ok).toBe(false);
    if (!read.ok) expect(read.error.message).toMatch(/could not be read/);
  });

  it('reads a hand-built link', () => {
    expect(unpackGuestFacts(packedTuple(good))).toEqual({
      ok: true,
      value: {
        kind: 'meetup',
        date: '2027-01-20',
        venue: 'indoor',
        start: '18:00',
        schedule: [{ start: '18:00', end: '19:00', title: 'Talk' }],
      },
    });
  });
});
