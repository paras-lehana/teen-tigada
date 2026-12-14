/**
 * What the page tells the assistant with each question: the event, the plan and the page.
 *
 * Responsibility: the form's event only when it passes the form's own checks (India's date and
 * clock), else the event of the finished plan; the plan only once the run is done; and which page
 * the reader is on. Boundary: pure apart from reading India's clock; the planner session and the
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
  locks: ReadonlySet<BudgetCategory> = new Set(),
): AssistantContext {
  const now = indiaNow();
  const checked = validateForm(values, now.date, now.clock);
  const finished = state.status === 'done' ? state.result : undefined;
  const event = checked.ok ? checked.event : finished?.event;
  return {
    page: pageOf(pathname),
    ...(event === undefined ? {} : { event }),
    ...(finished === undefined ? {} : { plan: finished.plan }),
    ...(finished === undefined || locks.size === 0 ? {} : { locks: [...locks] }),
  };
}
