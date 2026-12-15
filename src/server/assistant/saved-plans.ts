/**
 * The saved plan behind a conversation, for every door.
 *
 * Responsibility: read a plan ID in a message and open that plan (a door without a page takes it
 * into the chat's memory, a page gets an action to open it), keep a chat on the newest version when
 * the website changed it meanwhile, take "undo" for the doors without a page, and save what a tool
 * changed under the plan's own ID (a plan the trio just made gets a new one). Nothing here needs a
 * model, and the answer says so. Boundary: which plan and when it is saved; the rows are
 * plan-store.ts's, the tools' work is the tools'.
 */
import { planCard } from '../../core/assistant/cards.js';
import type { PlanSource, SavedPlan } from '../../core/plans/plan-contracts.js';
import { EXAMPLE_PLAN_ID, planIdIn, requestBeside } from '../../core/plans/plan-id.js';
import type { Review } from '../../core/schemas/planner.js';
import { reviewEdited } from '../../core/tools/edits/plan-edit.js';
import type { PlanStore } from '../plans/plan-store.js';
import type { ConverseInput } from './brain.js';
import { type ChatMemory, PAGE_SOURCES, type ToolOutcome, type ToolRunner } from './types.js';

const AFTER_OPENING = ['What if 50 more guests come?', 'Run a rain drill', 'Show the tasks'];
const UNDO_WORDS =
  /^\W*(?:please\s+|pls\s+)?(?:undo|revert|wapas\s+karo?|pehle\s+jaisa(?:\s+kar(?:o|\s+do)?)?)\b.{0,30}$/i;
const NO_NOTES: Review = { verdict: 'approved', issues: [] };

export const CHANGED_MEANWHILE =
  'Someone changed this plan on the website while I was working on it. I have the newest version now; please tell me your change again.';

const unknownPlan = (id: string): string =>
  `I could not find plan ${id}. Check the letters and numbers; it may also have been deleted.`;

/** Where the chat stands before a tool runs, or the whole answer when none is needed. */
export interface OpenedMessage {
  readonly memory: ChatMemory;
  /** What is left to do once the plan is open. */
  readonly message: string;
  readonly answer?: ToolOutcome;
}

/**
 * A saved plan as a chat remembers it.
 * @example
 * memoryOf(plans.read('TT-7K4M-92QX')).plan; // the plan's schedule, budget and checklist
 */
export function memoryOf({ id, rev, shared }: SavedPlan): ChatMemory {
  return { ...shared, planId: id, rev, fill: {} };
}

function cardOf(saved: SavedPlan): Pick<ToolOutcome, 'card'> {
  const { event, plan, review, rounds } = saved.shared;
  return { card: planCard(event, plan, review, rounds ?? 0) };
}

/** The chat's memory on the newest saved version; a deleted plan stays, without its ID. */
function refreshed(plans: PlanStore, memory: ChatMemory): ChatMemory {
  const { planId, rev, ...own } = memory;
  if (planId === undefined) return memory;
  const latest = plans.read(planId);
  if (latest === undefined) return own;
  return latest.rev === rev ? memory : memoryOf(latest);
}

function undone(plans: PlanStore, memory: ChatMemory, source: PlanSource): ToolOutcome {
  const before = memory.planId === undefined ? undefined : plans.undo(memory.planId, source);
  if (before === undefined) return { reply: 'There is nothing to undo on this plan.', memory };
  return {
    reply: 'Undone. The plan is back to the version before.',
    ...cardOf(before),
    suggestions: AFTER_OPENING,
    memory: memoryOf(before),
  };
}

/** The store's name for a door that has no page. */
function sourceOf(input: ConverseInput): PlanSource {
  return input.source === 'whatsapp' ? 'whatsapp' : 'api';
}

/**
 * Opens the plan a message names, or brings the chat's own plan up to date.
 * @example
 * openSaved(plans, { message: 'open plan TT-7K4M-92QX', … }).answer?.card?.title; // 'College fest · …'
 */
