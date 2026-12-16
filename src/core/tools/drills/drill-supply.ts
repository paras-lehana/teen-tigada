/**
 * Plan B drills about supply: a vendor who does not turn up, and food or drinks running out.
 *
 * Responsibility: for each, the knock-on effects (cascade), a three-step recovery, the new
 * schedule (a late or longer meal pushes later blocks back), spare money moved to the failing
 * line (never below the 5% contingency floor), and three short messages. When drinks run out the
 * caterer is asked first and one volunteer (two from a big crew) shops only if the caterer cannot
 * come in time, and the weather line fits the season. No vendor names or prices are invented:
 * every figure is the plan's own. Boundary: pure; drills.ts re-checks the new plan with the rules.
 */
import { countOf, formatInr, withArticle } from '../../format.js';
import { CATEGORY_LABELS } from '../../planner/event-types.js';
import { VENDOR_NAMES } from './drill-data.js';
import {
  type DrillCase,
  type DrillContext,
  at,
  blockAt,
  endLine,
  mealIndex,
} from './drill-context.js';
import { spareFor } from './drill-money.js';
import { seasonLine, shopRunners } from './drill-needs.js';
import { capitalised } from '../plan-words.js';
import { extendBlock, pushFrom } from '../schedule-ops.js';

/** What a missing vendor (other than the caterer) breaks, and the fallback without them. */
const VENDOR_GAPS = {
  decor: {
    effect: 'The venue looks bare when guests arrive, and photos suffer.',
    fallback: 'If no one comes, volunteers put up simple decor: flowers, lights and a banner.',
  },
  entertainment: {
    effect: 'The music, performance or games block has no one to run it.',
    fallback: 'If no one comes, run that block with a phone playlist and volunteer-led games.',
  },
  logistics: {
    effect: 'Sound, transport or cleaning may not happen; check which one is missing.',
    fallback:
      'If no one comes, hire a speaker or cabs directly and ask volunteers to cover the rest.',
  },
} as const;

