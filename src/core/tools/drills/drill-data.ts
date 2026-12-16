/**
 * Plan B drill data: the disruptions a drill can rehearse and the facts a message can add.
 *
 * Responsibility: the fixed list of disruptions and their reader labels, the vendors a no-show
 * can be about (by the budget line that pays them), the delay each drill assumes when none is
 * given, the people a "late" message can name (each shown with fixed words, never the typed
 * text), what the people already there may need (hungry, thirsty, restless, unwell), and the
 * input a drill runs on. Boundary: data and types only; drill-read.ts reads a message into
 * these, drills.ts runs the drill.
 */

/** Every disruption a Plan B drill can rehearse. */
export const DISRUPTIONS = [
  'speaker_late',
  'guest_of_honour_late',
  'guests_late',
  'heavy_rain',
  'power_cut',
  'vendor_no_show',
  'projector_down',
  'guest_surge',
  'food_short',
  'drinks_short',
] as const;
export type Disruption = (typeof DISRUPTIONS)[number];

/** How each disruption reads on a button or a card. */
export const DISRUPTION_LABELS: Readonly<Record<Disruption, string>> = {
  speaker_late: 'Speaker or performer is late',
  guest_of_honour_late: 'Birthday person, couple or guest of honour is late',
  guests_late: 'Guests arrive late',
  heavy_rain: 'Heavy rain',
  power_cut: 'Power cut',
  vendor_no_show: 'A vendor does not turn up',
  projector_down: 'Projector or screen stops working',
  guest_surge: 'More guests than expected',
  food_short: 'Food runs short',
  drinks_short: 'Water or drinks run out',
};

/** The budget lines whose vendor can fail to turn up. */
export const VENDOR_LINES = ['food', 'decor', 'entertainment', 'logistics'] as const;
export type VendorLine = (typeof VENDOR_LINES)[number];

/** Who the vendor on each line is, in a sentence. */
export const VENDOR_NAMES: Readonly<Record<VendorLine, string>> = {
  food: 'caterer',
  decor: 'decorator',
  entertainment: 'DJ or performer',
  logistics: 'sound and transport vendor',
};

/** The people a "late" message can name; a drill shows them with SUBJECT_WORDS, never the text typed. */
export const DRILL_SUBJECTS = [
  'birthday_person',
  'bride',
  'groom',
  'couple',
  'guest_of_honour',
  'chief_guest',
  'ceo',
  'boss',
] as const;
export type DrillSubject = (typeof DRILL_SUBJECTS)[number];

/** Each subject in a sentence. */
export const SUBJECT_WORDS: Readonly<Record<DrillSubject, string>> = {
  birthday_person: 'the birthday person',
  bride: 'the bride',
  groom: 'the groom',
  couple: 'the couple',
  guest_of_honour: 'the guest of honour',
  chief_guest: 'the chief guest',
  ceo: 'the CEO',
  boss: 'the boss',
};

/** The people an event is for: when they are late, the guests wait for them (not the other way). */
export const HONOREES: ReadonlySet<DrillSubject> = new Set<DrillSubject>([
  'birthday_person',
  'bride',
  'groom',
  'couple',
  'guest_of_honour',
]);

/** What the people already at the venue may need right now. */
export const SITUATION_NEEDS = ['hungry', 'thirsty', 'restless', 'unwell'] as const;
export type SituationNeed = (typeof SITUATION_NEEDS)[number];

/** What a problem no drill covers is about, named by fixed words (never the person's own). */
export const PROBLEM_THINGS = [
  'cake',
  'venue',
  'sound',
  'decor',
  'food',
  'lights',
  'transport',
] as const;
export type ProblemThing = (typeof PROBLEM_THINGS)[number];

/** The facts a message adds to a drill; anything left out takes the drill's usual figure. */
export interface DrillDetails {
  /** How late, or how long the outage lasts, in minutes. */
  readonly delayMinutes?: number;
  /** For a guest surge: how many more people than planned. */
  readonly extraGuests?: number;
  /** For a no-show: which vendor (by budget line); the caterer when the plan pays one. */
  readonly vendor?: VendorLine;
  /** Who is late, when the message names them ("the birthday boy", "the chief guest"). */
  readonly who?: DrillSubject;
  /** How many guests are already at the venue ("25 guests are already here"). */
  readonly presentGuests?: number;
  /** What the people already there need now. */
  readonly needs?: readonly SituationNeed[];
  /** For a problem no drill covers: what it is about ("the cake fell" → cake). */
  readonly thing?: ProblemThing;
}

/** What a drill is asked to rehearse. */
export interface DrillInput extends DrillDetails {
  readonly disruption: Disruption;
}

/** A drill's delay stays between five minutes and four hours. */
export const DRILL_DELAY_RANGE = { min: 5, max: 240 } as const;

/** Minutes each drill assumes when none are given (a guest surge has no delay). */
export const DEFAULT_DELAY: Readonly<Record<Disruption, number>> = {
  speaker_late: 30,
  guest_of_honour_late: 30,
  guests_late: 30,
  heavy_rain: 30,
  power_cut: 30,
  vendor_no_show: 60,
  projector_down: 15,
  guest_surge: 0,
  food_short: 20,
  drinks_short: 20,
};
