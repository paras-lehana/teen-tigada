/**
 * The guest-of-honour Plan B drill: the birthday person, the bride, the groom or the couple is late.
 *
 * Responsibility: the guests are already there and the event is for someone who is not, so the
 * block that needs them (the cake, the ceremony, the awards) waits, and the meal moves up when
 * it is next and covers the delay ("serve dinner first, cut the cake after"); otherwise the block
 * starts late or moves back. The guests already there get starters and drinks now, and the
 * caterer is told how many and when. Who is late is named with fixed words, never the text
 * typed. Boundary: pure; drills.ts re-checks the new plan with the rules.
 */
import { countOf } from '../../format.js';
import {
  type DrillCase,
  type DrillContext,
  type DrillMessage,
  at,
  blockAt,
  blockIndex,
  mealIndex,
  mealNotice,
} from './drill-context.js';
import { type Recovered, recoverBlock } from './drill-recover.js';
import { capitalised, isMealBlock } from '../plan-words.js';
import { type Span, lengthOf } from '../schedule-ops.js';

/** Blocks that need the guest of honour: the cake, a ceremony, awards or felicitation. */
const HONOUR_PATTERN =
  /cake|ceremony|puja|pooja|varmala|jaimala|phera|ring|engagement|award|felicitat|honou?r|blessing|toast|surprise|inaugura|prize/i;

/** Blocks that run before or without the guest of honour: setup, arrivals, registration. */
const BEFORE_HONOUR =
  /set\s*-?\s*up|vendor|arriv|registration|welcome|briefing|rehearsal|check-?in/i;

/**
 * The block the guest of honour is needed for: a named one (cake, ceremony, award), else the
 * longest block that is neither a meal nor a setup or arrival block.
 */
function honourIndex(spans: readonly Span[]): number {
  const named = spans.findIndex((span) => HONOUR_PATTERN.test(span.title));
  if (named >= 0) return named;
  let best = -1;
  spans.forEach((span, index) => {
    if (isMealBlock(span) || BEFORE_HONOUR.test(span.title)) return;
    const current = spans[best];
    if (current === undefined || lengthOf(span) > lengthOf(current)) best = index;
  });
  return best >= 0 ? best : blockIndex(spans, HONOUR_PATTERN);
}

/** "the 25 guests already here" or "the guests already here". */
function guestsHere(context: DrillContext): string {
  const count = context.presentGuests;
  return count === undefined
    ? 'the guests already here'
    : `the ${countOf(count, 'guest')} already here`;
}

/** The caterer's message: starters now for those already here, and the meal's time. */
function catererNotice(context: DrillContext, after: readonly Span[], late: string): DrillMessage {
  const who = context.who ?? 'the guest of honour';
  const meal = context.spans[mealIndex(context.spans)];
  if (meal === undefined) return mealNotice(context, after, `${who} is running about ${late} late`);
  const served = after.find((span) => span.title === meal.title) ?? meal;
  const plates = context.presentGuests ?? context.event.guests;
  const when =
    served.from === meal.from
      ? `at ${at(meal.from)} as planned`
      : `at ${at(served.from)} instead of ${at(meal.from)}`;
  return {
    to: 'Caterer',
    text: `Heads up: ${who} is running about ${late} late. Please send starters and drinks now for ${countOf(plates, 'guest')}, and serve "${meal.title}" ${when}.`,
  };
}

/** The guests' message: what comes first and when, in the new order. */
function guestsNotice(block: Span, fix: Recovered): string {
  const after = [...fix.spans].sort((a, b) => a.from - b.from);
  const starts = after.find((span) => span.title === block.title) ?? block;
  const first = after.find((span) => span.from === block.from && span.title !== block.title);
  return first === undefined
    ? `Small change: "${block.title}" now starts at ${at(starts.from)}. Thank you for waiting!`
    : `Small change: "${first.title}" comes first, at ${at(first.from)}, and "${block.title}" follows at ${at(starts.from)}. Enjoy!`;
}

/**
 * The guest of honour is late: the guests already there are fed first and the block that needs
 * the guest of honour waits.
 * @example
 * guestOfHonourLate(context).recovery[1]; // 'Serve "Dinner" first at 7:45 PM, then "Cake cutting" at 8:45 PM; …'
 */
export function guestOfHonourLate(context: DrillContext): DrillCase {
  const index = honourIndex(context.spans);
  const block = blockAt(context.spans, index);
  const fix = recoverBlock(context, index, 'meal_first');
  const late = countOf(context.delay, 'minute');
  const who = context.who ?? 'the guest of honour';
  const here = guestsHere(context);
  const are = context.presentGuests === 1 ? 'is' : 'are';
  return {
    title: `Plan B: ${who} is ${late} late`,
    cascade: [
      `"${block.title}" at ${at(block.from)} cannot happen without ${who}.`,
      fix.effect,
      context.needs.includes('hungry')
        ? `${capitalised(here)} ${are} hungry, and waiting with nothing to eat makes it worse.`
        : 'Guests left waiting with nothing happening start to drift away.',
    ],
    recovery: [
      `Serve starters and drinks now to ${here}, and call ${who} for a real arrival time.`,
      fix.step,
      `Tell the guests the new order, and keep music or a game going until ${who} arrives.`,
    ],
    spans: fix.spans,
    moves: [],
    guests: context.event.guests,
    covers: ['hungry', 'thirsty'],
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: ${who} is about ${late} late. ${fix.step} Serve starters and drinks to ${here} now.`,
      },
      catererNotice(context, fix.spans, late),
      { to: 'Guests', text: guestsNotice(block, fix) },
    ],
  };
}
