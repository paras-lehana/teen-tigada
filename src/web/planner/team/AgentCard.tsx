/**
 * One agent's card in the team room: portrait, name, job and what it is doing now.
 *
 * Responsibility: show waiting, working or done in words first (the status pill), with the
 * agent's colour band, a ringed portrait and, for "working", a breathing glow, a ripple round the
 * portrait and a shimmer bar as the extra cues; the animation stops under prefers-reduced-motion
 * (tokens.css). `data-status` mirrors the state for styling. Boundary: display only; the state
 * comes from the run.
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
      data-status={status}
      aria-current={status === 'working' ? 'step' : undefined}
    >
      <span className="agent-card__portrait">
        <AgentAvatar agent={agent} />
      </span>
      <div className="agent-card__text">
        <h3 className="agent-card__name">{profile.name}</h3>
        <p className="agent-card__role">{profile.role}</p>
        <p className="agent-card__status">{AGENT_STATUS_WORDS[status]}</p>
      </div>
      {status === 'working' ? <span className="agent-card__shimmer" aria-hidden="true" /> : null}
    </li>
  );
}
