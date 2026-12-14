/**
 * "Something happened?": the organiser says what went wrong and gets a Plan B to apply.
 *
 * Responsibility: read the organiser's words (or a quick choice) with core's matchDisruption,
 * run core's runDrill on the plan as it stands, with the locked budget lines left alone, and show
 * the drill's report; "Apply to my plan" makes the recovered plan the page's plan through the
 * edit layer, after which the exact changes and Undo show; a drill that could not move locked
 * money says so. Boundary: composition and state; the drill is core's, the report DrillReport's,
 * apply and undo use-plan-edits.ts's.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import { type DrillResult, matchDisruption, runDrill } from '../../core/tools/drills/drills.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import type { TrioResult } from '../planner/orchestrate.js';
import type { PlanEdits } from '../planner/use-plan-edits.js';
import { DrillReport } from '../toolkit/a/DrillReport.js';
import { PlanBApplied } from './PlanBApplied.js';

/** The quick choices; each one reads as its drill through matchDisruption. */
export const DAY_DRILL_CHOICES = [
  'Speaker is late',
  'Heavy rain',
  'Power cut',
  'Food or drinks running out',
  'More guests than expected',
  'A vendor did not turn up',
  'Projector stopped',
] as const;

const NOT_READ =
  'I could not tell what happened. Pick a quick choice, or say it another way, for example “speaker is 30 minutes late”.';

export type DayDrillEdits = Pick<
  PlanEdits,
  'applyEdit' | 'undo' | 'canUndo' | 'lastEdit' | 'locks'
>;

export interface DayDrillProps {
  readonly result: TrioResult;
  readonly edits: DayDrillEdits;
  readonly onNotice: (message: string) => void;
}

export function DayDrill({ result, edits, onNotice }: DayDrillProps): ReactElement {
  const headingId = useId();
  const fieldId = useId();
  const [words, setWords] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [drill, setDrill] = useState<DrillResult | undefined>(undefined);
  const [applied, setApplied] = useState(false);

  function run(text: string): void {
    const input = matchDisruption(text);
    setApplied(false);
    if (input === undefined) {
      setDrill(undefined);
      setError(NOT_READ);
      onNotice(NOT_READ);
      return;
    }
    setError(undefined);
    const made = runDrill(result.event, result.plan, input, result.today, edits.locks);
    setDrill(made);
    onNotice(`${made.title}: a Plan B is ready.`);
  }

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    run(words);
  }

  function apply(made: DrillResult): void {
    edits.applyEdit({ event: made.event, plan: made.plan, label: `Plan B: ${made.title}` });
    setApplied(true);
    onNotice(`Plan B applied: ${made.title}.`);
  }

  function undo(): void {
    edits.undo();
    setApplied(false);
    onNotice('Undone. The plan is back as it was.');
  }

  return (
    <section className="card live-drill stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Something happened?</h2>
      <form className="live-drill__form" onSubmit={submit} noValidate>
        <Field
          id={fieldId}
          label="What happened?"
          hint="In your own words, English or Hinglish."
          error={error}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              autoComplete="off"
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
          <button
            key={choice}
            type="button"
            className="tool-chip"
            onClick={() => {
              setWords(choice);
              run(choice);
            }}
          >
            {choice}
          </button>
        ))}
      </div>
      {drill === undefined ? null : (
        <div className="live-drill__result stack">
          {drill.heldBack === undefined ? null : (
            <p className="tool-status tool-status--warn">{drill.heldBack}</p>
          )}
          {applied && edits.lastEdit !== undefined ? (
            <PlanBApplied edit={edits.lastEdit} canUndo={edits.canUndo} onUndo={undo} />
          ) : (
            <div>
              <Button variant="primary" onClick={() => apply(drill)}>
                Apply to my plan
              </Button>
            </div>
          )}
          <DrillReport drill={drill} onNotice={onNotice} />
        </div>
      )}
    </section>
  );
}
