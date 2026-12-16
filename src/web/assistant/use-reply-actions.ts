/**
 * Carrying out a reply's action on the page, and the "Plan it now" button.
 *
 * Responsibility: `fill_form` writes the values into the planner session (the form shows them),
 * closes the sheet on a phone and jumps to the form, or goes to the home page when the form is
 * not here; `open_tool` opens a toolkit tab; `apply_change` runs the change through core's
 * what-if with the page's locks and applies it to the page's plan as an undoable edit, then opens
 * the What if tab (the note with the exact changes and Undo sits above the toolkit); `run_plan`
 * never runs by itself (the reply shows a "Plan it now" button that calls `planNow`). Each returns
 * the line to show under the reply; `open_plan` opens a saved plan by its ID. Boundary: the DOM effects are page-actions.ts's; the plan run
 * is the planner's own submit, the edits the planner session's.
 */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AssistantAction } from '../../core/schemas/index.js';
import { applyChange } from '../../core/tools/what-if/what-if.js';
import { jumpToPlanner } from '../home/PlanLink.js';
import { usePlannerSession } from '../planner/planner-session.js';
import {
  APPLIED_CHANGE_NOTE,
  FILLED_FORM_ELSEWHERE_NOTE,
  FILLED_FORM_NOTE,
  NO_PLAN_TO_CHANGE_NOTE,
  openedToolNote,
} from './assistant-words.js';
import { formValuesFrom, isPhone, openToolkitTab, submitPlanner } from './page-actions.js';

/** The pages that show the open plan; from any other one, opening a plan goes home. */
const PLAN_PAGES: ReadonlySet<string> = new Set(['/', '/live']);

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
  const { setValues, state, locks, applyEdit, openById } = usePlannerSession();
  const { result } = state;
  const navigate = useNavigate();

  return useMemo(() => {
    function leaveSheet(): void {
      if (isPhone()) closeSheet();
    }

    function apply(action: AssistantAction | undefined): string | undefined {
      if (action === undefined || action.type === 'run_plan') return undefined;
      if (action.type === 'open_tool') {
        // The answer's card is in the chat; on a phone the sheet stays open so it is not lost.
        return openedToolNote(action.tool, openToolkitTab(action.tool));
      }
      if (action.type === 'apply_change') {
        if (result === undefined) return NO_PLAN_TO_CHANGE_NOTE;
        const { event, plan, today } = result;
        const impact = applyChange(event, plan, action.change, today, locks);
        if (!impact.applied) return impact.lines[0];
        applyEdit({ event: impact.event, plan: impact.plan, label: action.label });
        leaveSheet();
        openToolkitTab('what_if');
        return APPLIED_CHANGE_NOTE;
      }
      if (action.type === 'open_plan') {
        void openById(action.planId);
        leaveSheet();
        if (!PLAN_PAGES.has(window.location.pathname)) void navigate('/');
        return undefined;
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
  }, [closeSheet, navigate, setValues, result, locks, applyEdit, openById]);
}
