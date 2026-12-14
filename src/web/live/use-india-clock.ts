/**
 * India's date and clock time that moves on by itself, for the event clock on the guest page
 * and the dashboard.
 *
 * Responsibility: read India's date and HH:MM now, and again every LIVE_CLOCK_TICK_MS, so "now"
 * and "next" change on their own while the page stays open. Boundary: reading only; which block
 * is on is core's live-clock.ts.
 */
import { useEffect, useState } from 'react';
import type { ZonedParts } from '../../core/dates.js';
import { indiaNow } from '../lib/india-time.js';

/** Half a minute: a block's change shows within 30 s, and the page does almost no work. */
export const LIVE_CLOCK_TICK_MS = 30_000;

/**
 * India's date and time, refreshed every half minute.
 * @example
 * const { date, clock } = useIndiaClock(); // { date: '2026-12-14', clock: '13:20' }
 */
export function useIndiaClock(): ZonedParts {
  const [now, setNow] = useState<ZonedParts>(() => indiaNow());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(indiaNow());
    }, LIVE_CLOCK_TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}
