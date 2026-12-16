/**
 * The dashboard's guest messages: what guests suggest or say needs fixing, newest first.
 *
 * Responsibility: find this device's live event for the plan, show its reports (kind, India time,
 * the guest's words) refreshed every 15 seconds, open counts by kind announced politely, a
 * "Mark done" that hides a report on this device, and, for a message the plan can act on ("please
 * extend the games to 8 pm"), "See what it changes", which asks the box above; with no guest QR
 * yet, say where to make one.
 * Boundary: display and the hidden set; polling is use-live-reports.ts's, the store the server's.
 */
import { type ReactElement, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { INDIA_TIME_ZONE, zonedParts } from '../../core/dates.js';
import { countOf } from '../../core/format.js';
import type { LiveReport } from '../../core/live/live-contracts.js';
import { REPORT_KINDS, REPORT_KIND_LABELS, type ReportKind } from '../../core/live/report-words.js';
import type { EventDetails } from '../../core/schemas/index.js';
import { clockWords } from '../../core/tools/plan-words.js';
import { Button } from '../components/Button.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { REPORT_KEEPING_WORDS } from './GuestReport.js';
import { rememberedLive } from './live-memory.js';
import { useLiveReports } from './use-live-reports.js';

export interface ReportsFeedProps {
  readonly event: EventDetails;
  readonly onNotice: (message: string) => void;
  /** True when the plan can act on a message's words. */
  readonly actsOn: (words: string) => boolean;
  /** Puts a message's words to "Something happened?". */
  readonly onAct: (words: string) => void;
}

/** Plain messages first, then each problem: "3 open: 2 messages, 1 Dustbin full." */
function countsLine(open: readonly LiveReport[]): string {
  if (open.length === 0) return 'No open reports.';
  const countFor = (kind: ReportKind): number =>
    open.filter((report) => report.kind === kind).length;
  const messages = countFor('message');
  const problems = REPORT_KINDS.flatMap((kind) => {
    const count = kind === 'message' ? 0 : countFor(kind);
    return count === 0 ? [] : [`${String(count)} ${REPORT_KIND_LABELS[kind]}`];
  });
  const parts = messages === 0 ? problems : [countOf(messages, 'message'), ...problems];
  return `${String(open.length)} open: ${parts.join(', ')}.`;
}

/** When a report was filed, on India's clock ("1:05 PM"). */
function timeOf(report: LiveReport): string {
  return clockWords(zonedParts(report.at, INDIA_TIME_ZONE).clock);
}

export function ReportsFeed({ event, onNotice, actsOn, onAct }: ReportsFeedProps): ReactElement {
  const headingId = useId();
  const live = rememberedLive(event);
  const { reports, problem } = useLiveReports(live?.guestId, live?.organiserKey);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const open = (reports ?? []).filter((report) => !done.has(report.id));

  return (
    <section className="card live-reports stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Guest messages</h2>
      {live === undefined ? (
        <p>
          No guest QR for this plan on this device yet.{' '}
          <Link to={`/#${ELEMENT_IDS.guestQr}`}>Make the guest QR</Link> and put it up at the venue;
          what guests suggest or report shows here.
        </p>
      ) : (
        <>
          <p>New messages show here within 15 seconds. {REPORT_KEEPING_WORDS}</p>
          {problem === undefined ? null : (
            <p className="live-reports__problem" role="alert">
              {problem}
            </p>
          )}
          <p className="live-reports__counts" aria-live="polite">
            {reports === undefined ? 'Reading the messages…' : countsLine(open)}
          </p>
          <ul className="live-reports__list plain-list" role="list">
            {open.map((report) => (
              <li key={report.id} className="live-report">
                <p className="live-report__head">
                  <strong>{REPORT_KIND_LABELS[report.kind]}</strong>
                  <span>{timeOf(report)}</span>
                </p>
                {report.text === REPORT_KIND_LABELS[report.kind] ? null : <p>{report.text}</p>}
                {actsOn(report.text) ? (
                  <Button onClick={() => onAct(report.text)}>See what it changes</Button>
                ) : null}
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