function cateringNoShow(context: DrillContext): DrillCase {
  const index = mealIndex(context.spans);
  const meal = context.spans[index];
  const spans =
    meal === undefined
      ? context.spans
      : pushFrom(context.spans, index, context.delay, context.limit);
  const served = meal === undefined ? undefined : blockAt(spans, index);
  const spare = spareFor(context, 'food', 'the stand-in caterer');
  const guests = countOf(context.event.guests, 'guest');
  const when = served === undefined ? 'today' : `by ${at(served.from)} today`;
  return {
    title: 'Plan B: the caterer does not turn up',
    cascade: [
      `No caterer: ${meal === undefined ? 'the food' : `"${meal.title}" at ${at(meal.from)}`} has nothing to serve for ${guests}.`,
      `The food line has ${formatInr(context.amounts.food)}; any advance already paid may be stuck with the caterer.`,
      meal === undefined ? 'Guests leave early when food does not come.' : endLine(context, spans),
    ],
    recovery: [
      `Call the next caterer on your shortlist now and order a simple menu for ${guests}.`,
      `${served === undefined ? 'Serve snacks meanwhile' : `Move "${served.title}" to ${at(served.from)}`}; ${spare.words}.`,
      'Ask the caterer who did not turn up, in writing, to return the advance.',
    ],
    spans,
    moves: spare.moves,
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: the caterer has not turned up. A stand-in is being called. Put out water and snacks and keep guests comfortable.`,
      },
      {
        to: 'Stand-in caterer',
        text: `Can you serve a simple meal for ${guests} ${when}? Please send your rate per plate.`,
      },
      {
        to: 'Guests',
        text: `Food will be served ${when}. Thank you for your patience!`,
      },
    ],
  };
}

function otherNoShow(context: DrillContext, vendor: keyof typeof VENDOR_GAPS): DrillCase {
  const name = VENDOR_NAMES[vendor];
  const gap = VENDOR_GAPS[vendor];
  const spare = spareFor(context, vendor, `a stand-in ${name}`);
  const first = blockAt(context.spans, 0);
  return {
    title: `Plan B: the ${name} does not turn up`,
    cascade: [
      gap.effect,
      `The ${CATEGORY_LABELS[vendor]} line has ${formatInr(context.amounts[vendor])}; any advance already paid may be stuck.`,
      'A stand-in booked on the day usually costs more than the first quote.',
    ],
    recovery: [
      `Call the next ${name} on your shortlist now and ask what they can do today; ${spare.words}.`,
      gap.fallback,
      `Ask the ${name} who did not turn up, in writing, to return the advance.`,
    ],
    spans: context.spans,
    moves: spare.moves,
    guests: context.event.guests,
    messages: [
      { to: 'Volunteers', text: `Plan B: the ${name} has not turned up. ${gap.fallback}` },
      {
        to: `Stand-in ${name}`,
        text: `Are you free today for ${withArticle(context.label)} with ${countOf(context.event.guests, 'guest')}, starting ${at(first.from)}? Please send your rate.`,
      },
      { to: 'Guests', text: `See you at ${at(first.from)}. Everything is on track.` },
    ],
  };
}

/**
 * A vendor does not turn up: the caterer by default, or the vendor the drill names.
 * @example
 * vendorNoShow(context).moves[1]?.category; // 'food' (spare contingency to a stand-in caterer)
 */
export function vendorNoShow(context: DrillContext): DrillCase {
  return context.vendor === 'food' ? cateringNoShow(context) : otherNoShow(context, context.vendor);
}

/**
 * Food runs short during the meal: a quick top-up from contingency and a longer meal block.
 * @example
 * foodShort(context).moves[1]?.category; // 'food'
 */
export function foodShort(context: DrillContext): DrillCase {
  const index = mealIndex(context.spans);
  const meal = context.spans[index];
  const spans =
    meal === undefined
      ? context.spans
      : extendBlock(context.spans, index, context.delay, context.limit);
  const longer = meal === undefined ? undefined : blockAt(spans, index);
  const spare = spareFor(context, 'food', 'a quick top-up order of food');
  const perGuest = formatInr(context.amounts.food / context.event.guests);
  const stretch =
    longer === undefined ? '' : `, and let "${longer.title}" run until ${at(longer.to)}`;
  return {
    title: `Plan B: food runs short${meal === undefined ? '' : ` at "${meal.title}"`}`,
    cascade: [
      `Food runs out during ${meal === undefined ? 'the meal' : `"${meal.title}"`} with guests still waiting.`,
      `The plan gave food ${formatInr(context.amounts.food)}, about ${perGuest} a guest.`,
      'Guests served last are the ones who leave unhappy.',
      ...(meal === undefined ? [] : [endLine(context, spans)]),
    ],
    recovery: [
      'Ask the caterer for a quick top-up that cooks fast, such as rice, dal, puri or pav.',
      `${capitalised(spare.words)}${stretch}.`,
      'Serve elders, children and anyone who has not eaten first; put out fruit or snacks meanwhile.',
    ],
    spans,
    moves: spare.moves,
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: 'Plan B: food is running short. Serve elders and children first, put out snacks and keep the queue calm.',
      },
      {
        to: 'Caterer',
        text: `Food is running short for ${countOf(context.event.guests, 'guest')}. Please send a quick top-up right away and tell us the cost.`,
      },
      { to: 'Guests', text: 'More food is on its way. Thank you for your patience!' },
    ],
  };
}

/**
 * Water, juice or tea runs out: the caterer is asked first; a shop run, paid from spare money, only
 * if they cannot come in time; the day keeps its times.
 * @example
 * drinksShort(context).title; // 'Plan B: the drinks run out'
 */
export function drinksShort(context: DrillContext): DrillCase {
  const spare = spareFor(context, 'food', 'extra water and drinks');
  const guests = countOf(context.event.guests, 'guest');
  const back = countOf(context.delay, 'minute');
  const runners = shopRunners(context.event.guests);
  return {
    title: 'Plan B: the drinks run out',
    cascade: [
      `${capitalised(guests)} are left without a drink for about ${back} unless someone acts now.`,
      'Thirsty guests crowd the counter, and some leave to buy water outside.',
      seasonLine(context),
    ],
    recovery: [
      `Ask the caterer for more water and juice now; if they cannot bring it within ${back}, send ${runners.step} to the nearest shop for water cans, juice and paper cups.`,
      `${capitalised(spare.words)}.`,
      'Until more comes, pour half glasses of plain water, and serve elders and children first.',
    ],
    spans: context.spans,
    moves: spare.moves,
    guests: context.event.guests,
    covers: ['thirsty'],
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: drinks are running out. The caterer is bringing more; if it is not here within ${back}, ${runners.team.toLowerCase()} buy water cans, juice and cups from the nearest shop. The rest, stay at your posts, serve half glasses and look after elders and children first.`,
      },
      {
        to: 'Caterer',
        text: `Drinks are running out for ${guests}. Can you bring more water and juice within ${back}? Please tell us the cost first.`,
      },
      { to: 'Guests', text: 'More water and drinks are on the way. Thank you for your patience!' },
    ],
  };
}
