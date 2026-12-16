/**
 * The assistant's plan tools: what-if, budget risk, reality check and the plan passport.
 *
 * Responsibility: run core's engine on the chat's event and plan and answer with its card; on the
 * website also open the matching toolkit tab, and on WhatsApp keep a changed plan as the group's
 * plan so the next question builds on it. The passport carries a link that re-checks the plan
 * when it is short enough for a message. Boundary: every number is the engine's; this file only
 * picks the engine and packs the answer.
 */
import { passportCard, realityCard, riskCard, whatIfCard } from '../../core/assistant/cards.js';
import { ASSISTANT_NAME } from '../../core/assistant/knowledge.js';
import { reviewPlan, verdictFor } from '../../core/planner/checks.js';
import { SITE_URL } from '../../core/product.js';
import type { ToolkitTab } from '../../core/schemas/assistant.js';
import {
  type EventDetails,
  type EventPlan,
  MAX_REVIEW_ISSUES,
} from '../../core/schemas/planner.js';
import { defaultAssumptions, simulateBudget } from '../../core/tools/budget-risk.js';
import {
  type PassportData,
  encodePassport,
  passportChecks,
  planFingerprint,
} from '../../core/tools/passport.js';
import { clipText } from '../../core/text.js';
import { realityCheck } from '../../core/tools/reality/reality-check.js';
import { type ChangeImpact, parseChange } from '../../core/tools/what-if/what-if.js';
import {
  type WhatIfInput,
  emptyReport,
  whatIfReply,
  whatIfReport,
} from '../../core/tools/what-if/what-if-report.js';
import { type ChatMemory, PAGE_SOURCES, type ToolContext, type ToolOutcome } from './types.js';

/** A WhatsApp message part holds 4,096 characters; a longer link would be cut. */
const MAX_MESSAGE_LINK_CHARS = 3_000;
const NO_PLAN =
  'Let’s make a plan first. Tell me the kind of event, the date, how many guests and the budget, for example: "College fest on 20 Jan 2027 for 300 people, budget 2 lakh".';
const PLAN_WAITING =
  'Let’s make the plan first: say "yes, plan it" and the three agents will start on your event.';

/**
 * The answer when a tool needs a plan and there is none yet: with an event already on the form
 * one word starts the trio; otherwise the four details it needs.
 * @example
 * planFirst({ fill: {} }); // 'Let’s make a plan first. Tell me …'
 */
export function planFirst(memory: ChatMemory): string {
  return memory.event === undefined ? NO_PLAN : PLAN_WAITING;
}
const CHANGE_HELP =
  'I could not tell what to change. Try "make it 300 guests", "budget 2 lakh", "move lunch to 1 PM", "extend the games to 8 PM", "start at 6 PM" or "make it outdoor".';

type PlannedRun = (event: EventDetails, plan: EventPlan) => ToolOutcome | Promise<ToolOutcome>;

/** Runs `run` on the chat's event and plan, or asks for a plan first. */
export function withPlan(
  context: ToolContext,
  run: PlannedRun,
): ToolOutcome | Promise<ToolOutcome> {
  const { event, plan } = context.memory;
  return event === undefined || plan === undefined
    ? { reply: planFirst(context.memory) }
    : run(event, plan);
}

/** On the website the matching toolkit tab opens beside the answer. */
export function tabFor(context: ToolContext, tab: ToolkitTab): Pick<ToolOutcome, 'action'> {
  return PAGE_SOURCES.has(context.source) ? { action: { type: 'open_tool', tool: tab } } : {};
}

/** How long the edit's name may quote the person's words. */
const MAX_EDIT_QUOTE = 80;

/**
 * What a what-if does next: on a page, an undoable edit applied to the page's plan (the page runs
 * the same change through the same code, with its locks); elsewhere, the chat's own plan moves.
 * Only a change that really moved something is sent; otherwise the page just shows the tab.
 */
