/**
 * The words the season check and the what-if reader look for: cold and hot food, stage gear, a
 * cover over it, and an open-air spot.
 *
 * Responsibility: lower-case patterns for what a person says about the menu ("only chilled shakes
 * and ice-cream") and the gear ("LED wall and mixing console in the open lawn, no canopy"), the
 * short labels the advice uses for them, and the weather in words ("nights in north India fall to
 * about 10°C", "the forecast for Delhi gives a 70% chance of rain"). The labels are fixed words,
 * so the advice never quotes what someone typed. Boundary: patterns and words only; season.ts
 * decides what they mean, and the what-if parser uses GEAR_WORDS and SERVE_WORDS to keep a gear
 * or menu clause from moving the event.
 */
import { MINUTES_PER_HOUR, clockOf, twelveHourClock, utcMidnight } from '../dates.js';
import type { WeatherFacts } from '../schemas/weather.js';
import { clockWords } from '../tools/plan-words.js';

/** Food and drink served cold, with the label the advice uses for each, most specific first. */
const COLD_ITEMS: readonly (readonly [RegExp, string])[] = [
  [/\bice[\s-]?creams?\b/, 'ice-cream'],
  [/\bkulfi\b/, 'kulfi'],
  [/\b(?:milk\s*)?shakes?\b/, 'shakes'],
  [/\bcold\s*coffee\b/, 'cold coffee'],
  [/\b(?:cold|soft)\s*drinks?\b/, 'cold drinks'],
  [/\bjuices?\b/, 'juice'],
  [/\bsmoothies?\b/, 'smoothies'],
  [/\bmocktails?\b/, 'mocktails'],
  [/\bsharbat\b/, 'sharbat'],
  [/\b(?:barf|baraf|ice)\s*golas?\b|\bgolas?\b/, 'ice gola'],
];

/** Anything hot or warm on the menu answers the cold-food caution. */
const HOT_SERVE =
  /\b(?:chai|tea|(?<!cold\s?)coffee|soups?|hot|warm|halwa|jamun|jalebi|bonfire|angithi|tandoor\w*|bbq|barbecue)\b/;

/** "chilled" before the items, so the advice can say "chilled shakes" as the person meant. */
const CHILLED_WORD = /\b(?:chilled|frozen|iced)\b/;
/** "only" or "just" before the menu: everything served is cold. */
const ONLY_WORD = /\b(?:only|just|sirf)\b/;

/** Stage gear that dew, fog and rain spoil, with the label the advice uses, most specific first. */
const GEAR_ITEMS: readonly (readonly [RegExp, string])[] = [
  [/\bled\b|\bscreens?\b|\bvideo\s*wall\b/, 'LED wall'],
  [/\bprojectors?\b/, 'projector'],
  [/\b(?:consoles?|mixers?|mixing|sound\s*desk|audio\s*desk)\b/, 'sound desk'],
  [/\bdj\b/, 'DJ setup'],
  [/\bspeakers?\b|\bsound\s*system\b/, 'speakers'],
  [/\blights?\b|\blighting\b/, 'lights'],
  [/\bpower\s*boards?\b|\bcables?\b|\bgenerators?\b/, 'power boards'],
  [/\btruss\b|\bstage\b/, 'stage'],
];

/** Any stage gear, equipment or setup word ("console", "LED wall", "truss"). */
export const GEAR_WORDS =
  /\b(?:led|screens?|video\s*wall|projectors?|consoles?|mixers?|mixing|sound\s*desk|audio|dj|speakers?|sound\s*system|lights?|lighting|power\s*boards?|cables?|generators?|truss|stage|equipment|gear)\b/;

/** A clause about the menu ("serve only shakes", "ice-cream counter", "the menu"). */
export const SERVE_WORDS =
  /\b(?:serv\w*|menu|desserts?|starters?|dishes|cuisine|counter|buffet|ice[\s-]?creams?|kulfi|shakes?|juices?|smoothies?|mocktails?|sharbat|golas?|chai|tea|coffee|soups?|halwa|jamun)\b/;

/** Words that put something under a roof or a cover. */
const COVER_WORDS = /\b(?:canopy|canopies|tents?|cover\w*|roof\w*|shamiana|marquee|gazebo|shed)\b/;
/** Words that keep it uncovered ("no canopy", "open sky"), which beat a cover word. */
const NO_COVER_WORDS =
  /\b(?:no|without|bina)\s+(?:a\s+|any\s+)?(?:canopy|tent|cover|roof|shamiana)\b|\bopen\s+(?:sky|air)\b|\buncovered\b/;

