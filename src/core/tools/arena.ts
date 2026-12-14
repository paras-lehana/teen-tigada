/**
 * Arena: the honest comparison between one plain prompt and the three-agent trio.
 *
 * Responsibility: score any plan out of 100 from the same rule checks the Devil's Advocate runs
 * (each high issue costs 25, medium 10, low 3, never below zero) and count the mistakes a reader
 * can see: rupees over budget, overlapping blocks, missing essentials (food under the floor, too
 * little contingency, money no task spends), tasks already late and outdoor blocks in the quiet
 * hours. Also the solo baseline prompt: one plain request for the same JSON plan, with no agents
 * and no planning rules, so the trio's lead is measured, not claimed.
 * Boundary: pure; the server sends the solo prompt and both plans are scored here.
 */
import { minutesOfDay } from '../dates.js';
import { countOf, formatInr } from '../format.js';
import { wrapUntrusted } from '../genai/prompt-boundary.js';
import { type Prompt, buildPrompt, factsBlock } from '../genai/prompt.js';
import { uncoveredCategories } from '../planner/checks-checklist.js';
import { reviewPlan } from '../planner/checks.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import {
  QUIET_HOURS_END,
  QUIET_HOURS_START,
  amountsByCategory,
  budgetTotal,
  daysLeft,
  foodFloorTotal,
  minContingency,
} from '../planner/plan-math.js';
import { redactPii } from '../privacy/redact.js';
import {
  type EventDetails,
  type EventPlan,
  type ReviewIssue,
  eventPlanSchema,
} from '../schemas/planner.js';

/** A plan's arena card. */
export interface ArenaScore {
  /** 0 to 100. */
  readonly score: number;
  /** Rupees the plan spends above the budget; 0 when within it. */
  readonly overspend: number;
  /** Neighbouring schedule blocks that overlap. */
  readonly overlaps: number;
  /** Food under the floor, contingency under 5%, and budget lines no task spends. */
  readonly missingEssentials: number;
  /** Checklist tasks that were due before today. */
  readonly lateTasks: number;
  /** Outdoor blocks inside the quiet hours (10 PM to 6 AM). */
  readonly afterQuiet: number;
  readonly high: number;
  readonly medium: number;
  readonly low: number;
  readonly issues: ReviewIssue[];
}

/** Points each issue costs, by severity. */
export const SEVERITY_PENALTY = { high: 25, medium: 10, low: 3 } as const;
/** A plan with no rule broken scores this many points. */
export const ARENA_FULL_SCORE = 100;

function overlapCount(plan: EventPlan): number {
  const spans = plan.schedule
    .map((item) => ({ from: minutesOfDay(item.start), to: minutesOfDay(item.end) }))
    .sort((a, b) => a.from - b.from);
  return spans.filter((span, index) => index > 0 && span.from < (spans[index - 1]?.to ?? 0)).length;
}

function quietCount(event: EventDetails, plan: EventPlan): number {
  if (event.venue !== 'outdoor') return 0;
  return plan.schedule.filter(
    (item) =>
      minutesOfDay(item.start) < QUIET_HOURS_END || minutesOfDay(item.end) > QUIET_HOURS_START,
  ).length;
}

function essentialsMissing(event: EventDetails, plan: EventPlan): number {
  const amounts = amountsByCategory(plan.budget);
  const food = amounts.food < foodFloorTotal(event) ? 1 : 0;
  const contingency = amounts.contingency < minContingency(event.budget) ? 1 : 0;
  return food + contingency + uncoveredCategories(plan.checklist, amounts).length;
}

/**
 * A plan's score out of 100 and its visible mistakes, from the rule checks alone.
 * @example
 * scorePlan(event, workhorseOffline(event, today), today).score; // 100 for a clean plan
 */
export function scorePlan(event: EventDetails, plan: EventPlan, today: string): ArenaScore {
  const issues = reviewPlan(event, plan, today);
  const bySeverity = (severity: ReviewIssue['severity']): number =>
    issues.filter((issue) => issue.severity === severity).length;
  const [high, medium, low] = [bySeverity('high'), bySeverity('medium'), bySeverity('low')];
  const penalty =
    high * SEVERITY_PENALTY.high + medium * SEVERITY_PENALTY.medium + low * SEVERITY_PENALTY.low;
  const left = daysLeft(today, event.date);
  return {
    score: Math.max(0, ARENA_FULL_SCORE - penalty),
    overspend: Math.max(0, budgetTotal(plan.budget) - event.budget),
    overlaps: overlapCount(plan),
    missingEssentials: essentialsMissing(event, plan),
    lateTasks: plan.checklist.filter((item) => item.daysBefore > left).length,
    afterQuiet: quietCount(event, plan),
    high,
    medium,
    low,
    issues,
  };
}

/** The solo baseline's whole job description: one line, no planning rules. */
export const SOLO_SYSTEM =
  'Plan this event in one reply: the day schedule, a budget split in whole rupees and a checklist of tasks with owners.';

/**
 * The solo baseline prompt: the event and the user's fenced notes, asking for the same JSON plan
 * the trio returns, with none of the trio's rules.
 * @example
 * soloPrompt(event, '0123456789abcdef').system.includes(SOLO_SYSTEM); // true
 */
export function soloPrompt(event: EventDetails, nonce: string, today?: string): Prompt {
  const facts = factsBlock([
    `What: ${EVENT_TYPE_LABELS[event.eventType].toLowerCase()}, ${event.venue}, ${countOf(event.guests, 'guest')}.`,
    `On ${event.date}${event.startTime === undefined ? '' : `, from ${event.startTime}`}.`,
    `Money: ${formatInr(event.budget)} (${event.budget} rupees) in all.`,
    ...(today === undefined ? [] : [`Today is ${today}.`]),
  ]);
  const notes =
    event.notes === undefined
      ? 'No notes.'
      : wrapUntrusted('NOTES', redactPii(event.notes).text, nonce);
  return buildPrompt(
    [SOLO_SYSTEM],
    `The event:\n${facts}\n\nThe host's notes:\n${notes}`,
    eventPlanSchema,
  );
}
