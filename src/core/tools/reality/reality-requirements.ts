/**
 * The permissions an event in India probably needs, and why.
 *
 * Responsibility: one rule per permission (sound, the 10 PM quiet hours, police, fire, recorded
 * music, campus approval, food stalls, alcohol), each reading a few facts about the event and
 * returning who grants it, why, and how sure we are. 'verified' only when a statute or an official
 * page backs it (the Noise Pollution (Regulation and Control) Rules, 2000; CPCB); the rest are
 * 'likely_required' (usual practice) or 'unverified' (check locally).
 * Boundary: a desk check from public rules, never legal advice; pure. reality-check.ts adds the
 * calendar and the summary; permission-letters.ts drafts the letters.
 */
import { QUIET_HOURS_END, QUIET_HOURS_START } from '../../planner/plan-math.js';
import type { EventDetails, EventPlan, EventType } from '../../schemas/planner.js';
import type { CalendarEntry, CalendarSource } from './india-calendar.js';
import {
  type ProgrammeWindow,
  type RequirementId,
  letterClock,
  programmeWindow,
} from './permission-letters.js';

/** How sure the check is: backed by a statute or official page, usual practice, or check locally. */
export const REQUIREMENT_STATUSES = ['verified', 'likely_required', 'unverified'] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export interface Requirement {
  readonly id: RequirementId;
  readonly title: string;
  readonly why: string;
  /** Who grants it or checks it. */
  readonly authority: string;
  readonly status: RequirementStatus;
  /** Present when a statute or official page backs it (always, for 'verified'). */
  readonly source?: CalendarSource;
}

/** Above this many guests a gathering is large: police and fire usually want to know. */
export const LARGE_GATHERING_GUESTS = 200;

export const NOISE_RULES: CalendarSource = {
  label:
    'Noise Pollution (Regulation and Control) Rules, 2000, rule 5 (Gazette S.O. 123(E), India Code)',
  url: 'https://upload.indiacode.nic.in/showfile?actid=AC_CEN_16_18_00011_198629_1517807327582&type=rule&filename=14.02.2000_rules_s.o._123(e)_the_noise_pollution_(regulation_and_control)_rules,_2000.pdf',
};
export const CPCB_NOISE: CalendarSource = {
  label: "CPCB do's and don'ts: no loudspeakers from 10 p.m. to 6 a.m. except in closed premises",
  url: 'https://cpcb.nic.in/Do-s-and-Don-ts/',
};

/** Event types that usually play recorded music in a public or company setting. */
const MUSIC_EVENT_TYPES: ReadonlySet<EventType> = new Set(['college_fest', 'office_party']);
const MUSIC_WORDS = /\b(?:dj|music|songs?|playlist|band|gaana|gaane|dance floor)\b/;
const CAMPUS_WORDS = /\b(?:campus|college|university|institute|school|iit|nit)\b/;
const STALL_WORDS = /\b(?:stalls?|food court|sell(?:ing)? food|food sale)\b/;
const ALCOHOL_WORDS =
  /\b(?:alcohol|liquor|bar|bartender|beer|wine|whisk(?:e)?y|vodka|rum|cocktails?|daaru|daru|sharab)\b/;

/** What the rules below read about an event. */
interface Facts {
  readonly event: EventDetails;
  readonly window: ProgrammeWindow;
  readonly outdoor: boolean;
  readonly late: boolean;
  readonly large: boolean;
  readonly notes: string;
  readonly dryDay: boolean;
}

type RequirementRule = (facts: Facts) => Requirement | undefined;

const NOISE_AUTHORITY = 'The local police (the authority under the noise rules)';

const loudspeakerPermission: RequirementRule = (f) =>
  f.outdoor
    ? {
        id: 'loudspeaker_permission',
        title: 'Written permission to use loudspeakers',
        why: 'Sound in the open needs written permission from the authority before you use it (rule 5(1) of the Noise Pollution Rules, 2000).',
        authority:
          'The local police or district administration (the authority under the noise rules)',
        status: 'verified',
        source: NOISE_RULES,
      }
    : undefined;

const quietHours: RequirementRule = (f) => {
  if (!f.late) return undefined;
  const hours = `Your programme runs from ${letterClock(f.window.start)} to ${letterClock(f.window.end)}.`;
  return f.outdoor
    ? {
        id: 'quiet_hours',
        title: 'No loudspeakers in the open from 10 PM to 6 AM',
        why: `${hours} Loudspeakers in the open are barred from 10 PM to 6 AM, so end the sound by 10 PM or move it indoors.`,
        authority: NOISE_AUTHORITY,
        status: 'verified',
        source: NOISE_RULES,
      }
    : {
        id: 'quiet_hours',
        title: 'After 10 PM, keep the sound inside a closed hall',
        why: `${hours} From 10 PM to 6 AM sound systems may run only inside closed premises such as halls, so keep doors shut and nothing playing outside.`,
        authority: NOISE_AUTHORITY,
        status: 'verified',
        source: CPCB_NOISE,
      };
};

