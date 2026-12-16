/**
 * The plan as plain text, for copying, downloading and sharing.
 *
 * Responsibility: the full text plan (facts, schedule, budget split, dated checklist, what the
 * Devil's Advocate checked and what still needs the reader) and the short WhatsApp summary.
 * Boundary: pure; no clipboard, file or window access, which live in PlanActions and
 * lib/download.ts.
 */
import { countOf, formatInr, formatPercent } from '../../../core/format.js';
import { PRODUCT } from '../../../core/product.js';
import type { ReviewIssue, ScheduleItem } from '../../../core/schemas/index.js';
import { formatDay, formatDueDay } from '../../lib/day-format.js';
import {
  BUDGET_LINE_NAMES,
  EVENT_TYPE_LABELS,
  ISSUE_GROUP_TITLES,
  STANDING_WORDS,
  VENUE_LABELS,
} from '../labels.js';
import type { TrioResult } from '../orchestrate.js';
import { groupChecklist } from './checklist-groups.js';
import { budgetSummary, planStanding, reviewBuckets, sortedSchedule } from './plan-view-model.js';

/**
 * One schedule block as a short line, for the share message and the calendar entry.
 * @example
 * scheduleLine({ start: '10:00', end: '11:00', title: 'Registration', owner: 'Desk' }); // '10:00-11:00 Registration'
 */
export function scheduleLine(item: ScheduleItem): string {
  return `${item.start}-${item.end} ${item.title}`;
}

function issueLines(issues: readonly ReviewIssue[]): readonly string[] {
  return issues.map((issue) => `- ${issue.message} Fix: ${issue.fix}`);
}

/** A titled list of issues, or nothing when the list is empty. */
function issueGroup(title: string, issues: readonly ReviewIssue[]): readonly string[] {
  return issues.length === 0 ? [] : [`${title}:`, ...issueLines(issues)];
}

function verdictLines(result: TrioResult): readonly string[] {
  const { needsYou, stillOpen, worthChecking } = reviewBuckets(result.review);
  return [
    STANDING_WORDS[planStanding(result.review)].text,
    ...issueGroup(ISSUE_GROUP_TITLES.needsYou, needsYou),
    ...issueGroup(ISSUE_GROUP_TITLES.stillOpen, stillOpen),
    ...issueGroup(ISSUE_GROUP_TITLES.worthChecking, worthChecking),
  ];
}

/**
 * The whole plan as text.
 * @example
 * planToText(result).split('\n')[0]; // 'Trishund AI: College fest plan'
 */
export function planToText(result: TrioResult): string {
  const { event, plan, today } = result;
  const money = budgetSummary(plan, event.guests);
  const facts = [
    formatDay(event.date),
    ...(event.city === undefined ? [] : [event.city]),
    VENUE_LABELS[event.venue],
    countOf(event.guests, 'guest'),
    `budget ${formatInr(event.budget)}`,
  ].join(' · ');
  const checklist = groupChecklist(plan.checklist, event.date, today).flatMap((group) => [
    group.label,
    ...group.tasks.map(
      ({ task, due }) => `[ ] ${task.task} (due ${formatDueDay(due, today)}, ${task.owner})`,
    ),
  ]);
  return [
    `${PRODUCT.name}: ${EVENT_TYPE_LABELS[event.eventType]} plan`,
    facts,
    ...(event.notes === undefined ? [] : [`Notes: ${event.notes}`]),
    '',
    'SCHEDULE',
    ...sortedSchedule(plan).map(
      (item) => `${item.start}-${item.end}  ${item.title} (${item.owner})`,
    ),
    '',
    'BUDGET SPLIT',
    ...money.lines.map(
      ({ line, share }) =>
        `${BUDGET_LINE_NAMES[line.category]}: ${formatInr(line.amount)} (${formatPercent(share)}) ${line.note}`,
    ),
    `Total planned: ${formatInr(money.total)}, ${formatInr(money.perGuest)} per guest`,
    '',
    'CHECKLIST',
    ...checklist,
    '',
    "CHECKED BY THE DEVIL'S ADVOCATE",
    ...verdictLines(result),
  ].join('\n');
}

/**
 * The WhatsApp message: the event in one line, where it was planned (`siteUrl`, so the group can
 * open it too), the day's schedule, the budget split and where the plan stands. The most useful
 * lines come first, because a long message is trimmed from the end to fit a link.
 * @example
 * shareSummary(result, 'https://trishund.in').split('\n')[0];
 * // 'College fest on Wed, 30 Dec 2026: 300 guests, ₹1,50,000 budget.'
 */
export function shareSummary(result: TrioResult, siteUrl: string): string {
  const { event, plan, review } = result;
  const budget = budgetSummary(plan, event.guests).lines.map(
    ({ line }) => `${BUDGET_LINE_NAMES[line.category]} ${formatInr(line.amount)}`,
  );
  return [
    `${EVENT_TYPE_LABELS[event.eventType]} on ${formatDay(event.date)}: ${countOf(event.guests, 'guest')}, ${formatInr(event.budget)} budget.`,
    `Planned with ${PRODUCT.name}, where three AI agents check each other's work: ${siteUrl}`,
    '',
    'Schedule:',
    ...sortedSchedule(plan).map(scheduleLine),
    '',
    `Budget: ${budget.join(', ')}.`,
    STANDING_WORDS[planStanding(review)].text,
  ].join('\n');
}
