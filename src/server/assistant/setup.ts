/**
 * The assistant's parts, built once per app: its fast model client, the brain (with the weather
 * client), the voice and the WhatsApp door.
 *
 * Responsibility: order the assistant's models fastest first (the planner keeps the strongest
 * first), share the planner's daily budget so the free allowance is counted once, and switch the
 * voice and the WhatsApp door on only when their settings are complete. Boundary: construction
 * only; no routes and no network calls here.
 */
import { SITE_URL } from '../../core/product.js';
import type { ServerConfig } from '../config.js';
import type { DailyBudget } from '../genai/daily-budget.js';
import { createGatewayTransport } from '../genai/gateway.js';
import type { JobRunner } from '../genai/job-runner.js';
import { type LlmClient, createLlmClient, createOfflineLlmClient } from '../genai/llm-client.js';
import type { Logger } from '../logger.js';
import type { PlanStore } from '../plans/plan-store.js';
import { type SarvamClient, createSarvamClient } from '../voice/sarvam.js';
import { createWeatherClient } from '../weather/open-meteo.js';
import { type WhatsAppDoor, createWhatsAppDoor } from '../whatsapp/door.js';
import { createNotifySender } from '../whatsapp/notify.js';
import type { BrainDeps } from './brain.js';
import { createShieldLog } from './shield-log.js';

export interface AssistantParts {
  readonly brain: BrainDeps;
  readonly voice: SarvamClient;
  readonly door: WhatsAppDoor | undefined;
}

export interface AssistantSetupDeps {
  readonly fetch: typeof fetch;
  readonly now: () => number;
  readonly logger: Logger;
  readonly newNonce: () => string;
  readonly budget: DailyBudget;
  readonly plannerLlm: LlmClient;
  readonly runner: JobRunner;
  readonly plans: PlanStore;
}

/**
 * The assistant's model order: Vertex models are listed strongest first, so the assistant takes
 * them in reverse (the lightest answers a routing question fastest), then the free-tier models.
 * @example
 * assistantModels(['a', 'b', 'c'], ['a', 'b']); // ['b', 'a', 'c']
 */
export function assistantModels(all: readonly string[], vertex: readonly string[]): string[] {
  const fast = [...vertex].reverse();
  return [...fast, ...all.filter((model) => !fast.includes(model))];
}

function assistantLlm(config: ServerConfig, deps: AssistantSetupDeps): LlmClient {
  const { llm } = config;
  if (llm === undefined) return createOfflineLlmClient();
  return createLlmClient({
    transport: createGatewayTransport(llm, deps.fetch),
    models: assistantModels(llm.models, llm.vertex?.models ?? []),
    timeoutMs: config.llmTimeoutMs,
    now: deps.now,
    budget: deps.budget,
  });
}

/**
 * Builds the assistant's parts from the config.
 * @example
 * const { brain, voice, door } = createAssistantParts(config, { fetch, now, logger, newNonce, budget, plannerLlm, runner });
 */
export function createAssistantParts(
  config: ServerConfig,
  deps: AssistantSetupDeps,
): AssistantParts {
  const brain: BrainDeps = {
    llm: assistantLlm(config, deps),
    plannerLlm: deps.plannerLlm,
    runner: deps.runner,
    newNonce: deps.newNonce,
    logger: deps.logger,
    shield: createShieldLog(deps.now),
    plans: deps.plans,
    weather: createWeatherClient(config.services.weather, deps.fetch, deps.now),
  };
  const voice = createSarvamClient(config.services.voice, deps.fetch);
  const { whatsapp } = config.services;
  const door =
    whatsapp === undefined
      ? undefined
      : createWhatsAppDoor({
          whatsapp,
          brain,
          voice,
          notify: createNotifySender(whatsapp, deps.fetch),
          now: deps.now,
          siteUrl: SITE_URL,
        });
  return { brain, voice, door };
}
