/**
 * The words of a provenance badge: who wrote an AI-backed answer.
 *
 * Responsibility: turn core's Provenance into one honest line, "Checked with Gemini ·
 * gemini-3.5-flash-lite · 1.2 s", "… · saved answer" when the server answered from its cache (no
 * model call, so no time), or "Offline helper · <the server's reason>"; and the one line for a
 * message the shield stopped, which no model saw. Boundary: words only; the badge component owns
 * the markup and the server measures the latency and names the reason.
 */
import type { OfflineReason, Provenance } from '../../core/schemas/index.js';

/** Badges show one decimal of a second ("1.2 s"), in Indian English number style. */
const SECONDS_FORMAT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const MILLISECONDS_PER_SECOND = 1000;
const SEPARATOR = ' · ';

/** Why an offline answer is shown when the server named no reason (an older server). */
const DEFAULT_OFFLINE_REASON = 'the AI model was not available';

/** The server's reason for an offline answer, in words (core's OFFLINE_REASONS). */
const OFFLINE_REASON_WORDS: Readonly<Record<OfflineReason, string>> = {
  not_set_up: 'no AI key is set up on this server',
  quota: 'today’s free AI allowance is used up',
  unavailable: 'the AI did not answer',
  rejected: 'the AI’s answer broke a rule, so tested rules answered',
  not_needed: 'no AI was needed for this',
};

/**
 * The badge on a message the shield stopped: "rejected" there means the shield, not a model's
 * answer, so the usual "broke a rule" words would contradict the "Stopped by the shield" tag.
 */
export const SHIELD_STOPPED_WORDS =
  'No AI was used: the shield stopped this message before any AI saw it.';

/** In place of the time when the same request was answered by Gemini in the last half hour. */
const SAVED_ANSWER = 'saved answer';

/**
 * Milliseconds as seconds with at most one decimal.
 * @example
 * formatSeconds(1240); // '1.2 s'
 */
export function formatSeconds(ms: number): string {
  return `${SECONDS_FORMAT.format(ms / MILLISECONDS_PER_SECOND)} s`;
}

/**
 * The badge's words. `verb` names the job ("Checked").
 * @example
 * provenanceWords({ source: 'gemini', model: 'gemini-3.5-flash-lite', latencyMs: 1240 }, 'Checked');
 * // 'Checked with Gemini · gemini-3.5-flash-lite · 1.2 s'
 * provenanceWords({ source: 'offline', reason: 'quota' }, 'Checked');
 * // 'Offline helper · today’s free AI allowance is used up'
 */
export function provenanceWords(provenance: Provenance, verb: string): string {
  if (provenance.source === 'offline') {
    const why =
      provenance.reason === undefined
        ? DEFAULT_OFFLINE_REASON
        : OFFLINE_REASON_WORDS[provenance.reason];
    return ['Offline helper', why].join(SEPARATOR);
  }
  // The server leaves the time out only for an answer it already had (llm-client.ts's cache).
  const latency =
    provenance.latencyMs === undefined ? SAVED_ANSWER : formatSeconds(provenance.latencyMs);
  return [`${verb} with Gemini`, provenance.model, latency]
    .filter((part) => part !== undefined)
    .join(SEPARATOR);
}