export function openSaved(plans: PlanStore, input: ConverseInput): OpenedMessage {
  const { message, source } = input;
  const onPage = PAGE_SOURCES.has(source);
  const memory = onPage ? input.memory : refreshed(plans, input.memory);
  const id = planIdIn(message);
  if (id === undefined) {
    const undoes = !onPage && memory.plan !== undefined && UNDO_WORDS.test(message);
    if (!undoes) return { memory, message };
    const answer = undone(plans, memory, sourceOf(input));
    return { memory: answer.memory ?? memory, message, answer };
  }
  const saved = plans.read(id);
  if (saved === undefined) return { memory, message, answer: { reply: unknownPlan(id) } };
  if (onPage) {
    const reply = `Opening plan ${id}. Every change you make here is saved under the same ID.`;
    return {
      memory,
      message,
      answer: { reply, action: { type: 'open_plan', planId: id }, suggestions: AFTER_OPENING },
    };
  }
  const opened = memoryOf(saved);
  const asks = requestBeside(message);
  if (asks !== '') return { memory: opened, message: asks };
  return {
    memory: opened,
    message,
    answer: {
      reply: `Plan ${id} is open here. Tell me what to change, or ask anything about it.`,
      ...cardOf(saved),
      suggestions: AFTER_OPENING,
    },
  };
}

/** What a tool left behind, saved; `clash` when the website saved a newer version meanwhile. */
export interface KeptPlan {
  readonly memory: ChatMemory;
  readonly clash?: true;
}

export interface KeepInput {
  readonly before: ChatMemory;
  readonly after: ChatMemory;
  /** True when the trio has just made this plan; anything else is saved only under its own ID. */
  readonly made: boolean;
  readonly source: PlanSource;
  readonly today: string;
}

/**
 * Saves a plan a tool made or changed, judged again by the rules.
 * @example
 * keepPlan(plans, { before, after, made: true, source: 'whatsapp', today }).memory.planId; // 'TT-…'
 */
export function keepPlan(plans: PlanStore, input: KeepInput): KeptPlan {
  const { before, after, source } = input;
  const { event, plan, planId, rev } = after;
  if (event === undefined || plan === undefined) return { memory: after };
  if (event === before.event && plan === before.plan) return { memory: after };
  const review = reviewEdited(event, plan, after.review ?? NO_NOTES, input.today);
  const shared = {
    event,
    plan,
    review,
    locks: [...(after.locks ?? [])],
    ...(after.rounds === undefined ? {} : { rounds: after.rounds }),
    ...(after.resolved === undefined ? {} : { resolved: after.resolved }),
  };
  if (planId === undefined || rev === undefined) {
    return { memory: input.made ? memoryOf(plans.create(shared, source)) : after };
  }
  const saved = plans.save(planId, rev, shared, source);
  if (saved.ok) return { memory: memoryOf(saved.value) };
  const latest = plans.read(planId);
  return latest === undefined
    ? { memory: memoryOf(plans.create(shared, source)) }
    : { memory: memoryOf(latest), clash: true };
}

/** saved_plan: the plan's ID and how to carry on with it elsewhere. */
export const savedPlanTool: ToolRunner = ({ memory, source }): ToolOutcome => {
  const { planId } = memory;
  if (planId === undefined) {
    return {
      reply: `There is no saved plan here yet. Plan an event first, or give me a plan ID such as ${EXAMPLE_PLAN_ID}.`,
      suggestions: ['Plan a birthday party for 40', 'What can you do?'],
    };
  }
  const where = PAGE_SOURCES.has(source)
    ? 'Press “Continue on WhatsApp” at the top of your plan, or type the ID on any phone or computer.'
    : 'Open it on the website or on any phone with this ID; changes show up on both sides.';
  return { reply: `Your plan is saved as ${planId}. ${where}`, suggestions: AFTER_OPENING };
};
