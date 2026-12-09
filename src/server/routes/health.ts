/**
 * GET /api/health: liveness, the shipped version and whether a model is configured.
 *
 * Responsibility: the probe Docker, the deploy script, the smoke test and the docs-consistency
 * test read; its shape is core's `healthResponseSchema`.
 * Boundary: names the models only, never a URL or a key; the API router adds `no-store`.
 */
import type { Router } from 'express';
import type { HealthResponse } from '../../core/schemas/api.js';
import type { ServerConfig } from '../config.js';
import type { LlmClient } from '../genai/llm-client.js';

/**
 * The health report for a config and its LLM client.
 * @example
 * healthReport(config, createOfflineLlmClient()); // { status: 'ok', version, ai: { configured: false, models: [] } }
 */
export function healthReport(config: ServerConfig, llm: LlmClient): HealthResponse {
  return {
    status: 'ok',
    version: config.appVersion,
    ai: { configured: llm.configured, models: [...llm.models] },
  };
}

/**
 * Mounts GET /health on the API router.
 * @example
 * registerHealthRoute(api, healthReport(config, llm));
 */
export function registerHealthRoute(router: Router, report: HealthResponse): void {
  router.get('/health', (_req, res) => {
    res.json(report);
  });
}
