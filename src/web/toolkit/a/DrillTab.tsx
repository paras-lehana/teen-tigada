/**
 * Plan B drill: pick what goes wrong on the day and get a ready recovery.
 *
 * Responsibility: one pressable button per disruption (the chosen one marked by aria-pressed, a
 * thicker border and a tick, not colour alone); pressing it runs core's runDrill on this device
 * with the drill's usual figure; a field then lets the reader change the minutes or the extra
 * guests and run it again. The drill's title is announced through the planner's live region.
 * Boundary: composition and state; the rehearsal is core's drills.ts, the report DrillReport.tsx.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import {
  DISRUPTIONS,
  DISRUPTION_LABELS,
  type Disruption,
  type DrillInput,
  type DrillResult,
  matchDisruption,
  runDrill,
} from '../../../core/tools/drills/drills.js';
import { Button } from '../../components/Button.js';
import { Field } from '../../components/Field.js';
import { useOptionalPlannerSession } from '../../planner/planner-session.js';
import { ToolIcon } from '../ToolIcon.js';
import type { ToolTabProps } from '../types.js';
import {
  DRILL_FIGURE_LABELS,
  DRILL_MINUTES_HINT,
  DRILL_SURGE_HINT,
  drillInput,
  drillStartFigure,
} from './drill-model.js';
import { ApplyToPlan } from './ApplyToPlan.js';
import { DrillDescribe } from './DrillDescribe.js';
import { DrillReport } from './DrillReport.js';

export function DrillTab({ result, onNotice }: ToolTabProps): ReactElement {
  const fieldId = useId();
  const [chosen, setChosen] = useState<Disruption | undefined>(undefined);
  const [figure, setFigure] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [drill, setDrill] = useState<DrillResult | undefined>(undefined);
  const locks = useOptionalPlannerSession()?.locks;

  function rehearse(input: DrillInput): void {
    const made = runDrill(result.event, result.plan, input, result.today, locks);
    setDrill(made);
    onNotice(`${made.title}: three recovery steps ready.`);
  }

  function run(disruption: Disruption, typed: string): void {
    const read = drillInput(disruption, typed);
    if (!read.ok) {
      setError(read.error);
      onNotice(read.error);
      return;
    }
    setError(undefined);
    rehearse(read.input);
  }

  /** Free text: the same word reader the assistant uses; undefined when it named no problem. */
  function describe(text: string): string | undefined {
    const input = matchDisruption(text);
    if (input === undefined) return undefined;
    setChosen(input.disruption);
    setFigure(
      String(input.extraGuests ?? input.delayMinutes ?? drillStartFigure(input.disruption)),
    );
    setError(undefined);
    rehearse(input);
    return DISRUPTION_LABELS[input.disruption];
  }

  function choose(disruption: Disruption): void {
    const start = drillStartFigure(disruption);
    setChosen(disruption);
    setFigure(start);
    run(disruption, start);
  }

  function rerun(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (chosen !== undefined) run(chosen, figure);
  }

  return (
    <div className="drill stack">
      <p className="tool-lead">
        Say what went wrong, or pick it. The Devil&apos;s Advocate traces what it knocks over, and
        the Workhorse gives a three-step recovery with messages ready to send. Locked budget lines
        stay as they are.
      </p>
      <DrillDescribe onDescribe={describe} />
      <div className="tool-chips drill__picks" role="group" aria-label="What goes wrong">
        {DISRUPTIONS.map((disruption) => (
          <button
            key={disruption}
            type="button"
            className="tool-chip"
            aria-pressed={chosen === disruption}
            onClick={() => choose(disruption)}
          >
            {chosen === disruption ? <ToolIcon name="check" /> : null}
            {DISRUPTION_LABELS[disruption]}
          </button>
        ))}
      </div>
      {chosen === undefined ? null : (
        <form className="drill__tune" onSubmit={rerun} noValidate>
          <Field
            id={fieldId}
            label={DRILL_FIGURE_LABELS[chosen]}
            hint={chosen === 'guest_surge' ? DRILL_SURGE_HINT : DRILL_MINUTES_HINT}
            error={error}
          >
            {(control) => (
              <input
                {...control}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={figure}
                onChange={(event) => setFigure(event.target.value)}
              />
            )}
          </Field>
          <Button type="submit">Run the drill again</Button>
        </form>
      )}
      {drill === undefined ? null : (
        <>
          <DrillReport drill={drill} onNotice={onNotice} />
          {drill.heldBack === undefined ? null : <p className="drill__held">{drill.heldBack}</p>}
          <ApplyToPlan
            label={`Plan B: ${drill.title}`}
            event={drill.event}
            plan={drill.plan}
            onNotice={onNotice}
          />
        </>
      )}
    </div>
  );
}
