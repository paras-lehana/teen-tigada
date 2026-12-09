/**
 * Small inline portraits of the three agents.
 *
 * Responsibility: a bulb-headed Mastermind, a Workhorse with a mane and a Devil's Advocate with
 * horns, drawn with SVG attributes and class names only (no style attributes, so the strict CSP
 * holds) in the agent's own token colour. Boundary: decorative; the agent's name always appears
 * in words beside it, so the picture is hidden from assistive technology.
 */
import type { ReactElement } from 'react';
import type { AgentId } from '../labels.js';

const PORTRAITS: Readonly<Record<AgentId, ReactElement>> = {
  mastermind: (
    <>
      <circle className="avatar__line" cx="24" cy="20" r="10" />
      <path className="avatar__line" d="M20 32h8M21 36h6" />
      <path className="avatar__line" d="M24 5v3M10 12l2 2M38 12l-2 2" />
      <path className="avatar__line" d="M20 22l4-5 4 5" />
    </>
  ),
  workhorse: (
    <>
      <path className="avatar__ink" d="M14 38V24l7-13 5 4 8 3 3 11-7 3v6z" />
      <path className="avatar__line" d="M14 24l-4 4M21 11l-3 9" />
      <circle className="avatar__eye" cx="28" cy="20" r="2" />
    </>
  ),
  advocate: (
    <>
      <path className="avatar__ink" d="M11 6l9 8h-8zM37 6l-9 8h8z" />
      <circle className="avatar__line" cx="24" cy="27" r="12" />
      <circle className="avatar__ink" cx="19" cy="24" r="1.8" />
      <circle className="avatar__ink" cx="29" cy="24" r="1.8" />
      <path className="avatar__line" d="M18 31q6 5 12 0" />
    </>
  ),
};

export interface AgentAvatarProps {
  readonly agent: AgentId;
}

export function AgentAvatar({ agent }: AgentAvatarProps): ReactElement {
  return (
    <svg
      className={`avatar avatar--${agent}`}
      viewBox="0 0 48 48"
      width="48"
      height="48"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="avatar__disc" cx="24" cy="24" r="23" />
      {PORTRAITS[agent]}
    </svg>
  );
}
