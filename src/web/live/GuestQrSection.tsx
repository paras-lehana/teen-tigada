/**
 * "Guest QR for the venue", in the Event kit tab: one press makes the event live for guests.
 *
 * Responsibility: say what guests get and what the QR carries (the event, the date and the
 * timings; never the budget, the notes or the checklist); make a live event on the server on
 * the first press and remember its id and organiser key on this device for this plan; then show
 * the QR card for a link that follows the plan as it is edited, and the dashboard link. Boundary:
 * the facts are core's guestFactsFrom, the link guest-link.ts's, the call live-api.ts's.
 */
import { type ReactElement, useId, useMemo, useState } from 'react';
import { guestFactsFrom } from '../../core/live/guest-facts.js';
import type { LiveEventReply } from '../../core/live/live-contracts.js';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { Button } from '../components/Button.js';
import { ErrorNotice } from '../components/ErrorNotice.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { GuestQrCard } from './GuestQrCard.js';
import { REPORT_KEEPING_WORDS } from './GuestReport.js';
import { guestLink } from './guest-link.js';
import { createLiveEvent } from './live-api.js';
import { rememberLive, rememberedLive } from './live-memory.js';

export interface GuestQrSectionProps {
  readonly result: TrioResult;
  /** The event's name from the kit's options; empty when none was typed. */
  readonly name: string;
  readonly onNotice: (message: string) => void;
}

interface MadeLive extends Pick<TrioResult['event'], 'eventType' | 'date'> {
  readonly live: LiveEventReply;
}

export function GuestQrSection({ result, name, onNotice }: GuestQrSectionProps): ReactElement {
  const headingId = useId();
  const { event, plan } = result;
  // What this section made, with the event it was made for (a new run may plan another event).
  const [made, setMade] = useState<MadeLive | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const facts = useMemo(() => guestFactsFrom(event, plan, name), [event, plan, name]);
  const known =
    made?.eventType === event.eventType && made.date === event.date
      ? made.live
      : rememberedLive(event);

  async function make(): Promise<void> {
    setBusy(true);
    setError(undefined);
    const reply = await createLiveEvent();
    setBusy(false);
    if (!reply.ok) {
      setError(reply.error.message);
      return;
    }
    rememberLive(event, reply.value);
    setMade({ eventType: event.eventType, date: event.date, live: reply.value });
    onNotice('Guest QR ready.');
  }

  return (
    <section id={ELEMENT_IDS.guestQr} className="guest-qr stack" aria-labelledby={headingId}>
      <h3 id={headingId}>Guest QR for the venue</h3>
      <p>
        Put one QR at the gate and on the tables. Guests see what is on now and next, ask about the
        day, send you a suggestion, and tell you when a dustbin is full or a washroom needs
        cleaning. The QR carries only the event, the date and the timings, never the budget, your
        notes or the checklist.
      </p>
      {known === undefined ? (
        <div>
          <Button variant="primary" busy={busy} onClick={make}>
            Make the guest QR
          </Button>
        </div>
      ) : (
        <GuestQrCard
          link={guestLink(window.location.origin, known.guestId, facts)}
          title={facts.name ?? EVENT_TYPE_LABELS[facts.kind]}
          onNotice={onNotice}
        />
      )}
      {error === undefined ? null : <ErrorNotice message={error} onRetry={make} />}
      <p className="guest-qr__note">{REPORT_KEEPING_WORDS}</p>
    </section>
  );
}
