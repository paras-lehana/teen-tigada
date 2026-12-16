/**
 * Plan B reading: which drill a typed message names, and the facts around it.
 *
 * Responsibility: read English or Hinglish ("speaker is late", "baarish", "light chali gayi",
 * "caterer cancelled", "50 extra people", "juice is running out", "birthday boy abhi tak nahi
 * aaya") into the closest drill with its minutes, extra guests or vendor. "Late" is read clause by
 * clause, so in "the birthday person is late, and 25 guests are hungry" the birthday person is
 * late, not the guests. Also read: who is late (fixed subjects only), how many guests are already
 * there and what they need, other problems named in other clauses, and how well the drill fits:
 * exactly, covered by code's own lines, partly, or not at all. Boundary: pure reading; the word
 * lists live in drill-words.ts.
 */
import { asciiDigits, sanitizeUserText } from '../../text.js';
import { parseMinutes } from '../what-if/what-if-when.js';
import type { Disruption, DrillDetails, DrillInput } from './drill-data.js';
import {
  ALREADY_HERE,
  BRIDE_AND_GROOM,
  DRILL_CLAUSE_BREAK,
  DRINK_WORD,
  FOOD_SHORT_WORD,
  GUESTS_SUBJECT,
  HONOREE_LATE,
  LATE_WORD,
  NO_SHOW_WORD,
  PERFORMER_SUBJECT,
  POWER_WORD,
  PROBLEM_WORD,
  PROJECTOR_WORD,
  RAIN_WORD,
  RUNNING_OUT,
  SUPPLIER_WORD,
  SURGE_WORD,
  thingIn,
  VENDOR_WORD,
  extraIn,
  honoreeIn,
  onlySubjectIn,
  situationIn,
  subjectIn,
  vendorIn,
} from './drill-words.js';

/** A message is one short sentence; anything longer is cut before reading. */
const MAX_DRILL_TEXT_CHARS = 300;

/** A reader returns the clause (or the whole message) it read the problem in. */
type Reader = (text: string, clauses: readonly string[]) => string | undefined;
const whole =
  (test: (text: string) => boolean): Reader =>
  (text) =>
    test(text) ? text : undefined;
const inClause =
  (test: (clause: string) => boolean): Reader =>
  (_text, clauses) =>
    clauses.find(test);

/** Which disruption a message names, checked in this order (root causes first). */
const MATCHERS: readonly (readonly [Disruption, Reader])[] = [
  ['power_cut', whole((text) => POWER_WORD.test(text))],
  ['heavy_rain', whole((text) => RAIN_WORD.test(text))],
  [
    'guest_of_honour_late',
    inClause(
      (clause) =>
        honoreeIn(clause) !== undefined && (LATE_WORD.test(clause) || HONOREE_LATE.test(clause)),
    ),
  ],
  [
    'vendor_no_show',
    whole(
      (text) =>
        (VENDOR_WORD.test(text) && NO_SHOW_WORD.test(text)) ||
        (SUPPLIER_WORD.test(text) && LATE_WORD.test(text)),
    ),
  ],
  ['food_short', whole((text) => FOOD_SHORT_WORD.test(text))],
  ['drinks_short', whole((text) => DRINK_WORD.test(text) && RUNNING_OUT.test(text))],
  ['guest_surge', whole((text) => SURGE_WORD.test(text))],
  ['projector_down', whole((text) => PROJECTOR_WORD.test(text))],
  [
    'guests_late',
    inClause(
      (clause) =>
        LATE_WORD.test(clause) &&
        GUESTS_SUBJECT.test(clause) &&
        !PERFORMER_SUBJECT.test(clause) &&
        !ALREADY_HERE.test(clause),
    ),
  ],
  ['speaker_late', inClause((clause) => LATE_WORD.test(clause))],
];

interface Matched {
  readonly disruption: Disruption;
  /** The clause (or the whole message) the drill was read in. */
  readonly used: string;
}

function firstMatch(text: string, clauses: readonly string[]): Matched | undefined {
  for (const [disruption, read] of MATCHERS) {
    const used = read(text, clauses);
    if (used !== undefined) return { disruption, used };
  }
  return undefined;
}

/** The facts for a drill: minutes from the clause it was read in first, then the whole message. */
function detailsFor(text: string, used: string, disruption: Disruption): DrillDetails {
  const delay =
    disruption === 'guest_surge' ? undefined : (parseMinutes(used) ?? parseMinutes(text));
  const extra = disruption === 'guest_surge' ? extraIn(text) : undefined;
  const vendor = disruption === 'vendor_no_show' ? vendorIn(text) : undefined;
  const subject = onlySubjectIn(used);
  const named = disruption === 'guest_of_honour_late' || disruption === 'speaker_late';
  return {
    ...(delay === undefined ? {} : { delayMinutes: delay }),
    ...(extra === undefined ? {} : { extraGuests: extra }),
    ...(vendor === undefined ? {} : { vendor }),
    ...(named && subject !== undefined ? { who: subject } : {}),
    ...situationIn(text),
  };
}

