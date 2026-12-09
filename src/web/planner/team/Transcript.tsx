/**
 * The live transcript: one entry per agent answer, newest at the bottom.
 *
 * Responsibility: say what each agent did in one plain sentence, show who wrote it (the
 * provenance badge on every turn) and let the reader open the detail. The list is a polite live
 * region that is in the page from the first render, so each new turn is announced without moving
 * focus. Boundary: display only; the turns come from the run.
 */
import type { ReactElement } from 'react';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { AgentAvatar } from './AgentAvatar.js';
import { AGENTS } from '../labels.js';
import { TurnDetails } from './TurnDetails.js';
import type { Turn } from '../turns.js';

export interface TranscriptProps {
  readonly turns: readonly Turn[];
}

export function Transcript({ turns }: TranscriptProps): ReactElement {
  return (
    <ol className="transcript plain-list" role="list" aria-live="polite" aria-relevant="additions">
      {turns.map((turn) => (
        <li key={turn.id} className={`turn turn--${turn.agent}`}>
          <AgentAvatar agent={turn.agent} />
          <div className="turn__body">
            <p className="turn__summary">
              <strong>{turn.summary}</strong>
            </p>
            <ProvenanceBadge provenance={turn.provenance} verb={AGENTS[turn.agent].verb} />
            <TurnDetails details={turn.details} />
          </div>
        </li>
      ))}
    </ol>
  );
}
