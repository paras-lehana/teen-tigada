/**
 * The "How it works" picture: the logo's elephant head, Ganpati with three trunks, one per agent.
 *
 * Responsibility: show which trunk is which agent (left: Mastermind, middle: Workhorse, right:
 * Devil's Advocate). Each trunk lights up in its agent's colour in turn, and the names sit under
 * the head in the same order. Boundary: decoration (aria-hidden); the words beside it say the
 * same thing. Motion lives in hero-art.css; under reduced motion the three rings stay lit.
 */
import type { ReactElement } from 'react';
import type { AgentId } from '../planner/labels.js';

/** The trunks, left to right, with the agent each one stands for. */
const TRUNKS: readonly {
  readonly agent: AgentId;
  readonly name: string;
  readonly place: string;
}[] = [
  { agent: 'mastermind', name: 'Mastermind', place: 'left trunk' },
  { agent: 'workhorse', name: 'Workhorse', place: 'middle trunk' },
  { agent: 'advocate', name: 'Devil’s Advocate', place: 'right trunk' },
];

export function TrunkArt(): ReactElement {
  return (
    <figure className="trunk-art" aria-hidden="true">
      <div className="trunk-art__frame">
        <img
          className="trunk-art__head"
          src="/brand/trishund-head.webp"
          width="640"
          height="640"
          alt=""
          loading="lazy"
          decoding="async"
        />
        {TRUNKS.map((trunk) => (
          <span key={trunk.agent} className={`trunk-art__spot trunk-art__spot--${trunk.agent}`}>
            <span className="trunk-art__glow" />
            <span className="trunk-art__ring" />
          </span>
        ))}
      </div>
      <ul className="trunk-art__names plain-list">
        {TRUNKS.map((trunk) => (
          <li key={trunk.agent} className={`trunk-art__name trunk-art__name--${trunk.agent}`}>
            <strong>{trunk.name}</strong>
            <span>{trunk.place}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
