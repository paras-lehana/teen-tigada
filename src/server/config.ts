/**
 * Runtime configuration: the only module that reads `process.env`.
 *
 * Responsibility: parse the environment into one typed, frozen config with safe defaults. The AI
 * gateway is switched on only when its URL and both keys are set; every number is range-checked
 * and a bad value throws at startup, so a misconfigured deploy fails instead of serving. The app
 * name and version come from package-manifest.ts.
 * Boundary: everything else receives the config as a parameter, so tests never touch the env.
 * Key values are kept for the gateway call only and never logged or returned by an endpoint.
 */
import { join } from 'node:path';
import { z } from 'zod';
import {
  MODEL_ID,
  type ServicesConfig,
  type ServicesEnv,
  type VertexConfig,
  blankIsAbsent,
  commaList,
  servicesEnvSchema,
  servicesFrom,
} from './config-services.js';
import { findPackageRoot, readPackageManifest } from './package-manifest.js';

/** Google's OpenAI-compatible Gemini API endpoint (free tier); the only upstream allowed. */
export const GEMINI_UPSTREAM_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
/** Free-tier models in failover order: the newer lite model first, the other as failover. */
export const DEFAULT_LLM_MODELS: readonly string[] = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const DEFAULT_PORT = 8080;
/**
 * Per model attempt. Failover tries each model in turn, so the worst wait before the offline twin
 * is models x this: 2 x 25 s = 50 s on the free tier alone, 3 x 25 s = 75 s with the two Vertex
 * models first; inside the e2e suite's 90 s wait and a proxy's 100 s limit. Free-tier lite models
 * answered a short prompt in 6.5-26 s in past builds.
 */
const DEFAULT_LLM_TIMEOUT_MS = 25_000;
/** The gateway gives up on a text call at 120 s; a longer attempt could never succeed. */
const MAX_LLM_TIMEOUT_MS = 110_000;
/** 90% of the free tier's 500 requests a day per model, so the app stops before Google does. */
export const DEFAULT_DAILY_LIMIT = 450;
/** A typo guard: no free tier allows anywhere near this many requests a day. */
const MAX_DAILY_LIMIT = 100_000;
/** Cloudflare, then one or two reverse proxies; more hops than this is a misconfiguration. */
const MAX_TRUST_PROXY_HOPS = 5;
/** Model ids are short lowercase names such as gemini-3.5-flash-lite. */

const NODE_ENVS = ['production', 'development', 'test'] as const;
type NodeEnv = (typeof NODE_ENVS)[number];

/**
 * The OpenAI-compatible `reasoning_effort` values Gemini accepts. Gemini 3 models think by
 * default; a lower effort can cut seconds from every answer. Unset: the field is not sent.
 */
const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/** The AI gateway, present only when every setting is complete. */
export interface LlmConfig {
  readonly serviceUrl: string;
  /** Sent as X-Internal-Key to the gateway. */
  readonly serviceKey: string;
  readonly upstreamUrl: string;
  /** The Gemini API free-tier key, sent in the gateway request body; absent with Vertex only. */
  readonly upstreamKey: string | undefined;
  /** Vertex Gemini (trial credit), tried before the free tier for the models it lists. */
  readonly vertex?: VertexConfig;
  /** Failover order: Vertex models first, then the free tier's. */
  readonly models: readonly string[];
  /** Requests a day for each model. */
  readonly dailyLimit: number;
  /** How the gateway's usage log names this app (the package name). */
  readonly ref: string;
  /** Sent as `reasoning_effort` only when set (LLM_REASONING_EFFORT). */
  readonly reasoningEffort?: ReasoningEffort;
}

/** Typed, immutable server configuration. */
export interface ServerConfig {
  readonly port: number;
  readonly nodeEnv: NodeEnv;
  /** Absent: every AI feature answers with its labelled offline twin. */
  readonly llm: LlmConfig | undefined;
  readonly llmTimeoutMs: number;
  /** Exact number of reverse proxies in front of the app (Express `trust proxy`). */
  readonly trustProxyHops: number;
  readonly webDistDir: string;
  /** The saved plans' database file; absent, plans last until the server restarts. */
  readonly planStorePath: string | undefined;
  readonly appName: string;
  readonly appVersion: string;
  /** Vertex, Sarvam voice, the WhatsApp door and the tool API's key hashes. */
  readonly services: ServicesConfig;
}

const int = (min: number, max: number, fallback: number) =>
  z.coerce.number().int().min(min).max(max).default(fallback);

/**
 * True for a bare origin: https anywhere, or plain http only to a single-label host on the
 * container network (a name without dots). No credentials, path, query or fragment, so a
 * key-bearing request cannot be steered elsewhere by a crafted URL.
 * @example
 * isGatewayOrigin('https://gateway.example.com'); // true
 * isGatewayOrigin('http://203.0.113.9'); // false
 */
