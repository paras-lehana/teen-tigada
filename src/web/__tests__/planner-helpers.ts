/**
 * Planner fixtures: an event, the three agents' replies and the reply sequences a run consumes.
 *
 * Responsibility: every fixture goes through core's own schemas (`eventDetailsSchema` and the
 * three response schemas), so a contract change breaks the tests loudly; only the inputs that
 * the assertions rely on are pinned. Dates count from India's today, so none goes stale.
 * Boundary: builders only; no assertions.
 */
import { addDaysIso } from '../../core/dates.js';
import {
  type AdvocateResponse,
  type EventDetails,
  type EventDetailsInput,
  type EventPlan,
  type MastermindResponse,
  type Provenance,
  type ReviewIssue,
  type ReviewVerdict,
  type WorkhorseResponse,
  advocateResponseSchema,
  eventDetailsSchema,
  mastermindResponseSchema,
  reviewIssueSchema,
  workhorseResponseSchema,
} from '../../core/schemas/index.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { GEMINI_PROVENANCE, jsonResponse } from './helpers.js';

export const OFFLINE_PROVENANCE: Provenance = { source: 'offline' };

/** Far enough out that every task in `planFixture` falls in a different group. */
const EVENT_DAYS_AHEAD = 60;

/**
 * A valid event, 60 days from India's today.
 * @example
 * eventFixture({ guests: 50 }).guests; // 50
 */
export function eventFixture(overrides: Partial<EventDetailsInput> = {}): EventDetails {
  return eventDetailsSchema.parse({
    eventType: 'college_fest',
    date: addDaysIso(indiaToday(), EVENT_DAYS_AHEAD),
    budget: 150_000,
    guests: 300,
    venue: 'outdoor',
    startTime: '10:00',
    ...overrides,
  });
}

/** What the Mastermind answers: four steps covering the three plan areas. */
export function mastermindReply(provenance: Provenance = OFFLINE_PROVENANCE): MastermindResponse {
  return mastermindResponseSchema.parse({
    steps: {
      goal: 'A safe, well-fed fest that ends on time.',
      steps: [
        {
          id: 's1',
          area: 'schedule',
          title: 'Lay out the day',
          instructions: 'Blocks from 10:00.',
        },
        { id: 's2', area: 'budget', title: 'Split the money', instructions: 'Food first.' },
        { id: 's3', area: 'checklist', title: 'List the tasks', instructions: 'Dated tasks.' },
        { id: 's4', area: 'schedule', title: 'Plan for weather', instructions: 'Rain cover.' },
      ],
    },
    provenance,
  });
}

/**
 * A plan with a schedule out of time order, three budget lines adding to ₹1,00,000 (30%, 60%,
 * 10%) and one task in each checklist group relative to `eventFixture`'s date.
 */
export function planFixture(): EventPlan {
  return workhorseReply().plan;
}

/** What the Workhorse answers (the same plan unless `budgetNote` changes a line's note). */
export function workhorseReply(
  provenance: Provenance = OFFLINE_PROVENANCE,
  budgetNote = 'Hall, power and water',
): WorkhorseResponse {
  return workhorseResponseSchema.parse({
    plan: {
      schedule: [
        { start: '10:30', end: '12:30', title: 'Main show', owner: 'Stage team' },
        { start: '09:00', end: '10:30', title: 'Set up the stage', owner: 'Logistics' },
        { start: '12:30', end: '14:00', title: 'Lunch', owner: 'Food team' },
      ],
      budget: [
        { category: 'venue', amount: 30_000, note: budgetNote },
        { category: 'food', amount: 60_000, note: 'Lunch for everyone' },
        { category: 'contingency', amount: 10_000, note: 'Spare money' },
      ],
      checklist: [
        { task: 'Book the venue', category: 'venue', daysBefore: 55, owner: 'Host' },
        { task: 'Confirm the caterer', category: 'food', daysBefore: 45, owner: 'Food team' },
        { task: 'Print the passes', category: 'printing_gifts', daysBefore: 20, owner: 'Host' },
        { task: 'Open the gates', category: 'logistics', daysBefore: 0, owner: 'Logistics' },
      ],
    },
    provenance,
  });
}

/** One review issue; `overrides` change what a test cares about. */
export function issueFixture(overrides: Partial<ReviewIssue> = {}): ReviewIssue {
  return reviewIssueSchema.parse({
    id: 'issue-1',
    area: 'budget',
    severity: 'high',
    source: 'rule',
    fixBy: 'workhorse',
    message: 'Food is below the minimum per guest.',
    fix: 'Move ₹10,000 from decor to food.',
    ...overrides,
  });
}

/** The issue only the reader can settle. */
export function decisionIssue(): ReviewIssue {
  return issueFixture({
    id: 'issue-you',
    area: 'budget',
    severity: 'medium',
    source: 'model',
    fixBy: 'you',
    message: 'The budget is tight for 300 guests.',
    fix: 'Raise the budget or invite fewer guests.',
  });
}

/** What the Devil's Advocate answers. */
export function advocateReply(
  verdict: ReviewVerdict,
  issues: readonly ReviewIssue[] = [],
  provenance: Provenance = OFFLINE_PROVENANCE,
): AdvocateResponse {
  return advocateResponseSchema.parse({ review: { verdict, issues }, provenance });
}

/** What a finished run hands to the plan view: `eventFixture`, `planFixture` and a review. */
export function resultFixture(
  verdict: ReviewVerdict = 'approved',
  issues: readonly ReviewIssue[] = [],
): TrioResult {
  return {
    event: eventFixture(),
    plan: planFixture(),
    review: advocateReply(verdict, issues).review,
    today: indiaToday(),
  };
}

/** Mastermind, Workhorse and an approving Advocate: the shortest run. */
export function approvePath(provenance: Provenance = OFFLINE_PROVENANCE): Response[] {
  return [
    jsonResponse(mastermindReply(provenance)),
    jsonResponse(workhorseReply(provenance)),
    jsonResponse(advocateReply('approved', [], provenance)),
  ];
}

/**
 * The same run where the Advocate sends the plan back for one fixable problem (and notes one the
 * reader must settle), the Workhorse fixes it, and the Advocate then approves.
 */
export function sendBackPath(): Response[] {
  const open = [issueFixture(), decisionIssue()];
  return [
    jsonResponse(mastermindReply(GEMINI_PROVENANCE)),
    jsonResponse(workhorseReply(GEMINI_PROVENANCE)),
    jsonResponse(advocateReply('send_back', open, GEMINI_PROVENANCE)),
    jsonResponse(workhorseReply(GEMINI_PROVENANCE, 'Hall, power, water and a rain cover')),
    jsonResponse(advocateReply('approved', [decisionIssue()], GEMINI_PROVENANCE)),
  ];
}
