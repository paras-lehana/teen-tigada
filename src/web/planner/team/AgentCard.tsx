/**
 * One agent's card in the team room: portrait, name, job and what it is doing now.
 *
 * Responsibility: show waiting, working or done in words first (the state sentence), with a
 * highlighted border and animated dots for "working" as the extra cue; the animation stops under
 * prefers-reduced-motion (tokens.css). Boundary: display only; the state comes from the run.
 */
import type { ReactElement } from 'react';
import { AgentAvatar } from './AgentAvatar.js';
import { AGENTS, type AgentId } from '../labels.js';

export type AgentStatus = 'waiting' | 'working' | 'done';

const AGENT_STATUS_WORDS: Readonly<Record<AgentStatus, string>> = {
  waiting: 'Waiting for a turn',
  working: 'Working now',
  done: 'Has spoken',
};

export interface AgentCardProps {
  readonly agent: AgentId;
  readonly status: AgentStatus;
}

export function AgentCard({ agent, status }: AgentCardProps): ReactElement {
  const profile = AGENTS[agent];
  return (
    <li
      className={`agent-card agent-card--${agent} agent-card--${status}`}
      aria-current={status === 'working' ? 'step' : undefined}
    >
      <AgentAvatar agent={agent} />
      <div className="agent-card__text">
        <h3 className="agent-card__name">{profile.name}</h3>
        <p className="agent-card__role">{profile.role}</p>
        <p className="agent-card__status">
          {AGENT_STATUS_WORDS[status]}
          {status === 'working' ? (
            <span className="dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          ) : null}
        </p>
      </div>
    </li>
  );
}
