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
import { createDailyBudget } from './genai/daily-budget.js';
import { createGatewayTransport } from './genai/gateway.js';
import { createJobRunner } from './genai/job-runner.js';
import { type LlmClient, createLlmClient, createOfflineLlmClient } from './genai/llm-client.js';
import { sendError } from './http/respond.js';
import { permissionsPolicy, securityHeaders } from './http/security-headers.js';
import type { Logger } from './logger.js';
import { clientKeyOf } from './middleware/client-ip.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { createRequestId } from './middleware/request-id.js';
import { createRequestLog } from './middleware/request-log.js';
import { jsonBody } from './middleware/json-body.js';
import { requireJson } from './middleware/require-json.js';
import { requireSameOrigin } from './middleware/same-origin.js';
import { registerExampleRoutes } from './routes/example.js';
import { healthReport, registerHealthRoute } from './routes/health.js';
import { registerTrioRoutes } from './routes/trio.js';
import { registerStaticWeb } from './static-web.js';

/**
 * Model-backed routes spend free-tier quota. One plan takes up to six agent calls (Mastermind,
 * Workhorse, Devil's Advocate, then up to two fix-and-review rounds), so one person gets 30 a
 * minute: room for a plan and a couple of edits, while the cache absorbs repeats.
 */
export const AI_REQUESTS_PER_MINUTE = 30;
/** Everything else under /api: a page load makes a handful of calls. */
export const API_REQUESTS_PER_MINUTE = 120;
/** 4,000 characters of Devanagari is about 12 kB of UTF-8 JSON; 32 kB leaves room, no more. */
export const BODY_LIMIT = '32kb';
/** A route that takes photos or PDFs (core's `attachmentsSchema`): three of 1.4 M chars at most. */
export const LARGE_BODY_LIMIT = '5mb';
/**
 * Paths under /api that may carry the large body, e.g. '/read-photo'. Empty in the kit: add a
 * path only for a route whose schema accepts attachments.
 */
export const LARGE_BODY_PATHS: ReadonlySet<string> = new Set<string>();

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
 * The LLM client the config asks for: the gateway with failover, budget and cache, or offline.
 * @example
 * llmClientFor(config, deps).configured; // false when LLM_SERVICE_URL is blank
 */
export function llmClientFor(config: ServerConfig, deps: AppDeps): LlmClient {
  const { llm } = config;
  if (llm === undefined) return createOfflineLlmClient();
  return createLlmClient({
    transport: createGatewayTransport(llm, deps.fetch),
    models: llm.models,
    timeoutMs: config.llmTimeoutMs,
    now: deps.now,
    budget: createDailyBudget({ dailyLimit: llm.dailyLimit, now: deps.now }),
  });
}

/**
 * Builds the production app.
 * @example
 * const app = buildApp(loadConfig(), { fetch, now: Date.now, logger, newRequestId: randomUUID, newNonce });
 */
export function buildApp(config: ServerConfig, deps: AppDeps): Express {
  const { now, logger } = deps;
  const llm = llmClientFor(config, deps);
  const runner = createJobRunner({ llm, newNonce: deps.newNonce, logger });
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
  api.use(
    requireJson,
    jsonBody({ small: BODY_LIMIT, large: LARGE_BODY_LIMIT, largePaths: LARGE_BODY_PATHS }),
  );
  registerHealthRoute(api, healthReport(config, llm));
  // Spend quota only for this site's own pages, and at most AI_REQUESTS_PER_MINUTE per client.
  const aiGuards: readonly RequestHandler[] = [limiter(AI_REQUESTS_PER_MINUTE), requireSameOrigin];
  registerExampleRoutes(api, { runner, aiGuards });
  registerTrioRoutes(api, { runner, aiGuards, now });
  api.use(notFound);
  app.use('/api', api);

  registerStaticWeb(app, config.webDistDir);
  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}
