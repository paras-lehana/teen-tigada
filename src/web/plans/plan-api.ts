/**
 * The saved plans' API calls: save, open, look for a newer version, replace, delete.
 *
 * Responsibility: one function per route, each through lib/api.ts (deadline, contract check,
 * readable errors). Boundary: no state and no markup; when to call them is plan-sync.ts's.
 */
import {
  PLAN_ROUTES,
  type PlanStamp,
  type SavedPlan,
  type SharedPlanInput,
  planDeletedSchema,
  planPath,
  planStampSchema,
  savedPlanSchema,
} from '../../core/plans/plan-contracts.js';
import { API_PREFIX, type ApiResult, getJson, postJson, sendJson } from '../lib/api.js';

/** What plan-sync.ts calls; a fake in its tests. */
export interface PlanApi {
  create(shared: SharedPlanInput): Promise<ApiResult<PlanStamp>>;
  read(id: string): Promise<ApiResult<SavedPlan>>;
  revision(id: string): Promise<ApiResult<PlanStamp>>;
  replace(id: string, baseRev: number, shared: SharedPlanInput): Promise<ApiResult<PlanStamp>>;
  remove(id: string): Promise<ApiResult<{ deleted: true }>>;
}

/**
 * The calls to this site's own server.
 * @example
 * const opened = await planApi.read('TT-7K4M-92QX');
 */
export const planApi: PlanApi = {
  create: (shared) => postJson(`${API_PREFIX}${PLAN_ROUTES.create}`, planStampSchema, shared),
  read: (id) => getJson(`${API_PREFIX}${planPath(id)}`, savedPlanSchema),
  revision: (id) => getJson(`${API_PREFIX}${planPath(id)}/revision`, planStampSchema),
  replace: (id, baseRev, shared) =>
    sendJson('PUT', `${API_PREFIX}${planPath(id)}`, planStampSchema, { baseRev, shared }),
  remove: (id) => sendJson('DELETE', `${API_PREFIX}${planPath(id)}`, planDeletedSchema, {}),
};
