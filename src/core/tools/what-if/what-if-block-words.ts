/**
 * The words a person uses for one block's times, as patterns the block reader tries in order.
 *
 * Responsibility: every way the readers know to say "runs longer", "ends at", "till", "more
 * minutes", "move" and "start", in English and Hinglish; the old time to ignore ("from 7:30pm");
 * which words name the whole day, a meal or a field of the form rather than a block. Patterns
 * capture the block's words first and the new time's words second. Boundary: patterns only, on
 * lower-case text; what-if-block.ts decides what a match means.
 */
const CLOCK_NUMBER = String.raw`\d{1,2}(?:[:.]\d{2})?`;
const DAY_PART = String.raw`(?:subah|savere|dopahar|dopehar|shaam|sham|raat)`;
const UNTIL = String.raw`(?:till|until|upto|up\s+to)`;
const HELPERS = String.raw`(?:(?:should|must|can|will|may|to)\s+)*`;

/** The old time in a sentence: "from 7:30pm", "instead of 7 pm", "7:30 se" before the new one. */
export const OLD_TIME = new RegExp(
  String.raw`\b(?:from|instead\s+of|rather\s+than)\s+${CLOCK_NUMBER}\s*(?:[ap]\.?\s?m\b\.?)?|\b(?:${DAY_PART}\s+)?${CLOCK_NUMBER}\s*(?:[ap]m\s+)?(?:baje\s+)?se\s+(?=\S*\s*\d)`,
  'g',
);
/** Words that say which half of the day a clock time is in. */
export const HALF_SAID = new RegExp(
  String.raw`\d\s*[ap]\.?\s?m\b|\b(?:${DAY_PART}|noon|midday|midnight)\b`,
);
export const MIDNIGHT = /\b(?:midnight|12(?:[:.]00)?\s*a\.?m)\b/;
/** The last minute a day can show; the rules then hold an outdoor day to 10 PM. */
export const LAST_MINUTE = '23:59';
export const BARE_CLOCK = /^\D{0,12}?(\d{1,2})(?:[:.](\d{2}))?(?!\d|\s*(?:%|min|hour|hr|ghant))/;

export const LONGER_TO = new RegExp(
  String.raw`\b(?:extend|stretch|prolong|lengthen|increase|shorten|badha)\w*\s+(.{1,40}?)\s+(?:to|by|${UNTIL})\s+(.+)$`,
);
export const ENDS_AT = new RegExp(
  String.raw`^(.{1,60}?)\s+${HELPERS}(?:run|continue|go(?:ing)?|last|end|finish|wrap\s*up|stop)s?\s+(?:on\s+)?(?:at|by|${UNTIL})\s+(.+)$`,
);
export const END_IT = new RegExp(
  String.raw`\b(?:end|finish|wrap\s*up|stop)\s+(.{1,40}?)\s+(?:at|by|${UNTIL})\s+(.+)$`,
);
export const TILL = new RegExp(String.raw`^(.{1,60}?)\s+${UNTIL}\s+(.+)$`);
export const TAK = new RegExp(
  String.raw`^(.{1,40}?)\s+((?:${DAY_PART}\s+(?:ke\s+|ko\s+)?)?\d.{0,12}?)\s+tak\b`,
);

const DURATION = String.raw`((?:\d+(?:\.\d+)?\s*(?:more\s+|extra\s+|aur\s+)?(?:min|hour|hr|ghant)|half\s+an\s+hour|an?\s+hour|aadha\s+ghant).*)$`;
export const BY_MINUTES = new RegExp(
  String.raw`\b(extend|stretch|prolong|lengthen|increase|give|allow|shorten|cut|trim|reduce)\w*\s+(.{1,40}?)\s+(?:(?:by|for|another|extra|more)\s+)*${DURATION}`,
);
/** "30 more minutes for games", "half an hour extra for dinner". */
export const MORE_FOR = new RegExp(
  String.raw`^.*?((?:\d+\s*(?:more|extra|aur)\s+min|\d+\s*min\w*\s+(?:more|extra|aur)|half\s+an\s+hour\s+(?:more|extra)|an(?:other)?\s+(?:extra\s+)?hour).*?)\s+(?:for|to)\s+(.{1,40})$`,
);
export const SHORTER = /^(?:shorten|cut|trim|reduce)/;

export const MOVE_EN = new RegExp(
  String.raw`\b(?:move|shift|push|pull|reschedule|change|put|prepone|postpone)\s+(.{1,40}?)\s+(?:to|at|${UNTIL})\s+(.+)$`,
);
/** A guest's wish the organiser repeats: "guests are asking for dinner at 9 pm". */
export const WANTED_AT =
  /\b(?:wants?|asking\s+for|asked\s+for|ask\s+for)\s+(.{1,40}?)\s+at\s+(.+)$/;
/** Hinglish: "lunch ko dopahar 1 baje kar do". */
export const MOVE_HI = /^(.{1,40}?)\s+ko\s+(.+)$/;
export const START_IT =
  /\b(?:start|begin|kick\s?off|serve|open|cut)\s+(.{1,40}?)\s+(?:at|from|by)\s+(.+)$/;
export const STARTS_AT = new RegExp(
  String.raw`^(.{1,60}?)\s+${HELPERS}(?:start|begin)s?\s+(?:at|from|by)\s+(.+)$`,
);

/** Everything up to the block's own words: "guests want the games" names "games". */
export const SUBJECT_LEAD =
  /^.*\b(?:wants?|needs?|let|keep|asks?|asking|say|saying|tell|telling|make|please|the|our|my|to|for|have)\s+/;
export const SUBJECT_TAIL =
  /(?:\s+(?:time|timings?|session|slot|going|running|on|ko|ka|ki|ke|liye|up|should|must|will|can|to))+$/;
export const WHOLE_EVENT =
  /^(?:it|we|event|whole event|everything|programme|program|party|function|celebration|day|time|timings?|start|start time|sab|sab kuch)$/;
/** Event names as a start's subject mean the whole day, even when a block carries the word. */
export const EVENT_NAME =
  /\b(?:birthday|wedding|shaadi|fest|conference|seminar|workshop|meet\s?up|office)\b/;
export const FOOD_WORD = /^(?:food|khana|khaana|meal)$/;
export const MEAL_TITLE = /dinner|lunch|breakfast|meal|snacks?/;
export const FIELD_SUBJECT = /\b(?:budget|guests?|guest count|people|log|date|venue|headcount)\b/;

/** "extend till 10 pm" names no block, so it is about the whole day. */
export const NO_SUBJECT = new RegExp(
  String.raw`\b(extend|stretch|prolong)\s+(?=(?:to|by|${UNTIL})\s)`,
);
