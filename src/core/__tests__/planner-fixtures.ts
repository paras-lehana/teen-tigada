/**
 * Shared planner test inputs.
 *
 * Responsibility: pinned inputs only (today's date, a base event per type) and small readers
 * (issue ids, a plan's total), so every expected figure in the planner suites is derived from the
 * tables and the code under test. Boundary: test code only.
 */
import {
  EVENT_TYPES,
  type EventDetails,
  type EventDetailsInput,
  type EventPlan,
  type ReviewIssue,
  eventDetailsSchema,
} from '../schemas/planner.js';
import { addDaysIso } from '../dates.js';
import { workhorseOffline } from '../planner/offline.js';

/** India's date in every planner test. */
export const TODAY = '2026-12-09';
/** Comfortably past every event type's lead time. */
export const FAR_DAYS = 60;

/** A parsed event: a roomy budget, 50 guests, indoors, far enough ahead. */
export function eventOf(overrides: Partial<EventDetailsInput> = {}): EventDetails {
  return eventDetailsSchema.parse({
    eventType: 'birthday_party',
    date: addDaysIso(TODAY, FAR_DAYS),
    budget: 200_000,
    guests: 50,
    venue: 'indoor',
    ...overrides,
  });
}

/** One base event per event type. */
export const EVERY_TYPE: readonly EventDetails[] = EVENT_TYPES.map((eventType) =>
  eventOf({ eventType }),
);

/** The offline draft for an event: a plan that passes every Workhorse rule. */
export function goodPlan(event: EventDetails): EventPlan {
  return workhorseOffline(event, TODAY);
}

export function idsOf(issues: readonly ReviewIssue[]): string[] {
  return issues.map((issue) => issue.id);
}

export function totalOf(plan: EventPlan): number {
  return plan.budget.reduce((sum, line) => sum + line.amount, 0);
}
