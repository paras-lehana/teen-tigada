/**
 * The dashboard's guest reports: what guests said needs fixing, newest first.
 *
 * Responsibility: find this device's live event for the plan, show its reports (kind, India time,
 * the guest's words) refreshed every 15 seconds, open counts by kind announced politely, and a
 * "Mark done" that hides a report on this device; with no guest QR yet, say where to make one.
 * Boundary: display and the hidden set; polling is use-live-reports.ts's, the store the server's.
 */
import { type ReactElement, useId, useState } from 'react';
import { INDIA_TIME_ZONE, zonedParts } from '../../core/dates.js';
import type { LiveReport } from '../../core/live/live-contracts.js';
import { REPORT_KINDS, REPORT_KIND_LABELS } from '../../core/live/report-words.js';
import type { EventDetails } from '../../core/schemas/index.js';
import { clockWords } from '../../core/tools/plan-words.js';
import { Button } from '../components/Button.js';
import { REPORT_KEEPING_WORDS } from './GuestReport.js';
import { rememberedLive } from './live-memory.js';
import { useLiveReports } from './use-live-reports.js';

export interface ReportsFeedProps {
  readonly event: EventDetails;
  readonly onNotice: (message: string) => void;
}

function countsLine(open: readonly LiveReport[]): string {
  if (open.length === 0) return 'No open reports.';
  const parts = REPORT_KINDS.flatMap((kind) => {
    const count = open.filter((report) => report.kind === kind).length;
    return count === 0 ? [] : [`${REPORT_KIND_LABELS[kind]} ${String(count)}`];
  });
  return `${String(open.length)} open: ${parts.join(', ')}.`;
}

/** When a report was filed, on India's clock ("1:05 PM"). */
function timeOf(report: LiveReport): string {
  return clockWords(zonedParts(report.at, INDIA_TIME_ZONE).clock);
}

export function ReportsFeed({ event, onNotice }: ReportsFeedProps): ReactElement {
  const headingId = useId();
  const live = rememberedLive(event);
  const { reports, problem } = useLiveReports(live?.guestId, live?.organiserKey);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const open = (reports ?? []).filter((report) => !done.has(report.id));

  return (
    <section className="card live-reports stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Guest reports</h2>
      {live === undefined ? (
        <p>
          No guest QR for this plan on this device yet. Make one in the Event kit tab under your
          plan and put it up at the venue; what guests report shows here.
        </p>
      ) : (
        <>
          <p>New reports show here within 15 seconds. {REPORT_KEEPING_WORDS}</p>
          {problem === undefined ? null : (
            <p className="live-reports__problem" role="alert">
              {problem}
            </p>
          )}
          <p className="live-reports__counts" aria-live="polite">
            {reports === undefined ? 'Reading the reports…' : countsLine(open)}
          </p>
          <ul className="live-reports__list plain-list" role="list">
            {open.map((report) => (
              <li key={report.id} className="live-report">
                <p className="live-report__head">
                  <strong>{REPORT_KIND_LABELS[report.kind]}</strong>
                  <span>{timeOf(report)}</span>
                </p>
                {report.text === REPORT_KIND_LABELS[report.kind] ? null : <p>{report.text}</p>}
                <Button
                  onClick={() => {
                    setDone((was) => new Set([...was, report.id]));
                    onNotice(`Marked done: ${REPORT_KIND_LABELS[report.kind]}.`);
                  }}
                >
                  Mark done
                  <span className="visually-hidden">
                    : {REPORT_KIND_LABELS[report.kind]}, {timeOf(report)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
