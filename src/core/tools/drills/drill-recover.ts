/**
 * How a Plan B drill recovers one block that cannot start on time.
 *
 * Responsibility: the coordinator's three honest options, tried in order: run the next block
 * first (when someone else runs it and it covers the delay), else start the late block late and
 * still end it on time (when enough of it is left), else push it and every later block back,
 * squeezed to end by the venue's limit. Each comes with the step and its knock-on effect in words.
 * The swap has three modes: any next block but a meal (a late speaker), none (the guests
 * themselves are late, so nothing can run first), or the meal first (the guest of honour is late:
 * the meal moves up when the guests are hungry or the late block is too short to start late).
 * Boundary: pure; used by the late-speaker, guest-of-honour, late-guests and dead-projector drills.
 */
import { countOf } from '../../format.js';
import { type DrillContext, at, blockAt, endLine } from './drill-context.js';
import { isMealBlock } from '../plan-words.js';
import { type Span, lengthOf, pushFrom, startLater, swapWithNext } from '../schedule-ops.js';

/** A late block keeps at least this many minutes when it starts late instead of moving. */
const MIN_KEPT_MINUTES = 15;

/** Which next block may run first: any but a meal, none, or a meal before any other. */
export type SwapMode = 'any' | 'none' | 'meal_first';

/** How a late block is recovered: the new schedule, the step in words and its knock-on effect. */
export interface Recovered {
  readonly spans: readonly Span[];
  readonly step: string;
  readonly effect: string;
}

/**
 * Whether the next block may run first. A late speaker's slot takes any block but a meal; a late
 * guest of honour's takes the meal too, when the guests are hungry or the late block cannot just
 * start late and keep enough of itself.
 */
function canSwap(context: DrillContext, block: Span, next: Span, mode: SwapMode): boolean {
  const { delay } = context;
  if (mode === 'none' || lengthOf(next) < delay) return false;
  const meal = isMealBlock(next);
  // The guest of honour is the one who is late, so whoever runs the blocks, the meal can move up.
  if (meal && mode === 'meal_first') {
    return context.needs.includes('hungry') || lengthOf(block) - delay < MIN_KEPT_MINUTES;
  }
  return !meal && next.owner !== block.owner;
}

function swapped(context: DrillContext, index: number, block: Span, next: Span): Recovered {
  const meal = isMealBlock(next);
  const earlier = countOf(lengthOf(block), 'minute');
  return {
    spans: swapWithNext(context.spans, index),
    step: `${meal ? 'Serve' : 'Run'} "${next.title}" first at ${at(block.from)}, then "${block.title}" at ${at(block.from + lengthOf(next))}; both keep their full time.`,
    effect: `"${next.title}" must be ready ${earlier} earlier than planned${meal ? ': tell the caterer now' : ''}.`,
  };
}

/**
 * Recovers a block that cannot start on time: swap with the next block (as `swap` allows), start
 * it late, or push.
 * @example
 * recoverBlock(context, 2).step; // 'Run "Awards" first at 7:00 PM, then …'
 * recoverBlock(context, 2, 'meal_first').step; // 'Serve "Dinner" first at 7:45 PM, then "Cake cutting" at 8:45 PM; …'
 */
export function recoverBlock(
  context: DrillContext,
  index: number,
  swap: SwapMode = 'any',
): Recovered {
  const { spans, delay } = context;
  const block = blockAt(spans, index);
  const next = spans[index + 1];
  const late = countOf(delay, 'minute');
  if (next !== undefined && canSwap(context, block, next, swap)) {
    return swapped(context, index, block, next);
  }
  if (lengthOf(block) - delay >= MIN_KEPT_MINUTES) {
    return {
      spans: startLater(spans, index, delay),
      step: `Start "${block.title}" at ${at(block.from + delay)}, ${late} late, and still end it at ${at(block.to)}.`,
      effect: `"${block.title}" loses ${late}; trim what was planned for its end.`,
    };
  }
  const pushed = pushFrom(spans, index, delay, context.limit);
  return {
    spans: pushed,
    step: `Start "${block.title}" at ${at(blockAt(pushed, index).from)} and move each later block back by ${late}.`,
    effect: endLine(context, pushed),
  };
}