/** A spot in the open air ("the open lawn", "garden", "terrace", "bahar"). */
export const OPEN_SPOT =
  /\b(?:open\s+(?:lawn|air|sky|ground)|lawns?|gardens?|terrace|rooftop|outdoors?|outside|bahar|khule\s+mein)\b/;

/** The labels of the items named, in the order the text names them. */
function labelsIn(text: string, items: readonly (readonly [RegExp, string])[]): string[] {
  const found = items.flatMap(([pattern, label]) => {
    const at = pattern.exec(text)?.index;
    return at === undefined ? [] : [{ at, label }];
  });
  return found.sort((a, b) => a.at - b.at).map((item) => item.label);
}

/** Two labels as "a and b", more as "a, b and c". */
export function listWords(labels: readonly string[]): string {
  const last = labels.at(-1) ?? '';
  return labels.length < 2 ? last : `${labels.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * The cold items named, when nothing hot is: empty when the menu has something warm.
 * @example
 * coldMenu('serve only chilled shakes and ice-cream'); // { items: ['ice-cream', 'shakes'], only: true, chilled: true }
 */
export function coldMenu(text: string): {
  readonly items: string[];
  readonly only: boolean;
  readonly chilled: boolean;
} {
  const items = HOT_SERVE.test(text) ? [] : labelsIn(text, COLD_ITEMS);
  return { items, only: ONLY_WORD.test(text), chilled: CHILLED_WORD.test(text) };
}

/**
 * The gear named, at most two labels ("LED wall and sound desk"), or empty.
 * @example
 * gearNamed('led wall and audio mixing console'); // ['LED wall', 'sound desk']
 */
export function gearNamed(text: string): string[] {
  return labelsIn(text, GEAR_ITEMS).slice(0, 2);
}

/**
 * True when the words put something in the open air or say it stays uncovered.
 * @example
 * inTheOpen('console in the open lawn'); // true
 * inTheOpen('console near the stage'); // false
 */
export function inTheOpen(text: string): boolean {
  return OPEN_SPOT.test(text) || NO_COVER_WORDS.test(text);
}

/**
 * True when the words leave the gear uncovered: no cover asked for, or "no canopy" said.
 * @example
 * leftUncovered('console in the open lawn with no canopy'); // true
 * leftUncovered('console under a shamiana'); // false
 */
export function leftUncovered(text: string): boolean {
  return NO_COVER_WORDS.test(text) || !COVER_WORDS.test(text);
}

const MONTH_LONG = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' });

/**
 * The month of a YYYY-MM-DD date in full.
 * @example
 * monthName('2027-01-01'); // 'January'
 */
export function monthName(isoDate: string): string {
  return MONTH_LONG.format(utcMidnight(isoDate));
}

/**
 * "9 PM", or "9:30 PM" when the minutes matter.
 * @example
 * servedAt(1290); // '9:30 PM'
 */
export function servedAt(minutes: number): string {
  return minutes % MINUTES_PER_HOUR === 0 ? twelveHourClock(minutes) : clockWords(clockOf(minutes));
}

/**
 * A temperature in words, saying where it comes from: the forecast, past years or the averages.
 * @example
 * degreesWords(normals, 10, true); // 'nights in north India fall to about 10°C'
 */
export function degreesWords(facts: WeatherFacts, celsius: number, night: boolean): string {
  const degrees = `${String(celsius)}°C`;
  if (facts.basis === 'forecast') return `the forecast for ${facts.place} says about ${degrees}`;
  if (facts.basis === 'past_years') return `past years in ${facts.place} were about ${degrees}`;
  return night
    ? `nights in ${facts.place} fall to about ${degrees}`
    : `days in ${facts.place} stay near ${degrees}`;
}

/**
 * The chance of rain in words: a storm or a forecast's percentage, else how many days in ten.
 * @example
 * seasonRainWords(julyNormals, 'July'); // 'about 7 in 10 days in July bring rain in north India'
 */
export function seasonRainWords(facts: WeatherFacts, month: string): string {
  if (facts.storm) return `thunderstorms are forecast for ${facts.place}`;
  if (facts.rainChance !== undefined) {
    return `the forecast for ${facts.place} gives a ${String(facts.rainChance)}% chance of rain`;
  }
  const tenths = Math.round((facts.wetShare ?? 0) * 10);
  return `about ${String(tenths)} in 10 days in ${month} bring rain in ${facts.place}`;
}