export function isGatewayOrigin(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  const bare = url.username === '' && url.password === '' && url.search === '' && url.hash === '';
  const secure =
    url.protocol === 'https:' || (url.protocol === 'http:' && !url.hostname.includes('.'));
  return bare && url.pathname === '/' && secure;
}

const modelList = commaList.pipe(
  z.array(z.string().regex(MODEL_ID, 'must be lowercase model ids')),
);

const baseEnvSchema = z.object({
  PORT: int(1, 65_535, DEFAULT_PORT),
  NODE_ENV: z.enum(NODE_ENVS).default('development'),
  LLM_SERVICE_URL: blankIsAbsent.refine((v) => v === undefined || isGatewayOrigin(v), {
    error: 'must be a bare https origin (plain http only to a container host name)',
  }),
  LLM_SERVICE_KEY: blankIsAbsent,
  LLM_UPSTREAM_URL: blankIsAbsent.refine(
    (v) => v === undefined || v.replace(/\/+$/, '') === GEMINI_UPSTREAM_URL,
    { error: 'must be the Gemini API OpenAI-compatible endpoint' },
  ),
  LLM_UPSTREAM_KEY: blankIsAbsent,
  LLM_MODELS: modelList,
  LLM_TIMEOUT_MS: int(1, MAX_LLM_TIMEOUT_MS, DEFAULT_LLM_TIMEOUT_MS),
  LLM_DAILY_LIMIT: int(1, MAX_DAILY_LIMIT, DEFAULT_DAILY_LIMIT),
  LLM_REASONING_EFFORT: blankIsAbsent.pipe(z.enum(REASONING_EFFORTS).optional()),
  TRUST_PROXY_HOPS: int(0, MAX_TRUST_PROXY_HOPS, 0),
  WEB_DIST_DIR: blankIsAbsent,
  PLAN_STORE_PATH: blankIsAbsent,
});

const envSchema = baseEnvSchema.extend(servicesEnvSchema.shape);

type Env = z.infer<typeof baseEnvSchema> & ServicesEnv;

/** Vertex models first, then the free tier's, each id once. */
function modelOrder(vertex: VertexConfig | undefined, free: readonly string[]): readonly string[] {
  return [...new Set([...(vertex?.models ?? []), ...free])];
}

/**
 * The gateway settings when its URL and key are present and at least one model route (Vertex or
 * the free tier) has a key; otherwise AI stays off.
 */
function llmFrom(env: Env, ref: string, vertex: VertexConfig | undefined): LlmConfig | undefined {
  const { LLM_SERVICE_URL: url, LLM_SERVICE_KEY: key, LLM_UPSTREAM_KEY: upstreamKey } = env;
  if (url === undefined || key === undefined) return undefined;
  if (upstreamKey === undefined && vertex === undefined) return undefined;
  const free =
    upstreamKey === undefined
      ? []
      : env.LLM_MODELS.length > 0
        ? env.LLM_MODELS
        : DEFAULT_LLM_MODELS;
  const effort = env.LLM_REASONING_EFFORT;
  return Object.freeze({
    serviceUrl: url,
    serviceKey: key,
    upstreamUrl: env.LLM_UPSTREAM_URL ?? GEMINI_UPSTREAM_URL,
    upstreamKey,
    ...(vertex === undefined ? {} : { vertex }),
    models: Object.freeze([...modelOrder(vertex, free)]),
    dailyLimit: env.LLM_DAILY_LIMIT,
    ref,
    ...(effort === undefined ? {} : { reasoningEffort: effort }),
  });
}

/**
 * Parses the environment. Invalid numbers, URLs or model ids throw on purpose: a misconfigured
 * service should fail its deploy, not serve.
 * @example
 * loadConfig({ PORT: '3000' }).port; // 3000
 * loadConfig({}).llm; // undefined (labelled offline mode)
 */
export function loadConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
  packageRoot: string = findPackageRoot(),
): ServerConfig {
  const parsed = envSchema.parse(env);
  const manifest = readPackageManifest(packageRoot);
  const services = servicesFrom(parsed);
  return Object.freeze({
    port: parsed.PORT,
    nodeEnv: parsed.NODE_ENV,
    llm: llmFrom(parsed, manifest.name, services.vertex),
    llmTimeoutMs: parsed.LLM_TIMEOUT_MS,
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
    webDistDir: parsed.WEB_DIST_DIR ?? join(packageRoot, 'dist', 'web'),
    planStorePath: parsed.PLAN_STORE_PATH,
    appName: manifest.name,
    appVersion: manifest.version,
    services,
  });
}
