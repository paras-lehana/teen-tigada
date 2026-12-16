/**
 * The assistant's brain: one pipeline for every door (website chat, voice, WhatsApp, tool API).
 *
 * Responsibility: screen the message with the shield (a blocked message never reaches the model
 * and is counted), open the plan a message names by its ID, ask the model once which tool fits and with what arguments, run that tool in
 * code (it computes every number), and join the model's opening line with the tool's card,
 * action and follow-ups. When the model is unreachable, the offline router picks the tool from
 * the words and the reply says so. Each door only adds what its channel lacks.
 * Boundary: no HTTP or channel formatting; the routes and the WhatsApp door call `converse`.
 */
import { contextLines } from '../../core/assistant/context.js';
import { NEEDS_PLAN } from '../../core/assistant/knowledge.js';
import {
  type AssistantSource,
  assistantPrompt,
  routerOutputSchema,
} from '../../core/assistant/router.js';
import type { AssistantReply, AssistantTurn } from '../../core/schemas/assistant.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import { screenText } from '../../core/tools/shield.js';
import type { LlmClient } from '../genai/llm-client.js';
import { type JobRunner, OFFLINE_REASON_OF } from '../genai/job-runner.js';
import type { Logger } from '../logger.js';
import type { PlanStore } from '../plans/plan-store.js';
import { offlineRoute } from './offline-route.js';
import { CHANGED_MEANWHILE, keepPlan, openSaved } from './saved-plans.js';
import type { ShieldLog } from './shield-log.js';
import { planFirst } from './tool-checks.js';
import { reroute } from './reroute.js';
import { TOOL_RUNNERS } from './tools.js';
import {
  type ChatMemory,
  PAGE_SOURCES,
  type RoutedMessage,
  type ToolOutcome,
  type WeatherLookup,
} from './types.js';

/** The router's reply is short; 900 characters of JSON plus arguments fit well inside this. */
const ROUTER_MAX_OUTPUT_TOKENS = 700;
const BLOCKED_SUGGESTIONS = ['What can you do?', 'Plan a birthday party for 40'];

export interface BrainDeps {
  /** The assistant's own client: the fast model first. */
  readonly llm: LlmClient;
  /** The planner's client (the trio's models), for the arena's Solo call. */
  readonly plannerLlm: LlmClient;
  readonly runner: JobRunner;
  readonly newNonce: () => string;
  readonly logger: Logger;
  readonly shield: ShieldLog;
  /** The plans every door opens and saves by ID. */
  readonly plans: PlanStore;
  /** The weather client; absent → the offline averages. */
  readonly weather?: WeatherLookup;
}

export interface ConverseInput {
  readonly message: string;
  readonly history: readonly AssistantTurn[];
  readonly memory: ChatMemory;
  readonly source: AssistantSource;
  readonly today: string;
  readonly signal?: AbortSignal;
}

export interface ConverseResult {
  readonly reply: AssistantReply;
  readonly memory: ChatMemory;
}

/** Asks the model which tool fits; the offline router answers when the model cannot. */
async function route(deps: BrainDeps, input: ConverseInput): Promise<RoutedMessage> {
  const { memory } = input;
  const prompt = assistantPrompt(
    {
      message: input.message,
      history: input.history,
      pageFacts: contextLines(memory.event, memory.plan),
      today: input.today,
      source: input.source,
    },
    deps.newNonce(),
  );
  const answer = await deps.llm.generateJson({
    cacheKey: `assistant\n${input.source}\n${input.today}\n${JSON.stringify([input.message, input.history, memory])}`,
    system: prompt.system,
    user: prompt.user,
    schema: routerOutputSchema,
    maxOutputTokens: ROUTER_MAX_OUTPUT_TOKENS,
    ...(input.signal === undefined ? {} : { signal: input.signal }),
  });
  if (!answer.ok) {
    deps.logger.log('WARNING', 'assistant offline', {
      reason: answer.error.reason,
      hint: answer.error.hint,
    });
    return offlineRoute(input.message, memory, input.today, OFFLINE_REASON_OF[answer.error.reason]);
  }
  const { value, model, latencyMs } = answer.value;
  return {
    reply: value.reply,
    tool: value.tool ?? 'faq',
    args: value.args ?? {},
    suggestions: value.suggestions ?? [],
    provenance:
      latencyMs === undefined
        ? { source: 'gemini', model }
        : { source: 'gemini', model, latencyMs: Math.min(latencyMs, MAX_LATENCY_MS) },
  };
}

