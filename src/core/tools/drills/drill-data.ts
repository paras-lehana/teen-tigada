/**
 * Plan B drill data: the disruptions a drill can rehearse, and how a typed message names one.
 *
 * Responsibility: the fixed list of disruptions and their reader labels, the vendors a no-show
 * can be about (by the budget line that pays them), the delay each drill assumes when none is
 * given, and `matchDisruption`, which reads English or Hinglish ("speaker is late", "baarish",
 * "light chali gayi", "caterer cancelled", "50 extra people", "juice is running out") into a drill input with any minutes,
 * extra guests or vendor it mentions. Boundary: data and reading only; drills.ts runs the drill.
 */
import { asciiDigits, sanitizeUserText } from '../../text.js';
import { parseMinutes } from '../what-if/what-if-when.js';

/** Every disruption a Plan B drill can rehearse. */
export const DISRUPTIONS = [
  'speaker_late',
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

/** What a drill is asked to rehearse; anything left out takes the drill's usual figure. */
export interface DrillInput {
  readonly disruption: Disruption;
  /** How late, or how long the outage lasts, in minutes. */
  readonly delayMinutes?: number;
  /** For a guest surge: how many more people than planned. */
  readonly extraGuests?: number;
  /** For a no-show: which vendor (by budget line); the caterer when the plan pays one. */
  readonly vendor?: VendorLine;
}

/** A drill's delay stays between five minutes and four hours. */
export const DRILL_DELAY_RANGE = { min: 5, max: 240 } as const;

/** Minutes each drill assumes when none are given (a guest surge has no delay). */
export const DEFAULT_DELAY: Readonly<Record<Disruption, number>> = {
  speaker_late: 30,
  guests_late: 30,
  heavy_rain: 30,
  power_cut: 30,
  vendor_no_show: 60,
  projector_down: 15,
  guest_surge: 0,
  food_short: 20,
  drinks_short: 20,
};

/** A message is one short sentence; anything longer is cut before reading. */
const MAX_DRILL_TEXT_CHARS = 300;

const VENDOR_WORD =
  /\b(?:caterer|catering|vendor|decorator|decor|tent\w*|halwai|dj|band|photographer|supplier|sound|florist|cab|bus|transport|entertain\w*|games?|music|performer|singer|artist|anchor|magician|show)\b/;
const NO_SHOW_WORD =
  /\b(?:cancel\w*|cancl\w*|canceld|called\s+off|postpon\w*|no[- ]show|backed\s+out|ditch\w*|not\s+coming|not\s+turn\w*\s+up|did\s*n[o']?t\s+(?:come|turn\s+up|show)|nahi\s+aa\w*|nahin\s+aa\w*|mana\s+kar\w*)/;
/** A supplier who is late is drilled as a no-show with that delay; a late performer is a late speaker. */
const SUPPLIER_WORD =
  /\b(?:caterer|catering|halwai|decorator|tent\w*|cab|bus|transport|supplier)\b/;
const LATE_WORD =
  /\b(?:late|delay\w*|stuck|running\s+behind|der\s+se|der\s+ho\w*|traffic|not\s+(?:here|arrived)|nahi\s+pahunch\w*)\b/;

/** Late guests (not the chief guest, who is drilled like a late speaker). */
const GUESTS_SUBJECT =
  /(?<!chief\s)(?<!special\s)\b(?:guests?|people|attendees|participants|students|invitees|mehmaan|mehman|log|logon|crowd|families|audience|everyone)\b/;
const PERFORMER_SUBJECT =
  /\b(?:speaker|performer|dj|band|anchor|emcee|singer|artist|chief\s+guest|priest|pandit|judge|host)\b/;

const DRINK_WORD =
  /\b(?:juices?|drinks?|water|paani|pani|tea|chai|coffee|cold\s*drinks?|lassi|sharbat|nimbu\s*pani|ice)\b/;
const RUNNING_OUT =
  /\b(?:short|(?:running|run|ran|runs)\s+out|finish\w*|over|khatam|khatm|kam|low|empty|not\s+enough|no\s+more)\b/;

/** Which disruption a message names, checked in this order (root causes first). */
const MATCHERS: readonly (readonly [Disruption, (text: string) => boolean])[] = [
  [
    'power_cut',
    (text) =>
      /\b(?:power\s*(?:cut|outage|failure|gone|off)|no\s+(?:power|electricity)|blackout|light\s+(?:chali|gayi|gai|nahi|nahin|off|gone)|bijli)/.test(
        text,
      ),
  ],
  [
    'heavy_rain',
    (text) => /\b(?:rain\w*|baa?ris\w*|storm|toofan|tufaan|downpour|thunder\w*)/.test(text),
  ],
  [
    'vendor_no_show',
    (text) =>
      (VENDOR_WORD.test(text) && NO_SHOW_WORD.test(text)) ||
      (SUPPLIER_WORD.test(text) && LATE_WORD.test(text)),
  ],
  [
    'food_short',
    (text) =>
      /\b(?:food|khana|khaana|plates?)\b.{0,24}\b(?:short|running\s+out|ran\s+out|finished|over|khatam|kam|not\s+enough)\b|\bnot\s+enough\s+food\b|\bran\s+out\s+of\s+food\b/.test(
        text,
      ),
  ],
  ['drinks_short', (text) => DRINK_WORD.test(text) && RUNNING_OUT.test(text)],
  [
    'guest_surge',
    (text) =>
      /\b\d+\s*(?:extra|more|additional|zyada|aur)\s+(?:people|guests?|log|logon)\b|\b(?:more|extra)\s+(?:people|guests)\b|\bcrowd\b|\bgate\s*crash/.test(
        text,
      ),
  ],
  ['projector_down', (text) => /\b(?:projector|screen|hdmi|slides?|display)\b/.test(text)],
  [
    'guests_late',
    (text) => LATE_WORD.test(text) && GUESTS_SUBJECT.test(text) && !PERFORMER_SUBJECT.test(text),
  ],
  ['speaker_late', (text) => LATE_WORD.test(text)],
];

function extraIn(text: string): number | undefined {
  const count =
    /(\d+)\s*(?:extra|more|additional|zyada|aur)?\s*(?:people|guests?|log|logon)\b/.exec(text);
  return count === null ? undefined : Number(count[1]);
}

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

function vendorIn(text: string): VendorLine | undefined {
  return VENDOR_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
}

function detailsFor(text: string, disruption: Disruption): Omit<DrillInput, 'disruption'> {
  const delay = disruption === 'guest_surge' ? undefined : parseMinutes(text);
  const extra = disruption === 'guest_surge' ? extraIn(text) : undefined;
  const vendor = disruption === 'vendor_no_show' ? vendorIn(text) : undefined;
  return {
    ...(delay === undefined ? {} : { delayMinutes: delay }),
    ...(extra === undefined ? {} : { extraGuests: extra }),
    ...(vendor === undefined ? {} : { vendor }),
  };
}

/**
 * The drill a message asks for, with the minutes, extra guests or vendor it mentions; undefined
 * when no disruption is named.
 * @example
 * matchDisruption('Speaker is 45 minutes late'); // { disruption: 'speaker_late', delayMinutes: 45 }
 * matchDisruption('light chali gayi'); // { disruption: 'power_cut' }
 * matchDisruption('50 extra people aa gaye'); // { disruption: 'guest_surge', extraGuests: 50 }
 */
export function matchDisruption(text: string): DrillInput | undefined {
  const clean = asciiDigits(sanitizeUserText(text, MAX_DRILL_TEXT_CHARS)).toLowerCase();
  const found = MATCHERS.find(([, test]) => test(clean));
  if (found === undefined) return undefined;
  const [disruption] = found;
  return { disruption, ...detailsFor(clean, disruption) };
}
