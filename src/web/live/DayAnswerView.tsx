/**
 * The dashboard's answer: a Plan B drill or a plan change, with "Apply to my plan" and Undo.
 *
 * Responsibility: one apply button above the answer, so it is reached before the detail; once
 * applied, the exact changes and Undo take its place; a drill that could not move locked money
 * says so; below, the drill's report or the change's impact. Boundary: composition; the parts are
 * the toolkit's own (DrillReport, WhatIfResult), so the dashboard and the tools read the same.
 */
import type { ReactElement } from 'react';
import { Button } from '../components/Button.js';
import { DrillReport } from '../toolkit/a/DrillReport.js';
import { WhatIfResult } from '../toolkit/a/WhatIfResult.js';
import type { DayAnswer } from './day-help.js';
import { PlanBApplied } from './PlanBApplied.js';
import type { DayEdits, DayHelp } from './use-day-help.js';

export interface DayAnswerViewProps {
  readonly answer: Exclude<DayAnswer, { kind: 'error' }>;
  readonly help: Pick<DayHelp, 'applied' | 'writing' | 'apply' | 'undo'>;
  readonly edits: Pick<DayEdits, 'canUndo' | 'lastEdit'>;
  readonly onNotice: (message: string) => void;
}

export function DayAnswerView({ answer, help, edits, onNotice }: DayAnswerViewProps): ReactElement {
  const heldBack = answer.kind === 'drill' ? answer.drill.heldBack : undefined;
  return (
    <div className="live-drill__result stack">
      {heldBack === undefined ? null : <p className="tool-status tool-status--warn">{heldBack}</p>}
      {help.applied && edits.lastEdit !== undefined ? (
        <PlanBApplied
          edit={edits.lastEdit}
          canUndo={edits.canUndo}
          undoLabel={answer.kind === 'drill' ? 'Undo this Plan B' : 'Undo this change'}
          onUndo={help.undo}
        />
      ) : (
        <div>
          <Button variant="primary" onClick={help.apply}>
            Apply to my plan
          </Button>
        </div>
      )}
      {answer.kind === 'drill' ? (
        <DrillReport drill={answer.drill} writing={help.writing} onNotice={onNotice} />
      ) : (
        <WhatIfResult impact={answer.impact} plan={answer.before} />
      )}
    </div>
  );
}
