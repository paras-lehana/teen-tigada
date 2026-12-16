/**
 * The provenance badge: who wrote an AI-backed answer, shown on every one.
 *
 * Responsibility: "Checked with Gemini · model · 1.2 s" for a model answer, "Offline helper ·
 * the server's reason" for the deterministic twin, in two styles that differ by words and mark, not colour
 * alone; "No AI was used: the shield stopped this message…" for a message the shield blocked.
 * Boundary: words come from lib/provenance.ts; e2e finds the badge by its
 * `badge--gemini` / `badge--offline` class, so keep those names.
 */
import type { ReactElement } from 'react';
import type { Provenance, ProvenanceSource } from '../../core/schemas/index.js';
import { SHIELD_STOPPED_WORDS, provenanceWords } from '../lib/provenance.js';

/** A decorative mark per writer; the words beside it say the same thing. */
const SOURCE_MARKS: Readonly<Record<ProvenanceSource, string>> = {
  gemini: '✦',
  offline: '◇',
};

export interface ProvenanceBadgeProps {
  readonly provenance: Provenance;
  /** What the job did, in the past tense: "Planned", "Built", "Checked". */
  readonly verb: string;
  /** True for a message the shield stopped before any model saw it. */
  readonly blocked?: boolean;
}

export function ProvenanceBadge({ provenance, verb, blocked }: ProvenanceBadgeProps): ReactElement {
  return (
    <p className={`badge badge--${provenance.source}`}>
      <span aria-hidden="true">{SOURCE_MARKS[provenance.source]}</span>
      <span>{blocked === true ? SHIELD_STOPPED_WORDS : provenanceWords(provenance, verb)}</span>
    </p>
  );
}
