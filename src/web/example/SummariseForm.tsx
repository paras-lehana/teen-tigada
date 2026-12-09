/**
 * The example job's form (delete or adapt at 09:45): an empty text box, sample buttons that fill
 * it without running, and the submit button.
 *
 * Responsibility: collect the text, check it with core's request schema before sending, show a
 * problem next to the box (aria-invalid, aria-describedby) and move focus there. Boundary: the
 * request itself is the parent's; while busy the submit button stays focusable (Button's
 * aria-disabled guard) and a second submit is ignored.
 */
import { type ReactElement, type SubmitEvent, useId, useRef, useState } from 'react';
import { MAX_SUMMARISE_INPUT_CHARS } from '../../core/schemas/index.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { SAMPLES, type Sample } from './samples.js';
import { summariseInputError } from './use-summarise.js';

const ROWS = 8;
const HINT = `Up to ${new Intl.NumberFormat('en-IN').format(MAX_SUMMARISE_INPUT_CHARS)} characters. Phone numbers, emails and ID numbers are hidden before the AI sees the text.`;

export interface SummariseFormProps {
  readonly busy: boolean;
  readonly onSubmit: (text: string) => void;
  /** Told which sample filled the box, so the page can announce it. */
  readonly onSample: (sample: Sample) => void;
}

export function SummariseForm({ busy, onSubmit, onSample }: SummariseFormProps): ReactElement {
  const fieldId = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const box = useRef<HTMLTextAreaElement>(null);

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    const problem = summariseInputError(text);
    setError(problem);
    if (problem === undefined) onSubmit(text);
    else box.current?.focus();
  }

  function change(value: string): void {
    setText(value);
    // Checked on submit first; once a problem shows, re-check as the reader fixes it.
    if (error !== undefined) setError(summariseInputError(value));
  }

  function fill(sample: Sample): void {
    setText(sample.text);
    setError(undefined);
    onSample(sample);
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <Field id={fieldId} label="Text to summarise" hint={HINT} error={error}>
        {(control) => (
          <textarea
            {...control}
            ref={box}
            rows={ROWS}
            maxLength={MAX_SUMMARISE_INPUT_CHARS}
            value={text}
            onChange={(event) => {
              change(event.target.value);
            }}
          />
        )}
      </Field>
      <fieldset className="button-row">
        <legend>Try a sample</legend>
        {SAMPLES.map((sample) => (
          <Button key={sample.label} onClick={() => fill(sample)}>
            {sample.label}
          </Button>
        ))}
      </fieldset>
      <div>
        <Button type="submit" variant="primary" busy={busy}>
          Summarise
        </Button>
      </div>
    </form>
  );
}
