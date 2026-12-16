/**
 * The plain-English impact of one what-if change.
 *
 * Responsibility: write the lines a person reads after a change, most important first: what
 * changed and the one figure it moves most ("Guests 150 → 300: the food floor rises from ₹X to
 * ₹Y."), what is now the user's call, which blocks moved, a new free gap, which budget lines
 * changed, tasks now due sooner or added, and what the change fixed; and the one line for a
 * change that asks for what the event already has. Boundary: words only; the change itself is
 * applied in what-if.ts.
 */
import { minutesOfDay } from '../../dates.js';
import { countOf, daysLeftWords, formatInr } from '../../format.js';
import { CATEGORY_LABELS } from '../../planner/event-types.js';
import {
  QUIET_FROM_12H,
  amountsByCategory,
  daysLeft,
  eventStart,
  foodFloorTotal,
  minContingency,
} from '../../planner/plan-math.js';
import {
  BUDGET_CATEGORIES,
  type EventDetails,
  type EventPlan,
  type ReviewIssue,
  type ScheduleItem,
} from '../../schemas/planner.js';
import { capitalised, clockWords, indianDate, scheduleChanges } from '../plan-words.js';
import type { SingleChange } from './what-if-parse.js';

/** Everything the impact is written from. */
export interface ImpactParts {
  readonly change: SingleChange;
  readonly event: EventDetails;
  readonly next: EventDetails;
  readonly plan: EventPlan;
  readonly repaired: EventPlan;
  /** The moved block's title, for a block move. */
  readonly movedTitle: string | undefined;
  readonly resolved: readonly ReviewIssue[];
  readonly added: readonly ReviewIssue[];
  readonly today: string;
}

/** The impact fits one tool card. */
const MAX_IMPACT_LINES = 12;
const MAX_BUDGET_LINES = 4;
const MAX_NEW_TASK_LINES = 2;
/** A gap this long between blocks is worth pointing out. */
const MIN_GAP_MINUTES = 10;
/** The impact's last line when the change moves nothing else; a report drops it beside cautions. */
export const NOTHING_ELSE = 'Nothing else in the plan needs to change.';

/**
 * Why a venue, date or start change changes nothing, or undefined when it does change something.
 * @example
 * alreadyLine({ kind: 'venue', venue: 'outdoor' }, { ...event, venue: 'outdoor' }, plan); // 'The event is already outdoors.'
 */
export function alreadyLine(
  change: SingleChange,
  event: EventDetails,
  plan: Pick<EventPlan, 'schedule'>,
): string | undefined {
  if (change.kind === 'venue' && change.venue === event.venue) {
    return `The event is already ${change.venue === 'outdoor' ? 'outdoors' : 'indoors'}.`;
  }
  if (change.kind === 'date' && change.date === event.date) {
    return `The event is already on ${indianDate(event.date)}.`;
  }
  const first = plan.schedule[0]?.start ?? eventStart(event);
  const same = change.kind === 'start' && change.startTime === eventStart(event);
  return same && first === eventStart(event)
    ? `The event already starts at ${clockWords(first)}.`
    : undefined;
}

function moveWords(from: number, to: number): string {
  if (from === to) return `stays at ${formatInr(to)}`;
  return `${to > from ? 'rises' : 'falls'} from ${formatInr(from)} to ${formatInr(to)}`;
}

/** Where the moved block ended up after the repair, against where it was asked to go. */
function movedLine(parts: ImpactParts, asked: string): string {
  const title = parts.movedTitle ?? '';
  const placed = parts.repaired.schedule.find((item) => item.title === title)?.start ?? asked;
  if (placed === asked) return `"${title}" moves to ${clockWords(asked)}.`;
  return `"${title}" was asked for ${clockWords(asked)}; the rules put it at ${clockWords(placed)}.`;
}

/** When the stretched (or shortened) block now ends, against when it was asked to end. */
function endedLine(parts: ImpactParts, asked: string): string {
  const title = parts.movedTitle ?? '';
  const endOf = (plan: EventPlan): string =>
    plan.schedule.find((item) => item.title === title)?.end ?? asked;
  const was = endOf(parts.plan);
  const ends = endOf(parts.repaired);
  if (ends === was) return `"${title}" already ends at ${clockWords(was)}.`;
  const now = `"${title}" now ends at ${clockWords(ends)} (was ${clockWords(was)})`;
  return ends === asked ? `${now}.` : `${now}; the rules do not allow ${clockWords(asked)}.`;
}

