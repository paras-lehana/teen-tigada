/**
 * The config loader: defaults, the AI switch (on only with URL and both keys), the gateway URL
 * and upstream checks, the model list, range checks that throw, the package manifest and the
 * frozen result.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAILY_LIMIT,
  DEFAULT_LLM_MODELS,
  GEMINI_UPSTREAM_URL,
  findPackageRoot,
  isGatewayOrigin,
  loadConfig,
} from '../config.js';
import { AI_ENV, SECRETS } from './helpers.js';

/** A folder with its own package.json, so the manifest the loader reads is known. */
function packageRoot(manifest: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'teen-tigada-pkg-'));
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
    expect(loadConfig({}, mkdtempSync(join(tmpdir(), 'teen-tigada-empty-'))).appVersion).toBe(
      '0.0.0',
    );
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
  ])('%j', (env) => {
    expect(() => loadConfig(env)).toThrow();
  });

  it('accepts in-range numbers', () => {
    const config = loadConfig({ PORT: '3000', LLM_TIMEOUT_MS: '20000', TRUST_PROXY_HOPS: '2' });
    expect([config.port, config.llmTimeoutMs, config.trustProxyHops]).toEqual([3000, 20000, 2]);
  });
});
