/**
 * Planner contracts: the event the user enters, and what each of the three agents hands on.
 *
 * Responsibility: one zod schema per hand-off in the trio (event details → Mastermind's steps →
 * Workhorse's plan → Devil's Advocate's review), shared by the server's validation, the model
 * output check and the web's API client, plus the route each agent answers on, which both sides
 * read from here. Boundary: shapes, limits and route names only; the rules that judge a plan live
 * in `src/core/planner/`.
 */
import { z } from 'zod';
import { provenanceSchema } from './api.js';
import { hhmmSchema, idSchema, isoDateSchema, userTextFieldSchema } from './common.js';

/** The kinds of event the planner knows; each has its own tables in `core/planner/event-types.ts`. */
export const EVENT_TYPES = [
  'college_fest',
  'workshop',
  'birthday_party',
  'meetup',
  'office_party',
  'family_function',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Indoors or in the open: outdoor events meet the 10 PM loudspeaker rule and the weather. */
export const VENUE_KINDS = ['indoor', 'outdoor'] as const;
export type VenueKind = (typeof VENUE_KINDS)[number];

/** Where the money goes; every plan's budget split uses these lines. */
export const BUDGET_CATEGORIES = [
  'venue',
  'food',
  'decor',
  'entertainment',
  'logistics',
  'printing_gifts',
  'contingency',
] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

/** The three parts of a plan; a Mastermind step and a review issue each name one. */
export const PLAN_AREAS = ['schedule', 'budget', 'checklist'] as const;
export type PlanArea = (typeof PLAN_AREAS)[number];

export const ISSUE_SEVERITIES = ['high', 'medium', 'low'] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

/** Who raised an issue: a tested rule in code, or the model's risk review. */
export const ISSUE_SOURCES = ['rule', 'model'] as const;
export type IssueSource = (typeof ISSUE_SOURCES)[number];

/** Who must act: the Workhorse can fix the plan; only the user can change the budget, date or guests. */
export const ISSUE_FIXERS = ['workhorse', 'you'] as const;
export type IssueFixer = (typeof ISSUE_FIXERS)[number];

export const REVIEW_VERDICTS = ['approved', 'send_back'] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

/** Smallest and largest budget in rupees, and the guest range, the form accepts. */
export const MIN_BUDGET_INR = 1_000;
export const MAX_BUDGET_INR = 10_000_000;
export const MIN_GUESTS = 1;
export const MAX_GUESTS = 5_000;
/** Free-text notes ("vegetarian food, ends by 9 PM") the agents must respect. */
export const MAX_NOTES_CHARS = 500;
/** The town or city ("Jaipur", "Navi Mumbai"): optional, used for real weather on the date. */
export const MAX_CITY_CHARS = 60;
/** One short line of plan text (a task, a note, an issue). Kept short so a plan fits a 32 kB body. */
export const MAX_PLAN_TEXT_CHARS = 160;
/** A step title, a schedule block's title or an owner: a few words. */
export const MAX_SHORT_LABEL_CHARS = 60;
export const MAX_STEPS = 6;
export const MAX_SCHEDULE_ITEMS = 16;
export const MAX_CHECKLIST_ITEMS = 24;
export const MAX_REVIEW_ISSUES = 12;
/** Soft risks the model may add to one review; the rule issues come first and are never cut. */
export const MAX_MODEL_RISKS = 4;
/** How far ahead a checklist task can be due. */
export const MAX_DAYS_BEFORE = 365;
/** Fix rounds after the first review; the trio then stops and shows what is still open. */
export const MAX_FIX_ROUNDS = 2;

const planText = z.string().trim().min(1).max(MAX_PLAN_TEXT_CHARS);
const shortLabel = z.string().trim().min(1).max(MAX_SHORT_LABEL_CHARS);

/** What the user enters. `today` is never sent: the server reads India's date itself. */
export const eventDetailsSchema = z.strictObject({
  eventType: z.enum(EVENT_TYPES),
  date: isoDateSchema,
  budget: z.number().int().min(MIN_BUDGET_INR).max(MAX_BUDGET_INR),
  guests: z.number().int().min(MIN_GUESTS).max(MAX_GUESTS),
  venue: z.enum(VENUE_KINDS).default('indoor'),
  /** When the event starts; absent → the event type's usual start. */
  startTime: hhmmSchema.optional(),
  notes: userTextFieldSchema(MAX_NOTES_CHARS).optional(),
  /** Where it happens; absent → weather from India's monthly averages, and the chat asks. */
  city: userTextFieldSchema(MAX_CITY_CHARS).optional(),
});
export type EventDetails = z.infer<typeof eventDetailsSchema>;
export type EventDetailsInput = z.input<typeof eventDetailsSchema>;

/** One piece of work the Mastermind assigns to the Workhorse. */
export const planStepSchema = z.object({
  id: idSchema,
  area: z.enum(PLAN_AREAS),
  title: shortLabel,
  instructions: planText,
});
export type PlanStep = z.infer<typeof planStepSchema>;

/** Mastermind: the goal in one line and 3–6 steps covering all three areas. */
export const mastermindOutputSchema = z.object({
  goal: planText,
  steps: z.array(planStepSchema).min(PLAN_AREAS.length).max(MAX_STEPS),
});
export type MastermindOutput = z.infer<typeof mastermindOutputSchema>;

/** One block of the event-day schedule. */
export const scheduleItemSchema = z.object({
  start: hhmmSchema,
  end: hhmmSchema,
  title: shortLabel,
  owner: shortLabel,
});
export type ScheduleItem = z.infer<typeof scheduleItemSchema>;

/** One line of the budget split, in whole rupees. */
export const budgetLineSchema = z.object({
  category: z.enum(BUDGET_CATEGORIES),
  amount: z.number().int().min(0).max(MAX_BUDGET_INR),
  note: planText,
});
export type BudgetLine = z.infer<typeof budgetLineSchema>;

/** One task to tick off, due a number of days before the event (0 = on the day). */
export const checklistItemSchema = z.object({
  task: planText,
  category: z.enum(BUDGET_CATEGORIES),
  daysBefore: z.number().int().min(0).max(MAX_DAYS_BEFORE),
  owner: shortLabel,
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

/** Workhorse: the schedule, the budget split and the checklist. */
export const eventPlanSchema = z.object({
  schedule: z.array(scheduleItemSchema).min(1).max(MAX_SCHEDULE_ITEMS),
  budget: z.array(budgetLineSchema).min(1).max(BUDGET_CATEGORIES.length),
  checklist: z.array(checklistItemSchema).min(1).max(MAX_CHECKLIST_ITEMS),
});
export type EventPlan = z.infer<typeof eventPlanSchema>;

/** One mistake or risk the Devil's Advocate found. */
export const reviewIssueSchema = z.object({
  id: idSchema,
  area: z.enum(PLAN_AREAS),
  severity: z.enum(ISSUE_SEVERITIES),
  source: z.enum(ISSUE_SOURCES),
  fixBy: z.enum(ISSUE_FIXERS),
  message: planText,
  fix: planText,
});
export type ReviewIssue = z.infer<typeof reviewIssueSchema>;

/** The issues of one review, as the review shows them and the fix round receives them. */
const reviewIssuesSchema = z.array(reviewIssueSchema).max(MAX_REVIEW_ISSUES);

/** Devil's Advocate: approve, or send the plan back with the issues to fix. */
export const reviewSchema = z.object({
  verdict: z.enum(REVIEW_VERDICTS),
  issues: reviewIssuesSchema,
});
export type Review = z.infer<typeof reviewSchema>;

/** What the model may add to a review: soft risks only (the rules own every number). */
export const modelRisksSchema = z.object({
  risks: z
    .array(reviewIssueSchema.pick({ area: true, severity: true, message: true, fix: true }))
    .max(MAX_MODEL_RISKS),
});
export type ModelRisks = z.infer<typeof modelRisksSchema>;

// The three routes. Each answer carries provenance: Gemini, or the agent's offline twin.

/** Each agent's route below /api: the server mounts these and the web's client posts to them. */
export const TRIO_ROUTES = {
  mastermind: '/trio/mastermind',
  workhorse: '/trio/workhorse',
  advocate: '/trio/advocate',
} as const;

/** POST /api/trio/mastermind */
export const mastermindRequestSchema = z.strictObject({ event: eventDetailsSchema });
export type MastermindRequest = z.infer<typeof mastermindRequestSchema>;
export const mastermindResponseSchema = z.strictObject({
  steps: mastermindOutputSchema,
  provenance: provenanceSchema,
});
export type MastermindResponse = z.infer<typeof mastermindResponseSchema>;

/** POST /api/trio/workhorse: a first draft, or a fix of `previous` for the open `issues`. */
export const workhorseRequestSchema = z.strictObject({
  event: eventDetailsSchema,
  steps: mastermindOutputSchema,
  previous: eventPlanSchema.optional(),
  issues: reviewIssuesSchema.optional(),
});
export type WorkhorseRequest = z.infer<typeof workhorseRequestSchema>;
export const workhorseResponseSchema = z.strictObject({
  plan: eventPlanSchema,
  provenance: provenanceSchema,
});
export type WorkhorseResponse = z.infer<typeof workhorseResponseSchema>;

/** POST /api/trio/advocate */
export const advocateRequestSchema = z.strictObject({
  event: eventDetailsSchema,
  plan: eventPlanSchema,
  /** Which review this is: 0 = the first draft, then one per fix round. */
  round: z.number().int().min(0).max(MAX_FIX_ROUNDS).optional(),
});
export type AdvocateRequest = z.infer<typeof advocateRequestSchema>;
export const advocateResponseSchema = z.strictObject({
  review: reviewSchema,
  provenance: provenanceSchema,
});
export type AdvocateResponse = z.infer<typeof advocateResponseSchema>;
