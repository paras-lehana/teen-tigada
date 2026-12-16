/**
 * Plan B contracts: the words a model may write for a Plan B, the route the toolkit and the
 * dashboard ask, and how each Plan B was made.
 *
 * Responsibility: the model writes words only (a title, two to four knock-on effects, exactly
 * three steps, two or three messages ending with the guests', and at most one schedule change in
 * What-if words); code keeps the schedule, the money and the rules' review, and checks every
 * figure in the words. Also `POST /api/assistant/plan-b`'s request and reply, and the made-by
 * note every door shows. Boundary: zod contracts and types only; the checks live in
 * tools/drills/plan-b-check.ts, the prompt in plan-b-prompt.ts.
 */
import { z } from 'zod';
import { type OfflineReason, provenanceSchema } from './api.js';
import { userTextFieldSchema } from './common.js';
import { BUDGET_CATEGORIES, eventDetailsSchema, eventPlanSchema } from './planner.js';

/** `POST /api/assistant/plan-b` below /api. */
export const PLAN_B_ROUTE = '/assistant/plan-b';
/** What happened, in one short sentence (the reader looks at most this far). */
export const MAX_PLAN_B_MESSAGE_CHARS = 300;

/** Who a written Plan B may address; the guests' message always comes last. */
export const PLAN_B_RECIPIENTS = [
  'Volunteers',
  'Caterer',
  'Host',
  'Family',
  'Venue',
  'Stage and sound team',
  'Guests',
] as const;

/** The words the model writes; code prefixes "Plan B: " to the title. */
export const planBWordsSchema = z.strictObject({
  title: z.string().trim().min(4).max(80),
  cascade: z.array(z.string().trim().min(8).max(200)).min(2).max(4),
  recovery: z.array(z.string().trim().min(8).max(240)).length(3),
  messages: z
    .array(
      z.strictObject({
        to: z.enum(PLAN_B_RECIPIENTS),
        text: z.string().trim().min(8).max(300),
      }),
    )
    .min(2)
    .max(3),
  /** At most one schedule change in What-if words ("serve dinner at 7:30 PM"); code applies it. */
  change: z.string().trim().max(120).optional(),
});
export type PlanBWords = z.infer<typeof planBWordsSchema>;

/** The toolkit's or the dashboard's ask: what happened, on this event and plan. */
export const planBRequestSchema = z.strictObject({
  message: userTextFieldSchema(MAX_PLAN_B_MESSAGE_CHARS),
  event: eventDetailsSchema,
  plan: eventPlanSchema,
  locks: z.array(z.enum(BUDGET_CATEGORIES)).max(BUDGET_CATEGORIES.length).optional(),
});
export type PlanBRequest = z.infer<typeof planBRequestSchema>;

/** The words (absent when code's own Plan B stands), and who wrote them or why none came. */
export const planBReplySchema = z.strictObject({
  words: planBWordsSchema.optional(),
  provenance: provenanceSchema,
});
export type PlanBReply = z.infer<typeof planBReplySchema>;

/**
 * How a Plan B was made: a standard drill; a drill plus code's own lines for what was added;
 * the closest drill because no model words could be used (and why); or written for the words.
 */
export type PlanBMade =
  | { readonly kind: 'preset' }
  | { readonly kind: 'covered' }
  | { readonly kind: 'closest'; readonly reason: OfflineReason }
  | { readonly kind: 'custom'; readonly model: string; readonly latencyMs?: number };
