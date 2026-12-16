/**
 * The guest chat: a small box for questions about the day, answered from the plan's facts.
 *
 * Responsibility: send the guest's question with the facts from their link (and the live event's
 * id, so a described problem reaches the organisers), show the thread with each answer's
 * provenance badge, say when a message was passed on as a report, and announce new answers
 * politely. Boundary: the answer, its provenance and whether it was filed are the server's
 * (/api/live/guest-chat); nothing is kept after the page closes.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import type { GuestFacts } from '../../core/live/guest-facts.js';
import {
  type GuestTurn,
  MAX_GUEST_HISTORY,
  MAX_GUEST_MESSAGE_CHARS,
} from '../../core/live/live-contracts.js';
import { REPORT_KIND_LABELS, type ReportKind } from '../../core/live/report-words.js';
import type { Provenance } from '../../core/schemas/index.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { ProvenanceBadge } from '../components/ProvenanceBadge.js';
import { askGuestChat } from './live-api.js';

interface ChatLine extends GuestTurn {
  readonly provenance?: Provenance;
  readonly reported?: ReportKind;
}

export interface GuestChatProps {
  readonly facts: GuestFacts;
  readonly guestId: string | undefined;
}

function Line({ line }: { readonly line: ChatLine }): ReactElement {
  const guest = line.role === 'guest';
  return (
    <li className={`guest-chat__line guest-chat__line--${line.role}`}>
      <p>
        <strong>{guest ? 'You' : 'Event helper'}:</strong> {line.text}
      </p>
      {line.reported === undefined ? null : (
        <p className="guest-chat__filed">
          {line.reported === 'message'
            ? 'Sent to the organisers.'
            : `Sent to the organisers as “${REPORT_KIND_LABELS[line.reported]}”.`}
        </p>
      )}
      {line.provenance === undefined ? null : (
        <ProvenanceBadge provenance={line.provenance} verb="Answered" />
      )}
    </li>
  );
}

export function GuestChat({ facts, guestId }: GuestChatProps): ReactElement {
  const headingId = useId();
  const inputId = useId();
  const [lines, setLines] = useState<readonly ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function ask(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const message = draft.trim();
    if (message === '') {
      setError('Type a question first, for example: When is lunch?');
      return;
    }
    const history = lines.slice(-MAX_GUEST_HISTORY).map(({ role, text }) => ({ role, text }));
    setBusy(true);
    setError(undefined);
    setLines((was) => [...was, { role: 'guest', text: message }]);
    setDraft('');
    const answer = await askGuestChat({
      facts,
      message,
      history,
      ...(guestId === undefined ? {} : { guestId }),
    });
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error.message);
      return;
    }
    const { reply, provenance, reported } = answer.value;
    setLines((was) => [
      ...was,
      { role: 'helper', text: reply, provenance, ...(reported === undefined ? {} : { reported }) },
    ]);
  }

  return (
    <section className="card guest-chat stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Ask about the day</h2>
      <p>
        Ask when something starts, what is on now or next, or when it ends. Answers come only from
        the day’s plan; for anything else, ask a volunteer.
      </p>
      <ol className="guest-chat__thread plain-list" role="list" aria-live="polite">
        {lines.map((line, index) => (
          <Line key={`${String(index)}-${line.role}`} line={line} />
        ))}
      </ol>
      <form className="guest-chat__form" onSubmit={ask} noValidate>
        <Field id={inputId} label="Your question" hint="For example: When is lunch?" error={error}>
          {(control) => (
            <input
              {...control}
              type="text"
              autoComplete="off"
              maxLength={MAX_GUEST_MESSAGE_CHARS}
              value={draft}
              onChange={(change) => setDraft(change.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" busy={busy}>
          Ask
        </Button>
      </form>
    </section>
  );
}
