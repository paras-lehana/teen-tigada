/**
 * Code's last word on the model's choice between a plan change and a Plan B.
 *
 * Responsibility: when the model picked What if but the person's words name a problem on the day
 * and no change to the plan ("Entertainment and games are cancled"), run the Plan B drill instead,
 * with its own opening line; every other choice stands. Boundary: pure reading of the words; the
 * tools run in the brain.
 */
import { matchDisruption, readSituation } from '../../core/tools/drills/drills.js';
import { parseChange } from '../../core/tools/what-if/what-if.js';
import { OPENERS } from './offline-route.js';
import type { ChatMemory, RoutedMessage } from './types.js';

/**
 * The routed message, or the same message sent to the drill when it describes a problem, not a change.
 * @example
 * reroute(routed, 'Entertainment and games are cancled', memory, '2026-12-16').tool; // 'drill'
 * reroute(routed, 'budget is now 18k', memory, '2026-12-16').tool; // 'what_if'
 */
export function reroute(
  routed: RoutedMessage,
  message: string,
  memory: ChatMemory,
  today: string,
): RoutedMessage {
  if (routed.tool !== 'what_if') return routed;
  const { event, plan } = memory;
  const change =
    parseChange(message, today, event, plan) ??
    parseChange(routed.args.change ?? '', today, event, plan);
  if (change !== undefined) return routed;
  if (matchDisruption(message) === undefined && !readSituation(message).problem) return routed;
  return { ...routed, tool: 'drill', reply: OPENERS.drill };
}
