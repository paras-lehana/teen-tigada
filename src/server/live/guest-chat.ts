/**
 * The guest chat: a guest's question answered from the event's facts, or their problem filed.
 *
 * Responsibility: screen the message with the shield (a blocked one is counted and never reaches
 * the model), redact personal details, ask the assistant's fast model once with the guest prompt,
 * keep its reply only if every figure in it is in the facts, else answer with the offline helper
 * (labelled, with the reason); then, when the guest described a problem (the model's kind, or
 * the helper's reading of the words), file it for that guest id and say honestly whether the
 * organisers were told. Boundary: no HTTP; the route validates and calls `answerGuest`. Logs
 * carry the failure reason only, never the message.
 */
import { INDIA_TIME_ZONE, zonedParts } from '../../core/dates.js';
import { figuresGrounded } from '../../core/genai/faithfulness.js';
import { offlineGuestAnswer } from '../../core/live/guest-answer.js';
import {
  type GuestClock,
  guestFactLines,
  guestModelReplySchema,
  guestPrompt,
  hourFigures,
} from '../../core/live/guest-prompt.js';
import {
  type GuestChatReply,
  type GuestChatRequest,
  MAX_GUEST_MESSAGE_CHARS,
  MAX_REPORT_CHARS,
} from '../../core/live/live-contracts.js';
import { liveMoment } from '../../core/live/live-clock.js';
import { type ReportKind, reportKindIn } from '../../core/live/report-words.js';
import { redactPii } from '../../core/privacy/redact.js';
import type { OfflineReason, Provenance } from '../../core/schemas/api.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import { screenText } from '../../core/tools/shield.js';
import { clipText, sanitizeUserText } from '../../core/text.js';
import type { ShieldLog } from '../assistant/shield-log.js';
import { OFFLINE_REASON_OF } from '../genai/job-runner.js';
import type { LlmClient } from '../genai/llm-client.js';
import type { Logger } from '../logger.js';
import type { LiveStore } from './live-store.js';

/** One to three sentences of JSON. */
const GUEST_MAX_OUTPUT_TOKENS = 400;
const NOT_FILED =
  'Thank you for telling us. I could not pass this to the organisers from here, so please tell a volunteer at the venue.';
const BLOCKED_TAIL = 'I can tell you about the day’s timings, or pass a problem to the organisers.';

export interface GuestChatDeps {
  readonly llm: LlmClient;
  readonly store: LiveStore;
  readonly shield: ShieldLog;
  readonly logger: Logger;
  readonly newNonce: () => string;
  readonly now: () => number;
}

interface Drafted {
  readonly reply: string;
  readonly report: ReportKind | undefined;
  readonly provenance: Provenance;
}

function clockFor(input: GuestChatRequest, epochMs: number): GuestClock {
  const { date: today, clock } = zonedParts(epochMs, INDIA_TIME_ZONE);
  return { today, clock, moment: liveMoment(input.facts.schedule, input.facts.date, today, clock) };
}

/** The model's reply when it is grounded in the facts; the offline helper's otherwise. */
async function draft(
  deps: GuestChatDeps,
  input: GuestChatRequest,
  message: string,
  signal: AbortSignal | undefined,
): Promise<Drafted> {
  const now = clockFor(input, deps.now());
  const prompt = guestPrompt(
    { ...now, facts: input.facts, message, history: input.history },
    deps.newNonce(),
  );
  const answer = await deps.llm.generateJson({
    cacheKey: `guest-chat\n${now.today}\n${now.clock}\n${JSON.stringify([input.facts, message, input.history])}`,
    system: prompt.system,
    user: prompt.user,
    schema: guestModelReplySchema,
    maxOutputTokens: GUEST_MAX_OUTPUT_TOKENS,
    ...(signal === undefined ? {} : { signal }),
  });
  const offline = (reason: OfflineReason): Drafted => {
    const helper = offlineGuestAnswer(input.facts, now, message);
    return {
      reply: helper.reply,
      report: helper.report,
      provenance: { source: 'offline', reason },
    };
  };
  if (!answer.ok) {
    deps.logger.log('WARNING', 'guest chat offline', {
      reason: answer.error.reason,
      hint: answer.error.hint,
    });
    return offline(OFFLINE_REASON_OF[answer.error.reason]);
  }
  const { value, model, latencyMs } = answer.value;
  const grounded = figuresGrounded([value.reply], guestFactLines(input.facts, now), {
    allowed: hourFigures(input.facts, now.clock),
  });
  if (!grounded) {
    deps.logger.log('WARNING', 'guest chat offline', {
      reason: 'guard_rejected',
      hint: 'ungrounded figure',
    });
    return offline('rejected');
  }
  return {
    reply: value.reply,
    report: value.report ?? reportKindIn(message),
    provenance:
      latencyMs === undefined
        ? { source: 'gemini', model }
        : { source: 'gemini', model, latencyMs: Math.min(latencyMs, MAX_LATENCY_MS) },
  };
}

/**
 * Answers one guest message, filing a reported problem for `input.guestId`.
 * @example
 * const reply = await answerGuest(deps, { facts, message: 'When is lunch?', history: [] });
 */
export async function answerGuest(
  deps: GuestChatDeps,
  input: GuestChatRequest,
  signal?: AbortSignal,
): Promise<GuestChatReply> {
  const verdict = screenText(input.message);
  deps.shield.record(verdict);
  const reason = verdict.reasons[0];
  if (!verdict.allowed && reason !== undefined) {
    return {
      reply: `${reason.explanation} ${BLOCKED_TAIL}`,
      blocked: true,
      provenance: { source: 'offline', reason: 'rejected' },
    };
  }
  // Personal details never reach the model, the cache key or a report.
  const message = redactPii(sanitizeUserText(input.message, MAX_GUEST_MESSAGE_CHARS)).text;
  const drafted = await draft(deps, input, message, signal);
  if (drafted.report === undefined) return { reply: drafted.reply, provenance: drafted.provenance };
  const filed =
    input.guestId !== undefined &&
    deps.store.file(input.guestId, {
      kind: drafted.report,
      text: clipText(message, MAX_REPORT_CHARS),
    }).ok;
  return filed
    ? { reply: drafted.reply, reported: drafted.report, provenance: drafted.provenance }
    : { reply: NOT_FILED, provenance: drafted.provenance };
}
