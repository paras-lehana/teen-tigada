/**
 * Event kit: the ready-to-send words for a planned event.
 *
 * Responsibility: from the event and its plan, write a WhatsApp invite (Indian-format date, the
 * time, the venue and an RSVP line), poster copy, a sponsor email with Bronze, Silver and Gold
 * tiers priced as shares of the budget, the volunteer crew and the registration form. Every fact
 * comes from the event or the plan; anything the plan does not know stays a [placeholder].
 * Boundary: pure text; nothing is sent from here.
 */
import { addDaysIso, minutesOfDay, clockOf } from '../dates.js';
import { countOf, formatInr, withArticle } from '../format.js';
import { CATEGORY_LABELS } from '../planner/event-types.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import type { EventDetails, EventPlan, EventType, ScheduleItem } from '../schemas/planner.js';
import { sanitizeUserText } from '../text.js';
import { registrationFields, type RegistrationField } from './event-kit-form.js';
import { volunteerRoles, type VolunteerRole } from './event-kit-crew.js';
import { MEAL_PATTERN, clockWords, indianDate } from './plan-words.js';

export { FIELD_TYPES, type FieldType, type RegistrationField } from './event-kit-form.js';
export { GUESTS_PER_VOLUNTEER, volunteerCount, type VolunteerRole } from './event-kit-crew.js';

/** What the host may add; each is cleaned and capped before it reaches the text. */
export interface EventKitOptions {
  readonly name?: string;
  readonly host?: string;
  readonly place?: string;
  /** Keeps the RSVP and sign-up dates from falling before today. */
  readonly today?: string;
}

export interface PosterCopy {
  readonly headline: string;
  readonly subline: string;
  readonly details: string[];
  readonly cta: string;
}

export interface SponsorTier {
  readonly name: 'Bronze' | 'Silver' | 'Gold';
  readonly amount: number;
  readonly perks: string;
}

export interface EventKit {
  /** WhatsApp-ready invitation. */
  readonly invite: string;
  readonly poster: PosterCopy;
  readonly sponsorEmail: { readonly subject: string; readonly body: string };
  readonly sponsorTiers: SponsorTier[];
  readonly volunteers: VolunteerRole[];
  readonly registration: {
    readonly title: string;
    readonly fields: RegistrationField[];
    /** YYYY-MM-DD */
    readonly closesOn: string;
  };
}

const MAX_OPTION_CHARS = 60;
const RSVP_DAYS_BEFORE = 3;
const SIGNUP_DAYS_BEFORE = 1;
const TIER_STEP = 500;
const MAX_HIGHLIGHTS = 4;
const TIERS: readonly Omit<SponsorTier, 'amount'>[] = [
  { name: 'Bronze', perks: 'your name on the poster and the registration page' },
  { name: 'Silver', perks: 'Bronze, plus a stall or standee at the venue' },
  { name: 'Gold', perks: 'Silver, plus a thank-you on stage and the top spot on the poster' },
];
const TIER_SHARES = [0.05, 0.1, 0.2] as const;
/** Arrival blocks: neither a highlight nor a meal, even when tea is served. */
const ARRIVAL = /registration|gates|arriv/i;
/** Types where strangers register; the others RSVP to the host. */
const REGISTERS: ReadonlySet<EventType> = new Set(['college_fest', 'workshop', 'meetup']);

/**
 * Sponsor tiers as 5, 10 and 20 percent of the budget, rounded to ₹500, each above the last.
 * @example
 * sponsorTiers(200000).map((tier) => tier.amount); // [10000, 20000, 40000]
 */
export function sponsorTiers(budget: number): SponsorTier[] {
  let floor = 0;
  return TIERS.map((tier, index) => {
    const share = Math.round((budget * (TIER_SHARES[index] ?? 0)) / TIER_STEP) * TIER_STEP;
    const amount = Math.max(share, floor + TIER_STEP);
    floor = amount;
    return { ...tier, amount };
  });
}

/** A date some days before the event, never before today and never after the event. */
function deadline(event: EventDetails, days: number, today: string | undefined): string {
  const date = addDaysIso(event.date, -days);
  return today !== undefined && date < today ? (today < event.date ? today : event.date) : date;
}

function cleaned(text: string | undefined): string | undefined {
  const value = sanitizeUserText(text ?? '', MAX_OPTION_CHARS);
  return value === '' ? undefined : value;
}

function timeRange(schedule: readonly ScheduleItem[]): string {
  const from = Math.min(...schedule.map((item) => minutesOfDay(item.start)));
  const to = Math.max(...schedule.map((item) => minutesOfDay(item.end)));
  return `${clockWords(clockOf(from))} to ${clockWords(clockOf(to))}`;
}

function venueWords(event: EventDetails, place: string | undefined): string {
  const kind = event.venue === 'outdoor' ? 'open air' : 'indoors';
  return place === undefined ? `[Venue address], ${kind}` : `${place}, ${kind}`;
}

