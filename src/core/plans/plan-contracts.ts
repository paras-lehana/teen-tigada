/**
 * Saved plans: the contract between the website, the server and the assistant's other doors.
 *
 * Responsibility: what a saved plan holds (the event, the plan, its review, the locked budget
 * lines), the routes and each reply, and how long a plan is kept. A save names the revision it was
 * made from, so a change made meanwhile on WhatsApp or another device is never overwritten.
 * Boundary: shapes and limits only; plan-id.ts writes and reads the ids.
 */
import { z } from 'zod';
import { addDaysIso } from '../dates.js';
import {
  BUDGET_CATEGORIES,
  MAX_FIX_ROUNDS,
  eventDetailsSchema,
  eventPlanSchema,
  reviewSchema,
} from '../schemas/planner.js';
import { isoDateSchema } from '../schemas/common.js';
import { PLAN_ID_PATTERN } from './plan-id.js';

/** A plan stays on the server this many days after its event, or until someone deletes it. */
export const PLAN_KEEP_DAYS = 30;
/** Plans held at once; past it the ones that expire first make room. */
export const MAX_SAVED_PLANS = 20_000;
/** Earlier versions kept per plan, for Undo on the doors without a page. */
export const MAX_PLAN_VERSIONS = 10;

/** Where a version was made, as the other side names it. */
export const PLAN_SOURCES = ['web', 'whatsapp', 'api'] as const;
export type PlanSource = (typeof PLAN_SOURCES)[number];
export const PLAN_SOURCE_WORDS: Readonly<Record<PlanSource, string>> = {
  web: 'the website',
  whatsapp: 'WhatsApp',
  api: 'another app',
};

export const PLAN_ROUTES = {
  create: '/plans',
  one: '/plans/:id',
  revision: '/plans/:id/revision',
} as const;

/** The path of one plan below /api. */
export const planPath = (id: string): string => `/plans/${encodeURIComponent(id)}`;

export const planIdSchema = z.string().regex(PLAN_ID_PATTERN);

/** Everything needed to carry on with a plan somewhere else. */
export const sharedPlanSchema = z.strictObject({
  event: eventDetailsSchema,
  plan: eventPlanSchema,
  review: reviewSchema,
  locks: z.array(z.enum(BUDGET_CATEGORIES)).max(BUDGET_CATEGORIES.length).default([]),
  rounds: z.number().int().min(0).max(MAX_FIX_ROUNDS).optional(),
  resolved: z.number().int().min(0).max(1_000).optional(),
});
export type SharedPlan = z.infer<typeof sharedPlanSchema>;
export type SharedPlanInput = z.input<typeof sharedPlanSchema>;

const revisionSchema = z.number().int().min(1);

/** PUT /api/plans/:id: the new version and the revision it was made from. */
export const planUpdateSchema = z.strictObject({
  baseRev: revisionSchema,
  shared: sharedPlanSchema,
});
export type PlanUpdateInput = z.input<typeof planUpdateSchema>;

/** A saved plan's id and revision, where its last change was made and how long it is kept. */
export const planStampSchema = z.strictObject({
  id: planIdSchema,
  rev: revisionSchema,
  source: z.enum(PLAN_SOURCES),
  keptUntil: isoDateSchema,
});
export type PlanStamp = z.infer<typeof planStampSchema>;

export const savedPlanSchema = planStampSchema.extend({ shared: sharedPlanSchema });
export type SavedPlan = z.infer<typeof savedPlanSchema>;

export const planDeletedSchema = z.strictObject({ deleted: z.literal(true) });

/**
 * The last day a plan is kept, from its event's date.
 * @example
 * keptUntil('2027-01-28'); // '2027-02-27'
 */
export function keptUntil(eventDate: string): string {
  return addDaysIso(eventDate, PLAN_KEEP_DAYS);
}
