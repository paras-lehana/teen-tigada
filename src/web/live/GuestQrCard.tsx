/**
 * The guest QR itself: the code, the link's actions, and a print sheet for the venue.
 *
 * Responsibility: draw the guest link's QR code (or say why there is none), offer Copy link,
 * Open the guest page, Print (a sheet with only the big code, the event's name and "Scan for
 * timings and help") and the event-day dashboard. Boundary: display; the link is guest-link.ts's,
 * the drawing and the print sheet the passport's (toolkit/b).
 */
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button.js';
import { CopyButton, NewTabLink } from '../toolkit/b/KitActions.js';
import { PrintSheet, usePrintSheet } from '../toolkit/b/PrintSheet.js';
import { QR_NOT_LOADED, QrCode } from '../toolkit/b/QrCode.js';
import { type GuestQrState, LIVE_PATH, useGuestQr } from './guest-link.js';

export interface GuestQrCardProps {
  readonly link: string;
  /** The event's name, or its kind when it has none. */
  readonly title: string;
  readonly onNotice: (message: string) => void;
}

interface QrStateProps {
  readonly qr: GuestQrState | null;
  readonly title: string;
}

/** Drawn once in the card and shown twice, so the print sheet never waits for a drawing. */
function QrState({ qr, title }: QrStateProps): ReactElement {
  if (qr === null) return <p className="guest-qr__note">Making the QR code…</p>;
  if (qr === QR_NOT_LOADED) {
    return (
      <p className="guest-qr__note">
        The QR code could not load; check the connection. Copy link still works.
      </p>
    );
  }
  if (qr === undefined) {
    return (
      <p className="guest-qr__note">
        This day’s plan is too long for one QR code a phone can read. Copy the link and share it
        instead.
      </p>
    );
  }
  return <QrCode drawing={qr} label={`QR code of the guest page for ${title}`} />;
}

export function GuestQrCard({ link, title, onNotice }: GuestQrCardProps): ReactElement {
  const { printing, print } = usePrintSheet();
  const qr = useGuestQr(link);
  return (
    <div className="guest-qr__card stack">
      <figure className="guest-qr__figure">
        <QrState qr={qr} title={title} />
        <figcaption className="guest-qr__note">
          Guests scan it to see the timings, ask what is on, and tell you when something needs
          fixing.
        </figcaption>
      </figure>
      <div className="button-row">
        <Button variant="primary" onClick={print}>
          Print the guest QR
        </Button>
        <CopyButton
          text={link}
          label="Copy guest link"
          copied="Guest link copied."
          onNotice={onNotice}
        />
        <NewTabLink href={link}>Open the guest page</NewTabLink>
      </div>
      <p>
        <Link to={LIVE_PATH}>Open the event-day dashboard</Link> to follow the clock, handle what
        goes wrong and see what guests report.
      </p>
      <PrintSheet printing={printing}>
        <div className="guest-sheet">
          <p className="guest-sheet__title">{title}</p>
          <QrState qr={qr} title={title} />
          <p className="guest-sheet__call">Scan for timings and help</p>
        </div>
      </PrintSheet>
    </div>
  );
}
