/**
 * Permission letters: the Workhorse's polite first drafts for each permission an event may need.
 *
 * Responsibility: the ids of the permissions the reality check knows, the event's programme hours
 * (from the plan's schedule, or the event type's usual start and length), and one plain Indian-
 * English letter per permission, with [bracketed] placeholders for what only the organiser knows
 * (address, contact, venue). Boundary: pure text; which permissions apply, and why, is decided
 * in reality-check.ts. A draft, not legal advice.
 */
import { MINUTES_PER_DAY, clockOf, minutesOfDay, utcMidnight } from '../../dates.js';
import { withArticle } from '../../format.js';
import { EVENT_PROFILES } from '../../planner/event-types.js';
import { eventStart } from '../../planner/plan-math.js';
import type { EventDetails, EventPlan } from '../../schemas/planner.js';
import { sanitizeUserText } from '../../text.js';
import { clockWords } from '../plan-words.js';

/** Every permission or check the reality check can raise, in the order it lists them. */
export const REQUIREMENT_IDS = [
  'loudspeaker_permission',
  'quiet_hours',
  'police_permission',
  'fire_noc',
  'music_licence',
  'college_approval',
  'fssai_registration',
  'liquor_licence',
] as const;
export type RequirementId = (typeof REQUIREMENT_IDS)[number];

/** Who signs the letter; anything missing stays a [placeholder]. */
export interface Organiser {
  readonly name?: string;
  readonly organisation?: string;
  readonly phone?: string;
  readonly email?: string;
}

/** The programme's first and last minute; `end` passes 1440 when it runs past midnight. */
export interface ProgrammeWindow {
  readonly start: number;
  readonly end: number;
}

const MAX_ORGANISER_CHARS = 80;
const POLICE_STATION = 'The Station House Officer\n[Police station name], [City]';

interface LetterParts {
  readonly to: string;
  readonly subject: string;
  readonly ask: string;
}

const LETTERS: Readonly<Record<RequirementId, LetterParts>> = {
  loudspeaker_permission: {
    to: POLICE_STATION,
    subject: 'permission to use a sound system',
    ask: 'We request written permission to use a sound system during these hours, as rule 5 of the Noise Pollution (Regulation and Control) Rules, 2000 requires. We will keep the volume within the permitted limits and switch off outdoor sound by 10 PM.',
  },
  quiet_hours: {
    to: POLICE_STATION,
    subject: 'our sound plan after 10 PM',
    ask: 'We will switch off all outdoor sound by 10 PM and keep any later music inside a closed hall, as the Noise Pollution (Regulation and Control) Rules, 2000 require. Please tell us if you need any other conditions met.',
  },
  police_permission: {
    to: POLICE_STATION,
    subject: 'permission for a public gathering',
    ask: 'We request permission for the gathering and your guidance on crowd control, parking and traffic. We will have [number] volunteers for entry and parking, and [contact person, phone] will be on duty all day.',
  },
  fire_noc: {
    to: 'The Chief Fire Officer\nFire and Emergency Services, [City]',
    subject: 'fire safety clearance',
    ask: 'We request a fire safety inspection and clearance (fire NOC) for the venue and any temporary structure such as a tent, stage or kitchen. We will keep fire extinguishers ready, the exits clear and a trained person on duty.',
  },
  music_licence: {
    to: 'The Licensing Team\n[PPL / IPRS], [City]',
    subject: 'a licence to play recorded music',
    ask: 'We plan to play recorded music at the event and request a licence for this one event. Please share the fee and the documents you need from us.',
  },
  college_approval: {
    to: 'The Principal / Dean of Student Affairs\n[College name], [City]',
    subject: 'approval to hold the event on campus',
    ask: 'We request approval to use [hall or ground] for the event, with sound until the time above and entry for outside guests from a list we will share. Our faculty coordinator is [name].',
  },
  fssai_registration: {
    to: 'The Designated Officer, Food Safety\n[District], [City]',
    subject: 'food stalls at the event',
    ask: 'Food will be sold at stalls during the event. Please tell us whether each stall needs FSSAI registration or a temporary permit, and which documents to submit.',
  },
  liquor_licence: {
    to: 'The Excise Officer\nState Excise Department, [District]',
    subject: 'a one-day licence to serve alcohol',
    ask: 'We request a one-day (occasional) licence to serve alcohol to adult guests at this function. Only adults will be served, and we will arrange safe rides home.',
  },
};

