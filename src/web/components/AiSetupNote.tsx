/**
 * The live AI set-up, read from GET /api/health: which models answer, in failover order, and
 * the version that is running.
 *
 * Responsibility: tell the reader honestly whether answers can come from Gemini on this server
 * or only from the offline helper. Boundary: reads health once per mount; a failed check says so
 * in words and never blocks the page.
 */
import { type ReactElement, useEffect, useState } from 'react';
import type { HealthResponse } from '../../core/schemas/index.js';
import { fetchHealth } from '../lib/api.js';
import { useLatestRequest } from '../lib/use-latest-request.js';

type HealthState = HealthResponse | 'loading' | 'failed';

export const HEALTH_FAILED_WORDS = 'We could not check the AI set-up just now.';
export const NO_MODEL_WORDS =
  'No AI model is set up on this server, so every answer comes from the offline helper.';

/**
 * The set-up sentence for a health reply.
 * @example
 * setupWords({ status: 'ok', version: '0.1.0', ai: { configured: true, models: ['a', 'b'] } });
 * // 'Answers come from Gemini, trying a, then b. If none answers, the offline helper does.'
 */
export function setupWords(health: HealthResponse): string {
  const { configured, models } = health.ai;
  if (!configured || models.length === 0) return NO_MODEL_WORDS;
  return `Answers come from Gemini, trying ${models.join(', then ')}. If none answers, the offline helper does.`;
}

export function AiSetupNote(): ReactElement {
  const runLatest = useLatestRequest();
  const [health, setHealth] = useState<HealthState>('loading');

  useEffect(() => {
    runLatest(fetchHealth, (result) => {
      setHealth(result.ok ? result.value : 'failed');
    });
  }, [runLatest]);

  if (health === 'loading') return <p>Checking the AI set-up…</p>;
  if (health === 'failed') return <p>{HEALTH_FAILED_WORDS}</p>;
  return (
    <>
      <p>{setupWords(health)}</p>
      <p>Version {health.version}.</p>
    </>
  );
}
