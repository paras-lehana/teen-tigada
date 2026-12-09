/**
 * Runtime configuration: the only module that reads `process.env`.
 *
 * Responsibility: parse the environment into one typed, frozen config with safe defaults. The AI
 * gateway is switched on only when its URL and both keys are set; every number is range-checked
 * and a bad value throws at startup, so a misconfigured deploy fails instead of serving.
 * Boundary: everything else receives the config as a parameter, so tests never touch the env.
 * Key values are kept for the gateway call only and never logged or returned by an endpoint.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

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
 * is models x this: 2 x 25 s = 50 s, inside the e2e suite's 60 s wait and a proxy's 100 s limit.
 * Free-tier lite models answered a short prompt in 6.5-26 s in past builds.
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
/** src/server and dist/node/server sit two and three folders below the package root. */
const MAX_PACKAGE_DEPTH = 4;
/** Model ids are short lowercase names such as gemini-3.5-flash-lite. */
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;

const NODE_ENVS = ['production', 'development', 'test'] as const;
type NodeEnv = (typeof NODE_ENVS)[number];

/**
 * The OpenAI-compatible `reasoning_effort` values Gemini accepts. Gemini 3 models think by
 * default; a lower effort can cut seconds from every answer. Unset: the field is not sent.
 */
export const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/** The AI gateway, present only when every setting is complete. */
export interface LlmConfig {
  readonly serviceUrl: string;
  /** Sent as X-Internal-Key to the gateway. */
  readonly serviceKey: string;
  readonly upstreamUrl: string;
  /** The Gemini API key, sent in the gateway request body. */
  readonly upstreamKey: string;
  /** Failover order. */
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
  readonly appName: string;
  readonly appVersion: string;
}

const int = (min: number, max: number, fallback: number) =>
  z.coerce.number().int().min(min).max(max).default(fallback);

/** A value that is blank after trimming counts as absent (an empty `KEY=` line in .env). */
const blankIsAbsent = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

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

const modelList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  )
  .pipe(z.array(z.string().regex(MODEL_ID, 'must be lowercase model ids')));

const envSchema = z.object({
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
});

type Env = z.infer<typeof envSchema>;

const packageSchema = z.object({ name: z.string().min(1), version: z.string().min(1) });

/**
 * The nearest folder at or above `start` holding a package.json (the package root), so the same
 * code finds it from src/server under tsx and from dist/node/server after the build.
 * @example
 * findPackageRoot(fileURLToPath(new URL('.', import.meta.url)));
 */
export function findPackageRoot(start: string): string {
  let dir = start;
  for (let level = 0; level < MAX_PACKAGE_DEPTH; level += 1) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    dir = dirname(dir);
  }
  return start;
}

/** Name and version from the package manifest; a missing or odd manifest gives safe stand-ins. */
function readPackage(root: string): z.infer<typeof packageSchema> {
  const path = join(root, 'package.json');
  if (!existsSync(path)) return { name: 'app', version: '0.0.0' };
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const parsed = packageSchema.safeParse(raw);
  return parsed.success ? parsed.data : { name: 'app', version: '0.0.0' };
}

/** The gateway settings when URL and both keys are present; otherwise AI stays off. */
function llmFrom(env: Env, ref: string): LlmConfig | undefined {
  const { LLM_SERVICE_URL: url, LLM_SERVICE_KEY: key, LLM_UPSTREAM_KEY: upstreamKey } = env;
  if (url === undefined || key === undefined || upstreamKey === undefined) return undefined;
  const models = env.LLM_MODELS.length > 0 ? env.LLM_MODELS : DEFAULT_LLM_MODELS;
  const effort = env.LLM_REASONING_EFFORT;
  return Object.freeze({
    serviceUrl: url,
    serviceKey: key,
    upstreamUrl: env.LLM_UPSTREAM_URL ?? GEMINI_UPSTREAM_URL,
    upstreamKey,
    models: Object.freeze([...models]),
    dailyLimit: env.LLM_DAILY_LIMIT,
    ref,
    ...(effort === undefined ? {} : { reasoningEffort: effort }),
  });
}

const MODULE_DIR = fileURLToPath(new URL('.', import.meta.url));

/**
 * Parses the environment. Invalid numbers, URLs or model ids throw on purpose: a misconfigured
 * service should fail its deploy, not serve.
 * @example
 * loadConfig({ PORT: '3000' }).port; // 3000
 * loadConfig({}).llm; // undefined (labelled offline mode)
 */
export function loadConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
  packageRoot: string = findPackageRoot(MODULE_DIR),
): ServerConfig {
  const parsed = envSchema.parse(env);
  const manifest = readPackage(packageRoot);
  return Object.freeze({
    port: parsed.PORT,
    nodeEnv: parsed.NODE_ENV,
    llm: llmFrom(parsed, manifest.name),
    llmTimeoutMs: parsed.LLM_TIMEOUT_MS,
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
    webDistDir: parsed.WEB_DIST_DIR ?? join(packageRoot, 'dist', 'web'),
    appName: manifest.name,
    appVersion: manifest.version,
  });
}
