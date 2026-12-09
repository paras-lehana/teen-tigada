/**
 * The provenance badge: who wrote an AI-backed answer, shown on every one.
 *
 * Responsibility: "Summarised with Gemini · model · 1.2 s" for a model answer, "Offline helper ·
 * reason" for the deterministic twin, in two styles that differ by words and mark, not colour
 * alone. Boundary: words come from lib/provenance.ts; e2e finds the badge by its
 * `badge--gemini` / `badge--offline` class, so keep those names.
 */
import type { ReactElement } from 'react';
import type { Provenance, ProvenanceSource } from '../../core/schemas/index.js';
import { provenanceWords } from '../lib/provenance.js';

/** A decorative mark per writer; the words beside it say the same thing. */
const SOURCE_MARKS: Readonly<Record<ProvenanceSource, string>> = {
  gemini: '✦',
  offline: '◇',
};

export interface ProvenanceBadgeProps {
  readonly provenance: Provenance;
  /** What the job did, in the past tense: "Summarised", "Checked", "Drafted". */
  readonly verb: string;
  /** Overrides the default offline reason when the caller knows it. */
  readonly offlineReason?: string | undefined;
}

export function ProvenanceBadge({
  provenance,
  verb,
  offlineReason,
}: ProvenanceBadgeProps): ReactElement {
  return (
    <p className={`badge badge--${provenance.source}`}>
      <span aria-hidden="true">{SOURCE_MARKS[provenance.source]}</span>
      <span>{provenanceWords(provenance, verb, offlineReason)}</span>
    </p>
  );
}
