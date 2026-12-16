/**
 * POST /api/assistant/chat, /api/assistant/speak and /api/assistant/plan-b, GET /api/shield and
 * POST /api/shield/try: the website's assistant, its read-aloud, a Plan B written for the words
 * typed, and the injection shield's public counter.
 *
 * Responsibility: chat takes the AI guards, validates the body, rebuilds the chat's memory from
 * the page's own event and plan (the browser holds the thread; the server keeps nothing), and
 * answers through the shared brain. Speak reads a reply aloud with Sarvam. Plan B takes the AI
 * guards and asks the fast model only when code's own Plan B does not cover the words. The shield
 * routes show how many attempts were stopped (without their text) and let anyone test a sentence
 * against it; a blocked test counts too. Boundary: wiring only; the brain decides, core computes.
 */
import type { RequestHandler, Router } from 'express';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import { appError } from '../../core/errors.js';
import {
  ASSISTANT_ROUTES,
  type AssistantContext,
  type AssistantReply,
  type VoiceLanguage,
  assistantRequestSchema,
  speakRequestSchema,
  shieldTryRequestSchema,
} from '../../core/schemas/assistant.js';
import { PLAN_B_ROUTE, planBRequestSchema } from '../../core/schemas/plan-b.js';
import { screenMessage } from '../../core/assistant/intent.js';
import { type BrainDeps, converse } from '../assistant/brain.js';
import { answerPlanB } from '../assistant/plan-b.js';
import type { ChatMemory } from '../assistant/types.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { validate } from '../middleware/validate.js';
import { type SarvamClient, speakableText } from '../voice/sarvam.js';

const DEVANAGARI = /[ऀ-ॿ]/;

export interface AssistantRouteDeps {
  readonly brain: BrainDeps;
  readonly voice: SarvamClient;
  readonly aiGuards: readonly RequestHandler[];
  readonly now: () => number;
}

/**
 * The memory of a website chat: the event and plan on the page, nothing collected yet.
 * @example
 * memoryFrom(undefined); // { fill: {} }
 */
export function memoryFrom(context: AssistantContext | undefined): ChatMemory {
  return {
    ...(context?.event === undefined ? {} : { event: context.event }),
    ...(context?.plan === undefined ? {} : { plan: context.plan }),
    ...(context?.locks === undefined ? {} : { locks: context.locks }),
    ...(context?.planId === undefined ? {} : { planId: context.planId }),
    fill: {},
  };
}

/** Hindi voice for a reply written in Devanagari, the Indian-English voice otherwise. */
export function voiceLanguageFor(text: string, asked: VoiceLanguage | undefined): VoiceLanguage {
  return asked ?? (DEVANAGARI.test(text) ? 'hi-IN' : 'en-IN');
}

/** India's date on the server clock. */
export function serverToday(now: () => number): string {
  return localDate(now(), INDIA_TIME_ZONE);
}

/**
 * Mounts the chat, speak and shield routes.
 * @example
 * registerAssistantRoutes(api, { brain, voice, aiGuards, now: Date.now });
 */
export function registerAssistantRoutes(router: Router, deps: AssistantRouteDeps): void {
  const { brain, voice } = deps;

  router.post(
    ASSISTANT_ROUTES.chat,
    ...deps.aiGuards,
    validate(assistantRequestSchema, async (input, res) => {
      const { reply } = await converse(brain, {
        message: input.message,
        history: input.history,
        memory: memoryFrom(input.context),
        source: 'web',
        today: serverToday(deps.now),
        signal: abortOnClose(res),
      });
      res.json(reply satisfies AssistantReply);
    }),
  );

  router.post(
    ASSISTANT_ROUTES.speak,
    ...deps.aiGuards,
    validate(speakRequestSchema, async (input, res) => {
      if (!voice.configured) {
        sendError(res, appError('UNAVAILABLE'));
        return;
      }
      const language = voiceLanguageFor(input.text, input.language);
      const spoken = await voice.speak(speakableText(input.text), language, abortOnClose(res));
      if (spoken.ok) res.json({ audio: spoken.value });
      else sendError(res, appError('UPSTREAM_FAILURE', undefined, spoken.error.hint));
    }),
  );

  router.post(
    PLAN_B_ROUTE,
    ...deps.aiGuards,
    validate(planBRequestSchema, async (input, res) => {
      res.json(await answerPlanB(brain, input, serverToday(deps.now), abortOnClose(res)));
    }),
  );

  router.get(ASSISTANT_ROUTES.shield, (_req, res) => {
    res.json(brain.shield.stats());
  });

  router.post(
    ASSISTANT_ROUTES.shieldTry,
    validate(shieldTryRequestSchema, (input, res) => {
      const verdict = screenMessage(input.text, serverToday(deps.now));
      brain.shield.record(verdict);
      res.json({ verdict, stats: brain.shield.stats() });
    }),
  );
}
