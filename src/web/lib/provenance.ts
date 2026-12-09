/**
 * The words of a provenance badge: who wrote an AI-backed answer.
 *
 * Responsibility: turn core's Provenance into one honest line, "Summarised with Gemini ·
 * gemini-3.5-flash-lite · 1.2 s" or "Offline helper · <reason>". Boundary: words only; the
 * badge component owns the markup and the server measures the latency.
 */
import type { Provenance } from '../../core/schemas/index.js';

/** Badges show one decimal of a second ("1.2 s"), in Indian English number style. */
const SECONDS_FORMAT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const MILLISECONDS_PER_SECOND = 1000;
const SEPARATOR = ' · ';

/**
 * Why an offline answer is shown when the caller knows no better: the offline twin only answers
 * when the model is not set up, failed, ran out of its daily budget or timed out.
 */
export const DEFAULT_OFFLINE_REASON = 'the AI model was not available';

/**
 * Milliseconds as seconds with at most one decimal.
 * @example
 * formatSeconds(1240); // '1.2 s'
 */
export function formatSeconds(ms: number): string {
  return `${SECONDS_FORMAT.format(ms / MILLISECONDS_PER_SECOND)} s`;
}

/**
 * The badge's words. `verb` names the job ("Summarised"); `offlineReason` replaces the default.
 * @example
 * provenanceWords({ source: 'gemini', model: 'gemini-3.5-flash-lite', latencyMs: 1240 }, 'Summarised');
 * // 'Summarised with Gemini · gemini-3.5-flash-lite · 1.2 s'
 * provenanceWords({ source: 'offline' }, 'Summarised'); // 'Offline helper · the AI model was not available'
 */
export function provenanceWords(
  provenance: Provenance,
  verb: string,
  offlineReason: string = DEFAULT_OFFLINE_REASON,
): string {
  if (provenance.source === 'offline') return ['Offline helper', offlineReason].join(SEPARATOR);
  const latency =
    provenance.latencyMs === undefined ? undefined : formatSeconds(provenance.latencyMs);
  return [`${verb} with Gemini`, provenance.model, latency]
    .filter((part) => part !== undefined)
    .join(SEPARATOR);
}
