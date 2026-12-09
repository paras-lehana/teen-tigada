/**
 * The web client for the example job "summarise" (delete or adapt at 09:45).
 *
 * Responsibility: POST the text to the example route and return the reply checked against core's
 * `summariseResponseSchema`. Boundary: transport and parsing are lib/api.ts's; this file only
 * names the route and the contract, which is the whole pattern for a new AI feature.
 */
import {
  type SummariseRequestInput,
  type SummariseResponse,
  summariseResponseSchema,
} from '../../core/schemas/index.js';
import { type ApiResult, postJson } from '../lib/api.js';

/** Relative, so the same build works on every host (same origin, no CORS). */
export const SUMMARISE_PATH = '/api/example/summarise';

/**
 * POST /api/example/summarise.
 * @example
 * const result = await summarise({ text: 'Rent is due on the 5th.' }, controller.signal);
 */
export function summarise(
  request: SummariseRequestInput,
  signal?: AbortSignal,
): Promise<ApiResult<SummariseResponse>> {
  return postJson(SUMMARISE_PATH, summariseResponseSchema, request, signal);
}
