/**
 * Test helpers: a fake clock, a scripted fake gateway `fetch`, a collecting logger, a temporary
 * web build and builders for the real `buildApp`.
 *
 * Responsibility: let every server test run the production app in-process with no network, no
 * real time and no env. Boundary: test-only; the config comes from the real `loadConfig`, so the
 * version and defaults the tests expect are the ones the package ships.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import { z } from 'zod';
import { type AppDeps, buildApp } from '../app.js';
import { type ServerConfig, loadConfig } from '../config.js';
import { type Logger, createJsonLogger } from '../logger.js';

/** Fake secrets: tests assert they never reach a response body or a log line. */
export const SECRETS = {
  service: 'svc-key-for-tests',
  upstream: 'upstream-key-for-tests',
} as const;
export const TEST_MODELS = ['model-a', 'model-b'] as const;
/** 2026-12-09 04:00 UTC = 20:00 on 8 December in California; Google's quota day ends 4 h later. */
export const START_MS = Date.UTC(2026, 11, 9, 4, 0);
export const HOUR_MS = 3_600_000;
/** The nonce every test app fences untrusted prompt text with. */
export const TEST_NONCE = 'a1b2c3d4e5f60718';

/** Env that switches the gateway on with the two test models. */
export const AI_ENV: Readonly<Record<string, string>> = {
  LLM_SERVICE_URL: 'https://gateway.example.com',
  LLM_SERVICE_KEY: SECRETS.service,
  LLM_UPSTREAM_KEY: SECRETS.upstream,
  LLM_MODELS: TEST_MODELS.join(','),
};

export interface FakeClock {
  readonly now: () => number;
  advance(ms: number): void;
}

export function fakeClock(start = START_MS): FakeClock {
  let at = start;
  return {
    now: () => at,
    advance(ms) {
      at += ms;
    },
  };
}

/** The part of a `/byok` request body the tests read. */
const gatewayBodySchema = z.object({
  model: z.string(),
  provider: z.string(),
  base_url: z.string(),
  api_key: z.string(),
  json_mode: z.boolean(),
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
  reasoning_effort: z.string().optional(),
});
export type GatewayBody = z.infer<typeof gatewayBodySchema>;

export interface GatewayCall {
  readonly url: string;
  readonly init: RequestInit;
  readonly body: GatewayBody;
}

/** Decides the gateway's answer to one call (the n-th, counted from 0). */
export type GatewayScript = (body: GatewayBody, index: number) => Response | Promise<Response>;

/** An OpenAI-style completion holding `content`. */
export function completion(content: string): Response {
  return Response.json({ choices: [{ message: { content } }] });
}

/** A gateway error with an optional text body. */
export function failure(status: number, body = ''): Response {
  return new Response(body, { status });
}

export interface FakeGateway {
  readonly fetch: typeof fetch;
  readonly calls: GatewayCall[];
}

/**
 * A `fetch` that answers from `script` and records every call.
 * @example
 * const gateway = fakeGateway(() => completion('{"a":1}'));
 */
export function fakeGateway(script: GatewayScript): FakeGateway {
  const calls: GatewayCall[] = [];
  const fetchFn: typeof fetch = async (input, init = {}) => {
    const raw: unknown = JSON.parse(typeof init.body === 'string' ? init.body : '{}');
    const body = gatewayBodySchema.parse(raw);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init, body });
    return script(body, calls.length - 1);
  };
  return { fetch: fetchFn, calls };
}

/** The URL a fetch was called with, whatever form the caller used. */
export function requestUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

export interface LogSink {
  readonly logger: Logger;
  readonly lines: string[];
}

/** A logger whose JSON lines are kept for assertions. */
export function collectLogs(now: () => number = () => START_MS): LogSink {
  const lines: string[] = [];
  return { logger: createJsonLogger((line) => lines.push(line), now), lines };
}

/** A temporary web build: index.html and one fingerprinted asset. */
export function webBuild(): { readonly dir: string; readonly html: string } {
  const dir = mkdtempSync(join(tmpdir(), 'trishund-web-'));
  mkdirSync(join(dir, 'assets'));
  const html = '<!doctype html><title>Test shell</title><div id="root"></div>';
  writeFileSync(join(dir, 'index.html'), html);
  writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'export {};');
  return { dir, html };
}

/** A config from the real loader, with the web build pointed at `webDistDir`. */
export function makeConfig(
  env: Readonly<Record<string, string>> = {},
  webDistDir = '',
): ServerConfig {
  // Weather stays offline unless a test asks for the live client (no real network in tests).
  const config = loadConfig({ WEATHER_SOURCE: 'offline', ...env, WEB_DIST_DIR: webDistDir });
  return webDistDir === ''
    ? { ...config, webDistDir: join(tmpdir(), 'trishund-no-web-build') }
    : config;
}

export interface TestApp {
  readonly app: Express;
  readonly config: ServerConfig;
  readonly gateway: FakeGateway;
  readonly clock: FakeClock;
  readonly logs: LogSink;
}

export interface TestAppOptions {
  /** Extra env (AI_ENV switches the gateway on). */
  readonly env?: Readonly<Record<string, string>>;
  readonly script?: GatewayScript;
  readonly webDistDir?: string;
}

/**
 * The real app with fakes for the network, clock, ids, nonces and log sink.
 * @example
 * const { app, gateway } = makeApp({ env: AI_ENV, script: () => completion('{}') });
 */
export function makeApp(options: TestAppOptions = {}): TestApp {
  const clock = fakeClock();
  const logs = collectLogs(clock.now);
  const gateway = fakeGateway(options.script ?? (() => failure(503)));
  const config = makeConfig(options.env, options.webDistDir);
  const deps: AppDeps = {
    fetch: gateway.fetch,
    now: clock.now,
    logger: logs.logger,
    newRequestId: () => 'req-fixed-id',
    newNonce: () => TEST_NONCE,
  };
  return { app: buildApp(config, deps), config, gateway, clock, logs };
}
