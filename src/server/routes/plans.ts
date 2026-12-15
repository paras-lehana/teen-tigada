/**
 * The saved-plan routes: save a plan under a short id, open it, save a new version, delete it.
 *
 * Responsibility: POST /api/plans saves a plan (201 with its id and revision); GET
 * /api/plans/:id opens one and GET …/revision says only whether it moved on (the page asks every
 * few seconds); PUT saves a version made from `baseRev` (409 when a newer one exists, so the page
 * can take that one first); DELETE removes the plan and its history. Every save is judged again by
 * the rules here, so a stored verdict is never just what a browser claimed. All take the
 * same-origin check and one limiter, which also makes guessing ids hopeless. Boundary: wiring
 * only; the rows are src/server/plans' and no id is ever logged.
 */
import type { Request, RequestHandler, Response, Router } from 'express';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import { appError } from '../../core/errors.js';
import {
  PLAN_KEEP_DAYS,
  PLAN_ROUTES,
  type PlanStamp,
  type SavedPlan,
  type SharedPlan,
  planIdSchema,
  planUpdateSchema,
  sharedPlanSchema,
} from '../../core/plans/plan-contracts.js';
import { reviewEdited } from '../../core/tools/edits/plan-edit.js';
import { sendError } from '../http/respond.js';
import { requireSameOrigin } from '../middleware/same-origin.js';
import { validate } from '../middleware/validate.js';
import type { PlanStore } from '../plans/plan-store.js';

export const PLAN_GONE = `We could not find a plan with this ID. Check the letters and numbers; plans are kept until ${String(PLAN_KEEP_DAYS)} days after the event, unless someone deletes them.`;
export const PLAN_MOVED_ON = 'This plan was changed somewhere else a moment ago.';

export interface PlanRouteDeps {
  readonly plans: PlanStore;
  readonly limiter: RequestHandler;
  readonly now: () => number;
}

function idOf(req: Request): string | undefined {
  const parsed = planIdSchema.safeParse(req.params.id);
  return parsed.success ? parsed.data : undefined;
}

function stampOf({ id, rev, source, keptUntil }: SavedPlan): PlanStamp {
  return { id, rev, source, keptUntil };
}

/**
 * Mounts the saved-plan routes.
 * @example
 * registerPlanRoutes(api, { plans, limiter, now: Date.now });
 */
export function registerPlanRoutes(router: Router, deps: PlanRouteDeps): void {
  const { plans, limiter, now } = deps;
  const guards = [limiter, requireSameOrigin];

  const judged = (shared: SharedPlan): SharedPlan => {
    const { event, plan, review } = shared;
    return {
      ...shared,
      review: reviewEdited(event, plan, review, localDate(now(), INDIA_TIME_ZONE)),
    };
  };
  const found = (req: Request, res: Response): SavedPlan | undefined => {
    const id = idOf(req);
    const plan = id === undefined ? undefined : plans.read(id);
    if (plan === undefined) sendError(res, appError('NOT_FOUND', PLAN_GONE));
    return plan;
  };

  router.post(
    PLAN_ROUTES.create,
    ...guards,
    validate(sharedPlanSchema, (shared, res) => {
      res.status(201).json(stampOf(plans.create(judged(shared), 'web')));
    }),
  );

  router.get(PLAN_ROUTES.one, ...guards, (req, res) => {
    const plan = found(req, res);
    if (plan !== undefined) res.json(plan);
  });

  router.get(PLAN_ROUTES.revision, ...guards, (req, res) => {
    const plan = found(req, res);
    if (plan !== undefined) res.json(stampOf(plan));
  });

  router.put(
    PLAN_ROUTES.one,
    ...guards,
    validate(planUpdateSchema, (input, res) => {
      const id = idOf(res.req) ?? '';
      const saved = plans.save(id, input.baseRev, judged(input.shared), 'web');
      if (saved.ok) res.json(stampOf(saved.value));
      else if (saved.error === 'changed') sendError(res, appError('CONFLICT', PLAN_MOVED_ON));
      else sendError(res, appError('NOT_FOUND', PLAN_GONE));
    }),
  );

  router.delete(PLAN_ROUTES.one, ...guards, (req, res) => {
    const plan = found(req, res);
    if (plan === undefined) return;
    plans.remove(plan.id);
    res.json({ deleted: true });
  });
}