/**
 * The programme's hours in minutes since midnight: the plan's blocks when there is a plan
 * (a block that ends before it starts runs past midnight), else the usual start and length.
 * @example
 * programmeWindow({ eventType: 'workshop', startTime: '10:00' }); // { start: 600, end: 960 }
 */
export function programmeWindow(
  event: Pick<EventDetails, 'eventType' | 'startTime'>,
  plan?: Pick<EventPlan, 'schedule'>,
): ProgrammeWindow {
  if (plan === undefined || plan.schedule.length === 0) {
    const start = minutesOfDay(eventStart(event));
    return { start, end: start + EVENT_PROFILES[event.eventType].durationMinutes };
  }
  const blocks = plan.schedule.map((item) => {
    const from = minutesOfDay(item.start);
    const to = minutesOfDay(item.end);
    return { from, to: to < from ? to + MINUTES_PER_DAY : to };
  });
  return {
    start: Math.min(...blocks.map((b) => b.from)),
    end: Math.max(...blocks.map((b) => b.to)),
  };
}

/**
 * A clock time in 12-hour words with minutes, "the next day" past midnight.
 * @example
 * letterClock(1110); // '6:30 PM'
 * letterClock(1470); // '12:30 AM the next day'
 */
export function letterClock(minutes: number): string {
  const words = clockWords(clockOf(minutes));
  return minutes >= MINUTES_PER_DAY ? `${words} the next day` : words;
}

const LONG_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * A YYYY-MM-DD date as a letter writes it.
 * @example
 * longDate('2027-02-20'); // 'Saturday, 20 February 2027'
 */
export function longDate(isoDate: string): string {
  const parts = new Map(
    LONG_DATE.formatToParts(utcMidnight(isoDate)).map((p) => [p.type, p.value]),
  );
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.get(type) ?? '';
  return `${part('weekday')}, ${part('day')} ${part('month')} ${part('year')}`;
}

/** A field the organiser typed, cleaned, or the placeholder when it is empty. */
function filled(value: string | undefined, placeholder: string): string {
  const clean = sanitizeUserText(value ?? '', MAX_ORGANISER_CHARS);
  return clean === '' ? placeholder : clean;
}

/**
 * A plain, polite letter asking for one permission, with [placeholders] for what only the
 * organiser knows. The Workhorse's draft: read it, fill it in and send it yourself.
 * @example
 * permissionLetter(event, 'police_permission', { name: 'Asha Rao' }).startsWith('To,'); // true
 */
export function permissionLetter(
  event: EventDetails,
  requirementId: RequirementId,
  organiser: Organiser = {},
  plan?: Pick<EventPlan, 'schedule'>,
): string {
  const parts = LETTERS[requirementId];
  const window = programmeWindow(event, plan);
  const kind = EVENT_PROFILES[event.eventType].label.toLowerCase();
  const day = longDate(event.date);
  const team = filled(organiser.organisation, '[Organisation or family name]');
  const where = event.venue === 'outdoor' ? 'in the open' : 'indoors';
  return [
    `To,\n${parts.to}`,
    'Date: [Date of sending]',
    `Subject: Request for ${parts.subject}: ${withArticle(kind)} on ${day}`,
    'Respected Sir or Madam,',
    `I am writing on behalf of ${team} about ${withArticle(kind)} on ${day}, from ${letterClock(window.start)} to ${letterClock(window.end)}, at [Venue address]. We expect about ${event.guests} guests, and the event will be held ${where}.`,
    parts.ask,
    'I have enclosed [the venue booking letter] and [ID proof of the organiser]. Please let me know if you need anything else.',
    'Thank you.',
    `Yours faithfully,\n${filled(organiser.name, '[Your name]')}\n${team}\n${filled(organiser.phone, '[Phone]')} · ${filled(organiser.email, '[Email]')}`,
  ].join('\n\n');
}
