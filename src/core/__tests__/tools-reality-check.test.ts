/**
 * Tests for India's event calendar, the reality check and the permission letters.
 *
 * Responsibility: every calendar entry is a valid, sourced, ordered range; a Diwali-day event
 * sees Diwali and its neighbours; an outdoor 10:30 PM event gets the verified noise-rule
 * requirement with its official source; the other permissions appear for the facts that trigger
 * them; the letters carry the event's details and [placeholders]; New Year's Eve is a big day in
 * both years. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import { isoDateSchema } from '../schemas/common.js';
import {
  CALENDAR,
  CALENDAR_KINDS,
  calendarCovers,
  calendarOverlapping,
} from '../tools/reality/india-calendar.js';
import { letterClock, longDate, programmeWindow } from '../tools/reality/permission-letters.js';
import {
  LARGE_GATHERING_GUESTS,
  NEARBY_DAYS,
  REALITY_NOTICE,
  REQUIREMENT_IDS,
  permissionLetter,
  realityCheck,
} from '../tools/reality/reality-check.js';
import { CPCB_NOISE, NOISE_RULES } from '../tools/reality/reality-requirements.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const ids = (event: ReturnType<typeof eventOf>): string[] =>
  realityCheck(event, TODAY).requirements.map((r) => r.id);

describe('CALENDAR', () => {
  it('holds valid, ordered, sourced ranges for 2026 and 2027', () => {
    expect(CALENDAR.length).toBeGreaterThan(50);
    for (const entry of CALENDAR) {
      expect(isoDateSchema.safeParse(entry.start).success).toBe(true);
      expect(isoDateSchema.safeParse(entry.end).success).toBe(true);
      expect(entry.start <= entry.end).toBe(true);
      expect(entry.source.url).toMatch(/^https:\/\/\S+$/);
      expect(entry.source.label.length).toBeGreaterThan(10);
      expect(entry.impact.length).toBeLessThanOrEqual(160);
      expect(calendarCovers(entry.start) && calendarCovers(entry.end)).toBe(true);
    }
    const starts = CALENDAR.map((e) => e.start);
    expect([...starts].sort()).toEqual(starts);
  });

  it.each([2026, 2027])('has every kind, and the fixed national days, in %i', (year) => {
    const ofYear = CALENDAR.filter((e) => e.start.startsWith(String(year)));
    expect(new Set(ofYear.map((e) => e.kind))).toEqual(new Set(CALENDAR_KINDS));
    for (const [day, name] of [
      ['01-26', 'Republic Day'],
      ['08-15', 'Independence Day'],
      ['10-02', 'Gandhi Jayanti'],
    ]) {
      expect(ofYear.find((e) => e.name === name)).toMatchObject({
        start: `${year}-${day}`,
        kind: 'national_holiday',
        approximate: false,
      });
    }
  });

  it('marks moon-sighted holidays and the seasons approximate', () => {
    const approximate = (name: string): boolean[] =>
      CALENDAR.filter((e) => e.name.startsWith(name)).map((e) => e.approximate);
    for (const name of ['Id-ul-Fitr', 'Id-ul-Zuha', 'Muharram', 'Milad-un-Nabi', 'Monsoon']) {
      expect(approximate(name)).toEqual([true, true]);
    }
    expect(CALENDAR.filter((e) => e.kind === 'wedding_season').every((e) => e.approximate)).toBe(
      true,
    );
  });
});

describe('realityCheck on Diwali 2027', () => {
  const event = eventOf({ date: '2027-10-29', guests: 80 });
  const check = realityCheck(event, TODAY);

  it('finds Diwali on the date and its neighbours within three days', () => {
    expect(check.conflicts.map((e) => e.name)).toEqual(['Diwali']);
    expect(check.nearby.every((e) => Math.abs(e.daysAway) <= NEARBY_DAYS)).toBe(true);
    expect(check.nearby.find((e) => e.name === 'Naraka Chaturdasi')?.daysAway).toBe(-1);
    expect(check.nearby.find((e) => e.name === 'Govardhan Puja to Bhai Duj')?.daysAway).toBe(1);
    expect(check.summary[0]).toContain('On your date: Diwali.');
    expect(check.summary.some((line) => line.includes('1 day before'))).toBe(true);
  });

  it('says it is a desk check and counts the days left', () => {
    expect(check.notice).toBe(REALITY_NOTICE);
    expect(check.covered).toBe(true);
    expect(check.daysLeft).toBeGreaterThan(300);
  });

  it('asks nothing of a small indoor party that ends before 10 PM', () => {
    expect(check.requirements).toEqual([]);
  });
});

describe.each(['2026-12-31', '2027-12-31'])('realityCheck on New Year’s Eve, %s', (date) => {
  const check = realityCheck(eventOf({ date }), TODAY);

  it('flags the eve itself as a big day, with its source', () => {
    const [eve] = check.conflicts;
    expect(check.conflicts).toHaveLength(1);
    expect(eve).toMatchObject({ name: "New Year's Eve", kind: 'festival', approximate: false });
    expect(eve?.source.url).toMatch(/^https:\/\/en\.wikipedia\.org\//);
    expect(check.summary[0]).toBe(`On your date: New Year's Eve. ${eve?.impact ?? ''}`);
    expect(eve?.impact).toContain('peak rates');
  });
});

describe('the day after the eve', () => {
  it('sees New Year’s Day the day after the 2026 eve', () => {
    const nearby = realityCheck(eventOf({ date: '2026-12-31' }), TODAY).nearby;
    expect(nearby.find((e) => e.name === "New Year's Day")?.daysAway).toBe(1);
  });
});

describe('realityCheck on an outdoor 10:30 PM event', () => {
  const event = eventOf({ venue: 'outdoor', startTime: '22:30', guests: 120 });
  const check = realityCheck(event, TODAY);

  it('raises the verified noise rules with the official source', () => {
    const quiet = check.requirements.find((r) => r.id === 'quiet_hours');
    expect(quiet).toMatchObject({ status: 'verified', source: NOISE_RULES });
    expect(quiet?.why).toContain('10:30 PM');
    expect(check.requirements.find((r) => r.id === 'loudspeaker_permission')).toMatchObject({
      status: 'verified',
      source: NOISE_RULES,
    });
    expect(ids(event)).toContain('police_permission');
  });

  it('needs no 10 PM warning once the plan lays the programme inside the allowed hours', () => {
    const laid = realityCheck(event, TODAY, goodPlan(event)).requirements.map((r) => r.id);
    expect(laid).not.toContain('quiet_hours');
  });

  it('keeps every verified requirement sourced and every one explained', () => {
    for (const r of check.requirements) {
      if (r.status === 'verified') expect(r.source?.url).toMatch(/^https:\/\//);
      expect(r.why.length).toBeGreaterThan(20);
      expect(r.authority.length).toBeGreaterThan(5);
    }
  });
});

describe('the other permissions', () => {
  it('sends late indoor sound into a closed hall, per CPCB', () => {
    const late = realityCheck(eventOf({ startTime: '21:30' }), TODAY).requirements[0];
    expect(late).toMatchObject({ id: 'quiet_hours', status: 'verified', source: CPCB_NOISE });
  });

  it('lists campus, stalls, music, fire and police for a large college fest', () => {
    const fest = eventOf({ eventType: 'college_fest', guests: LARGE_GATHERING_GUESTS + 100 });
    expect(ids(fest)).toEqual([
      'police_permission',
      'fire_noc',
      'music_licence',
      'college_approval',
      'fssai_registration',
    ]);
    const fssai = realityCheck(fest, TODAY).requirements.find((r) => r.id === 'fssai_registration');
    expect(fssai?.status).toBe('unverified');
  });

  it('reads the notes for a DJ, a bar and a campus, and warns of a dry day', () => {
    const notes = 'Open bar and a DJ in the college lawn';
    expect(ids(eventOf({ notes }))).toEqual([
      'music_licence',
      'college_approval',
      'liquor_licence',
    ]);
    const onHoliday = realityCheck(eventOf({ notes, date: '2027-08-15' }), TODAY);
    expect(onHoliday.requirements.at(-1)?.why).toContain('dry day');
  });

  it('says when a date is outside the calendar, or clear of it', () => {
    const later = realityCheck(eventOf({ date: '2028-03-01' }), TODAY);
    expect(later.covered).toBe(false);
    expect(later.summary[0]).toContain('covers 2026 and 2027 only');
    const quiet = '2027-12-20';
    expect(calendarOverlapping(quiet, quiet)).toEqual([]);
    expect(realityCheck(eventOf({ date: quiet }), TODAY).summary[0]).toContain('No holiday');
  });
});

describe('permission letters', () => {
  const event = eventOf({ venue: 'outdoor', guests: 250, date: addDaysIso(TODAY, 70) });

  it.each(REQUIREMENT_IDS)('drafts a polite letter for %s', (id) => {
    const letter = permissionLetter(event, id);
    expect(letter.startsWith('To,\n')).toBe(true);
    expect(letter).toContain(`Subject: Request for`);
    expect(letter).toContain(longDate(event.date));
    expect(letter).toContain('about 250 guests');
    expect(letter).toContain('[Venue address]');
    expect(letter).toContain('[Your name]');
    expect(letter).toContain('in the open');
  });

  it('signs with the organiser when given', () => {
    const letter = permissionLetter(event, 'police_permission', {
      name: 'Asha Rao',
      organisation: 'Rao family',
    });
    expect(letter).toContain('Asha Rao\nRao family');
    expect(letter).toContain('[Phone]');
  });

  it('times the programme from the plan, across midnight too', () => {
    const late = { schedule: [{ start: '23:00', end: '00:30', title: 'Party', owner: 'Host' }] };
    expect(programmeWindow(event, late)).toEqual({ start: 1380, end: 1470 });
    expect(letterClock(1470)).toBe('12:30 AM the next day');
    expect(letterClock(1110)).toBe('6:30 PM');
    expect(longDate('2027-02-20')).toBe('Saturday, 20 February 2027');
  });
});
