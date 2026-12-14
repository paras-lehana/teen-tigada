/**
 * Reality check: what the calendar and India's public rules say about an event before it is booked.
 *
 * Responsibility: the calendar entries that fall on the event's date and those within three days
 * of it, the permissions the event probably needs (from reality-requirements.ts), whether the date
 * is inside the calendar's years, the days left, and a few plain summary lines for a card.
 * Boundary: a desk check from public rules and a calendar, never legal advice; pure, with today's
 * date passed in. The letters for each permission live in permission-letters.ts.
 */
import { addDaysIso, daysBetween } from '../../dates.js';
import { countOf } from '../../format.js';
import { daysLeft } from '../../planner/plan-math.js';
import type { EventDetails, EventPlan } from '../../schemas/planner.js';
import { type CalendarEntry, calendarCovers, calendarOverlapping } from './india-calendar.js';
import {
  type Requirement,
  type RequirementStatus,
  requirementsFor,
} from './reality-requirements.js';

export {
  REQUIREMENT_IDS,
  permissionLetter,
  type Organiser,
  type RequirementId,
} from './permission-letters.js';
export {
  LARGE_GATHERING_GUESTS,
  REQUIREMENT_STATUSES,
  type Requirement,
  type RequirementStatus,
} from './reality-requirements.js';

/** A calendar entry close to the event: `daysAway` is negative before the date, positive after. */
export interface NearbyEntry extends CalendarEntry {
  readonly daysAway: number;
}

export interface RealityCheck {
  readonly conflicts: CalendarEntry[];
  readonly nearby: NearbyEntry[];
  readonly requirements: Requirement[];
  readonly notice: string;
  /** False when the date is outside the years the calendar covers. */
  readonly covered: boolean;
  readonly daysLeft: number;
  /** Plain lines for a card: clashes, nearby days, permissions. */
  readonly summary: string[];
}

export const REALITY_NOTICE =
  'A desk check from public rules and a calendar, not legal advice; confirm with the local police station / venue.';
/** Entries this many days either side of the event are "nearby". */
export const NEARBY_DAYS = 3;
const MAX_SUMMARY_LINES = 12;

export const STATUS_WORDS: Readonly<Record<RequirementStatus, string>> = {
  verified: 'the rules say so',
  likely_required: 'usually needed',
  unverified: 'check locally',
};

function nearbyEntries(date: string, conflicts: readonly CalendarEntry[]): NearbyEntry[] {
  const around = calendarOverlapping(addDaysIso(date, -NEARBY_DAYS), addDaysIso(date, NEARBY_DAYS));
  return around
    .filter((entry) => !conflicts.includes(entry))
    .map((entry) => ({
      ...entry,
      daysAway: entry.end < date ? daysBetween(date, entry.end) : daysBetween(date, entry.start),
    }));
}

function summaryLines(check: Omit<RealityCheck, 'summary' | 'notice'>): string[] {
  const dayLines = check.covered
    ? check.conflicts.map(
        (e) => `On your date: ${e.name}${e.approximate ? ' (approximate)' : ''}. ${e.impact}`,
      )
    : ['The calendar covers 2026 and 2027 only, so your date was not checked for holidays.'];
  if (check.covered && check.conflicts.length === 0) {
    dayLines.push('No holiday, festival, exam season or other big day falls on your date.');
  }
  const near = check.nearby.map(
    (e) =>
      `${e.name} is ${countOf(Math.abs(e.daysAway), 'day')} ${e.daysAway < 0 ? 'before' : 'after'} your date.`,
  );
  const asks = check.requirements.map((r) => `${r.title} (${STATUS_WORDS[r.status]}).`);
  return [...dayLines, ...near, ...asks].slice(0, MAX_SUMMARY_LINES);
}

/**
 * The calendar clashes, nearby days and likely permissions for an event, as a desk check. Pass
 * the plan to time the programme from its schedule; otherwise the usual start and length are used.
 * @example
 * realityCheck({ ...event, date: '2027-10-29' }, '2026-12-14').conflicts[0]?.name; // 'Diwali'
 */
export function realityCheck(event: EventDetails, today: string, plan?: EventPlan): RealityCheck {
  const conflicts = calendarOverlapping(event.date, event.date);
  const base = {
    conflicts,
    nearby: nearbyEntries(event.date, conflicts),
    requirements: requirementsFor(event, conflicts, plan),
    covered: calendarCovers(event.date),
    daysLeft: daysLeft(today, event.date),
  };
  return { ...base, notice: REALITY_NOTICE, summary: summaryLines(base) };
}
