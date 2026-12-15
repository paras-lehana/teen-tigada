/**
 * What the page tells the assistant with each question: the event, the plan and the page.
 *
 * Responsibility: a finished plan with its own event (as edited, so "50 more guests" counts from
 * what the plan says now, not from what the form said once), its locks and its ID; before there is
 * one, the form's event when it passes the form's own checks (India's date and clock); and which
 * page the reader is on. Boundary: pure apart from reading India's clock; the planner session and the
 * route are passed in.
 */
import type { BudgetCategory, AssistantContext } from '../../core/schemas/index.js';
import { indiaNow } from '../lib/india-time.js';
import { type FormValues, validateForm } from '../planner/form/form-model.js';
import type { TrioState } from '../planner/use-trio.js';

type Page = NonNullable<AssistantContext['page']>;

const PAGES: Readonly<Record<string, Page>> = {
  '/': 'home',
  '/about': 'about',
  '/passport': 'passport',
};

/**
 * The page name the assistant knows for a path.
 * @example
 * pageOf('/about'); // 'about'
 */
export function pageOf(pathname: string): Page {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PAGES[trimmed] ?? 'other';
}

/**
 * The context for one question.
 * @example
 * buildContext(EMPTY_FORM, idleState, '/'); // { page: 'home' }
 */
export function buildContext(
  values: FormValues,
  state: TrioState,
  pathname: string,
  kept: { readonly locks?: ReadonlySet<BudgetCategory>; readonly planId?: string | undefined } = {},
): AssistantContext {
  const now = indiaNow();
  const checked = validateForm(values, now.date, now.clock);
  const finished = state.status === 'done' ? state.result : undefined;
  const event = finished?.event ?? (checked.ok ? checked.event : undefined);
  const locks = [...(kept.locks ?? [])];
  return {
    page: pageOf(pathname),
    ...(event === undefined ? {} : { event }),
    ...(finished === undefined ? {} : { plan: finished.plan }),
    ...(finished === undefined || locks.length === 0 ? {} : { locks }),
    ...(finished === undefined || kept.planId === undefined ? {} : { planId: kept.planId }),
  };
}
