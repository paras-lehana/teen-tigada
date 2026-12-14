/**
 * "Apply to my plan": turn a what-if or a Plan B into the page's plan.
 *
 * Responsibility: one button that applies the tool's changed event and plan as a hand edit
 * (judged again by the rules, locked lines kept, undoable in one click) and says so in the
 * planner's live region; the note with the exact changes and Undo then shows above the toolkit.
 * Nothing shows outside the app's session (a tool rendered on its own). Boundary: one button; the
 * edits live in the planner session.
 */
import type { ReactElement } from 'react';
import type { EventDetails, EventPlan } from '../../../core/schemas/index.js';
import { Button } from '../../components/Button.js';
import { useOptionalPlannerSession } from '../../planner/planner-session.js';

export const APPLIED_NOTICE = 'Applied to your plan. The changes and Undo are above the toolkit.';

export interface ApplyToPlanProps {
  /** The edit's name in the note, such as "What if: 80 more guests". */
  readonly label: string;
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly onNotice: (message: string) => void;
}

export function ApplyToPlan({
  label,
  event,
  plan,
  onNotice,
}: ApplyToPlanProps): ReactElement | null {
  const session = useOptionalPlannerSession();
  if (session === null) return null;
  const { applyEdit } = session;
  return (
    <div className="apply-plan">
      <Button
        variant="primary"
        onClick={() => {
          applyEdit({ event, plan, label });
          onNotice(APPLIED_NOTICE);
        }}
      >
        Apply to my plan
      </Button>
      <p className="apply-plan__hint">
        Locked budget lines stay as they are, and Undo puts the plan back in one click.
      </p>
    </div>
  );
}
