/**
 * The toolkit's tab model: which tab a key moves to, and which tab an "open tool" event names.
 *
 * Responsibility: the WAI-ARIA tabs keys over the fixed tab order (Left and Right step and wrap
 * around, Home and End jump to the ends), and a guard that reads the assistant's `tt:open-tool`
 * event detail without trusting its shape. Boundary: pure, no DOM and no React; ToolkitShell.tsx
 * moves the focus and keeps the state.
 */
import { TOOLKIT_TABS, type ToolkitTab } from '../../core/schemas/index.js';

/** How far each arrow key moves along the one-row tab list. */
const ARROW_STEPS: ReadonlyMap<string, number> = new Map([
  ['ArrowRight', 1],
  ['ArrowLeft', -1],
]);

/**
 * The tab a key moves to from `current`, or undefined for any other key.
 * @example
 * tabAfterKey('what_if', 'ArrowLeft'); // 'passport' (wraps to the end)
 * tabAfterKey('drill', 'Home'); // 'what_if'
 */
export function tabAfterKey(current: ToolkitTab, key: string): ToolkitTab | undefined {
  const count = TOOLKIT_TABS.length;
  if (key === 'Home') return TOOLKIT_TABS[0];
  if (key === 'End') return TOOLKIT_TABS[count - 1];
  const step = ARROW_STEPS.get(key);
  if (step === undefined) return undefined;
  return TOOLKIT_TABS[(TOOLKIT_TABS.indexOf(current) + step + count) % count];
}

/**
 * The tab an event's detail asks for, or undefined when the detail is not `{ tool: <a tab> }`.
 * @example
 * toolFromDetail({ tool: 'drill' }); // 'drill'
 * toolFromDetail({ tool: 'nope' }); // undefined
 */
export function toolFromDetail(detail: unknown): ToolkitTab | undefined {
  if (typeof detail !== 'object' || detail === null || !('tool' in detail)) return undefined;
  const { tool } = detail;
  return TOOLKIT_TABS.find((tab) => tab === tool);
}
