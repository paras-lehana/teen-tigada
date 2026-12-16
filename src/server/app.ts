/**
 * Express application factory: the API and the static web on one origin, fully injected.
 *
 * Responsibility: assemble the middleware in a fixed, reviewed order: request id → request log →
 * security headers → Permissions-Policy → compression → /api (rate limit, no-store, JSON guard
 * with a size cap, routes, JSON 404) → static web with the SPA fallback → 404 → error handler.
 * Every model-backed route receives `aiGuards` (AI rate limit + same-origin guard) to spread
 * before its handler, so a new AI route cannot forget either; app.test.ts checks each AI path.
 * Boundary: no listening, env reads, real clock, network or random values (index.ts passes those
 * in), so tests build the exact production app with a fake gateway fetch and a fake clock.
 */
import compression from 'compression';
import express, { type Express, type RequestHandler } from 'express';
import { appError } from '../core/errors.js';
import type { ServerConfig } from './config.js';
import { createAssistantParts } from './assistant/setup.js';
import { type DailyBudget, createDailyBudget } from './genai/daily-budget.js';
import { createGatewayTransport } from './genai/gateway.js';
import { createJobRunner } from './genai/job-runner.js';
import { type LlmClient, createLlmClient, createOfflineLlmClient } from './genai/llm-client.js';
import { clientKeyOf } from './http/client-ip.js';
import { createLiveStore } from './live/live-store.js';
import { sendError } from './http/respond.js';
import type { Logger } from './logger.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { createRequestId } from './middleware/request-id.js';
import { createRequestLog } from './middleware/request-log.js';
import { requireJson } from './middleware/require-json.js';
import { requireSameOrigin } from './middleware/same-origin.js';
import { permissionsPolicy, securityHeaders } from './middleware/security-headers.js';
import { registerArenaRoute } from './routes/arena.js';
import { registerAssistantRoutes } from './routes/assistant.js';
import { healthReport, registerHealthRoute } from './routes/health.js';
import { registerLiveRoutes } from './routes/live.js';
import { registerToolApi } from './routes/tool-api.js';
import { createPlanStore } from './plans/plan-store.js';
import { registerPlanRoutes } from './routes/plans.js';
import { registerTrioRoutes } from './routes/trio.js';
import { registerVoiceRoute } from './routes/voice.js';
import { registerWeatherRoute } from './routes/weather.js';
import { registerWhatsAppRoute } from './routes/whatsapp.js';
import { registerStaticWeb } from './static-web.js';

/**
 * Model-backed routes spend free-tier quota. One plan takes up to six agent calls (Mastermind,
 * Workhorse, Devil's Advocate, then up to two fix-and-review rounds), so one person gets 30 a
 * minute: room for a plan and a couple of edits, while the cache absorbs repeats.
 */
export const AI_REQUESTS_PER_MINUTE = 30;
/** Everything else under /api: a page load makes a handful of calls. */
const API_REQUESTS_PER_MINUTE = 120;
/** Saved plans: a save per edit and a look every few seconds, far too few to guess an ID. */
const PLAN_REQUESTS_PER_MINUTE = 60;
/** 4,000 characters of Devanagari is about 12 kB of UTF-8 JSON; 32 kB leaves room, no more. */
const BODY_LIMIT = '32kb';

export interface AppDeps {
  /** The network call to the AI gateway (a fake in tests). */
  readonly fetch: typeof fetch;
  readonly now: () => number;
  readonly logger: Logger;
  readonly newRequestId: () => string;
  /** A fresh hex nonce per model prompt. */
  readonly newNonce: () => string;
}

/** An unknown API path or page: the same JSON envelope everywhere. */
const notFound: RequestHandler = (_req, res) => {
  sendError(res, appError('NOT_FOUND'));
};

/** API answers carry the user's own text; shared caches must never keep them. */
const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};

/**
 * One daily budget for both clients, so the free allowance is counted once; models billed to the
 * Vertex credit are not capped by it.
 */
