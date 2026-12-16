/**
 * The Plan B drill's own words: "Describe what went wrong" in a sentence.
 *
 * Responsibility: one labelled field and a button; the sentence goes to `onDescribe`, which runs
 * the matching Plan B and returns its name, or undefined when no problem could be read, in which
 * case the field says what it understands (announced, the field marked invalid). Boundary: one
 * small form; reading the words is core's readSituation, the Plan B is DrillTab's.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import { Button } from '../../components/Button.js';
import { Field } from '../../components/Field.js';

/** One sentence; the word reader looks at most this far. */
const MAX_DESCRIBE_CHARS = 300;
export const DESCRIBE_UNCLEAR =
  'I could not tell what went wrong. Try “the speaker is 45 minutes late”, “the birthday person is 30 minutes late”, “guests are 30 minutes late”, “the DJ cancelled”, “heavy rain at 6”, “power cut” or “50 extra people came”.';

export interface DrillDescribeProps {
  /** Runs the drill the words name; returns its name, or undefined when none was found. */
  readonly onDescribe: (text: string) => string | undefined;
}

export function DrillDescribe({ onDescribe }: DrillDescribeProps): ReactElement {
  const fieldId = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const named = text.trim() === '' ? undefined : onDescribe(text);
    setError(named === undefined ? DESCRIBE_UNCLEAR : undefined);
  }

  return (
    <form className="drill__describe" onSubmit={submit} noValidate>
      <Field
        id={fieldId}
        label="Describe what went wrong"
        hint="In your words, English or Hinglish. Or pick one below."
        error={error}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={text}
            maxLength={MAX_DESCRIBE_CHARS}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant="primary">
        Run this Plan B
      </Button>
    </form>
  );
}
