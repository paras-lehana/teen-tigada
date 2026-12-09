/**
 * The example job's answer (delete or adapt at 09:45): headline, key points, who wrote it, and
 * a "Why this?" disclosure.
 *
 * Responsibility: show the summary with its provenance badge, explain how it was made and what
 * was hidden before the AI saw the text, and move focus to the result heading when a new answer
 * arrives (so keyboard and screen-reader users land on it). Boundary: display only; every word
 * of the summary arrives checked against core's schema.
 */
import { type ReactElement, useEffect, useId, useRef } from 'react';
import type { SummariseResponse } from '../../core/schemas/index.js';
import { ProvenanceBadge } from '../components/ProvenanceBadge.js';
import { redactionSentence } from '../lib/privacy-words.js';
import { provenanceWords } from '../lib/provenance.js';

const VERB = 'Summarised';

export interface SummaryResultProps {
  readonly response: SummariseResponse;
}

export function SummaryResult({ response }: SummaryResultProps): ReactElement {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const { summary, provenance, redactions } = response;

  useEffect(() => {
    heading.current?.focus();
  }, [response]);

  return (
    <article className="card result stack" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>
        Summary
      </h2>
      <ProvenanceBadge provenance={provenance} verb={VERB} />
      <p>
        <strong>{summary.headline}</strong>
      </p>
      <ul>
        {summary.points.map((point, index) => (
          <li key={`${String(index)}:${point}`}>{point}</li>
        ))}
      </ul>
      <details className="why">
        <summary>Why this?</summary>
        <ul>
          <li>Written by: {provenanceWords(provenance, VERB)}.</li>
          <li>{redactionSentence(redactions)}</li>
          <li>
            The AI proposes a headline and key points from your text alone. Code then checks the
            shape and that every number it states appears in your text. If a check fails or the AI
            is unavailable, the offline helper picks the key sentences from your text instead.
          </li>
        </ul>
      </details>
    </article>
  );
}