function budgetFor(config: ServerConfig, now: () => number): DailyBudget {
  const { llm } = config;
  return createDailyBudget({
    dailyLimit: llm?.dailyLimit ?? 0,
    now,
    uncapped: new Set(llm?.vertex?.models ?? []),
  });
}

/** The planner's LLM client: the gateway with failover, budget and cache, or offline. */
function llmClientFor(config: ServerConfig, deps: AppDeps, budget: DailyBudget): LlmClient {
  const { llm } = config;
  if (llm === undefined) return createOfflineLlmClient();
  return createLlmClient({
    transport: createGatewayTransport(llm, deps.fetch),
    models: llm.models,
    timeoutMs: config.llmTimeoutMs,
    now: deps.now,
    budget,
  });
}

/**
 * Builds the production app.
 * @example
 * const app = buildApp(loadConfig(), { fetch, now: Date.now, logger, newRequestId: randomUUID, newNonce });
 */
export function buildApp(config: ServerConfig, deps: AppDeps): Express {
  const { now, logger } = deps;
  const budget = budgetFor(config, now);
  const llm = llmClientFor(config, deps, budget);
  const runner = createJobRunner({ llm, newNonce: deps.newNonce, logger });
  const plans = createPlanStore({ path: config.planStorePath, now });
  const assistant = createAssistantParts(config, {
    ...deps,
    budget,
    plannerLlm: llm,
    runner,
    plans,
  });
  const limiter = (perMinute: number): RequestHandler =>
    createRateLimiter({ perMinute, now, keyOf: (req) => clientKeyOf(req).key });

  const app = express();
  app.disable('x-powered-by');
  // Exactly the configured hops: trusting more would let a client choose its own address.
  app.set('trust proxy', config.trustProxyHops);
  app.use(createRequestId(deps.newRequestId), createRequestLog(logger, now));
  app.use(securityHeaders({ upgradeInsecureRequests: config.nodeEnv === 'production' }));
  app.use(permissionsPolicy);
  // Efficiency: JSON answers and the JS bundle shrink several-fold with gzip.
  app.use(compression());

  const api = express.Router();
  api.use(limiter(API_REQUESTS_PER_MINUTE), noStore);
  // Spend quota only for this site's own pages, and at most AI_REQUESTS_PER_MINUTE per client.
  const aiLimiter = limiter(AI_REQUESTS_PER_MINUTE);
  const aiGuards: readonly RequestHandler[] = [aiLimiter, requireSameOrigin];
  const assistantDeps = { brain: assistant.brain, voice: assistant.voice, aiGuards, now };
  // A recording and a forwarded voice note need more than 32 kB: these two parse their own bodies.
  registerVoiceRoute(api, assistantDeps);
  const { whatsapp } = config.services;
  if (assistant.door !== undefined && whatsapp !== undefined) {
    registerWhatsAppRoute(api, {
      door: assistant.door,
      secret: whatsapp.inboundSecret,
      logger,
      now,
    });
  }
  api.use(requireJson, express.json({ limit: BODY_LIMIT }));
  registerHealthRoute(api, healthReport(config, llm));
  registerTrioRoutes(api, { runner, aiGuards, now });
  registerAssistantRoutes(api, assistantDeps);
  registerPlanRoutes(api, { plans, limiter: limiter(PLAN_REQUESTS_PER_MINUTE), now });
  registerArenaRoute(api, { llm, aiGuards, newNonce: deps.newNonce });
  // The weather at the event: free, but behind the same guards so other sites cannot spend it.
  registerWeatherRoute(api, { weather: assistant.brain.weather, aiGuards });
  // Event day: the guest QR's live event, guest reports and the guest chat (the fast model).
  const { brain } = assistant;
  const chat = {
    llm: brain.llm,
    store: createLiveStore({ now }),
    shield: brain.shield,
    logger,
    newNonce: deps.newNonce,
    now,
  };
  registerLiveRoutes(api, { chat, aiGuards });
  registerToolApi(api, {
    brain: assistant.brain,
    keyHashes: config.services.apiKeyHashes,
    limiter: aiLimiter,
    now,
  });
  api.use(notFound);
  app.use('/api', api);

  registerStaticWeb(app, config.webDistDir);
  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}
