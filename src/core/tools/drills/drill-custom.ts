/**
 * The general Plan B: something went wrong that no standard drill covers.
 *
 * Responsibility: a base code can stand behind when the words name a problem (something broken,
 * lost or not ready, or guests who need something now) but no drill fits. The schedule stays as
 * planned, or, when the message gives minutes, the main block starts late or moves back; no money
 * moves; and three plain steps come from the plan: one person takes charge, the host keeps the
 * programme going, the guests get one short update. The model may then write the words for the
 * exact situation, which plan-b-check.ts checks. Boundary: pure; drills.ts assembles it.
 */
import {
  type DrillCase,
  type DrillContext,
  at,
  blockAt,
  blockIndex,
  mainIndex,
  mealIndex,
} from './drill-context.js';
import type { ProblemThing, SituationNeed } from './drill-data.js';
import { recoverBlock } from './drill-recover.js';

/** How long a general problem is assumed to hold the main block up, when the words give minutes. */
export const CUSTOM_DELAY = 15;

/** What the general Plan B is about when the words only say what the guests need now. */
const NEED_TITLES: Readonly<Record<SituationNeed, string>> = {
  hungry: 'the guests are hungry before the meal',
  thirsty: 'the guests are thirsty',
  restless: 'the guests are getting restless',
  unwell: 'someone feels unwell',
};

/** A problem's title and its first, concrete step, by what it is about. */
const THING_WORDS: Readonly<
  Record<ProblemThing, { readonly title: string; readonly step: string }>
> = {
  cake: {
    title: 'the cake is damaged or missing',
    step: 'Send one volunteer to the nearest bakery for a replacement cake or a dessert platter, and tell the host.',
  },
  venue: {
    title: 'the venue is not available',
    step: 'Call the venue manager now for a written answer, and line up a backup hall or a covered space nearby.',
  },
  sound: {
    title: 'the sound system fails',
    step: 'Ask the sound vendor for a spare set; keep a portable speaker and a phone playlist ready meanwhile.',
  },
  decor: {
    title: 'the decoration is damaged',
    step: 'Fix what tape, flowers or fabric can fix, drop what they cannot, and keep the stage area clear.',
  },
  food: {
    title: 'the food has a problem',
    step: 'Call the caterer for a firm time, and put out snacks and drinks meanwhile.',
  },
  lights: {
    title: 'the lights fail',
    step: 'Switch to backup lights or the generator, and light the exits and steps first.',
  },
  transport: {
    title: 'the transport has a problem',
    step: 'Call the cab or bus company for a new time, and share the live location with the guests.',
  },
};

/** The block a problem hits first: the cake's block, the meal, or the main block. */
function hitBlock(context: DrillContext, thing: ProblemThing | undefined): number {
  if (thing === 'cake') return blockIndex(context.spans, /cake/i);
  if (thing === 'food') return mealIndex(context.spans);
  if (thing === 'sound') return blockIndex(context.spans, /music|dance|dj|perform|song|stage/i);
  return mainIndex(context.spans);
}

/**
 * A general Plan B on the plan: `timed` when the message gave minutes, so the main block waits.
 * @example
 * customBase(context, false).title; // 'Plan B: something went wrong'
 */
export function customBase(context: DrillContext, timed: boolean, thing?: ProblemThing): DrillCase {
  const index = hitBlock(context, thing);
  const block = blockAt(context.spans, index);
  const fix = timed ? recoverBlock(context, index) : undefined;
  const starts = fix?.spans.find((span) => span.title === block.title) ?? block;
  const [need] = context.needs;
  const named = thing === undefined ? undefined : THING_WORDS[thing];
  const about = named?.title ?? (need === undefined ? 'something went wrong' : NEED_TITLES[need]);
  return {
    title: `Plan B: ${about}`,
    cascade: [
      `"${block.title}" at ${at(block.from)} is the block most at risk if this is not sorted quickly.`,
      fix?.effect ?? 'Guests notice a pause fastest; a short, calm update keeps them with you.',
    ],
    recovery: [
      named?.step ??
        'Ask one volunteer to take charge of the problem, and the host to keep the programme going.',
      fix?.step ??
        `Keep "${block.title}" at ${at(block.from)} unless the problem stops it; then run the next block first.`,
      'Give the guests one short, calm update, and keep water going.',
    ],
    spans: fix?.spans ?? context.spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: ${about}. One of you take charge of it; the rest stay at your posts and keep guests comfortable. "${block.title}" is at ${at(starts.from)}.`,
      },
      {
        to: 'Host',
        text: `Heads up: a problem is being sorted. Please keep the programme going; "${block.title}" is at ${at(starts.from)}.`,
      },
      { to: 'Guests', text: 'A small hiccup is being sorted. Thank you for your patience!' },
    ],
  };
}
