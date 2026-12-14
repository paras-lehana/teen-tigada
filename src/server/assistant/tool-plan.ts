/**
 * The assistant's planning tools: fill the form from someone's words, and plan the event.
 *
 * Responsibility: collect the four answers the planner needs (over several messages on WhatsApp),
 * refuse impossible numbers with the shield's reason, and then either hand the page an action
 * (website and voice: fill the form, and run the planner only once the reader has confirmed) or
 * run the three agents on the server (WhatsApp and the API) and answer with the checked plan.
 * Boundary: the trio is run-trio.ts's; the words and limits are core's.
 */
import {
  eventFromFill,
  formFillFrom,
  mergeFill,
  missingFields,
} from '../../core/assistant/context.js';
import { planCard } from '../../core/assistant/cards.js';
import type { FormFill } from '../../core/schemas/assistant.js';
import { screenNumbers } from '../../core/tools/shield.js';
import { runTrioOnServer } from './run-trio.js';
import { PAGE_SOURCES, type ToolContext, type ToolOutcome } from './types.js';

const AFTER_PLAN = ['What if 50 more guests come?', 'Run a rain drill', 'Show the budget risk'];

function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1) ?? ''}`;
}

function askFor(missing: readonly string[], fill: FormFill, filled: boolean): ToolOutcome {
  const lead = filled ? 'I have put what you told me on the form. ' : '';
  return {
    reply: `${lead}Tell me ${listWords(missing)} and I will do the rest.`,
    suggestions: ['College fest, 300 people, ₹2 lakh, 20 Feb'],
    ...(filled ? { action: { type: 'fill_form' as const, values: fill } } : {}),
  };
}

/** The shield's refusal for impossible numbers, or undefined when they are sensible. */
function impossible(fill: FormFill, today: string): ToolOutcome | undefined {
  const verdict = screenNumbers(
    {
      ...(fill.guests === undefined ? {} : { guests: fill.guests }),
      ...(fill.budget === undefined ? {} : { budget: fill.budget }),
      ...(fill.date === undefined ? {} : { date: fill.date }),
    },
    today,
  );
  const reason = verdict.reasons[0];
  return verdict.allowed || reason === undefined
    ? undefined
    : { reply: `${reason.explanation} Change that and I will plan it.` };
}

/** Website and voice: fill the form, or start the page's planner once the form is complete. */
function onPage(context: ToolContext, given: FormFill, confirmOnly: boolean): ToolOutcome {
  const { memory } = context;
  const fresh = Object.keys(given).length > 0;
  if (!fresh && memory.event !== undefined && memory.plan === undefined && !confirmOnly) {
    return {
      reply:
        'Starting the trio now: the Mastermind drafts, the Workhorse builds, the Devil’s Advocate checks.',
      action: { type: 'run_plan' },
    };
  }
  if (!fresh && memory.plan !== undefined) {
    return {
      reply: 'Your checked plan is on the page. Try a change or a drill.',
      suggestions: AFTER_PLAN,
    };
  }
  const missing = missingFields(given);
  if (missing.length > 0) return askFor(missing, given, fresh);
  return {
    reply: 'I have filled in the form. Shall I start the trio?',
    action: { type: 'fill_form', values: given },
    suggestions: ['Yes, plan it', 'Make it outdoor', 'Start at 6 PM'],
  };
}

/** WhatsApp and the API: collect the answers, then run the trio here and show the plan. */
async function onServer(
  context: ToolContext,
  fill: FormFill,
  confirmOnly: boolean,
): Promise<ToolOutcome> {
  const missing = missingFields(fill);
  const keep = { ...context.memory, fill };
  if (missing.length > 0) return { ...askFor(missing, fill, false), memory: keep };
  const event = eventFromFill(fill);
  if (event === undefined)
    return { reply: 'Some of those details do not fit the planner’s limits.', memory: keep };
  if (confirmOnly) {
    return {
      reply: 'I have all four answers. Shall I plan it?',
      suggestions: ['Yes, plan it'],
      memory: keep,
    };
  }
  const result = await runTrioOnServer(context.runner, event, context.today, context.signal);
  return {
    reply: 'Here is the plan the three agents agreed on.',
    card: planCard(event, result.plan, result.review, result.rounds),
    suggestions: AFTER_PLAN,
    memory: {
      event,
      plan: result.plan,
      review: result.review,
      rounds: result.rounds,
      resolved: result.resolved,
      fill: {},
    },
  };
}

async function planOrFill(context: ToolContext, confirmOnly: boolean): Promise<ToolOutcome> {
  const given = formFillFrom(context.args, context.today);
  const fill = mergeFill(context.memory.fill, given);
  const refusal = impossible(fill, context.today);
  if (refusal !== undefined) return refusal;
  // The page keeps the form itself, so only what this message gave is news there.
  return PAGE_SOURCES.has(context.source)
    ? onPage(context, given, confirmOnly)
    : onServer(context, fill, confirmOnly);
}

/** fill_form: put the details on the form (or collect them), never run the planner. */
export const fillForm = (context: ToolContext): Promise<ToolOutcome> => planOrFill(context, true);

/** plan_event: plan once all four answers are known (on the page, once the reader confirms). */
export const planEvent = (context: ToolContext): Promise<ToolOutcome> => planOrFill(context, false);
