/**
 * The guest reports of one live event, read again every REPORT_POLL_MS.
 *
 * Responsibility: ask the server for the event's reports with the organiser key at once and then
 * every 15 seconds while the dashboard is open, keep the last list when one read fails, and say
 * why it failed (the event is gone, the key no longer opens it, or the network). Boundary: the
 * call is live-api.ts's; the key stays in memory and in the request's header.
 */
import { useEffect, useState } from 'react';
import type { LiveReport } from '../../core/live/live-contracts.js';
import { fetchReports } from './live-api.js';

/** A guest's report shows on the dashboard within 15 seconds. */
export const REPORT_POLL_MS = 15_000;

export interface LiveReports {
  /** Newest first; undefined until the first read answers. */
  readonly reports: readonly LiveReport[] | undefined;
  /** Why the last read failed, in words; undefined when it worked. */
  readonly problem: string | undefined;
}

const NOTHING_YET: LiveReports = { reports: undefined, problem: undefined };

/**
 * The reports of the live event `guestId`, polled with `organiserKey`.
 * @example
 * const { reports, problem } = useLiveReports(live?.guestId, live?.organiserKey);
 */
export function useLiveReports(
  guestId: string | undefined,
  organiserKey: string | undefined,
): LiveReports {
  const [state, setState] = useState<LiveReports & { readonly guestId?: string }>(NOTHING_YET);
  useEffect(() => {
    if (guestId === undefined || organiserKey === undefined) return undefined;
    const controller = new AbortController();
    const read = async (): Promise<void> => {
      const got = await fetchReports(guestId, organiserKey, controller.signal);
      if (controller.signal.aborted) return;
      setState((was) => {
        const kept = was.guestId === guestId ? was.reports : undefined;
        return got.ok
          ? { guestId, reports: got.value.reports, problem: undefined }
          : { guestId, reports: kept, problem: got.error.message };
      });
    };
    void read();
    const timer = setInterval(() => {
      void read();
    }, REPORT_POLL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [guestId, organiserKey]);
  return state.guestId === guestId ? state : NOTHING_YET;
}