/** The first line: what changed, and the one figure it moves most. */
function headline(parts: ImpactParts): string {
  const { change, event, next } = parts;
  switch (change.kind) {
    case 'guests':
      return `Guests ${event.guests} → ${next.guests}: the food floor ${moveWords(foodFloorTotal(event), foodFloorTotal(next))}.`;
    case 'budget':
      return `Budget ${formatInr(event.budget)} → ${formatInr(next.budget)}: the contingency floor ${moveWords(minContingency(event.budget), minContingency(next.budget))}.`;
    case 'date':
      return `Date ${indianDate(event.date)} → ${indianDate(next.date)}: ${daysLeftWords(daysLeft(parts.today, next.date))}.`;
    case 'start':
      return `Start ${clockWords(eventStart(event))} → ${clockWords(change.startTime)}.`;
    case 'venue':
      return next.venue === 'outdoor'
        ? `Venue ${event.venue} → outdoor: in the open, loudspeakers must stop by ${QUIET_FROM_12H} (Noise Pollution Rules, 2000).`
        : `Venue ${event.venue} → indoor: no ${QUIET_FROM_12H} loudspeaker limit and no weather worry.`;
    case 'move_block':
      return movedLine(parts, change.start);
    case 'end_block':
      return endedLine(parts, change.end);
    case 'line': {
      const label = capitalised(CATEGORY_LABELS[change.category]);
      const from = amountsByCategory(parts.plan.budget)[change.category];
      const gap = Math.abs(from - change.amount);
      const where = from > change.amount ? 'goes to' : 'comes from';
      return `${label} ${formatInr(from)} → ${formatInr(change.amount)}: the ${formatInr(gap)} ${where} the other unlocked lines, so the total stays ${formatInr(parts.next.budget)}.`;
    }
  }
}

function budgetChanges(before: EventPlan, after: EventPlan, guests: number): string[] {
  const old = amountsByCategory(before.budget);
  const now = amountsByCategory(after.budget);
  const lines = BUDGET_CATEGORIES.filter((category) => old[category] !== now[category])
    .slice(0, MAX_BUDGET_LINES)
    .map(
      (category) =>
        `${capitalised(CATEGORY_LABELS[category])}: ${formatInr(old[category])} → ${formatInr(now[category])}.`,
    );
  if (lines.length === 0 || now.food === 0) return lines;
  return [...lines, `Food works out to ${formatInr(now.food / guests)} a guest.`];
}

function checklistChanges(before: EventPlan, after: EventPlan): string[] {
  const was = new Map(before.checklist.map((item) => [item.task, item.daysBefore]));
  const sooner = after.checklist.filter((item) => item.daysBefore < (was.get(item.task) ?? 0));
  const fresh = after.checklist.filter((item) => !was.has(item.task));
  const verb = sooner.length === 1 ? 'is' : 'are';
  const soonerLine =
    sooner.length === 0
      ? []
      : [`${countOf(sooner.length, 'task')} ${verb} now due sooner, to fit the days left.`];
  const freshLines = fresh.slice(0, MAX_NEW_TASK_LINES).map((item) => `New task: ${item.task}`);
  return [...soonerLine, ...freshLines];
}

function gapsOf(schedule: readonly ScheduleItem[]): string[] {
  const sorted = [...schedule].sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start));
  return sorted.flatMap((item, index) => {
    const next = sorted[index + 1];
    if (next === undefined) return [];
    const gap = minutesOfDay(next.start) - minutesOfDay(item.end);
    return gap >= MIN_GAP_MINUTES ? [`${item.end}-${next.start}`] : [];
  });
}

function newGap(before: EventPlan, after: EventPlan): string[] {
  const old = new Set(gapsOf(before.schedule));
  const fresh = gapsOf(after.schedule).find((gap) => !old.has(gap));
  if (fresh === undefined) return [];
  const [from = '', to = ''] = fresh.split('-');
  return [
    `Free time from ${clockWords(from)} to ${clockWords(to)}: keep it as a break or stretch a block.`,
  ];
}

function addedLine(issue: ReviewIssue): string {
  return issue.fixBy === 'you'
    ? `Your call: ${issue.message} ${issue.fix}`
    : `Note: ${issue.message}`;
}

/**
 * The impact of one change in plain words, most important first, at most one card long.
 * @example
 * impactLines(parts)[0]; // 'Guests 50 → 300: the food floor rises from ₹12,500 to ₹75,000.'
 */
export function impactLines(parts: ImpactParts): string[] {
  const { next, plan, repaired, movedTitle } = parts;
  const skip = movedTitle === undefined ? [] : [movedTitle];
  const details = [
    ...parts.added.map(addedLine),
    ...scheduleChanges(plan.schedule, repaired.schedule, skip),
    ...newGap(plan, repaired),
    ...budgetChanges(plan, repaired, next.guests),
    ...checklistChanges(plan, repaired),
    ...parts.resolved.map((issue) => `Fixed: ${issue.message}`),
  ];
  const lines = details.length > 0 ? details : [NOTHING_ELSE];
  return [headline(parts), ...lines].slice(0, MAX_IMPACT_LINES);
}
