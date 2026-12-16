/**
 * How a Plan B drill recovers one block that cannot start on time.
 *
 * Responsibility: the coordinator's three honest options, tried in order: run the next block
 * first (when it is not a meal, someone else runs it and it covers the delay), else start the
 * late block late and still end it on time (when enough of it is left), else push it and every
 * later block back, squeezed to end by the venue's limit. Each comes with the step and its
 * knock-on effect in words. When the guests themselves are late nothing can run first, so the
 * swap is skipped. Boundary: pure; used by the late-speaker, late-guests and dead-projector drills.
 */
import { countOf } from '../../format.js';
import { type DrillContext, at, blockAt, endLine } from './drill-context.js';
import { isMealBlock } from '../plan-words.js';
import { type Span, lengthOf, pushFrom, startLater, swapWithNext } from '../schedule-ops.js';

/** A late block keeps at least this many minutes when it starts late instead of moving. */
const MIN_KEPT_MINUTES = 15;

/** How a late block is recovered: the new schedule, the step in words and its knock-on effect. */
export interface Recovered {
  readonly spans: readonly Span[];
  readonly step: string;
  readonly effect: string;
}

function canSwap(block: Span, next: Span | undefined, delay: number): next is Span {
  return (
    next !== undefined &&
    !isMealBlock(next) &&
    next.owner !== block.owner &&
    lengthOf(next) >= delay
  );
}

/**
 * Recovers a block that cannot start on time: swap with the next block (unless `allowSwap` is
 * false), start it late, or push.
 * @example
 * recoverBlock(context, 2).step; // 'Run "Awards" first at 7:00 PM, then …'
 */
export function recoverBlock(context: DrillContext, index: number, allowSwap = true): Recovered {
  const { spans, delay } = context;
  const block = blockAt(spans, index);
  const next = spans[index + 1];
  const late = countOf(delay, 'minute');
  if (allowSwap && canSwap(block, next, delay)) {
    return {
      spans: swapWithNext(spans, index),
      step: `Run "${next.title}" first at ${at(block.from)}, then "${block.title}" at ${at(block.from + lengthOf(next))}; both keep their full time.`,
      effect: `"${next.title}" must be ready ${late} earlier than planned.`,
    };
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
