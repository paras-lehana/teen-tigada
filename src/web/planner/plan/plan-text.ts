/**
 * The plan as plain text, for copying, downloading and sharing.
 *
 * Responsibility: the full text plan (facts, schedule, budget split, dated checklist, what the
 * Devil's Advocate checked and what still needs the reader) and the short WhatsApp summary.
 * Boundary: pure; no clipboard, file or window access, which live in PlanActions and
 * lib/download.ts.
 */
import { formatInr, formatPercent } from '../../../core/format.js';
import { PRODUCT } from '../../../core/product.js';
import type { ReviewIssue } from '../../../core/schemas/index.js';
import { formatDay } from '../../lib/day-format.js';
import { groupChecklist } from './checklist-groups.js';
import { BUDGET_LINE_NAMES, EVENT_TYPE_LABELS, VENUE_LABELS } from '../labels.js';
import type { TrioResult } from '../orchestrate.js';
import { budgetSummary, reviewBuckets, sortedSchedule } from './plan-view-model.js';

function issueLines(issues: readonly ReviewIssue[]): readonly string[] {
  return issues.map((issue) => `- ${issue.message} Fix: ${issue.fix}`);
}

function verdictLines(result: TrioResult): readonly string[] {
  const { needsYou, stillOpen } = reviewBuckets(result.review);
  const head =
    result.review.verdict === 'approved'
      ? 'Approved: the plan passed every check.'
      : 'Not fully approved: some problems are still open.';
  return [
    head,
    ...(needsYou.length === 0 ? [] : ['Needs your decision:', ...issueLines(needsYou)]),
    ...(stillOpen.length === 0 ? [] : ['Still open:', ...issueLines(stillOpen)]),
  ];
}

/**
 * The whole plan as text.
 * @example
 * planToText(result).split('\n')[0]; // 'Teen Tigada: College fest plan'
 */
export function planToText(result: TrioResult): string {
  const { event, plan, today } = result;
  const money = budgetSummary(plan, event.guests);
  const facts = [
    formatDay(event.date),
    VENUE_LABELS[event.venue],
    `${String(event.guests)} guests`,
    `budget ${formatInr(event.budget)}`,
  ].join(' · ');
  const checklist = groupChecklist(plan.checklist, event.date, today).flatMap((group) => [
    group.label,
    ...group.tasks.map(
      ({ task, due }) => `[ ] ${task.task} (due ${formatDay(due, false)}, ${task.owner})`,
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
 * A short message for WhatsApp: what, when, how many, how much, and the first start.
 * @example
 * shareSummary(result); // 'College fest on Wed, 30 Dec 2026: 300 guests, ₹1,50,000 budget. …'
 */
export function shareSummary(result: TrioResult): string {
  const { event, plan } = result;
  const first = sortedSchedule(plan)[0];
  const start = first === undefined ? '' : ` Starts ${first.start}.`;
  return `${EVENT_TYPE_LABELS[event.eventType]} on ${formatDay(event.date)}: ${String(event.guests)} guests, ${formatInr(event.budget)} budget.${start} Planned with ${PRODUCT.name}, where three AI agents check each other's work.`;
}