function whatIfFollowUp(
  context: ToolContext,
  impact: ChangeImpact | undefined,
  before: { readonly event: EventDetails; readonly plan: EventPlan },
): Pick<ToolOutcome, 'action' | 'memory'> {
  if (impact === undefined) return {};
  const moved =
    impact.applied &&
    JSON.stringify([impact.event, impact.plan]) !== JSON.stringify([before.event, before.plan]);
  if (!moved) return tabFor(context, 'what_if');
  if (PAGE_SOURCES.has(context.source)) {
    const label = `${ASSISTANT_NAME}: ${clipText(context.message.trim(), MAX_EDIT_QUOTE)}`;
    return { action: { type: 'apply_change', change: impact.change, label } };
  }
  return { memory: { ...context.memory, event: impact.event, plan: impact.plan } };
}

/** How long a what-if waits for the live weather before the monthly averages stand in. */
const WHAT_IF_WEATHER_MS = 1_500;

/** The live weather for the event within the time budget, or undefined (the averages stand in). */
async function weatherWithin(
  context: ToolContext,
  event: EventDetails,
  plan: EventPlan,
): Promise<WhatIfInput['weather']> {
  if (context.weather === undefined) return undefined;
  const budget = AbortSignal.timeout(WHAT_IF_WEATHER_MS);
  const signal = context.signal === undefined ? budget : AbortSignal.any([budget, context.signal]);
  const late = new Promise<undefined>((resolve) => {
    signal.addEventListener('abort', () => resolve(undefined), { once: true });
  });
  try {
    return (await Promise.race([context.weather({ event, plan, signal }), late]))?.facts;
  } catch {
    return undefined;
  }
}

/**
 * What if: the change read from the person's words (or the model's rewording), applied and
 * checked against the season. The reply is always code's, so the chat never says a change was
 * made that was not; with no change, no caution and nothing the plan lacks, it says how to ask.
 */
export const whatIf = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, async (event, plan) => {
    // The person's own words first: the router's rewording can turn "budget is now 18k" into "+18k".
    const change =
      parseChange(context.message, context.today, event, plan) ??
      parseChange(context.args.change ?? '', context.today, event, plan);
    const weather = await weatherWithin(context, event, plan);
    const report = whatIfReport({
      said: context.message.trim() === '' ? (context.args.change ?? '') : context.message,
      event,
      plan,
      today: context.today,
      locks: new Set(context.memory.locks ?? []),
      ...(weather === undefined ? {} : { weather }),
      ...(change === undefined ? {} : { change }),
    });
    if (emptyReport(report)) return { reply: CHANGE_HELP };
    return {
      reply: whatIfReply(report),
      card: whatIfCard(report),
      ...whatIfFollowUp(context, report.impact, { event, plan }),
      suggestions: ['Show the budget risk', 'Run a rain drill', 'Check holidays and permissions'],
    };
  });

export const budgetRisk = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, (event, plan) => ({
    card: riskCard(simulateBudget(event.budget, defaultAssumptions(event, plan))),
    ...tabFor(context, 'budget_risk'),
    suggestions: ['What if the budget is 20% lower?', 'Run a vendor no-show drill'],
  }));

export const reality = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, (event, plan) => ({
    card: realityCard(realityCheck(event, context.today, plan)),
    ...tabFor(context, 'reality_check'),
    suggestions: ['Show the task list', 'Write the invite'],
  }));

/** The passport of the chat's plan: its id, the fresh checks and, when it fits, the link. */
export const passport = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, async (event, plan) => {
    const issues = context.memory.review?.issues ?? reviewPlan(event, plan, context.today);
    const data: PassportData = {
      v: 1,
      event,
      plan,
      verdict: context.memory.review?.verdict ?? verdictFor(issues),
      rounds: context.memory.rounds ?? 0,
      resolved: context.memory.resolved ?? 0,
      open: issues.map((issue) => issue.message).slice(0, MAX_REVIEW_ISSUES),
      models: [],
      issuedOn: context.today,
    };
    const link = `${SITE_URL}/passport#${encodePassport(data)}`;
    const linkFits = !PAGE_SOURCES.has(context.source) && link.length <= MAX_MESSAGE_LINK_CHARS;
    return {
      reply: linkFits
        ? `Anyone can re-check this plan here: ${link}`
        : 'Here is the passport. The link re-runs every check in the reader’s own browser.',
      card: passportCard(await planFingerprint(data), passportChecks(data, context.today)),
      ...tabFor(context, 'passport'),
    };
  });
