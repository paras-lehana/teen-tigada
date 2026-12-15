/**
 * "Carry on anywhere": the plan's ID and the ways to open it somewhere else.
 *
 * Responsibility: show the ID and whether the plan is saved; one press to continue on WhatsApp
 * (the message is filled in, the reader picks the chat), copy the ID or copy the link; say who can
 * open it and until when it is kept, and delete it from the server. Nothing shows for a sample or
 * outside the app's session. Boundary: display and the three actions; saving is use-plan-sync.ts's.
 */
import { type ReactElement, useId } from 'react';
import { whatsappShareLink } from '../../core/integrations/google-links.js';
import { continueMessage, planLink } from '../../core/plans/plan-id.js';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import type { EventDetails } from '../../core/schemas/index.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { Button } from '../components/Button.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { useOptionalPlannerSession } from '../planner/planner-session.js';
import { CopyButton } from '../toolkit/b/KitActions.js';
import { WhatsAppLogo } from '../components/WhatsAppLogo.js';
import type { SaveStatus } from './plan-sync.js';

const SAVE_STATUS_WORDS: Readonly<Record<SaveStatus, string>> = {
  off: 'Saving…',
  saving: 'Saving…',
  saved: 'Saved',
  failed: 'Not saved online just now. Your plan is safe on this page.',
  gone: 'Not on our server any more. Your plan is still on this page.',
};
export const DELETED_NOTICE = 'Deleted from our server. The plan stays on this page.';
const DELETE_FAILED_NOTICE = 'Deleting did not work just now. Please try again.';

function titleOf(event: EventDetails): string {
  return `${EVENT_TYPE_LABELS[event.eventType]}, ${indianDate(event.date)}`;
}

export interface PlanIdBarProps {
  /** h3 inside the plan, h2 on the dashboard. */
  readonly headingLevel: 2 | 3;
  readonly onNotice: (words: string) => void;
}

export function PlanIdBar({ headingLevel, onNotice }: PlanIdBarProps): ReactElement | null {
  const headingId = useId();
  const session = useOptionalPlannerSession();
  const result = session?.state.result;
  if (session === null || result === undefined || result.sample === true) return null;
  const { id, status, keptUntil, retry, remove } = session.saved;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const site = window.location.origin;

  async function forget(): Promise<void> {
    onNotice((await remove()) ? DELETED_NOTICE : DELETE_FAILED_NOTICE);
  }

  return (
    <section
      id={ELEMENT_IDS.planId}
      className="card plan-id no-print"
      aria-labelledby={headingId}
      data-status={status}
    >
      <div className="plan-id__line">
        <Heading id={headingId}>Carry on anywhere</Heading>
        <p>
          Plan ID <strong className="plan-id__code">{id ?? '…'}</strong>{' '}
          <span className="plan-id__status">{SAVE_STATUS_WORDS[status]}</span>
        </p>
      </div>
      {id === undefined ? null : (
        <div className="button-row">
          <a
            className="button button--primary"
            href={whatsappShareLink(continueMessage(id, titleOf(result.event), site))}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppLogo />
            Continue on WhatsApp
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          <CopyButton text={id} label="Copy ID" copied="Plan ID copied." onNotice={onNotice} />
          <CopyButton
            text={planLink(id, site)}
            label="Copy link"
            copied="Plan link copied."
            onNotice={onNotice}
          />
        </div>
      )}
      {status === 'failed' || status === 'gone' ? (
        <div>
          <Button onClick={retry}>
            {status === 'gone' ? 'Save it again' : 'Try saving again'}
          </Button>
        </div>
      ) : null}
      {id === undefined ? null : (
        <details className="plan-id__more">
          <summary>How it works, and who can open it</summary>
          <p>
            On WhatsApp, pick the group where Trishund is and send the message: Trishund opens this
            plan there. On another phone or computer, type the ID on this site. It is one plan, so a
            change on one side shows up on the other within seconds.
          </p>
          <p>
            Anyone with the ID can open and change the plan, so share it only with your team.
            {keptUntil === undefined ? null : ` We keep it until ${indianDate(keptUntil)}.`}
          </p>
          <p>
            Deleting removes the plan and its earlier versions at once; our nightly backups drop it
            as they are replaced.
          </p>
          <Button onClick={forget}>Delete it from our server</Button>
        </details>
      )}
    </section>
  );
}
