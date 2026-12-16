/**
 * The kit's messages: the WhatsApp invite, and the sponsor email with its tiers.
 *
 * Responsibility: show each text as it will be sent (line breaks kept), with Copy, a WhatsApp
 * share link for the invite and a mail link for the email; the three sponsor tiers in rupees
 * with their perks, for a public event only (a private one gets core's one-line note instead).
 * Boundary: display only; the texts are core's event kit, the links are core's google-links.ts
 * and share-text.ts.
 */
import type { ReactElement } from 'react';
import { formatInr } from '../../../core/format.js';
import { whatsappShareLink } from '../../../core/integrations/google-links.js';
import { type EventKit, SPONSOR_PRIVATE_NOTE } from '../../../core/tools/event-kit.js';
import { WhatsAppLogo } from '../../components/WhatsAppLogo.js';
import { CopyButton, NewTabLink } from './KitActions.js';
import { emailText, mailtoLink } from './share-text.js';

export interface KitPartProps {
  readonly kit: EventKit;
  readonly onNotice: (message: string) => void;
}

export function InvitePart({ kit, onNotice }: KitPartProps): ReactElement {
  return (
    <details className="kit-part">
      <summary className="kit-part__title">Invite for WhatsApp</summary>
      <p className="kit-text">{kit.invite}</p>
      <div className="button-row">
        <CopyButton
          text={kit.invite}
          label="Copy invite"
          copied="Invite copied."
          onNotice={onNotice}
          primary
        />
        <NewTabLink href={whatsappShareLink(kit.invite)}>
          <WhatsAppLogo />
          Share on WhatsApp
        </NewTabLink>
      </div>
    </details>
  );
}

export function SponsorPart({ kit, onNotice }: KitPartProps): ReactElement {
  const { sponsorEmail, sponsorTiers } = kit;
  if (!kit.sponsored) return <p className="kit-text">{SPONSOR_PRIVATE_NOTE}</p>;
  return (
    <details className="kit-part">
      <summary className="kit-part__title">Sponsor email and tiers</summary>
      <p className="kit-text">
        <strong>Subject: {sponsorEmail.subject}</strong>
      </p>
      <p className="kit-text">{sponsorEmail.body}</p>
      <div className="button-row">
        <CopyButton
          text={emailText(sponsorEmail)}
          label="Copy email"
          copied="Sponsor email copied."
          onNotice={onNotice}
          primary
        />
        <a className="button button--secondary" href={mailtoLink(sponsorEmail)}>
          Open in your mail app
        </a>
      </div>
      <ul className="kit-tiers plain-list" role="list" aria-label="Sponsor tiers">
        {sponsorTiers.map((tier) => (
          <li key={tier.name} className={`kit-tier kit-tier--${tier.name.toLowerCase()}`}>
            <p className="kit-tier__head">
              <strong>{tier.name}</strong>{' '}
              <span className="kit-tier__amount">{formatInr(tier.amount)}</span>
            </p>
            <p className="kit-tier__perks">{tier.perks}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}
