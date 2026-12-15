/**
 * Schedule moves shared by the what-if and the Plan B drills.
 *
 * Responsibility: blocks as minute spans, and the few honest moves a coordinator makes on the
 * day: shift the whole day to a new start, push blocks later (squeezing them to end by the
 * venue's limit), swap a block with the next one, start a block late, and place one block at a
 * new time (it keeps its length; a block it lands inside pauses and continues after it, and later
 * blocks move only if they now overlap). Boundary: pure; callers re-run the rules on the result.
 */
import { clockOf, minutesOfDay } from '../dates.js';
import { allowedWindow, layoutSchedule } from '../planner/plan-math.js';
import {
  MAX_SCHEDULE_ITEMS,
  MAX_SHORT_LABEL_CHARS,
  type ScheduleItem,
  type VenueKind,
} from '../schemas/planner.js';
import { clipText } from '../text.js';

/** One schedule block in minutes since midnight. */
export interface Span {
  readonly title: string;
  readonly owner: string;
  readonly from: number;
  readonly to: number;
}

/** A block that pauses for another one resumes under its own title plus this. */
const CONTINUED = ' (continued)';

/**
 * Schedule items as minute spans.
 * @example
 * toSpans([{ start: '10:00', end: '11:00', title: 'Talk', owner: 'Host' }])[0].from; // 600
 */
export function toSpans(items: readonly ScheduleItem[]): Span[] {
  return items.map((item) => ({
    title: item.title,
    owner: item.owner,
    from: minutesOfDay(item.start),
    to: minutesOfDay(item.end),
  }));
}

/**
 * Minute spans back as schedule items (a span past midnight wraps, which the rules then catch).
 * @example
 * toItems([{ title: 'Talk', owner: 'Host', from: 600, to: 660 }])[0].end; // '11:00'
 */
export function toItems(spans: readonly Span[]): ScheduleItem[] {
  return spans.map((span) => ({
    start: clockOf(span.from),
    end: clockOf(span.to),
    title: span.title,
    owner: span.owner,
  }));
}

/**
 * A span's length in minutes.
 * @example
 * lengthOf({ title: 'Talk', owner: 'Host', from: 600, to: 660 }); // 60
 */
export function lengthOf(span: Span): number {
  return span.to - span.from;
}

/**
 * The latest minute a programme may end at this venue: 10 PM in the open, midnight indoors.
 * @example
 * dayLimit('outdoor'); // 1320
 */
export function dayLimit(venue: VenueKind): number {
  return allowedWindow(venue).end;
}

/** A late start squeezes the day only while it keeps this share of its length; past that the
 * planner's layout moves the start instead, as the offline Workhorse does. */
const MIN_SQUEEZE_SHARE = 0.75;

/**
 * The whole day moved so its first block starts at `start`, gaps kept. A day that would then run
 * past the venue's last minute keeps the asked start and is squeezed to end at that minute, as
 * long as it keeps three quarters of its length; otherwise (or for a start before 6 AM in the
 * open) the planner's own layout places it.
 * @example
 * shiftDay(plan.schedule, '18:00', 'indoor')[0].start; // '18:00'
 */
export function shiftDay(
  items: readonly ScheduleItem[],
  start: string,
  venue: VenueKind,
): ScheduleItem[] {
  const spans = toSpans(items).sort((a, b) => a.from - b.from);
  const window = allowedWindow(venue);
  const target = minutesOfDay(start);
  const first = spans[0]?.from ?? target;
  const length = Math.max(...spans.map((span) => span.to)) - first;
  if (target >= window.start && window.end - target >= length * MIN_SQUEEZE_SHARE) {
    return toItems(pushFrom(spans, 0, target - first, window.end));
  }
  const blocks = spans.map((span) => ({ ...span, minutes: lengthOf(span) }));
  return layoutSchedule(blocks, start, venue);
}

/**
 * Blocks from `index` on start `minutes` later; when they would run past `limit`, they are
 * squeezed together so the last one ends exactly at `limit`. Earlier blocks stay.
 * @example
 * pushFrom(spans, 2, 30, dayLimit('outdoor')); // block 2 onwards, 30 minutes later
 */
