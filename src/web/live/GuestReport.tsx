/**
 * "Report a problem": a guest tells the organisers that something at the venue needs fixing.
 *
 * Responsibility: quick choices (Dustbin full, Washroom needs cleaning, Water or food ran out, Too
 * loud, Something broken, Other; the chosen one marked by aria-pressed, a tick and a thicker
 * edge, not colour alone), optional details, one send, and a polite confirmation; it says how
 * long reports are kept and asks for no names or numbers. Without a live event's id (an old or
 * cut link) it says to tell a volunteer instead. Boundary: the server screens, redacts and keeps
 * the report (/api/live/events/:guestId/reports).
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import { LIVE_EVENT_TTL_DAYS, MAX_REPORT_CHARS } from '../../core/live/live-contracts.js';
import { REPORT_KINDS, REPORT_KIND_LABELS, type ReportKind } from '../../core/live/report-words.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { ToolIcon } from '../toolkit/ToolIcon.js';
import { sendReport } from './live-api.js';

/** Said wherever reports are mentioned, so the promise is the same everywhere. */
export const REPORT_KEEPING_WORDS = `Reports are kept on our server for up to ${String(LIVE_EVENT_TTL_DAYS)} days, and a server update clears them.`;

export interface GuestReportProps {
  readonly guestId: string | undefined;
}

export function GuestReport({ guestId }: GuestReportProps): ReactElement {
  const headingId = useId();
  const detailsId = useId();
  const [kind, setKind] = useState<ReportKind | undefined>(undefined);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [pickFirst, setPickFirst] = useState(false);
  const [sent, setSent] = useState('');

  async function send(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (guestId === undefined) return;
    if (kind === undefined) {
      setPickFirst(true);
      return;
    }
    const text = details.trim();
    setBusy(true);
    setError(undefined);
    const filed = await sendReport(guestId, { kind, ...(text === '' ? {} : { text }) });
    setBusy(false);
    if (!filed.ok) {
      setError(filed.error.message);
      return;
    }
    setSent(`Sent to the organisers: ${REPORT_KIND_LABELS[kind]}. Thank you!`);
    setKind(undefined);
    setDetails('');
  }

  return (
    <section className="card guest-report stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Report a problem</h2>
      {guestId === undefined ? (
        <p>
          This link cannot send reports to the organisers. Please tell a volunteer at the venue.
        </p>
      ) : (
        <form className="guest-report__form stack" onSubmit={send} noValidate>
          <p>
            Tell the organisers when something needs fixing. Please do not add names or phone
            numbers. {REPORT_KEEPING_WORDS}
          </p>
          <div className="tool-chips" role="group" aria-label="What is wrong?">
            {REPORT_KINDS.map((each) => (
              <button
                key={each}
                type="button"
                className="tool-chip"
                aria-pressed={kind === each}
                onClick={() => {
                  setKind(each);
                  setPickFirst(false);
                  setSent('');
                }}
              >
                {kind === each ? <ToolIcon name="check" /> : null}
                {REPORT_KIND_LABELS[each]}
              </button>
            ))}
          </div>
          {pickFirst ? (
            <p className="field__error" role="alert">
              Pick what is wrong first.
            </p>
          ) : null}
          <Field
            id={detailsId}
            label="Details (optional)"
            hint="Where it is, in a few words."
            error={error}
          >
            {(control) => (
              <textarea
                {...control}
                rows={2}
                maxLength={MAX_REPORT_CHARS}
                value={details}
                onChange={(change) => setDetails(change.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" busy={busy}>
            Send to the organisers
          </Button>
        </form>
      )}
      <p className="guest-report__sent" role="status" aria-live="polite">
        {sent}
      </p>
    </section>
  );
}
