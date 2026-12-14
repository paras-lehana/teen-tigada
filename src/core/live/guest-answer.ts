/**
 * The guest chat's offline helper: honest answers from the event's facts, by words alone.
 *
 * Responsibility: when the model cannot answer, read the guest's message in code: a problem at
 * the venue (filed as a report by the caller), a block of the day by its name or a meal word
 * ("when is lunch?", "khana kab hai?"), when it ends, what is on now or next, when it starts,
 * which day it is, or a question it cannot answer (a place, a person), and reply from the facts
 * in short English. Boundary: pure; every time comes from the facts through the event clock, and
 * the words for a filed or unfiled report are the caller's (it knows whether filing worked).
 */
import { MEAL_PATTERN, clockWords, indianDate } from '../tools/plan-words.js';
import { sanitizeUserText } from '../text.js';
import type { GuestBlock, GuestFacts } from './guest-facts.js';
import type { GuestClock } from './guest-prompt.js';
import { momentLines } from './live-clock.js';
import { type ReportKind, reportKindIn } from './report-words.js';

export interface OfflineGuestAnswer {
  readonly reply: string;
  /** The problem the guest reported, for the caller to file. */
  readonly report?: ReportKind;
}

/** Only the start of a long message matters for picking an answer. */
const MAX_QUESTION_READ_CHARS = 300;
/** Words shorter than this ("is", "at", "dj") are too common to pick a block by. */
const MIN_BLOCK_WORD = 3;
/** Question words that name no block. */
const NOT_BLOCK_WORDS: ReadonlySet<string> = new Set(
  (
    'when what which where time does will the start starts end ends next now kab hai kya baje kitne ' +
    'with and for this that there today event about tell please day happening going schedule after over finish begin'
  ).split(' '),
);
const MEAL_WORD = /\b(?:lunch|dinner|meal|snacks?|tea|chai|food|breakfast|nashta|khana|khaana)\b/;
const GUEST_END_WORD = /\b(?:end|ends|finish\w*|over|close|closes|khatam|kab\s+tak|till\s+when)\b/;
const GUEST_NEXT_WORD = /\b(?:next|after\s+this|agla|agli|aage|baad\s+mein)\b/;
const GUEST_NOW_WORD = /\b(?:now|right\s+now|happening|going\s+on|abhi|current\w*)\b/;
const GUEST_START_WORD = /\b(?:start\w*|begin\w*|shuru|open\w*)\b/;
const GUEST_DATE_WORD = /\b(?:date|which\s+day|what\s+day|kis\s+din|kab\s+hai\s+event)\b/;
const GUEST_PLACE_WORD = /\b(?:where|kahan|kahaan|parking|wifi|menu|who)\b/;

const CANNOT_ANSWER =
  'I only know the day’s timings from the plan. Please ask a volunteer at the venue for that.';
const WHAT_I_KNOW =
  'I can tell you the day’s timings: what is on now, what is next, when lunch is and when it ends. For anything else, please ask a volunteer at the venue.';

function blockLine(block: GuestBlock): string {
  return `${block.title}: ${clockWords(block.start)} to ${clockWords(block.end)}.`;
}

/** The block a message names: by a word of its title, else by a meal word. */
function blockNamed(facts: GuestFacts, text: string): GuestBlock | undefined {
  const words = (text.match(/[a-z]+/g) ?? []).filter(
    (word) => word.length >= MIN_BLOCK_WORD && !NOT_BLOCK_WORDS.has(word),
  );
  const byTitle = facts.schedule.find((block) => {
    const title = block.title.toLowerCase();
    return words.some((word) => title.includes(word));
  });
  if (byTitle !== undefined || !MEAL_WORD.test(text)) return byTitle;
  return facts.schedule.find((block) => MEAL_PATTERN.test(block.title));
}

function lastToEnd(facts: GuestFacts): GuestBlock | undefined {
  return [...facts.schedule].sort((a, b) => a.start.localeCompare(b.start)).at(-1);
}

/** The answer to a question about the day, or undefined when no rule reads it. */
function dayAnswer(facts: GuestFacts, now: GuestClock, text: string): string | undefined {
  const named = blockNamed(facts, text);
  if (named !== undefined) return blockLine(named);
  const lines = momentLines(facts.schedule, now.moment, facts.date);
  const last = lastToEnd(facts);
  if (GUEST_END_WORD.test(text) && last !== undefined) {
    return `The day ends at ${clockWords(last.end)}, after ${last.title}.`;
  }
  if (GUEST_NEXT_WORD.test(text)) return `Next: ${lines.next}`;
  if (GUEST_NOW_WORD.test(text)) return `Now: ${lines.now}`;
  if (GUEST_START_WORD.test(text)) return `It starts at ${clockWords(facts.start)}.`;
  if (GUEST_DATE_WORD.test(text)) return `The event is on ${indianDate(facts.date)}.`;
  return GUEST_PLACE_WORD.test(text) ? CANNOT_ANSWER : undefined;
}

/**
 * The offline helper's reply to a guest.
 * @example
 * offlineGuestAnswer(facts, clock, 'When is lunch?').reply; // 'Lunch: 1:00 PM to 2:00 PM.'
 * offlineGuestAnswer(facts, clock, 'The dustbin is full').report; // 'dustbin'
 */
export function offlineGuestAnswer(
  facts: GuestFacts,
  now: GuestClock,
  message: string,
): OfflineGuestAnswer {
  const report = reportKindIn(message);
  if (report !== undefined) {
    return { reply: 'Thank you for telling us. The organisers have been told.', report };
  }
  const text = sanitizeUserText(message, MAX_QUESTION_READ_CHARS).toLowerCase();
  const answer = dayAnswer(facts, now, text);
  if (answer !== undefined) return { reply: answer };
  const lines = momentLines(facts.schedule, now.moment, facts.date);
  return { reply: `${WHAT_I_KNOW} Now: ${lines.now}` };
}
