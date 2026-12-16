/**
 * "Tell the organisers": a guest sends a suggestion, a request or a problem, in their own words.
 *
 * Responsibility: one message box first (nothing to pick); quick choices for things that need
 * fixing (Dustbin full, Washroom needs cleaning, Water or food ran out, Too loud, Something
 * broken, Other problem) are optional, the chosen one marked by aria-pressed, a tick and a
 * thicker edge, not colour alone; one send (a message or a choice is enough), a polite
 * confirmation; it says how long messages are kept and asks for no names or numbers. Without a
 * live event's id (an old or cut link) it says to tell a volunteer instead. Boundary: the server
 * reads the kind from the words, screens, redacts and keeps the message
 * (/api/live/events/:guestId/reports).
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
  const [empty, setEmpty] = useState(false);
  const [sent, setSent] = useState('');

  async function send(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (guestId === undefined) return;
    const text = details.trim();
    if (kind === undefined && text === '') {
      setEmpty(true);
      return;
    }
    setBusy(true);
    setError(undefined);
    const filed = await sendReport(guestId, {
      ...(kind === undefined ? {} : { kind }),
      ...(text === '' ? {} : { text }),
    });
    setBusy(false);
    if (!filed.ok) {
      setError(filed.error.message);
      return;
    }
    const filedKind = filed.value.kind;
    setSent(
      filedKind === 'message'
        ? 'Sent to the organisers. Thank you!'
        : `Sent to the organisers: ${REPORT_KIND_LABELS[filedKind]}. Thank you!`,
    );
    setKind(undefined);
    setDetails('');
  }

  return (
    <section className="card guest-report stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Tell the organisers</h2>
      {guestId === undefined ? (
        <p>
          This link cannot send reports to the organisers. Please tell a volunteer at the venue.
        </p>
      ) : (
        <form className="guest-report__form stack" onSubmit={send} noValidate>
          <p>
            A suggestion, a request or a problem at the venue, in your own words. Please do not add
            names or phone numbers. {REPORT_KEEPING_WORDS}
          </p>
          <Field
            id={detailsId}
            label="Your message"
            hint="Like “let’s play musical chairs” or “the dustbin near gate 2 is full”."
            error={error}
          >
            {(control) => (
              <textarea
                {...control}
                rows={2}
                maxLength={MAX_REPORT_CHARS}
                value={details}
                onChange={(change) => {
                  setDetails(change.target.value);
                  setEmpty(false);
                }}
              />
            )}
          </Field>
          <p className="guest-report__or">Something needs fixing? Pick it (optional):</p>
          <div className="tool-chips" role="group" aria-label="What needs fixing (optional)">
            {REPORT_KINDS.filter((each) => each !== 'message').map((each) => (
              <button
                key={each}
                type="button"
                className="tool-chip"
                aria-pressed={kind === each}
                onClick={() => {
                  setKind(kind === each ? undefined : each);
                  setEmpty(false);
                  setSent('');
                }}
              >
                {kind === each ? <ToolIcon name="check" /> : null}
                {REPORT_KIND_LABELS[each]}
              </button>
            ))}
          </div>
          {empty ? (
            <p className="field__error" role="alert">
              Write a message, or pick what needs fixing.
            </p>
          ) : null}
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
