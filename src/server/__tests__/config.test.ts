/**
 * The config loader: defaults, the AI switch (on only with URL and both keys), the gateway URL
 * and upstream checks, the model list, range checks that throw, the package manifest and the
 * frozen result.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAILY_LIMIT,
  DEFAULT_LLM_MODELS,
  GEMINI_UPSTREAM_URL,
  isGatewayOrigin,
  loadConfig,
} from '../config.js';
import { sha256Hex } from '../config-services.js';
import { findPackageRoot } from '../package-manifest.js';
import { AI_ENV, SECRETS, TEST_MODELS } from './helpers.js';

/** A folder with its own package.json, so the manifest the loader reads is known. */
function packageRoot(manifest: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'trishund-pkg-'));
  writeFileSync(join(dir, 'package.json'), manifest);
  return dir;
}

describe('loadConfig defaults', () => {
  it('starts offline on port 8080 with no proxy trusted and the web build in dist/web', () => {
    const root = packageRoot('{"name":"demo-app","version":"1.2.3"}');
    const config = loadConfig({}, root);
    expect(config).toMatchObject({
      port: 8080,
      nodeEnv: 'development',
      llm: undefined,
      trustProxyHops: 0,
      webDistDir: join(root, 'dist', 'web'),
      appName: 'demo-app',
      appVersion: '1.2.3',
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('uses safe stand-ins when the manifest is missing or has no version', () => {
    expect(loadConfig({}, mkdtempSync(join(tmpdir(), 'trishund-empty-'))).appVersion).toBe('0.0.0');
    expect(loadConfig({}, packageRoot('{"name":"x"}')).appName).toBe('app');
  });

  it('finds the package root above a nested folder', () => {
    const root = packageRoot('{"name":"n","version":"0.1.0"}');
    expect(findPackageRoot(join(root, 'dist', 'node', 'server'))).toBe(root);
  });
});

describe('the AI switch', () => {
  it('turns on with URL and both keys, with the default models and the package name as ref', () => {
    const root = packageRoot('{"name":"demo-app","version":"1.0.0"}');
    const { LLM_MODELS: _models, ...env } = AI_ENV;
    const llm = loadConfig(env, root).llm;
    expect(llm).toEqual({
      serviceUrl: AI_ENV.LLM_SERVICE_URL,
      serviceKey: SECRETS.service,
      upstreamUrl: GEMINI_UPSTREAM_URL,
      upstreamKey: SECRETS.upstream,
      models: DEFAULT_LLM_MODELS,
      dailyLimit: DEFAULT_DAILY_LIMIT,
      ref: 'demo-app',
    });
  });

  it.each(['LLM_SERVICE_URL', 'LLM_SERVICE_KEY', 'LLM_UPSTREAM_KEY'])(
    'stays off when %s is blank',
    (name) => {
      expect(loadConfig({ ...AI_ENV, [name]: '  ' }).llm).toBeUndefined();
    },
  );

  it('passes a reasoning effort through only when one is set', () => {
    expect(loadConfig({ ...AI_ENV, LLM_REASONING_EFFORT: ' low ' }).llm?.reasoningEffort).toBe(
      'low',
    );
    expect(loadConfig({ ...AI_ENV, LLM_REASONING_EFFORT: '' }).llm).not.toHaveProperty(
      'reasoningEffort',
    );
  });

  it('keeps the configured model order and accepts the upstream URL with a trailing slash', () => {
    const llm = loadConfig({
      ...AI_ENV,
      LLM_MODELS: ' m2 , m1 ',
      LLM_UPSTREAM_URL: `${GEMINI_UPSTREAM_URL}/`,
    }).llm;
    expect(llm?.models).toEqual(['m2', 'm1']);
  });
});

describe('isGatewayOrigin', () => {
  it.each([
    ['https://gateway.example.com', true],
    ['https://gateway.example.com/', true],
    ['http://llm-gateway:8095', true],
    ['http://gateway.example.com', false],
    ['http://203.0.113.9:8095', false],
    ['https://gateway.example.com/byok', false],
    ['https://user:pass@gateway.example.com', false],
    ['https://gateway.example.com/?x=1', false],
    ['ftp://gateway.example.com', false],
    ['not a url', false],
  ])('%s → %s', (url, expected) => {
    expect(isGatewayOrigin(url)).toBe(expected);
  });
});

describe('bad values throw at startup', () => {
  it.each([
    { PORT: '0' },
    { PORT: 'abc' },
    { LLM_TIMEOUT_MS: '999999' },
    { LLM_DAILY_LIMIT: '0' },
    { TRUST_PROXY_HOPS: '9' },
    { NODE_ENV: 'staging' },
    { LLM_SERVICE_URL: 'https://gateway.example.com/path' },
    { LLM_UPSTREAM_URL: 'https://paid-model.example.com/v1' },
    { LLM_MODELS: 'Model With Spaces' },
    { LLM_REASONING_EFFORT: 'maximum' },
    { NOTIFY_URL: 'https://notify.example.com' },
    { TT_WHATSAPP_GROUP: '12345' },
    { TT_WHATSAPP_GROUP_ALIAS: 'Team Room' },
    { TT_WHATSAPP_SELF: '+91 70000 00000' },
    { TT_WHATSAPP_INBOUND_SECRET: 'too-short' },
    { TT_API_KEYS: 'short-key' },
    { LLM_VERTEX_URL: 'https://example.com/v1' },
  ])('%j', (env) => {
    expect(() => loadConfig(env)).toThrow();
  });

  it('accepts in-range numbers', () => {
    const config = loadConfig({ PORT: '3000', LLM_TIMEOUT_MS: '20000', TRUST_PROXY_HOPS: '2' });
    expect([config.port, config.llmTimeoutMs, config.trustProxyHops]).toEqual([3000, 20000, 2]);
  });
});

describe('.env.example', () => {
  it('loads as it is: every service off and AI offline, so a copied file always starts', () => {
    const text = readFileSync(
      fileURLToPath(new URL('../../../.env.example', import.meta.url)),
      'utf8',
    );
    const env = Object.fromEntries(
      text
        .split('\n')
        .filter((line) => /^[A-Z][A-Z0-9_]*=/.test(line))
        .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
    );
    const config = loadConfig(env);
    expect(config.llm).toBeUndefined();
    expect(config.services).toEqual({
      vertex: undefined,
      voice: undefined,
      whatsapp: undefined,
      apiKeyHashes: [],
      weather: { live: true },
    });
  });
});

describe('the services', () => {
  const WHATSAPP_ENV = {
    NOTIFY_URL: 'http://notify-service:8000',
    NOTIFY_APP_KEY: 'notify-key',
    TT_WHATSAPP_GROUP: '120363000000000001@g.us',
    TT_WHATSAPP_INBOUND_SECRET: 'inbound-secret-0123456789abcdef',
  };

  it('are all off with no env', () => {
    expect(loadConfig({}).services).toEqual({
      vertex: undefined,
      voice: undefined,
      whatsapp: undefined,
      apiKeyHashes: [],
      weather: { live: true },
    });
  });

  it('take the weather live from Open-Meteo by default, offline when told, and nothing else', () => {
    expect(loadConfig({ WEATHER_SOURCE: 'offline' }).services.weather).toEqual({ live: false });
    expect(loadConfig({ WEATHER_SOURCE: 'open-meteo' }).services.weather).toEqual({ live: true });
    expect(() => loadConfig({ WEATHER_SOURCE: 'elsewhere' })).toThrow();
  });

  it('switch WhatsApp on only when all four values are set, with safe defaults', () => {
    expect(loadConfig({ ...WHATSAPP_ENV, NOTIFY_APP_KEY: '' }).services.whatsapp).toBeUndefined();
    expect(loadConfig(WHATSAPP_ENV).services.whatsapp).toMatchObject({
      account: 'default',
      groupAlias: 'teen-tigada-team',
      selfNumber: undefined,
      dailyAnswers: expect.any(Number),
    });
  });

  it('switch Vertex on only with its project URL and key, its models before the free tier', () => {
    const vertexUrl =
      'https://aiplatform.googleapis.com/v1/projects/example-project/locations/global/publishers/google';
    expect(loadConfig({ ...AI_ENV, LLM_VERTEX_KEY: 'vertex-key' }).services.vertex).toBeUndefined();
    const config = loadConfig({
      ...AI_ENV,
      LLM_VERTEX_URL: vertexUrl,
      LLM_VERTEX_KEY: 'vertex-key',
    });
    expect(config.services.vertex).toEqual({
      url: vertexUrl,
      key: 'vertex-key',
      models: ['gemini-3.5-flash', 'gemini-3.1-flash-lite'],
    });
    expect(config.llm?.models).toEqual([
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite',
      ...TEST_MODELS,
    ]);
  });

  it('keep Sarvam keys in order and API keys only as digests', () => {
    const config = loadConfig({
      SARVAM_API_KEY: 'k1',
      SARVAM_API_KEY_3: 'k3',
      TT_API_KEYS: 'a'.repeat(24),
    });
    expect(config.services.voice).toEqual({ keys: ['k1', 'k3'] });
    expect(config.services.apiKeyHashes).toEqual([sha256Hex('a'.repeat(24))]);
    expect(JSON.stringify(config.services)).not.toContain('a'.repeat(24));
  });
});
