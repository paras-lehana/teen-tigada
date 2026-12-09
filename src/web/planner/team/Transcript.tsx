/**
 * The live transcript: one entry per agent answer, newest at the bottom, drawn as a timeline.
 *
 * Responsibility: say what each agent did in one plain sentence, show who wrote it (the
 * provenance badge on every turn) and let the reader open the detail. A review that sent the plan
 * back, approved it or stopped gets a moment class and a decorative rubber stamp; the stamp's
 * word is drawn by CSS from `data-stamp` and the stamp is aria-hidden, because the summary
 * sentence already says the same thing (and text queries for "Approved" stay unique). The list
 * is a polite live region that is in the page from the first render, so each new turn is
 * announced without moving focus. Boundary: display only; the turns, their sentences and each
 * review's outcome come from turns.ts.
 */
import type { ReactElement } from 'react';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { AgentAvatar } from './AgentAvatar.js';
import { AGENTS } from '../labels.js';
import { TurnDetails } from './TurnDetails.js';
import type { ReviewOutcome, Turn } from '../turns.js';

const STAMP_WORDS: Readonly<Record<ReviewOutcome, string>> = {
  'sent-back': 'Sent back',
  approved: 'Approved',
  stopped: 'Stopped',
};

/**
 * Which moment a turn marks, if any (only the Devil's Advocate's reviews do).
 * @example
 * momentOf(advocateTurn(response, 0, true)); // 'sent-back'
 */
function momentOf(turn: Turn): ReviewOutcome | undefined {
  return turn.details.kind === 'review' ? turn.details.outcome : undefined;
}

export interface TranscriptProps {
  readonly turns: readonly Turn[];
}

export function Transcript({ turns }: TranscriptProps): ReactElement {
  return (
    <ol className="transcript plain-list" role="list" aria-live="polite" aria-relevant="additions">
      {turns.map((turn) => {
        const moment = momentOf(turn);
        const momentClass = moment === undefined ? '' : ` turn--${moment}`;
        return (
          <li key={turn.id} className={`turn turn--${turn.agent}${momentClass}`}>
            <span className="turn__node">
              <AgentAvatar agent={turn.agent} />
            </span>
            <div className="turn__body">
              {moment === undefined ? null : (
                <span
                  className={`stamp stamp--${moment}`}
                  data-stamp={STAMP_WORDS[moment]}
                  aria-hidden="true"
                />
              )}
              <p className="turn__summary">
                <strong>{turn.summary}</strong>
              </p>
              <ProvenanceBadge provenance={turn.provenance} verb={AGENTS[turn.agent].verb} />
              <TurnDetails details={turn.details} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
