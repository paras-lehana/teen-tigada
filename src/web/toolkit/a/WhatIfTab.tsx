/**
 * What if: type one change ("make it 300 guests") and see what it does to the plan.
 *
 * Responsibility: a labelled field with a Try button, and example chips built from this plan
 * that fill the field and run it; the change is read and applied on this device (core's
 * what-if engine, no network), and WhatIfResult shows the impact. An empty, unclear or refused
 * change is a field error in plain words, with the season's checks and "Not changed" lines under
 * it; the headline or the error is announced through the planner's live region.
 * Boundary: composition and state; the rules are core's.
 */
import { type ReactElement, type SubmitEvent, useId, useMemo, useState } from 'react';
import { Button } from '../../components/Button.js';
import { Field } from '../../components/Field.js';
import { useOptionalPlannerSession } from '../../planner/planner-session.js';
import type { ToolTabProps } from '../types.js';
import { ApplyToPlan } from './ApplyToPlan.js';
import { type WhatIfOutcome, whatIfExamples, whatIfOutcome } from './what-if-model.js';
import { WhatIfNotes } from './WhatIfNotes.js';
import { WhatIfResult } from './WhatIfResult.js';

/** A change request is one short sentence (core reads at most 300 characters). */
const MAX_CHANGE_INPUT = 300;

export function WhatIfTab({ result, onNotice }: ToolTabProps): ReactElement {
  const fieldId = useId();
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<WhatIfOutcome | undefined>(undefined);
  const [asked, setAsked] = useState('');
  const examples = useMemo(() => whatIfExamples(result), [result]);
  const locks = useOptionalPlannerSession()?.locks;

  function run(sentence: string): void {
    const next = whatIfOutcome(result, sentence, locks);
    setAsked(sentence.trim());
    setOutcome(next);
    onNotice(next.kind === 'impact' ? (next.impact.lines[0] ?? '') : next.message);
  }

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    run(text);
  }

  function tryExample(example: string): void {
    setText(example);
    run(example);
  }

  return (
    <div className="what-if stack">
      <p className="tool-lead">
        Change one thing and the Workhorse re-checks the plan against every rule, right here. Locked
        budget lines stay as they are.
      </p>
      <form className="what-if__form" onSubmit={submit} noValidate>
        <Field
          id={fieldId}
          label="What would you change?"
          hint="Guests, the budget, one budget line (venue costs 40,000), date, start time, one block's time, or indoors and outdoors."
          error={outcome?.kind === 'error' ? outcome.message : undefined}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              value={text}
              maxLength={MAX_CHANGE_INPUT}
              autoComplete="off"
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary">
          Try this change
        </Button>
      </form>
      <div className="tool-chips" role="group" aria-label="Example changes">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            className="tool-chip"
            onClick={() => tryExample(example)}
          >
            {example}
          </button>
        ))}
      </div>
      {outcome?.kind === 'error' ? <WhatIfNotes notes={outcome.notes} level={3} /> : null}
      {outcome?.kind === 'impact' ? (
        <>
          <WhatIfResult impact={outcome.impact} plan={result.plan} notes={outcome.notes} />
          <ApplyToPlan
            label={`What if: ${asked}`}
            event={outcome.impact.event}
            plan={outcome.impact.plan}
            onNotice={onNotice}
          />
        </>
      ) : null}
    </div>
  );
}
