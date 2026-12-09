/**
 * The shape every planner rule shares.
 *
 * Responsibility: the context a rule reads (the event, the plan, today and the figures derived
 * once from them) and the builder that turns a finding into a `ReviewIssue` with source 'rule'
 * and texts clipped to the contract's limit. Boundary: types and one builder; the rules
 * themselves live in the checks files.
 */
import {
  type BudgetCategory,
  type EventDetails,
  type EventPlan,
  type IssueFixer,
  type IssueSeverity,
  MAX_PLAN_TEXT_CHARS,
  type PlanArea,
  type ReviewIssue,
} from '../schemas/planner.js';
import { clipText } from '../text.js';
import { EVENT_PROFILES, type EventProfile } from './event-types.js';
import { amountsByCategory, budgetTotal, daysLeft } from './plan-math.js';

/** What a rule is given: the user's event, the plan under review and India's date today. */
export interface PlanContext {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly today: string;
}

/** The context plus figures several rules need, computed once per review. */
export interface RuleContext extends PlanContext {
  readonly profile: EventProfile;
  readonly daysLeft: number;
  readonly amounts: Readonly<Record<BudgetCategory, number>>;
  readonly total: number;
}

/** One tested rule: an issue when the plan breaks it, otherwise nothing. */
export type Rule = (context: RuleContext) => ReviewIssue | undefined;

export interface IssueSpec {
  /** Stable, so the web and the fix prompt can refer to the same finding across rounds. */
  readonly id: string;
  readonly area: PlanArea;
  readonly severity: IssueSeverity;
  readonly fixBy: IssueFixer;
  readonly message: string;
  readonly fix: string;
}

/**
 * A rule's finding as a review issue.
 * @example
 * ruleIssue({ id: 'x', area: 'budget', severity: 'low', fixBy: 'you', message: 'm', fix: 'f' }).source; // 'rule'
 */
export function ruleIssue(spec: IssueSpec): ReviewIssue {
  return {
    ...spec,
    source: 'rule',
    message: clipText(spec.message, MAX_PLAN_TEXT_CHARS),
    fix: clipText(spec.fix, MAX_PLAN_TEXT_CHARS),
  };
}

/**
 * Derives the shared figures for a review.
 * @example
 * ruleContext({ event, plan, today: '2026-12-09' }).daysLeft; // days until event.date
 */
export function ruleContext(context: PlanContext): RuleContext {
  return {
    ...context,
    profile: EVENT_PROFILES[context.event.eventType],
    daysLeft: daysLeft(context.today, context.event.date),
    amounts: amountsByCategory(context.plan.budget),
    total: budgetTotal(context.plan.budget),
  };
}
