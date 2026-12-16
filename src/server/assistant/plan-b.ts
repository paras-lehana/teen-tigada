/**
 * A Plan B written for the words: one call to the assistant's fast model, checked by code.
 *
 * Responsibility: when the words fit a standard drill only partly, or fit none but name a
 * problem, ask the fast model once to write the words for exactly that situation from code's
 * facts and code's closest Plan B; keep them only when core's checks pass (every figure from the
 * facts, no personal details or links, the guests' message last, any one change applied by
 * code), else answer with the closest Plan B and why. The chat, the toolkit and the dashboard
 * share one cache key, so the same situation costs one call. Also the route's answer: the shield
 * first (a blocked message never reaches the model and is counted), then the same reading.
 * Boundary: no HTTP; logs carry the reason word only, never the message or the words.
 */
import type { OfflineReason, Provenance } from '../../core/schemas/api.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import {
  MAX_PLAN_B_MESSAGE_CHARS,
  type PlanBMade,
  type PlanBReply,
  type PlanBRequest,
  type PlanBWords,
  planBWordsSchema,
} from '../../core/schemas/plan-b.js';
import { redactPii } from '../../core/privacy/redact.js';
import { sanitizeUserText } from '../../core/text.js';
import {
  type DrillResult,
  needsWriting,
  readSituation,
  situationDrill,
} from '../../core/tools/drills/drills.js';
import { type PlanBAsk, acceptPlanB } from '../../core/tools/drills/plan-b-check.js';
import { codePlanLines, planBFacts } from '../../core/tools/drills/plan-b-facts.js';
import { planBPrompt } from '../../core/tools/drills/plan-b-prompt.js';
import { screenText } from '../../core/tools/shield.js';
import { OFFLINE_REASON_OF } from '../genai/job-runner.js';
import type { LlmClient } from '../genai/llm-client.js';
import type { Logger } from '../logger.js';
import type { ShieldLog } from './shield-log.js';

/** Three steps, up to four knock-on effects and three messages of JSON. */
const PLAN_B_MAX_OUTPUT_TOKENS = 900;

export interface PlanBDeps {
  /** The assistant's fast client. */
  readonly llm: LlmClient;
  readonly newNonce: () => string;
  /** Absent where the caller has no logger (a chat tool); the route always passes one. */
  readonly logger?: Logger;
}

/** One situation to write for: the plan before, code's closest Plan B on it, and the words. */
export interface PlanBWriteAsk extends PlanBAsk {
  readonly message: string;
  readonly signal?: AbortSignal;
}

/** The words (when they passed), who wrote them or why none came, and the Plan B to show. */
export interface PlanBWritten {
  readonly words?: PlanBWords;
  readonly provenance: Provenance;
  readonly drill: DrillResult;
}

function closest(ask: PlanBWriteAsk, reason: OfflineReason): PlanBWritten {
  return {
    provenance: { source: 'offline', reason },
    drill: { ...ask.base, made: { kind: 'closest', reason } },
  };
}

/**
 * Asks the fast model for words written for the situation, and keeps them only if code agrees.
 * @example
 * const { drill } = await writePlanB({ llm, newNonce }, { event, plan, today, locks, base, details, message });
 */
export async function writePlanB(deps: PlanBDeps, ask: PlanBWriteAsk): Promise<PlanBWritten> {
  // Personal details never reach the model, the cache key or the log.
  const message = redactPii(sanitizeUserText(ask.message, MAX_PLAN_B_MESSAGE_CHARS)).text;
  const facts = planBFacts({ event: ask.event, base: ask.base, details: ask.details });
  const prompt = planBPrompt(
    { facts, codePlan: codePlanLines(ask.base), message },
    deps.newNonce(),
  );
  const locks = [...ask.locks].sort();
  const answer = await deps.llm.generateJson({
    cacheKey: `plan-b\n${ask.today}\n${JSON.stringify([message, ask.event, ask.plan, locks])}`,
    system: prompt.system,
    user: prompt.user,
    schema: planBWordsSchema,
    maxOutputTokens: PLAN_B_MAX_OUTPUT_TOKENS,
    ...(ask.signal === undefined ? {} : { signal: ask.signal }),
  });
  if (!answer.ok) {
    deps.logger?.log('WARNING', 'plan b offline', {
      reason: answer.error.reason,
      hint: answer.error.hint,
    });
    return closest(ask, OFFLINE_REASON_OF[answer.error.reason]);
  }
  const { value, model, latencyMs } = answer.value;
  const latency = latencyMs === undefined ? {} : { latencyMs: Math.min(latencyMs, MAX_LATENCY_MS) };
  const made: PlanBMade = { kind: 'custom', model, ...latency };
  const accepted = acceptPlanB(ask, value, made);
  if (!accepted.ok) {
    deps.logger?.log('WARNING', 'plan b offline', {
      reason: 'guard_rejected',
      hint: accepted.error,
    });
    return closest(ask, 'rejected');
  }
  return {
    words: value,
    provenance: { source: 'gemini', model, ...latency },
    drill: accepted.value,
  };
}

export interface PlanBRouteDeps extends PlanBDeps {
  readonly shield: ShieldLog;
}

/**
 * The route's answer: words for the situation, or none (with why) when code's own Plan B covers
 * it, nothing went wrong, the shield stopped the message or the words failed the checks.
 * @example
 * await answerPlanB(deps, { message: 'the cake fell', event, plan }, today); // { words, provenance }
 */
export async function answerPlanB(
  deps: PlanBRouteDeps,
  input: PlanBRequest,
  today: string,
  signal?: AbortSignal,
): Promise<PlanBReply> {
  const verdict = screenText(input.message);
  deps.shield.record(verdict);
  if (!verdict.allowed) return { provenance: { source: 'offline', reason: 'rejected' } };
  const read = readSituation(input.message);
  const locks = new Set(input.locks ?? []);
  const base = situationDrill(input.event, input.plan, read, today, locks);
  if (base === undefined || !needsWriting(read)) {
    return { provenance: { source: 'offline', reason: 'not_needed' } };
  }
  const details = read.input ?? read.details;
  const written = await writePlanB(deps, {
    event: input.event,
    plan: input.plan,
    today,
    locks,
    base,
    details,
    message: input.message,
    ...(signal === undefined ? {} : { signal }),
  });
  return {
    ...(written.words === undefined ? {} : { words: written.words }),
    provenance: written.provenance,
  };
}