/** How well the closest drill fits what was typed. */
export type DrillFit = 'exact' | 'covered' | 'partial' | 'none';

/** A message read for Plan B. */
export interface SituationRead {
  /** The closest drill, with every fact read; undefined when no drill fits. */
  readonly input: DrillInput | undefined;
  /** exact: the drill alone; covered: plus facts code's own lines handle (hungry guests, a head
   * count); partial: another problem is named too; none: no drill fits. */
  readonly fit: DrillFit;
  /** Other drills named in other clauses ("… and the DJ cancelled"). */
  readonly also: readonly Disruption[];
  /** The facts read from the whole message, for a Plan B with no drill behind it. */
  readonly details: DrillDetails;
  /** True when something going wrong was named (a drill, a broken thing or a need). */
  readonly problem: boolean;
}

/** Partly when another problem was named; covered when code's own lines handle the extra facts. */
function fitOf(input: DrillInput, more: boolean): DrillFit {
  if (more) return 'partial';
  const covered = (input.needs ?? []).length > 0 || input.presentGuests !== undefined;
  return covered ? 'covered' : 'exact';
}

/** The message in lower case, ASCII digits and the couple as one word, split into clauses. */
function clausesOf(text: string): { readonly clean: string; readonly clauses: string[] } {
  const clean = asciiDigits(sanitizeUserText(text, MAX_DRILL_TEXT_CHARS))
    .toLowerCase()
    .replace(BRIDE_AND_GROOM, 'couple');
  const clauses = clean
    .split(DRILL_CLAUSE_BREAK)
    .map((clause) => clause.trim())
    .filter((clause) => clause !== '');
  return { clean, clauses };
}

/**
 * The drill a message asks for, the facts around it and how well it fits.
 * @example
 * readSituation('Birthday person is 45 mins late, and 25 guests are already hungry').input;
 * // { disruption: 'guest_of_honour_late', delayMinutes: 45, who: 'birthday_person', presentGuests: 25, needs: ['hungry'] }
 */
export function readSituation(text: string): SituationRead {
  const { clean, clauses } = clausesOf(text);
  const found = firstMatch(clean, clauses);
  const own = clauses.map((clause) => ({ clause, named: firstMatch(clause, [clause]) }));
  // Minutes are a delay only when the words say something is late ('dinner is an hour away' is not).
  const minutes = LATE_WORD.test(clean) ? parseMinutes(clean) : undefined;
  const details: DrillDetails = {
    ...(minutes === undefined ? {} : { delayMinutes: minutes }),
    ...situationIn(clean),
  };
  const loose = own.some(
    ({ clause, named }) =>
      named === undefined && clause !== found?.used && PROBLEM_WORD.test(clause),
  );
  const problem = found !== undefined || loose || (details.needs ?? []).length > 0;
  if (found === undefined) {
    // Only a named problem has a subject; "kids are hungry, dinner is an hour away" is about hunger.
    const thing = PROBLEM_WORD.test(clean) ? thingIn(clean) : undefined;
    const about = thing === undefined ? details : { ...details, thing };
    return { input: undefined, fit: 'none', also: [], details: about, problem };
  }
  const input: DrillInput = {
    disruption: found.disruption,
    ...detailsFor(clean, found.used, found.disruption),
  };
  const also = [
    ...new Set(
      own.flatMap(({ clause, named }) =>
        named === undefined ||
        named.disruption === found.disruption ||
        continues(clause, named.disruption)
          ? []
          : [named.disruption],
      ),
    ),
  ];
  return { input, fit: fitOf(input, also.length > 0 || loose), also, details, problem };
}

/** "…, 30 minutes late" names nobody: it says how late, not that someone else is late too. */
function continues(clause: string, disruption: Disruption): boolean {
  return (
    disruption === 'speaker_late' &&
    !PERFORMER_SUBJECT.test(clause) &&
    subjectIn(clause) === undefined
  );
}

/**
 * True when code's own Plan B does not cover the words and a model may write them: the drill
 * fits only partly, or no drill fits but a problem was named.
 * @example
 * needsWriting(readSituation('the birthday boy is late and the cake fell')); // true
 */
export function needsWriting(read: SituationRead): boolean {
  return read.fit === 'partial' || (read.fit === 'none' && read.problem);
}

/**
 * The drill a message asks for, with the minutes, extra guests, vendor or person it mentions;
 * undefined when no disruption is named.
 * @example
 * matchDisruption('Speaker is 45 minutes late'); // { disruption: 'speaker_late', delayMinutes: 45 }
 * matchDisruption('light chali gayi'); // { disruption: 'power_cut' }
 * matchDisruption('50 extra people aa gaye'); // { disruption: 'guest_surge', extraGuests: 50 }
 */
export function matchDisruption(text: string): DrillInput | undefined {
  return readSituation(text).input;
}
