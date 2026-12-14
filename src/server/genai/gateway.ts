/**
 * Gateway transport: one model call as a text-only JSON-mode chat request to the AI gateway.
 *
 * Responsibility: POST an agent's system and user text to `{LLM_SERVICE_URL}/byok` on the
 * model's route: a Vertex model goes as `provider: "gemini"` with the Vertex publisher URL and
 * key (Gemini on the Google Cloud trial credit, with room for its thinking tokens); any other
 * model as `provider: "custom"` with the Gemini API free tier's URL and key (the gateway never
 * falls back to a paid model). It returns the reply text, or the HTTP status plus, for a 429,
 * whether the per-day or the per-minute quota ran out.
 * Boundary: no retries, timeouts or parsing (llm-client.ts owns those). A failure carries only
 * the status and the quota window, never a key, a prompt or upstream text.
 */
import { z } from 'zod';
import { type Result, err, ok } from '../../core/result.js';
import type { LlmConfig } from '../config.js';

/** Low temperature: plans and reviews should follow the brief and the rules, not improvise. */
const TEMPERATURE = 0.2;
/**
 * Gemini 3 on Vertex counts its thinking tokens against the output cap (about 250-350 for an
 * agent's answer), so a Vertex call gets this much extra room or a long plan is cut short.
 */
export const VERTEX_THINKING_ROOM = 2_048;
/** The status a spent quota answers with. */
export const TOO_MANY_REQUESTS = 429;
/** Quota errors name their window early in the body; more than this is never needed. */
const MAX_QUOTA_BODY_CHARS = 4_096;
/**
 * Gemini names a spent daily quota "GenerateRequestsPerDayPerProjectPerModel" and the gateway
 * may rephrase it as "per day" or "daily"; anything else is the per-minute window.
 */
const PER_DAY = /per[\s_-]?day|daily/i;

/** One call to one model: what the transport receives. */
export interface ModelCall {
  readonly model: string;
  readonly system: string;
  readonly user: string;
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

/** Which free-tier quota a 429 reports. */
export type QuotaWindow = 'day' | 'minute';

/** The gateway answered with an HTTP error: its status, and the quota window for a 429. */
export interface TransportFailure {
  readonly status: number;
  readonly quota?: QuotaWindow;
}

/** The reply text (undefined when the completion holds none) or the HTTP failure. */
export type TransportReply = Result<string | undefined, TransportFailure>;

/** Performs one model call; a network failure or an abort rejects instead of returning. */
export type ModelTransport = (call: ModelCall) => Promise<TransportReply>;

/** The part of an OpenAI-style completion this app reads: the first choice's text. */
const completionSchema = z.object({
  choices: z.tuple([z.object({ message: z.object({ content: z.string() }) })]).rest(z.unknown()),
});

/**
 * The quota window a 429 body names.
 * @example
 * quotaWindowOf('quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier'); // 'day'
 * quotaWindowOf('Resource has been exhausted'); // 'minute'
 */
export function quotaWindowOf(body: string): QuotaWindow {
  return PER_DAY.test(body.slice(0, MAX_QUOTA_BODY_CHARS)) ? 'day' : 'minute';
}

/** The failure for a non-2xx response; only a 429 body is read, and only for its window. */
async function failureOf(response: Response): Promise<TransportFailure> {
  if (response.status !== TOO_MANY_REQUESTS) {
    // Release the socket without reading a body nobody will look at.
    await response.body?.cancel();
    return { status: response.status };
  }
  return { status: response.status, quota: quotaWindowOf(await response.text()) };
}

/**
 * A {@link ModelTransport} backed by the gateway. `json_mode` asks for JSON; the JSON Schema
 * itself travels in the system text core's `buildPrompt` writes.
 * @example
 * const transport = createGatewayTransport(config.llm, fetch);
 */
export function createGatewayTransport(llm: LlmConfig, fetchFn: typeof fetch): ModelTransport {
  const endpoint = `${llm.serviceUrl.replace(/\/+$/, '')}/byok`;
  const vertexModels = new Set(llm.vertex?.models ?? []);
  return async (call) => {
    const route = routeFor(llm, vertexModels.has(call.model), call.maxOutputTokens);
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': llm.serviceKey },
      body: JSON.stringify({
        ...route,
        model: call.model,
        ref: llm.ref,
        messages: [
          { role: 'system', content: call.system },
          { role: 'user', content: call.user },
        ],
        temperature: TEMPERATURE,
        json_mode: true,
      }),
      signal: call.signal,
      // The request carries both keys: a redirect must never take them to another host.
      redirect: 'error',
    });
    if (!response.ok) return err(await failureOf(response));
    const parsed = completionSchema.safeParse(await response.json());
    return ok(parsed.success ? parsed.data.choices[0].message.content : undefined);
  };
}

/** The provider fields of one call: Vertex for its own models, else the free tier. */
function routeFor(
  llm: LlmConfig,
  onVertex: boolean,
  maxOutputTokens: number,
): Readonly<Record<string, string | number>> {
  if (onVertex && llm.vertex !== undefined) {
    return {
      provider: 'gemini',
      base_url: llm.vertex.url,
      api_key: llm.vertex.key,
      max_tokens: maxOutputTokens + VERTEX_THINKING_ROOM,
    };
  }
  return {
    provider: 'custom',
    base_url: llm.upstreamUrl,
    api_key: llm.upstreamKey ?? '',
    max_tokens: maxOutputTokens,
    ...(llm.reasoningEffort === undefined ? {} : { reasoning_effort: llm.reasoningEffort }),
  };
}