export function pushFrom(
  spans: readonly Span[],
  index: number,
  minutes: number,
  limit: number,
): Span[] {
  const tail = spans.slice(index);
  const [first] = tail;
  if (first === undefined) return [...spans];
  const start = first.from + minutes;
  const end = Math.max(...tail.map((span) => span.to)) + minutes;
  const scale = end > limit && end > start ? Math.max(0, limit - start) / (end - start) : 1;
  const at = (minute: number): number => start + Math.round((minute - first.from) * scale);
  const moved = tail.map((span) => ({ ...span, from: at(span.from), to: at(span.to) }));
  return [...spans.slice(0, index), ...moved];
}

/**
 * The block at `index` and the one after it change places; each keeps its length.
 * @example
 * swapWithNext(spans, 2)[2].title; // the old block 3's title
 */
export function swapWithNext(spans: readonly Span[], index: number): Span[] {
  const block = spans[index];
  const next = spans[index + 1];
  if (block === undefined || next === undefined) return [...spans];
  const first = { ...next, from: block.from, to: block.from + lengthOf(next) };
  const second = { ...block, from: first.to, to: first.to + lengthOf(block) };
  return [...spans.slice(0, index), first, second, ...spans.slice(index + 2)];
}

/**
 * The block at `index` starts `minutes` later and still ends on time (it gets shorter).
 * @example
 * startLater(spans, 2, 30)[2].from; // 30 minutes after the old start
 */
export function startLater(spans: readonly Span[], index: number, minutes: number): Span[] {
  return spans.map((span, i) =>
    i === index ? { ...span, from: Math.min(span.from + minutes, span.to - 1) } : span,
  );
}

/**
 * The block at `index` runs `minutes` longer (never past `limit`); later blocks move back by as
 * much, squeezed to end by `limit`.
 * @example
 * extendBlock(spans, 3, 20, dayLimit('indoor'))[3].to; // 20 minutes later
 */
export function extendBlock(
  spans: readonly Span[],
  index: number,
  minutes: number,
  limit: number,
): Span[] {
  const block = spans[index];
  if (block === undefined) return [...spans];
  const longer = { ...block, to: Math.min(block.to + minutes, limit) };
  const pushed = pushFrom(spans, index + 1, longer.to - block.to, limit);
  return pushed.map((span, i) => (i === index ? longer : span));
}

/**
 * The block at `index` ends at `end` minutes. When that runs into the next block, that one and the
 * blocks after it move back by as much (gaps kept), squeezed to end by `limit`; an earlier end
 * leaves the others where they are.
 * @example
 * endBlockAt(spans, 3, 20 * 60, dayLimit('indoor'))[3].to; // 1200
 */
export function endBlockAt(
  spans: readonly Span[],
  index: number,
  end: number,
  limit: number,
): Span[] {
  const next = spans[index + 1];
  const push = next === undefined ? 0 : Math.max(0, end - next.from);
  const pushed = pushFrom(spans, index + 1, push, limit);
  return pushed.map((span, i) => (i === index ? { ...span, to: end } : span));
}

/** A block the placed one lands inside pauses for it and continues after it. */
function splitAround(span: Span, placed: Span, room: boolean): Span[] {
  if (span.from >= placed.from || span.to <= placed.from) return [span];
  const head = { ...span, to: placed.from };
  if (!room) return [head];
  const title = clipText(`${span.title}${CONTINUED}`, MAX_SHORT_LABEL_CHARS);
  return [head, { ...span, title, from: placed.to, to: placed.to + span.to - placed.from }];
}

/**
 * The block at `index` moved to start at `start` minutes, keeping its length. A block it lands
 * inside pauses and continues after it (or is cut short when the schedule is full); later blocks
 * move back only as far as they now overlap. The result is in time order.
 * @example
 * placeBlock(spans, 3, 13 * 60); // block 3 at 1 PM, later blocks pushed only if they overlap
 */
export function placeBlock(spans: readonly Span[], index: number, start: number): Span[] {
  const moved = spans[index];
  if (moved === undefined) return [...spans];
  const placed = { ...moved, from: start, to: start + lengthOf(moved) };
  const room = spans.length < MAX_SCHEDULE_ITEMS;
  const others = spans
    .filter((_, i) => i !== index)
    .flatMap((span) => splitAround(span, placed, room))
    .sort((a, b) => a.from - b.from);
  let cursor = placed.to;
  const later = others
    .filter((span) => span.from >= start)
    .map((span) => {
      const from = Math.max(span.from, cursor);
      cursor = Math.max(cursor, from + lengthOf(span));
      return { ...span, from, to: from + lengthOf(span) };
    });
  return [...others.filter((span) => span.from < start), placed, ...later];
}
