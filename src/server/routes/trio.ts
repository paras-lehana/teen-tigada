/**
 * POST /api/trio/mastermind, /api/trio/workhorse and /api/trio/advocate: the three agents.
 *
 * Responsibility: each route takes the AI guards (rate limit, same-origin), validates the body
 * with the planner contract, reads India's date from the server clock (so a past date is refused
 * and every cache key changes with the day), runs its agent through the job runner with the
 * offline twin, and answers in the contract's response shape with the outcome's provenance. The
 * Devil's Advocate always runs the tested rules; the model only adds soft risks.
 * Boundary: wiring only; prompts, guards, rules and offline twins are core's pure functions.
 */
import type { RequestHandler, Router } from 'express';
import type { z } from 'zod';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import { appError } from '../../core/errors.js';
import {
  guardMastermind,
  guardWorkhorseDraft,
  guardWorkhorseFix,
} from '../../core/planner/guards.js';
import { mastermindOffline, workhorseOffline } from '../../core/planner/offline.js';
import {
  type AdvocateInput,
  type PlannerInput,
  type WorkhorseDraftInput,
  type WorkhorseFixInput,
  advocatePrompt,
  mastermindPrompt,
  workhorsePrompt,
} from '../../core/planner/prompts.js';
import { repairPlan } from '../../core/planner/repair.js';
import { buildReview, guardModelRisks } from '../../core/planner/risks.js';
import {
  type AdvocateResponse,
  type EventPlan,
  type MastermindOutput,
  type MastermindResponse,
  type ModelRisks,
  type WorkhorseResponse,
  advocateRequestSchema,
  eventPlanSchema,
  mastermindOutputSchema,
  mastermindRequestSchema,
  modelRisksSchema,
  workhorseRequestSchema,
} from '../../core/schemas/planner.js';
import type { AiJob, JobRunner } from '../genai/job-runner.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { validate } from '../middleware/validate.js';

/** Six steps of a short title and a 160-character line are about 500 tokens; 1,024 leaves room. */
const MASTERMIND_MAX_OUTPUT_TOKENS = 1_024;
/**
 * A full plan (16 schedule blocks, 7 budget lines, 24 tasks with notes) runs to about 2,500
 * tokens of JSON; 4,096 keeps a long plan from being cut off mid-object.
 */
const WORKHORSE_MAX_OUTPUT_TOKENS = 4_096;
/** Four risks of two short lines each are about 400 tokens. */
const ADVOCATE_MAX_OUTPUT_TOKENS = 1_024;
/** Shown when the event date is already over in India. */
export const PAST_DATE_MESSAGE = 'Pick today or a later date.';

/** Mastermind: the model proposes steps; they must cover every area with unique ids. */
export const mastermindJob: AiJob<PlannerInput, MastermindOutput> = {
  name: 'trio-mastermind',
  outputSchema: mastermindOutputSchema,
  maxOutputTokens: MASTERMIND_MAX_OUTPUT_TOKENS,
  prompt: mastermindPrompt,
  guard: (output) => guardMastermind(output),
  offline: ({ event, today }) => mastermindOffline(event, today),
};

/** Workhorse first draft: only a broken structure is rejected; mistakes go to the review. */
export const workhorseDraftJob: AiJob<WorkhorseDraftInput, EventPlan> = {
  name: 'trio-workhorse',
  outputSchema: eventPlanSchema,
  maxOutputTokens: WORKHORSE_MAX_OUTPUT_TOKENS,
  prompt: workhorsePrompt,
  guard: (plan) => guardWorkhorseDraft(plan),
  offline: ({ event, today }) => workhorseOffline(event, today),
};

/** Workhorse fix: must pass the rules, else the offline repair answers, so fixing converges. */
export const workhorseFixJob: AiJob<WorkhorseFixInput, EventPlan> = {
  name: 'trio-workhorse-fix',
  outputSchema: eventPlanSchema,
  maxOutputTokens: WORKHORSE_MAX_OUTPUT_TOKENS,
  prompt: workhorsePrompt,
  guard: (plan, { event, today }) => guardWorkhorseFix(plan, event, today),
  offline: ({ event, previous, issues, today }) => repairPlan(event, previous, issues, today),
};

/** Devil's Advocate soft risks; offline it adds none here and core's offline risks stand in. */
export const advocateJob: AiJob<AdvocateInput, ModelRisks> = {
  name: 'trio-advocate',
  outputSchema: modelRisksSchema,
  maxOutputTokens: ADVOCATE_MAX_OUTPUT_TOKENS,
  prompt: advocatePrompt,
  guard: (risks, { event, plan, today }) => guardModelRisks(risks, event, plan, today),
  offline: () => ({ risks: [] }),
};

export interface TrioRouteDeps {
  readonly runner: JobRunner;
  /** app.ts's guards for every model-backed route: the AI rate limit, then the same-origin check. */
  readonly aiGuards: readonly RequestHandler[];
  /** The server clock; India's date is read from it on every request. */
  readonly now: () => number;
}

/** A request schema whose body carries the event (every trio route's does). */
type EventRequestSchema = z.ZodType<{ readonly event: { readonly date: string } }>;

/**
 * Mounts one trio route: guards, validation, the past-date check, then `answer`.
 * @example
 * trioRoute(router, deps, '/trio/mastermind', mastermindRequestSchema, answer);
 */
function trioRoute<S extends EventRequestSchema>(
  router: Router,
  deps: TrioRouteDeps,
  path: string,
  schema: S,
  answer: (input: z.output<S>, today: string, signal: AbortSignal) => Promise<object>,
): void {
  router.post(
    path,
    ...deps.aiGuards,
    validate(schema, async (input, res) => {
      const today = localDate(deps.now(), INDIA_TIME_ZONE);
      // ISO dates compare correctly as strings.
      if (input.event.date < today) {
        sendError(res, appError('VALIDATION_FAILED', PAST_DATE_MESSAGE));
        return;
      }
      res.json(await answer(input, today, abortOnClose(res)));
    }),
  );
}

/**
 * Mounts the three agents' routes on the API router.
 * @example
 * registerTrioRoutes(api, { runner, aiGuards, now: Date.now });
 */
export function registerTrioRoutes(router: Router, deps: TrioRouteDeps): void {
  const { runner } = deps;
  trioRoute(
    router,
    deps,
    '/trio/mastermind',
    mastermindRequestSchema,
    async (input, today, signal) => {
      const outcome = await runner.run(mastermindJob, { event: input.event, today }, signal);
      const body: MastermindResponse = { steps: outcome.output, provenance: outcome.provenance };
      return body;
    },
  );

  trioRoute(
    router,
    deps,
    '/trio/workhorse',
    workhorseRequestSchema,
    async (input, today, signal) => {
      const { event, steps, previous, issues = [] } = input;
      const outcome =
        previous === undefined
          ? await runner.run(workhorseDraftJob, { event, steps, today }, signal)
          : await runner.run(workhorseFixJob, { event, steps, previous, issues, today }, signal);
      const body: WorkhorseResponse = { plan: outcome.output, provenance: outcome.provenance };
      return body;
    },
  );

  trioRoute(router, deps, '/trio/advocate', advocateRequestSchema, async (input, today, signal) => {
    const { event, plan, round = 0 } = input;
    const outcome = await runner.run(advocateJob, { event, plan, today }, signal);
    // Only a model answer carries soft risks; when the offline twin answered, core's stand in.
    const risks = outcome.fallbackReason === undefined ? outcome.output : undefined;
    const body: AdvocateResponse = {
      review: buildReview(event, plan, today, risks, round),
      provenance: outcome.provenance,
    };
    return body;
  });
}