const policePermission: RequirementRule = (f) => {
  if (!f.outdoor && !f.large) return undefined;
  const crowd = ` With about ${f.event.guests} guests, expect them to ask for your crowd and parking plan.`;
  return {
    id: 'police_permission',
    title: 'Police permission for the gathering',
    why: f.outdoor
      ? `Outdoor gatherings usually need the local police station's permission for crowd, traffic and sound; rules differ by city.${f.large ? crowd : ''}`
      : `About ${f.event.guests} guests is a large gathering, so the police usually want to know your crowd, parking and traffic plan.`,
    authority: 'The local police station (and the traffic police if roads are used)',
    status: 'likely_required',
  };
};

const fireNoc: RequirementRule = (f) =>
  f.large
    ? {
        id: 'fire_noc',
        title: 'Fire safety clearance (fire NOC)',
        why: f.outdoor
          ? `A tent or pandal for about ${f.event.guests} guests usually needs fire clearance for the structure, the cooking and the lights.`
          : `A hall for about ${f.event.guests} guests needs a valid fire NOC; ask the venue for a copy and check that the exits are clear.`,
        authority: 'The state Fire and Emergency Services (through the venue, for a hall)',
        status: 'likely_required',
      }
    : undefined;

const musicLicence: RequirementRule = (f) =>
  MUSIC_EVENT_TYPES.has(f.event.eventType) || MUSIC_WORDS.test(f.notes)
    ? {
        id: 'music_licence',
        title: 'Licence to play recorded music (PPL / IPRS)',
        why: 'Playing recorded songs at a public or company event usually needs a licence (PPL for recordings, IPRS for the songs); many venues and DJs already hold one, so ask them first.',
        authority:
          'Phonographic Performance Limited (PPL) and the Indian Performing Right Society (IPRS)',
        status: 'likely_required',
      }
    : undefined;

const collegeApproval: RequirementRule = (f) =>
  f.event.eventType === 'college_fest' || CAMPUS_WORDS.test(f.notes)
    ? {
        id: 'college_approval',
        title: 'Written approval from the college',
        why: 'An event on campus needs the college’s written approval for the dates, the spaces, the sound and any outside guests.',
        authority: 'The principal or the dean of student affairs',
        status: 'likely_required',
      }
    : undefined;

const fssaiRegistration: RequirementRule = (f) =>
  f.event.eventType === 'college_fest' || STALL_WORDS.test(f.notes)
    ? {
        id: 'fssai_registration',
        title: 'FSSAI registration for food stalls',
        why: 'Stalls that sell food may each need FSSAI registration, so ask every food vendor for their FSSAI number. Not checked against the regulations here.',
        authority: 'The district food safety office (FSSAI)',
        status: 'unverified',
      }
    : undefined;

const liquorLicence: RequirementRule = (f) =>
  ALCOHOL_WORDS.test(f.notes)
    ? {
        id: 'liquor_licence',
        title: 'Licence to serve alcohol',
        why: `Serving alcohol usually needs a one-day licence from the State Excise Department unless the venue’s bar licence covers it.${f.dryDay ? ' Your date is a national holiday, which many states keep as a dry day.' : ''}`,
        authority: 'The State Excise Department',
        status: 'likely_required',
      }
    : undefined;

/** In the order of REQUIREMENT_IDS. */
const RULES: readonly RequirementRule[] = [
  loudspeakerPermission,
  quietHours,
  policePermission,
  fireNoc,
  musicLicence,
  collegeApproval,
  fssaiRegistration,
  liquorLicence,
];

/**
 * The permissions an event probably needs, in REQUIREMENT_IDS order. `onTheDay` are the calendar
 * entries on the event's date (a national holiday is a dry day in many states); pass the plan to
 * time the programme from its schedule.
 * @example
 * requirementsFor({ ...event, venue: 'outdoor', startTime: '20:00' }, []).map((r) => r.id);
 * // ['loudspeaker_permission', 'quiet_hours', 'police_permission', …]
 */
export function requirementsFor(
  event: EventDetails,
  onTheDay: readonly CalendarEntry[],
  plan?: EventPlan,
): Requirement[] {
  const window = programmeWindow(event, plan);
  const facts: Facts = {
    event,
    window,
    outdoor: event.venue === 'outdoor',
    late: window.start < QUIET_HOURS_END || window.end > QUIET_HOURS_START,
    large: event.guests > LARGE_GATHERING_GUESTS,
    notes: (event.notes ?? '').toLowerCase(),
    dryDay: onTheDay.some((entry) => entry.kind === 'national_holiday'),
  };
  return RULES.flatMap((rule) => rule(facts) ?? []);
}
