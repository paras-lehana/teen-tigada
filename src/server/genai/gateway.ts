/**
 * Gateway transport: one model call as a JSON-mode chat request to the AI gateway's `/byok` route.
 *
 * Responsibility: POST the system and user text, plus any photo or PDF attachments as
 * `image_url` data-URL parts, to `{LLM_SERVICE_URL}/byok` with `provider: "custom"` and the
 * Gemini API base URL (the gateway relays it to the free tier and never falls back to a paid
 * model), and return the reply text, or the HTTP status plus, for a 429, whether the per-day or
 * the per-minute quota ran out.
 * Boundary: no retries, timeouts or parsing (llm-client.ts owns those). A failure carries only
 * the status and the quota window, never a key, a prompt or upstream text.
 */
import { z } from 'zod';
import { type Result, err, ok } from '../../core/result.js';
import type { LlmConfig } from '../config.js';

/** Low temperature: summaries and extractions should be faithful, not creative. */
const TEMPERATURE = 0.2;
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
  /** Photos or PDFs as base64 data URLs (core's `attachmentsSchema`); sent before the text. */
  readonly attachments?: readonly string[];
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

/** One part of a multi-part user message (OpenAI chat format). */
type ContentPart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image_url'; readonly image_url: { readonly url: string } };

/**
 * The user message content: plain text, or the attachments first and then the text. The gateway
 * passes photos and PDFs to Gemini as `image_url` data URLs (the OpenAI `file` block does not).
 * @example
 * userContent('Read this receipt', ['data:image/jpeg;base64,AAAA']);
 * // [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }, { type: 'text', text: 'Read this receipt' }]
 */
export function userContent(
  text: string,
  attachments: readonly string[] = [],
): string | ContentPart[] {
  if (attachments.length === 0) return text;
  return [
    ...attachments.map((url): ContentPart => ({ type: 'image_url', image_url: { url } })),
    { type: 'text', text },
  ];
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
  return async (call) => {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': llm.serviceKey },
      body: JSON.stringify({
        provider: 'custom',
        base_url: llm.upstreamUrl,
        api_key: llm.upstreamKey,
        model: call.model,
        ref: llm.ref,
        messages: [
          { role: 'system', content: call.system },
          { role: 'user', content: userContent(call.user, call.attachments) },
        ],
        temperature: TEMPERATURE,
        max_tokens: call.maxOutputTokens,
        json_mode: true,
        ...(llm.reasoningEffort === undefined ? {} : { reasoning_effort: llm.reasoningEffort }),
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
