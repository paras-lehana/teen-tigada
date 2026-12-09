/**
 * POST /api/trio/mastermind, /api/trio/workhorse and /api/trio/advocate: the three agents.
 *
 * Responsibility: each route takes the AI guards (rate limit, same-origin), validates the body
 * with the planner contract, reads India's date from the server clock (so a past date is refused
 * and every cache key changes with the day), runs its agent through the job runner with the
 * offline twin, and answers in the contract's response shape with the outcome's provenance. The
 * Devil's Advocate always runs the tested rules; the model only adds soft risks.
 * Boundary: wiring only; the agents' jobs live in trio-jobs.ts, and prompts, guards, rules and
 * offline twins are core's pure functions.
 */
import type { RequestHandler, Router } from 'express';
import type { z } from 'zod';
import { INDIA_TIME_ZONE, PAST_DATE_MESSAGE, isPastDate, localDate } from '../../core/dates.js';
import { appError } from '../../core/errors.js';
import { buildReview } from '../../core/planner/risks.js';
import {
  type AdvocateResponse,
  type MastermindResponse,
  type WorkhorseResponse,
  advocateRequestSchema,
  mastermindRequestSchema,
  workhorseRequestSchema,
} from '../../core/schemas/planner.js';
import type { JobRunner } from '../genai/job-runner.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { validate } from '../middleware/validate.js';
import { advocateJob, mastermindJob, workhorseDraftJob, workhorseFixJob } from './trio-jobs.js';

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
function trioRoute<S extends EventRequestSchema, R>(
  router: Router,
  deps: TrioRouteDeps,
  path: string,
  schema: S,
  answer: (input: z.output<S>, today: string, signal: AbortSignal) => Promise<R>,
): void {
  router.post(
    path,
    ...deps.aiGuards,
    validate(schema, async (input, res) => {
      const today = localDate(deps.now(), INDIA_TIME_ZONE);
      if (isPastDate(input.event.date, today)) {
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
      return {
        steps: outcome.output,
        provenance: outcome.provenance,
      } satisfies MastermindResponse;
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
      return { plan: outcome.output, provenance: outcome.provenance } satisfies WorkhorseResponse;
    },
  );

  trioRoute(router, deps, '/trio/advocate', advocateRequestSchema, async (input, today, signal) => {
    const { event, plan, round = 0 } = input;
    const outcome = await runner.run(advocateJob, { event, plan, today }, signal);
    // Only a model answer carries soft risks; when the offline twin answered, core's stand in.
    const risks = outcome.fallbackReason === undefined ? outcome.output : undefined;
    return {
      review: buildReview(event, plan, today, risks, round),
      provenance: outcome.provenance,
    } satisfies AdvocateResponse;
  });
}
