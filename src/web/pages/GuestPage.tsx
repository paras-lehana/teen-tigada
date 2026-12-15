/**
 * The guest page, reached by scanning the venue's guest QR.
 *
 * Responsibility: read the guest-safe facts from the address's fragment and the live event's id
 * from its query, check both, and show the event's day (now, next, the plan, the guest chat and
 * "Tell the organisers"); a missing or damaged link gets a friendly explanation instead. Boundary:
 * the fragment never reaches the server; unpacking and checking are core's (live/guest-facts.ts),
 * the day's parts src/web/live's. GuestShell (no planner header, footer or assistant) holds it.
 */
import { type ReactElement, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { unpackGuestFacts } from '../../core/live/guest-facts.js';
import { PRODUCT } from '../../core/product.js';
import { GuestDay } from '../live/GuestDay.js';
import { guestIdIn } from '../live/guest-link.js';
import { usePageTitle } from '../lib/use-page-title.js';

function BrokenGuestLink({ message }: { readonly message: string }): ReactElement {
  usePageTitle('Event link not readable');
  return (
    <div className="stack reading">
      <h1>This event link could not be read</h1>
      <p>{message}</p>
      <p>
        Scan the QR code at the venue again, or ask the organisers or a volunteer for the link. The
        timings are also with the volunteers.
      </p>
      <p>
        <Link className="button button--secondary" to="/">
          Go to the {PRODUCT.name} home page
        </Link>
      </p>
    </div>
  );
}

export function GuestPage(): ReactElement {
  const { search, hash } = useLocation();
  const opened = useMemo(() => unpackGuestFacts(hash), [hash]);
  const guestId = useMemo(() => guestIdIn(search), [search]);
  return opened.ok ? (
    <GuestDay facts={opened.value} guestId={guestId} />
  ) : (
    <BrokenGuestLink message={opened.error.message} />
  );
}
