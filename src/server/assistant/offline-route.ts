/**
 * The assistant's router when the model cannot answer: the tool from the words, labelled offline.
 *
 * Responsibility: pick the tool with the core word reader, read the event details out of the
 * message, and open the reply with one plain line for that tool, so every door still answers when
 * the AI is not set up, out of today's allowance or slow. The provenance says why it is offline.
 * Boundary: no model call; the tool runner computes the answer itself.
 */
import { eventArgsFrom, guessTool } from '../../core/assistant/intent.js';
import type { OfflineReason } from '../../core/schemas/api.js';
import type { AssistantTool } from '../../core/schemas/assistant.js';
import type { ChatMemory, RoutedMessage } from './types.js';

/** The opening line for each tool; the tool's card carries the numbers. */
export const OPENERS: Readonly<Record<AssistantTool, string>> = {
  fill_form: 'Here is what I understood. Check it on the form.',
  plan_event: 'Let me get the trio on it.',
  what_if: 'Here is what that change does to your plan.',
  drill: 'Here is the Plan B for that.',
  budget_risk: 'Here is how likely the plan is to stay within budget.',
  reality_check:
    'Here is the weather on your date, what falls on or near it, and the permissions to look at.',
  event_kit: 'Here is your event kit, written from the plan.',
  tasks: 'Here are the tasks, with owners and deadlines.',
  passport: 'Here is your plan passport.',
  saved_plan: 'Here is your saved plan.',
  arena: 'Here is how the trio’s plan compares with one plain AI call.',
  explain_rules:
    'Three agents work in turn: the Mastermind drafts, the Workhorse fixes, the Devil’s Advocate checks every rupee and minute against fixed rules.',
  faq: 'I am Trishund. I can plan an event from one sentence, test a change, run a Plan B drill, check budget risk, holidays and permissions, write the invite and the task list, and issue a plan passport.',
};

const WITH_PLAN = [
  'What if 50 more guests come?',
  'Run a rain drill',
  'Show the budget risk',
  'Write the invite',
];
const WITHOUT_PLAN = [
  'Plan a fest: 300 people, ₹2 lakh, 20 Feb',
  'What can you do?',
  'Which holidays fall in March?',
];

/**
 * The offline decision for one message.
 * @example
 * offlineRoute('what if it rains?', memory, '2026-12-14', 'unavailable').tool; // 'drill'
 */
export function offlineRoute(
  message: string,
  memory: ChatMemory,
  today: string,
  reason: OfflineReason,
): RoutedMessage {
  const tool = guessTool(message, {
    today,
    hasPlan: memory.plan !== undefined,
    ...(memory.event === undefined ? {} : { event: memory.event }),
  });
  const args = tool === 'plan_event' || tool === 'fill_form' ? eventArgsFrom(message, today) : {};
  return {
    reply: OPENERS[tool],
    tool,
    args: tool === 'what_if' ? { ...args, change: message } : args,
    suggestions: memory.plan === undefined ? WITHOUT_PLAN : WITH_PLAN,
    provenance: { source: 'offline', reason },
  };
}
