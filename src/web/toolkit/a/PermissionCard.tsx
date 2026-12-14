/**
 * One permission an event probably needs, with a first-draft letter asking for it.
 *
 * Responsibility: the permission's title, how sure the check is (Verified, Likely or Unverified,
 * in the engine's own words with an icon), why it applies, who grants it, the rule or page it
 * rests on when there is one, and a closed disclosure with the Workhorse's draft letter, Copy and
 * Download (.txt). Boundary: display only; which permissions apply is core's reality check and
 * the letter is core's permissionLetter.
 */
import { type ReactElement, useMemo } from 'react';
import { PRODUCT } from '../../../core/product.js';
import type { EventDetails, EventPlan } from '../../../core/schemas/index.js';
import {
  type Requirement,
  type RequirementStatus,
  STATUS_WORDS,
  permissionLetter,
} from '../../../core/tools/reality/reality-check.js';
import { ShareActions } from '../ShareActions.js';
import { ToolIcon, type ToolIconName } from '../ToolIcon.js';

/** How sure the check is: a label and an icon before the words core's reality check uses. */
const STATUS_TAGS: Readonly<Record<RequirementStatus, { label: string; icon: ToolIconName }>> = {
  verified: { label: 'Verified', icon: 'check' },
  likely_required: { label: 'Likely', icon: 'info' },
  unverified: { label: 'Unverified', icon: 'alert' },
};

export interface PermissionCardProps {
  readonly requirement: Requirement;
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly onNotice: (message: string) => void;
}

export function PermissionCard({
  requirement,
  event,
  plan,
  onNotice,
}: PermissionCardProps): ReactElement {
  const { id, title, why, authority, status, source } = requirement;
  const letter = useMemo(() => permissionLetter(event, id, {}, plan), [event, id, plan]);
  const tag = STATUS_TAGS[status];
  return (
    <li className="tool-card permission">
      <p className="tool-card__title">{title}</p>
      <p>
        <span className={`tag permission__tag permission__tag--${status}`}>
          <ToolIcon name={tag.icon} />
          {`${tag.label}: ${STATUS_WORDS[status]}`}
        </span>
      </p>
      <p>{why}</p>
      <p className="permission__who">
        <strong>Who grants it:</strong> {authority}
      </p>
      {source === undefined ? null : (
        <p className="tool-source">
          Source:{' '}
          <a href={source.url} target="_blank" rel="noopener noreferrer">
            {source.label}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
      )}
      <details className="permission__letter">
        <summary>Draft letter for this permission</summary>
        <p className="tool-lead">
          The Workhorse&apos;s first draft. Fill in the [bracketed] parts before you send it.
        </p>
        <pre className="tool-pre">{letter}</pre>
        <ShareActions
          text={letter}
          what={`the letter for ${title.toLowerCase()}`}
          onNotice={onNotice}
          filename={`${PRODUCT.slug}-${id.replaceAll('_', '-')}-letter.txt`}
        />
      </details>
    </li>
  );
}
