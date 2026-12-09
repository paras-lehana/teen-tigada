/**
 * The web clients for the three agents.
 *
 * Responsibility: POST each agent's request to its route and return the reply checked against
 * core's response schema for that route. Boundary: transport and parsing are lib/api.ts's; this
 * file only names the three routes and their contracts, and the orchestration lives in
 * orchestrate.ts.
 */
import {
  type AdvocateRequest,
  type AdvocateResponse,
  type MastermindRequest,
  type MastermindResponse,
  type WorkhorseRequest,
  type WorkhorseResponse,
  advocateResponseSchema,
  mastermindResponseSchema,
  workhorseResponseSchema,
} from '../../core/schemas/index.js';
import { type ApiResult, postJson } from '../lib/api.js';

/** Relative, so the same build works on every host (same origin, no CORS). */
export const TRIO_PATHS = {
  mastermind: '/api/trio/mastermind',
  workhorse: '/api/trio/workhorse',
  advocate: '/api/trio/advocate',
} as const;

/**
 * Asks the Mastermind to split the event into steps.
 * @example
 * const result = await askMastermind({ event }, controller.signal);
 */
export function askMastermind(
  request: MastermindRequest,
  signal?: AbortSignal,
): Promise<ApiResult<MastermindResponse>> {
  return postJson(TRIO_PATHS.mastermind, mastermindResponseSchema, request, signal);
}

/**
 * Asks the Workhorse for a plan, or for a fix of `previous` when `issues` are given.
 * @example
 * const result = await askWorkhorse({ event, steps, previous, issues }, controller.signal);
 */
export function askWorkhorse(
  request: WorkhorseRequest,
  signal?: AbortSignal,
): Promise<ApiResult<WorkhorseResponse>> {
  return postJson(TRIO_PATHS.workhorse, workhorseResponseSchema, request, signal);
}

/**
 * Asks the Devil's Advocate to review a plan.
 * @example
 * const result = await askAdvocate({ event, plan }, controller.signal);
 */
export function askAdvocate(
  request: AdvocateRequest,
  signal?: AbortSignal,
): Promise<ApiResult<AdvocateResponse>> {
  return postJson(TRIO_PATHS.advocate, advocateResponseSchema, request, signal);
}
