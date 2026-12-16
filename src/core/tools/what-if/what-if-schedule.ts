/**
 * One block of the schedule moved, or ended at another time, with the rest of the day making room.
 *
 * Responsibility: find the block a person named, place it at its new start or give it its new end,
 * and refuse in plain words what cannot work: no such block, an end before its start, a day run
 * past midnight, or an outdoor day past 10 PM with the blocks that still follow (for the day's
 * last block, how many more minutes still fit). Boundary: pure; what-if.ts re-runs the rules.
 */
import { MINUTES_PER_DAY, clockOf, minutesOfDay } from '../../dates.js';
import { countOf } from '../../format.js';
import { MIN_BLOCK_MINUTES } from '../../planner/plan-math.js';
import { type Result, err, ok } from '../../result.js';
import type { EventPlan, ScheduleItem, VenueKind } from '../../schemas/planner.js';
import { clipText } from '../../text.js';
import { clockWords, findBlock } from '../plan-words.js';
import { dayLimit, endBlockAt, placeBlock, toItems, toSpans } from '../schedule-ops.js';
import type { PlanChange } from './what-if-parse.js';

const MAX_QUOTED_MATCH = 40;

/** The day after one block changed, and that block's title. */
export interface MovedBlock {
  readonly schedule: ScheduleItem[];
  readonly title: string;
}

type NamedBlock = Result<{ readonly index: number; readonly block: ScheduleItem }, string>;

function namedBlock(plan: EventPlan, match: string): NamedBlock {
  const index = findBlock(plan.schedule, match);
  const block = plan.schedule[index];
  if (block === undefined) {
    const example = plan.schedule[0]?.title ?? '';
    return err(
      `No block in the schedule matches "${clipText(match, MAX_QUOTED_MATCH)}". Try a word from its title, such as "${example}".`,
    );
  }
  return ok({ index, block });
}

function movedBlock(plan: EventPlan, match: string, start: string): Result<MovedBlock, string> {
  const named = namedBlock(plan, match);
  if (!named.ok) return named;
  const { index, block } = named.value;
  const spans = placeBlock(toSpans(plan.schedule), index, minutesOfDay(start));
  if (spans.some((span) => span.to >= MINUTES_PER_DAY)) {
    return err(`Moving "${block.title}" to ${clockWords(start)} would run the day past midnight.`);
  }
  return ok({ schedule: toItems(spans), title: block.title });
}

/** The block ends at a new time and later blocks make room; refused when the day cannot hold it. */
function endedBlock(
  plan: EventPlan,
  match: string,
  endTime: string,
  venue: VenueKind,
): Result<MovedBlock, string> {
  const named = namedBlock(plan, match);
  if (!named.ok) return named;
  const { index, block } = named.value;
  const end = minutesOfDay(endTime);
  const limit = dayLimit(venue);
  const after = plan.schedule.length - 1 - index;
  if (end < minutesOfDay(block.start) + MIN_BLOCK_MINUTES) {
    return err(
      `"${block.title}" starts at ${clockWords(block.start)}, so it cannot end at ${clockWords(endTime)}.`,
    );
  }
  if (end + after * MIN_BLOCK_MINUTES > limit) {
    const last = clockWords(clockOf(limit - after * MIN_BLOCK_MINUTES));
    const why =
      venue === 'outdoor' ? 'an outdoor day must end by 10 PM' : 'the day ends at midnight';
    const room = limit - minutesOfDay(block.end);
    const verb = room === 1 ? 'fits' : 'fit';
    const fits = room > 0 ? `${countOf(room, 'more minute')} ${verb}` : 'no more time fits';
    const rest =
      after === 0
        ? `, so ${fits}`
        : ` and ${countOf(after, 'block')} still ${after === 1 ? 'follows' : 'follow'} it`;
    return err(`"${block.title}" can run to ${last} at most: ${why}${rest}.`);
  }
  const spans = endBlockAt(toSpans(plan.schedule), index, end, limit);
  return ok({ schedule: toItems(spans), title: block.title });
}

/**
 * The schedule with one block moved or ended at another time; undefined for any other change.
 * @example
 * blockChange(plan, { kind: 'end_block', match: 'lunch', end: '14:30' }, 'indoor'); // ok({ title: 'Lunch', … })
 */
export function blockChange(
  plan: EventPlan,
  change: PlanChange,
  venue: VenueKind,
): Result<MovedBlock, string> | undefined {
  if (change.kind === 'move_block') return movedBlock(plan, change.match, change.start);
  if (change.kind === 'end_block') return endedBlock(plan, change.match, change.end, venue);
  return undefined;
}
