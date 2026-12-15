/**
 * After "Apply to my plan": what the Plan B or the change did, and Undo.
 *
 * Responsibility: say which edit is now the plan, list its exact changes (moved blocks, budget
 * lines, guests) as the plan's edit layer worked them out, and offer one Undo that puts the plan
 * back as it was. Boundary: display; the changes and Undo are use-plan-edits.ts's.
 */
import type { ReactElement } from 'react';
import { Button } from '../components/Button.js';
import type { AppliedEdit } from '../planner/use-plan-edits.js';
import { ToolIcon } from '../toolkit/ToolIcon.js';

export interface PlanBAppliedProps {
  readonly edit: AppliedEdit;
  readonly canUndo: boolean;
  /** "Undo this Plan B" or "Undo this change". */
  readonly undoLabel: string;
  readonly onUndo: () => void;
}

export function PlanBApplied({
  edit,
  canUndo,
  undoLabel,
  onUndo,
}: PlanBAppliedProps): ReactElement {
  return (
    <div className="live-applied stack">
      <p className="tool-status tool-status--ok">
        <ToolIcon name="check" />
        Applied to your plan: {edit.label}
      </p>
      <h3>What changed</h3>
      {edit.changes.length === 0 ? (
        <p>Nothing in the plan needed to change.</p>
      ) : (
        <ul className="tool-lines">
          {edit.changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      )}
      {canUndo ? (
        <div>
          <Button onClick={onUndo}>{undoLabel}</Button>
        </div>
      ) : null}
    </div>
  );
}
