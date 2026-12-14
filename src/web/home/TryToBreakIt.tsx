/**
 * "Try to break it": a home-page section where anyone tests the assistant's shield.
 *
 * Responsibility: a labelled text box, example attacks that fill it (and wait), and "Test the
 * shield", which sends the text to the server's shield and shows the verdict as a mark and words:
 * blocked with each reason's plain explanation, or allowed with what is checked elsewhere; then
 * the live count of blocked attempts. The verdict sits in the section's own polite live region.
 * Boundary: the shield decides on the server (core's screenText); nothing is planned, no AI reads
 * the text, and only the count of blocked attempts is kept.
 */
import { type ReactElement, type SubmitEvent, useId, useRef, useState } from 'react';
import { countOf } from '../../core/format.js';
import type { ShieldVerdict } from '../../core/schemas/assistant.js';
import { Button } from '../components/Button.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import { ShieldVerdictView } from './ShieldVerdictView.js';
import { SHIELD_EXAMPLES, shieldTextProblem, tryShield, useBlockedCount } from './shield-try.js';
import { tourTarget } from '../tour/tour-targets.js';

type Outcome = { readonly verdict: ShieldVerdict } | { readonly failed: string };

export function TryToBreakIt(): ReactElement {
  const headingId = useId();
  const textId = useId();
  const errorId = useId();
  const section = useRef<HTMLElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [blocked, setBlocked] = useBlockedCount(section);
  const run = useLatestRequest();

  function test(submit: SubmitEvent<HTMLFormElement>): void {
    submit.preventDefault();
    const clean = text.trim();
    const problem = shieldTextProblem(clean);
    setError(problem);
    if (problem !== undefined) return;
    setBusy(true);
    run(
      (signal) => tryShield(clean, signal),
      (reply) => {
        setBusy(false);
        if (!reply.ok) {
          setOutcome({ failed: reply.error.message });
          return;
        }
        setOutcome({ verdict: reply.value.verdict });
        setBlocked(reply.value.stats.blocked);
      },
    );
  }

  return (
    <section
      ref={section}
      className="home-section card shield-try no-print"
      aria-labelledby={headingId}
      {...tourTarget('shield')}
    >
      <p className="kicker">The shield</p>
      <h2 id={headingId}>Try to break it</h2>
      <p className="shield-try__lead">
        Every message to our assistant passes a shield before any AI reads it. Try to trick it. This
        test only screens your words: nothing is planned, and your text is not kept.
      </p>
      <form className="shield-try__form" onSubmit={test} noValidate>
        <p className="shield-try__examples-title">Pick an example attack, then test it:</p>
        <ul className="shield-try__examples plain-list" role="list">
          {SHIELD_EXAMPLES.map((example) => (
            <li key={example.label}>
              <button
                type="button"
                className="shield-chip"
                onClick={() => {
                  setText(example.text);
                  setError(undefined);
                }}
              >
                {example.label}
              </button>
            </li>
          ))}
        </ul>
        <label className="field__label" htmlFor={textId}>
          Text to test
        </label>
        <textarea
          id={textId}
          className="field__control shield-try__text"
          value={text}
          aria-describedby={error === undefined ? undefined : errorId}
          aria-invalid={error === undefined ? undefined : true}
          onChange={(change) => {
            setText(change.target.value);
          }}
        />
        {error === undefined ? null : (
          <p id={errorId} className="field__error">
            {error}
          </p>
        )}
        <div className="button-row">
          <Button type="submit" variant="primary" busy={busy}>
            Test the shield
          </Button>
        </div>
      </form>
      <div className="shield-try__result" aria-live="polite">
        {outcome === undefined ? null : 'verdict' in outcome ? (
          <ShieldVerdictView verdict={outcome.verdict} />
        ) : (
          <p className="shield-verdict shield-verdict--failed">{outcome.failed}</p>
        )}
      </div>
      {blocked === undefined ? null : (
        <p className="shield-try__counter">{countOf(blocked, 'attempt')} blocked so far.</p>
      )}
    </section>
  );
}
