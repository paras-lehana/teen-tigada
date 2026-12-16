/**
 * Plan B's word lists: how people say, in English or Hinglish, what went wrong on the day.
 *
 * Responsibility: the patterns the Plan B reader matches (late, cancelled, running out, the rain,
 * a power cut, a broken thing), who a clause names (the birthday person, the couple, the chief
 * guest: fixed subjects only, never the typed words), how many guests are already there, what
 * they need (hungry, thirsty, restless, unwell), which vendor a no-show is about and how many
 * extra guests came. Boundary: data and small lookups; drill-read.ts decides which drill fits.
 */
import {
  type DrillDetails,
  type DrillSubject,
  HONOREES,
  type ProblemThing,
  SITUATION_NEEDS,
  type SituationNeed,
  type VendorLine,
} from './drill-data.js';

export const VENDOR_WORD =
  /\b(?:caterer|catering|vendor|decorator|decor|tent\w*|halwai|dj|band|photographer|supplier|sound|florist|cab|bus|transport|entertain\w*|games?|music|performer|singer|artist|anchor|magician|show)\b/;
export const NO_SHOW_WORD =
  /\b(?:cancel\w*|cancl\w*|canceld|called\s+off|postpon\w*|no[- ]show|backed\s+out|ditch\w*|not\s+coming|not\s+turn\w*\s+up|did\s*n[o']?t\s+(?:come|turn\s+up|show)|nahi\s+aa\w*|nahin\s+aa\w*|mana\s+kar\w*)/;
/** A supplier who is late is drilled as a no-show with that delay; a late performer is a late speaker. */
export const SUPPLIER_WORD =
  /\b(?:caterer|catering|halwai|decorator|tent\w*|cab|bus|transport|supplier)\b/;
export const LATE_WORD =
  /\b(?:late|delay\w*|stuck|running\s+behind|der\s+se|der\s+ho\w*|traffic|not\s+(?:here|arrived)|nahi\s+pahunch\w*)\b/;
/** How people say the guest of honour has not come yet ("not ready", "abhi tak nahi aaya"). */
export const HONOREE_LATE =
  /\b(?:not\s+(?:ready|here|there|come|arrived|reached)|ready\s+nahi|tay?yaa?r\s+nahi|(?:abhi\s+tak\s+)?nahin?\s+(?:aa|pahunch)\w*|on\s+the\s+way|raa?st[ae]\s+mein|yet\s+to\s+(?:come|arrive|reach))/;

/** Late guests (not the chief guest, who is drilled like a late speaker). */
export const GUESTS_SUBJECT =
  /(?<!chief\s)(?<!special\s)\b(?:guests?|people|attendees|participants|students|invitees|mehmaan|mehman|log|logon|crowd|families|audience|everyone)\b/;
export const PERFORMER_SUBJECT =
  /\b(?:speaker|performer|dj|band|anchor|emcee|singer|artist|chief\s+guest|priest|pandit|judge|host)\b/;
/** Guests who are already there are not late, whatever else the clause says. */
export const ALREADY_HERE =
  /\b(?:already|pahunch\s+gaye|aa\s+gaye|aa\s+chuke|are\s+here|at\s+the\s+venue)\b/;

export const POWER_WORD =
  /\b(?:power\s*(?:cut|outage|failure|gone|off)|no\s+(?:power|electricity)|blackout|light\s+(?:chali|gayi|gai|nahi|nahin|off|gone)|bijli)/;
export const RAIN_WORD = /\b(?:rain\w*|baa?ris\w*|storm|toofan|tufaan|downpour|thunder\w*)/;
export const FOOD_SHORT_WORD =
  /\b(?:food|khana|khaana|plates?)\b.{0,24}\b(?:short|running\s+out|ran\s+out|finished|over|khatam|kam|not\s+enough)\b|\bnot\s+enough\s+food\b|\bran\s+out\s+of\s+food\b/;
export const DRINK_WORD =
  /\b(?:juices?|drinks?|water|paani|pani|tea|chai|coffee|cold\s*drinks?|lassi|sharbat|nimbu\s*pani|ice)\b/;
export const RUNNING_OUT =
  /\b(?:short|(?:running|run|ran|runs)\s+out|finish\w*|over|khatam|khatm|kam|low|empty|not\s+enough|no\s+more)\b/;
export const SURGE_WORD =
  /\b\d+\s*(?:extra|more|additional|zyada|aur)\s+(?:people|guests?|log|logon)\b|\b(?:more|extra)\s+(?:people|guests)\b|\bcrowd\b|\bgate\s*crash/;
export const PROJECTOR_WORD = /\b(?:projector|screen|hdmi|slides?|display)\b/;

/** Something broken or gone wrong that no drill reads: the drill then fits only partly. */
export const PROBLEM_WORD =
  /\b(?:not\s+working|broke\w*|stopped|fell|fallen|spil\w*|torn|lost|missing|fight\w*|leak\w*|kharab|toot\w*|gir\s+gay\w*|kho\s+gay\w*|not\s+ready|burnt|stolen|chori|jhagda|accident|double[\s-]?booked|overbooked|cancell?ed\s+(?:our|the)\s+(?:booking|hall|venue)|(?:hall|venue|room)\s+(?:is\s+)?(?:not\s+available|unavailable|closed|locked|flooded)|no\s+(?:hall|venue)|hall\s+nahi\s+mil\w*)\b/;

/** What a problem is about, first match wins (a broken cake stand is still about the cake). */
const THING_PATTERNS: readonly (readonly [ProblemThing, RegExp])[] = [
  ['cake', /\bcakes?\b/],
  ['venue', /\b(?:venue|hall|banquet|lawn|room|booking|double[\s-]?booked)\b/],
  ['sound', /\b(?:sound|mic|mike|speakers?|dj|music\s+system|amplifier)\b/],
  ['lights', /\b(?:lights?|lighting|bulbs?)\b/],
  ['decor', /\b(?:decor\w*|decoration\w*|flowers?|balloons?|backdrop|stage)\b/],
  ['food', /\b(?:food|khana|dinner|lunch|snacks?|buffet|caterer)\b/],
  ['transport', /\b(?:bus|cab|taxi|car|transport|parking)\b/],
];

/** What a problem is about, or undefined ("the cake fell on the floor" → 'cake'). */
export function thingIn(text: string): ProblemThing | undefined {
  return THING_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
}

/** Clause breaks for the "late" readers: a comma or full stop outside a figure, ";", "and", "but". */
export const DRILL_CLAUSE_BREAK =
  /,(?!\d)|\.(?!\d)|[;!?\n]|\s(?:and|aur|but|while|lekin|whereas)\s/;
/** "Bride and groom" is one subject, the couple, read before the clauses split it in two. */
export const BRIDE_AND_GROOM =
  /\b(?:bride\s+(?:and|aur|&)\s+groom|groom\s+(?:and|aur|&)\s+bride|dulha\s+(?:aur\s+)?dulhan|dulhan\s+(?:aur\s+)?dulha)\b/g;

/** Who a clause names, most specific first. */
const SUBJECT_PATTERNS: readonly (readonly [DrillSubject, RegExp])[] = [
  ['couple', /\b(?:couple|newly\s*weds?)\b/],
  [
    'birthday_person',
    /\b(?:birthday|b'?day)\s+(?:boy|girl|person|kid|child|baby|star|wal[ae])\b|\bjanam\s*din\s+wal[ae]\b/,
  ],
  ['bride', /\b(?:bride|dulhan|dulhaniya)\b/],
  ['groom', /\b(?:groom|dulha|dulhe)\b/],
  ['guest_of_honour', /\bguests?\s+of\s+honou?rs?\b|\bhonou?rees?\b|\bretiree\b/],
  ['chief_guest', /\bchief\s+guest\b|\bmukhya\s+atithi\b/],
  ['ceo', /\b(?:ceo|md|managing\s+director|founder|chairman)\b/],
  ['boss', /\bboss\b/],
];

/** What the people already there need, by the words for it. */
const NEED_WORDS: Readonly<Record<SituationNeed, RegExp>> = {
  hungry: /\b(?:hungry|bhook\w*|bhukh\w*|bhuk[he]\w*|starving|khana\s+kab)\b/,
  thirsty: /\b(?:thirsty|pyaa?s\w*)\b/,
  restless: /\b(?:bored|restless|impatient|irritated|angry|leaving|naraz\w*|pareshaan)\b/,
  unwell: /\b(?:faint\w*|unwell|injur\w*|chakkar|tabiyat|sick|vomit\w*|hurt)\b/,
};
const PRESENT_GUESTS =
  /(\d+)\s*(?:guests?|people|log|logon|kids|children|bachche|mehmaan|mehman)\b[^,.;]*?\b(?:already|here|waiting|at\s+the\s+venue|hungry|thirsty|pahunch\s+gaye|aa\s+gaye|aa\s+chuke)\b/;

/** Which vendor a no-show message names, by the line that pays them. */
const VENDOR_PATTERNS: readonly (readonly [VendorLine, RegExp])[] = [
  ['food', /\b(?:caterer|catering|halwai|food|khana)\b/],
  ['decor', /\b(?:decorator|decor|tent\w*|florist|flowers?)\b/],
  [
    'entertainment',
    /\b(?:dj|band|performer|singer|artist|anchor|emcee|photographer|entertain\w*|games?|music|magician|show)\b/,
  ],
  ['logistics', /\b(?:sound|cab|bus|transport|generator|security)\b/],
];

/** Who a clause names, if anyone on the fixed list (the first, most specific one). */
export function subjectIn(clause: string): DrillSubject | undefined {
  return SUBJECT_PATTERNS.find(([, pattern]) => pattern.test(clause))?.[0];
}

/**
 * The one person a clause names; nobody when it names two ("birthday person or couple").
 * @example
 * onlySubjectIn('the groom is late'); // 'groom'
 * onlySubjectIn('birthday person or couple is late'); // undefined
 */
export function onlySubjectIn(clause: string): DrillSubject | undefined {
  const named = SUBJECT_PATTERNS.filter(([, pattern]) => pattern.test(clause));
  return named.length === 1 ? named[0]?.[0] : undefined;
}

/** The guest of honour a clause names (birthday person, bride, groom, couple), if any. */
export function honoreeIn(clause: string): DrillSubject | undefined {
  const subject = subjectIn(clause);
  return subject !== undefined && HONOREES.has(subject) ? subject : undefined;
}

/** How many extra guests a surge message names. */
export function extraIn(text: string): number | undefined {
  const count =
    /(\d+)\s*(?:extra|more|additional|zyada|aur)?\s*(?:people|guests?|log|logon)\b/.exec(text);
  return count === null ? undefined : Number(count[1]);
}

/** Which vendor a no-show message names. */
export function vendorIn(text: string): VendorLine | undefined {
  return VENDOR_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
}

/**
 * How many guests are already there, and what they need; read anywhere in the message.
 * @example
 * situationIn('25 guests are already hungry'); // { presentGuests: 25, needs: ['hungry'] }
 */
export function situationIn(text: string): Pick<DrillDetails, 'presentGuests' | 'needs'> {
  const present = PRESENT_GUESTS.exec(text);
  const needs = SITUATION_NEEDS.filter((need) => NEED_WORDS[need].test(text));
  return {
    ...(present === null ? {} : { presentGuests: Number(present[1]) }),
    ...(needs.length === 0 ? {} : { needs }),
  };
}
