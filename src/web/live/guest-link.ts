/**
 * The guest page's link and its QR code.
 *
 * Responsibility: write the link a guest QR carries (/guest, the live event's id in `e`, the
 * guest-safe facts packed in the fragment, which browsers never send to a server), read the id
 * back from a guest page's address, and draw a link's QR code with the passport's encoder,
 * saying when it could not load. Boundary: no markup; the facts' packing is core's
 * (live/guest-facts.ts), the drawing toolkit/b/QrCode.tsx's.
 */
import { useEffect, useState } from 'react';
import { type GuestFacts, packGuestFacts } from '../../core/live/guest-facts.js';
import { liveIdSchema } from '../../core/live/live-contracts.js';
import { QR_NOT_LOADED, type QrDrawing, qrDrawing } from '../toolkit/b/QrCode.js';

/** The guest page; its link opens it outside the planner's layout. */
export const GUEST_PATH = '/guest';
/** The event-day dashboard, inside the planner's layout. */
export const LIVE_PATH = '/live';
/** The query parameter that carries the live event's id. */
const EVENT_PARAM = 'e';

/**
 * The guest QR's link.
 * @example
 * guestLink('https://teen-tigada.lehana.in', guestId, facts); // 'https://…/guest?e=…#WzEsImNv…'
 */
export function guestLink(origin: string, guestId: string, facts: GuestFacts): string {
  const query = new URLSearchParams({ [EVENT_PARAM]: guestId });
  return `${origin}${GUEST_PATH}?${query.toString()}#${packGuestFacts(facts)}`;
}

/**
 * The live event's id in a guest page's query string; undefined when it is missing or malformed.
 * @example
 * guestIdIn('?e=AbC…'); // 'AbC…'
 */
export function guestIdIn(search: string): string | undefined {
  const parsed = liveIdSchema.safeParse(new URLSearchParams(search).get(EVENT_PARAM));
  return parsed.success ? parsed.data : undefined;
}

/** A link's QR code: the drawing, none (too dense for a phone), or the encoder did not load. */
export type GuestQrState = QrDrawing | undefined | typeof QR_NOT_LOADED;

interface DrawnQr {
  readonly link: string;
  readonly state: GuestQrState;
}

/**
 * The QR code of `link` once it is drawn; null while drawing (or with no link).
 * @example
 * const qr = useGuestQr(link); // null, then a drawing
 */
export function useGuestQr(link: string | undefined): GuestQrState | null {
  const [drawn, setDrawn] = useState<DrawnQr | null>(null);
  useEffect(() => {
    if (link === undefined) return undefined;
    const controller = new AbortController();
    qrDrawing(link)
      .catch(() => QR_NOT_LOADED)
      .then((state) => {
        if (!controller.signal.aborted) setDrawn({ link, state });
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [link]);
  return drawn !== null && drawn.link === link ? drawn.state : null;
}
