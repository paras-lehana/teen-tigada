/**
 * What a reply's action does to the page: fill the form, open a toolkit tab, submit the planner.
 *
 * Responsibility: map the assistant's form values (numbers as numbers) onto the form's text
 * values, keeping every field the reply did not set; tell the toolkit which tab to open with a
 * `tt:open-tool` window event (and scroll to it); and press the planner's own submit, so its
 * checks run exactly as if the reader pressed it. Boundary: DOM effects only, never a plan run
 * of its own; use-reply-actions.ts decides when each happens.
 */
import type { FormFill, ToolkitTab } from '../../core/schemas/index.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { prefersReducedMotion } from '../lib/motion.js';
import type { FormValues } from '../planner/form/form-model.js';

/** The window event the toolkit listens for: `detail.tool` is the tab to open. */
export const OPEN_TOOL_EVENT = 'tt:open-tool';
/** The window event the toolkit sends when a tab shows: `detail.tool` is that tab. */
export const TOOL_SHOWN_EVENT = 'tt:tool-shown';
/** The toolkit section's id under the finished plan. */
export const TOOLKIT_ID = 'toolkit';
/** The widget is a full-height sheet below 768 px (assistant.css). */
const PHONE_QUERY = '(max-width: 47.9375rem)';

function matches(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

/**
 * True on a phone-sized screen, where the panel covers the page.
 * @example
 * isPhone(); // true at 390 px
 */
export function isPhone(): boolean {
  return matches(PHONE_QUERY);
}

function textOf(value: string | number | undefined, kept: string): string {
  return value === undefined ? kept : String(value);
}

/**
 * The form's values with the assistant's fill laid over them.
 * @example
 * formValuesFrom({ guests: 300 }, EMPTY_FORM).guests; // '300'
 */
export function formValuesFrom(fill: FormFill, current: FormValues): FormValues {
  return {
    eventType: textOf(fill.eventType, current.eventType),
    date: textOf(fill.date, current.date),
    budget: textOf(fill.budget, current.budget),
    guests: textOf(fill.guests, current.guests),
    venue: textOf(fill.venue, current.venue),
    startTime: textOf(fill.startTime, current.startTime),
    notes: textOf(fill.notes, current.notes),
    city: textOf(fill.city, current.city),
  };
}

function scrollToElement(element: HTMLElement): void {
  element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/**
 * Asks the toolkit to open `tool` and scrolls to it; false when no toolkit is on the page.
 * @example
 * openToolkitTab('drill'); // true under a finished plan
 */
export function openToolkitTab(tool: ToolkitTab): boolean {
  window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVENT, { detail: { tool } }));
  const toolkit = document.getElementById(TOOLKIT_ID);
  if (toolkit === null) {
    pending = { tool, at: Date.now() };
    return false;
  }
  pending = undefined;
  scrollToElement(toolkit);
  return true;
}

/** A tab asked for while the toolkit was not on the page yet (its code still loading), and when. */
let pending: { readonly tool: ToolkitTab; readonly at: number } | undefined;
/** A request this recent still opens its tab when the toolkit arrives. */
const PENDING_TAB_MS = 5_000;

/**
 * The tab the toolkit opens first: one asked for in the last few seconds (before its code had
 * arrived), else `fallback`.
 * @example
 * firstToolkitTab('what_if'); // 'drill' just after a drill was asked for
 */
export function firstToolkitTab(fallback: ToolkitTab): ToolkitTab {
  return pending !== undefined && Date.now() - pending.at < PENDING_TAB_MS
    ? pending.tool
    : fallback;
}

/**
 * Scrolls to the planner and presses its submit; false when the planner is not on this page.
 * @example
 * submitPlanner(); // true on the home page
 */
export function submitPlanner(): boolean {
  const planner = document.getElementById(ELEMENT_IDS.planner);
  const form = planner?.querySelector('form');
  if (planner === null || form === null || form === undefined) return false;
  scrollToElement(planner);
  form.requestSubmit();
  return true;
}
