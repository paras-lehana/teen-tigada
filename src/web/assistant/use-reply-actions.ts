/**
 * Carrying out a reply's action on the page, and the "Plan it now" button.
 *
 * Responsibility: `fill_form` writes the values into the planner session (the form shows them),
 * closes the sheet on a phone and jumps to the form, or goes to the home page when the form is
 * not here; `open_tool` opens a toolkit tab; `run_plan` never runs by itself (the reply shows a
 * "Plan it now" button that calls `planNow`). Each returns the line to show under the reply.
 * Boundary: the DOM effects are page-actions.ts's; the plan run is the planner's own submit.
 */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AssistantAction } from '../../core/schemas/index.js';
import { jumpToPlanner } from '../home/PlanLink.js';
import { usePlannerSession } from '../planner/planner-session.js';
import { FILLED_FORM_ELSEWHERE_NOTE, FILLED_FORM_NOTE, openedToolNote } from './assistant-words.js';
import { formValuesFrom, isPhone, openToolkitTab, submitPlanner } from './page-actions.js';

export interface ReplyActions {
  /** Carries out an action now; returns the line to show under the reply, if any. */
  readonly apply: (action: AssistantAction | undefined) => string | undefined;
  /** Presses the planner's submit; false when the planner is not on this page (it goes there). */
  readonly planNow: () => boolean;
}

/**
 * The actions, given how to close the panel when it covers the page (a phone).
 * @example
 * const { apply, planNow } = useReplyActions(closeSheet);
 */
export function useReplyActions(closeSheet: () => void): ReplyActions {
  const { setValues } = usePlannerSession();
  const navigate = useNavigate();

  return useMemo(() => {
    function leaveSheet(): void {
      if (isPhone()) closeSheet();
    }

    function apply(action: AssistantAction | undefined): string | undefined {
      if (action === undefined || action.type === 'run_plan') return undefined;
      if (action.type === 'open_tool') {
        leaveSheet();
        return openedToolNote(action.tool, openToolkitTab(action.tool));
      }
      setValues((current) => formValuesFrom(action.values, current));
      leaveSheet();
      if (jumpToPlanner()) return FILLED_FORM_NOTE;
      void navigate('/');
      return FILLED_FORM_ELSEWHERE_NOTE;
    }

    function planNow(): boolean {
      leaveSheet();
      if (submitPlanner()) return true;
      void navigate('/');
      return false;
    }

    return { apply, planNow };
  }, [closeSheet, navigate, setValues]);
}