function blockedReply(explanation: string): AssistantReply {
  return {
    reply: `${explanation} I can help you plan an event, change a plan or check it.`,
    suggestions: BLOCKED_SUGGESTIONS,
    blocked: true,
    provenance: { source: 'offline', reason: 'rejected' },
  };
}

/** The tool's outcome, or a request for a plan first when the tool needs one. */
async function runTool(
  deps: BrainDeps,
  input: ConverseInput,
  routed: RoutedMessage,
): Promise<ToolOutcome> {
  if (NEEDS_PLAN.has(routed.tool) && input.memory.plan === undefined) {
    return { reply: planFirst(input.memory) };
  }
  return TOOL_RUNNERS[routed.tool]({
    args: routed.args,
    message: input.message,
    today: input.today,
    source: input.source,
    memory: input.memory,
    runner: deps.runner,
    llm: deps.plannerLlm,
    fastLlm: deps.llm,
    logger: deps.logger,
    ...(deps.weather === undefined ? {} : { weather: deps.weather }),
    newNonce: deps.newNonce,
    ...(input.signal === undefined ? {} : { signal: input.signal }),
  });
}

/** The saved plan an answer is about, for the doors without a page (a page shows it itself). */
function planIdOf(input: ConverseInput, memory: ChatMemory): Pick<AssistantReply, 'planId'> {
  return PAGE_SOURCES.has(input.source) || memory.planId === undefined
    ? {}
    : { planId: memory.planId };
}

/** An answer code gives by itself: opening a saved plan, undoing, or asking again after a clash. */
function withoutModel(
  input: ConverseInput,
  memory: ChatMemory,
  answer: ToolOutcome,
): ConverseResult {
  return {
    reply: {
      reply: answer.reply ?? '',
      tool: 'saved_plan',
      ...(answer.card === undefined ? {} : { card: answer.card }),
      ...(answer.action === undefined ? {} : { action: answer.action }),
      ...planIdOf(input, memory),
      suggestions: [...(answer.suggestions ?? [])],
      provenance: { source: 'offline', reason: 'not_needed' },
    },
    memory,
  };
}

/**
 * Answers one message on any door.
 * @example
 * const { reply, memory } = await converse(deps, { message: 'What can you do?', history: [], memory: EMPTY_MEMORY, source: 'web', today });
 */
export async function converse(deps: BrainDeps, input: ConverseInput): Promise<ConverseResult> {
  const verdict = screenText(input.message);
  deps.shield.record(verdict);
  const reason = verdict.reasons[0];
  if (!verdict.allowed && reason !== undefined) {
    return { reply: blockedReply(reason.explanation), memory: input.memory };
  }
  const opened = openSaved(deps.plans, input);
  if (opened.answer !== undefined) return withoutModel(input, opened.memory, opened.answer);
  const asked = { ...input, message: opened.message, memory: opened.memory };
  const routed = reroute(await route(deps, asked), asked.message, asked.memory, input.today);
  const outcome = await runTool(deps, asked, routed);
  const kept = PAGE_SOURCES.has(input.source)
    ? { memory: opened.memory }
    : keepPlan(deps.plans, {
        before: opened.memory,
        after: outcome.memory ?? opened.memory,
        made: routed.tool === 'plan_event',
        source: input.source === 'whatsapp' ? 'whatsapp' : 'api',
        today: input.today,
      });
  if ('clash' in kept) {
    return withoutModel(input, kept.memory, { reply: CHANGED_MEANWHILE });
  }
  const suggestions = (outcome.suggestions ?? routed.suggestions).slice(0, 4);
  // A different plan (a new one made where an older one was open) counts as moved even when both
  // sit at the same revision number.
  const moved =
    kept.memory.planId !== opened.memory.planId ||
    kept.memory.rev !== opened.memory.rev ||
    routed.tool === 'saved_plan';
  return {
    reply: {
      reply: outcome.reply ?? routed.reply,
      tool: routed.tool,
      ...(outcome.card === undefined ? {} : { card: outcome.card }),
      ...(outcome.action === undefined ? {} : { action: outcome.action }),
      ...(moved ? planIdOf(input, kept.memory) : {}),
      suggestions: [...suggestions],
      provenance: routed.provenance,
    },
    memory: kept.memory,
  };
}
