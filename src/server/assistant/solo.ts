/**
 * The Solo baseline of "Solo vs Trio": one plain model call, no agents, no rules, no repair.
 *
 * Responsibility: ask the planner's model once for a plan in the trio's JSON shape and return it
 * as it came, or why there is none, with the provenance. The arena route and the assistant's arena
 * tool both call this, so the baseline is the same on every door. Boundary: the prompt is core's
 * `soloPrompt`; scoring is core's `scorePlan`.
 */
import type { ArenaReply } from '../../core/schemas/assistant.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import { type EventDetails, eventPlanSchema } from '../../core/schemas/planner.js';
import { soloPrompt } from '../../core/tools/arena.js';
import type { LlmClient } from '../genai/llm-client.js';

/** A full plan in JSON: schedule, budget lines and checklist. */
const SOLO_MAX_OUTPUT_TOKENS = 2_400;
const SOLO_UNAVAILABLE = 'The single AI call did not return a usable plan this time.';

/**
 * One plain call for a plan; the reply the arena route sends as it is.
 * @example
 * const { plan } = await askSolo(llm, event, newNonce(), signal);
 */
export async function askSolo(
  llm: LlmClient,
  event: EventDetails,
  nonce: string,
  signal?: AbortSignal,
): Promise<ArenaReply> {
  const prompt = soloPrompt(event, nonce);
  const answer = await llm.generateJson({
    cacheKey: `arena-solo\n${JSON.stringify(event)}`,
    system: prompt.system,
    user: prompt.user,
    schema: eventPlanSchema,
    maxOutputTokens: SOLO_MAX_OUTPUT_TOKENS,
    ...(signal === undefined ? {} : { signal }),
  });
  if (!answer.ok) {
    return {
      unavailable: SOLO_UNAVAILABLE,
      provenance: { source: 'offline', reason: 'unavailable' },
    };
  }
  const { value, model, latencyMs } = answer.value;
  return {
    plan: value,
    provenance: {
      source: 'gemini',
      model,
      ...(latencyMs === undefined ? {} : { latencyMs: Math.min(latencyMs, MAX_LATENCY_MS) }),
    },
  };
}
