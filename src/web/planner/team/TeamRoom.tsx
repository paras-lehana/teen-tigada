/**
 * The team room: the three agents, who is working now, and the transcript of what they said.
 *
 * Responsibility: show the Mastermind, the Workhorse and the Devil's Advocate side by side with
 * the working one highlighted, a busy state (with the slow-model hint) while a call is out, the
 * transcript, and a failure with a retry that keeps the turns so far. Before a run, the empty
 * state carries a decorative triangle of the three agents' dots (aria-hidden, drawn by
 * team-empty.css); the `team-room--<status>` class lets a phone shrink the cards once a run
 * starts (team-status.css), so the busy line stays on screen under the button. Boundary: display only; the run and its state come from use-trio.ts.
 */
import { type ReactElement, useId } from 'react';
import { EmptyState } from '../../components/EmptyState.js';
import { ErrorNotice } from '../../components/ErrorNotice.js';
import { LoadingState } from '../../components/LoadingState.js';
import { AGENT_IDS, AGENTS, type AgentId, SUBMIT_LABEL } from '../labels.js';
import type { TrioState } from '../use-trio.js';
import { AgentCard, type AgentStatus } from './AgentCard.js';
import { Transcript } from './Transcript.js';

/** What the busy state adds once a model is slower than usual (the server then falls back). */
const AGENT_SLOW_HINT =
  'An AI model is slow right now. If it stays slow, the offline helper answers in its place, so the plan still arrives.';

function statusOf(agent: AgentId, state: TrioState): AgentStatus {
  if (state.active === agent) return 'working';
  return state.turns.some((turn) => turn.agent === agent) ? 'done' : 'waiting';
}

export interface TeamRoomProps {
  readonly state: TrioState;
  readonly onRetry: () => void;
}

export function TeamRoom({ state, onRetry }: TeamRoomProps): ReactElement {
  const headingId = useId();
  const { active, turns } = state;
  return (
    <section
      className={`card team-room team-room--${state.status} stack`}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>Your team</h2>
      <div className="agent-row-wrap">
        <ul className="agent-row plain-list" role="list">
          {AGENT_IDS.map((agent) => (
            <AgentCard key={agent} agent={agent} status={statusOf(agent, state)} />
          ))}
        </ul>
      </div>
      {state.status === 'idle' ? (
        <EmptyState title="The team is waiting for your event.">
          <span className="team-empty-art" aria-hidden="true">
            {AGENT_IDS.map((agent) => (
              <span key={agent} className={`team-empty-art__dot team-empty-art__dot--${agent}`} />
            ))}
          </span>
          <p>{`Fill in the form or try a sample, then press ${SUBMIT_LABEL}.`}</p>
        </EmptyState>
      ) : null}
      {state.status === 'done' && turns.length === 0 ? (
        <p>
          This plan was opened without a new run. Press {SUBMIT_LABEL} to set the team to work
          again.
        </p>
      ) : null}
      {active === null ? null : (
        <LoadingState key={active} label={AGENTS[active].busy} slowHint={AGENT_SLOW_HINT} />
      )}
      <Transcript turns={turns} />
      {state.error === undefined ? null : <ErrorNotice message={state.error} onRetry={onRetry} />}
    </section>
  );
}