/** The programme blocks worth naming on a poster: not registration, not meals. */
function highlights(schedule: readonly ScheduleItem[]): ScheduleItem[] {
  return schedule
    .filter((item) => !MEAL_PATTERN.test(item.title) && !ARRIVAL.test(item.title))
    .slice(0, MAX_HIGHLIGHTS);
}

interface KitFacts {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly name: string;
  /** False when the host gave no name and the kit calls it by its type. */
  readonly named: boolean;
  readonly label: string;
  readonly host: string | undefined;
  readonly place: string | undefined;
  readonly when: string;
  readonly rsvpBy: string;
  readonly closesOn: string;
}

function inviteText(facts: KitFacts): string {
  const { event, plan } = facts;
  const meals = plan.schedule.filter(
    (item) => MEAL_PATTERN.test(item.title) && !ARRIVAL.test(item.title),
  );
  const programme = highlights(plan.schedule).map((item) => item.title);
  const reply = REGISTERS.has(event.eventType)
    ? `Register by ${indianDate(facts.closesOn)}; there are ${countOf(event.guests, 'seat')}.`
    : `RSVP by ${indianDate(facts.rsvpBy)}: reply YES with how many of you are coming.`;
  return [
    `You are invited to ${facts.named ? facts.name : `our ${facts.label}`}!`,
    `Date: ${indianDate(event.date)}`,
    `Time: ${facts.when}`,
    `Venue: ${venueWords(event, facts.place)}`,
    ...(programme.length > 0 ? [`Programme: ${programme.join(', ')}.`] : []),
    ...(meals.length > 0 ? [`Food: ${meals.map((item) => item.title).join(', ')}.`] : []),
    reply,
    ...(facts.host === undefined ? [] : [`From ${facts.host}`]),
  ].join('\n');
}

function posterCopy(facts: KitFacts): PosterCopy {
  const { event, plan } = facts;
  return {
    headline: facts.name,
    subline: `${indianDate(event.date)} | ${facts.when} | ${venueWords(event, facts.place)}`,
    details: highlights(plan.schedule).map((item) => `${clockWords(item.start)}: ${item.title}`),
    cta: REGISTERS.has(event.eventType)
      ? `Register by ${indianDate(facts.closesOn)}. Seats are limited.`
      : `RSVP by ${indianDate(facts.rsvpBy)}.`,
  };
}

function sponsorEmail(facts: KitFacts, tiers: readonly SponsorTier[]): EventKit['sponsorEmail'] {
  const { event, plan, name, label } = facts;
  const what = facts.named ? `${name}, ${withArticle(label)}` : withArticle(label);
  const spend = [...plan.budget]
    .filter((line) => line.category !== 'contingency' && line.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2)
    .map((line) => CATEGORY_LABELS[line.category].toLowerCase());
  const body = [
    'Dear [Sponsor name],',
    '',
    `We are hosting ${what} for about ${countOf(event.guests, 'guest')} on ${indianDate(event.date)}, ${facts.when}, at ${venueWords(event, facts.place)}.`,
    'We would like your brand to be part of it. There are three ways to support it:',
    ...tiers.map((tier) => `- ${tier.name}, ${formatInr(tier.amount)}: ${tier.perks}.`),
    ...(spend.length > 0 ? [`Your support goes into the ${spend.join(' and ')}.`] : []),
    `Our total budget is ${formatInr(event.budget)}; we are happy to share the full plan.`,
    '',
    'Regards,',
    facts.host ?? '[Your name]',
    '[Phone number]',
  ];
  return {
    subject: `Sponsor ${name}: ${countOf(event.guests, 'guest')} on ${indianDate(event.date)}`,
    body: body.join('\n'),
  };
}

/**
 * The event kit: invite, poster, sponsor email and tiers, volunteers and registration form.
 * @example
 * buildEventKit(event, plan, { name: 'Code Sprint', today: '2026-12-14' }).poster.headline; // 'Code Sprint'
 */
export function buildEventKit(
  event: EventDetails,
  plan: EventPlan,
  opts: EventKitOptions = {},
): EventKit {
  const given = cleaned(opts.name);
  const name = given ?? EVENT_TYPE_LABELS[event.eventType];
  const label = EVENT_TYPE_LABELS[event.eventType].toLowerCase();
  const facts: KitFacts = {
    event,
    plan,
    name,
    named: given !== undefined,
    label,
    host: cleaned(opts.host),
    place: cleaned(opts.place),
    when: timeRange(plan.schedule),
    rsvpBy: deadline(event, RSVP_DAYS_BEFORE, opts.today),
    closesOn: deadline(event, SIGNUP_DAYS_BEFORE, opts.today),
  };
  const tiers = sponsorTiers(event.budget);
  return {
    invite: inviteText(facts),
    poster: posterCopy(facts),
    sponsorEmail: sponsorEmail(facts, tiers),
    sponsorTiers: tiers,
    volunteers: volunteerRoles(event, plan),
    registration: {
      title: `Register for ${given ?? `the ${label}`}`,
      fields: registrationFields(event, plan),
      closesOn: facts.closesOn,
    },
  };
}
