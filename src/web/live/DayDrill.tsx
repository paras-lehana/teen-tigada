/**
 * "Something happened?": the organiser says what went wrong, or what to change, and gets an
 * answer to apply.
 *
 * Responsibility: one labelled field and the quick choices; under them the answer (a Plan B or a
 * plan change, DayAnswerView.tsx), or why the words could not be read. A guest's message can land
 * here too (the board asks with its words and moves focus to this heading). Boundary: markup; the
 * state is use-day-help.ts's and the reading day-help.ts's.
 */
import { type ReactElement, type Ref, type SubmitEvent, useId } from 'react';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { DayAnswerView } from './DayAnswerView.js';
import type { DayEdits, DayHelp } from './use-day-help.js';

/** The quick choices; each one reads as its drill through matchDisruption. */
export const DAY_DRILL_CHOICES = [
  'Speaker is late',
  'Birthday person or couple is late',
  'Heavy rain',
  'Power cut',
  'Food is running short',
  'Juice or water is running out',
  'More guests than expected',
  'A vendor did not turn up',
  'Projector stopped',
] as const;

/** What happened is one short sentence (core reads at most 300 characters). */
const MAX_HAPPENED_CHARS = 300;

export interface DayDrillProps {
  readonly help: DayHelp;
  readonly edits: Pick<DayEdits, 'canUndo' | 'lastEdit'>;
  readonly onNotice: (message: string) => void;
  readonly headingRef: Ref<HTMLHeadingElement>;
}

export function DayDrill({ help, edits, onNotice, headingRef }: DayDrillProps): ReactElement {
  const headingId = useId();
  const fieldId = useId();
  const { words, setWords, answer, ask } = help;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    ask(words);
  }

  return (
    <section className="card live-drill stack" aria-labelledby={headingId}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>
        Something happened?
      </h2>
      <form className="live-drill__form" onSubmit={submit} noValidate>
        <Field
          id={fieldId}
          label="What happened, or what should change?"
          hint="In your own words, English or Hinglish: “speaker is late”, “extend the games to 8 PM”."
          error={answer?.kind === 'error' ? answer.message : undefined}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              autoComplete="off"
              maxLength={MAX_HAPPENED_CHARS}
              value={words}
              onChange={(change) => setWords(change.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary">
          Get a Plan B
        </Button>
      </form>
      <div className="tool-chips" role="group" aria-label="Quick choices">
        {DAY_DRILL_CHOICES.map((choice) => (
          <button key={choice} type="button" className="tool-chip" onClick={() => ask(choice)}>
            {choice}
          </button>
        ))}
      </div>
      {answer === undefined || answer.kind === 'error' ? null : (
        <DayAnswerView answer={answer} help={help} edits={edits} onNotice={onNotice} />
      )}
    </section>
  );
}
