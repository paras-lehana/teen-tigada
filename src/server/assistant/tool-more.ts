/**
 * The assistant's day-of and hand-off tools: Plan B drills, tasks, the event kit and Solo vs Trio.
 *
 * Responsibility: read what the person asked for (which disruption, which kit piece), run core's
 * engine on the chat's plan and answer with its card. A drill never changes the plan: it is a
 * rehearsal. On the website the matching toolkit tab opens; elsewhere (WhatsApp, the API) the
 * text a person would forward comes in the reply, and the arena makes its one Solo call here.
 * Boundary: every value is the engine's; this file picks the engine and packs the answer.
 */
import {
  arenaCard,
  drillCard,
  kitCard,
  kitPieceIn,
  kitText,
  tasksCard,
} from '../../core/assistant/cards-more.js';
import { scorePlan } from '../../core/tools/arena.js';
import { type DrillInput, matchDisruption, runDrill } from '../../core/tools/drills/drills.js';
import { buildEventKit } from '../../core/tools/event-kit.js';
import { reminderText, taskAlerts, tasksFromPlan } from '../../core/tools/tasks.js';
import { askSolo } from './solo.js';
import { tabFor, withPlan } from './tool-checks.js';
import { PAGE_SOURCES, type ToolContext, type ToolOutcome } from './types.js';

const DRILL_HELP =
  'Which problem should we rehearse? Try "the speaker is 45 minutes late", "guests are 30 minutes late", "heavy rain at 5", "power cut", "the DJ cancelled", "projector down", "50 extra guests" or "food is running short".';

/** The disruption in the person's own words first, then the router's (their figures win too). */
function drillInputOf(context: ToolContext): DrillInput | undefined {
  const found = matchDisruption(context.message) ?? matchDisruption(context.args.change ?? '');
  if (found === undefined) return undefined;
  const { delayMinutes, extraGuests } = context.args;
  return {
    ...(delayMinutes === undefined ? {} : { delayMinutes }),
    ...(extraGuests === undefined ? {} : { extraGuests }),
    ...found,
  };
}

export const drill = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, (event, plan) => {
    const input = drillInputOf(context);
    if (input === undefined) return { reply: DRILL_HELP };
    return {
      card: drillCard(runDrill(event, plan, input, context.today)),
      ...tabFor(context, 'drill'),
      suggestions: ['Run a power cut drill', 'What if 50 extra guests come?', 'Show the task list'],
    };
  });

export const tasks = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, (event, plan) => {
    const list = tasksFromPlan(event, plan, context.today);
    const next = list.find((task) => task.status !== 'done');
    const forward = !PAGE_SOURCES.has(context.source) && next !== undefined;
    return {
      ...(forward ? { reply: `A reminder you can forward:\n\n${reminderText(next, event)}` } : {}),
      card: tasksCard(list, taskAlerts(list, context.today)),
      ...tabFor(context, 'tasks'),
      suggestions: ['Write the invite', 'Check holidays and permissions', 'Show the plan passport'],
    };
  });

export const eventKit = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, (event, plan) => {
    const kit = buildEventKit(event, plan, { today: context.today });
    return {
      reply: kitText(kit, kitPieceIn(context.args.topic ?? context.message)),
      card: kitCard(kit),
      ...tabFor(context, 'event_kit'),
      suggestions: ['Write the sponsor email', 'Make the poster text', 'List the volunteers'],
    };
  });

/** On the website the arena tab runs Solo itself; elsewhere one Solo call is made here. */
export const arena = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, async (event, plan) => {
    if (PAGE_SOURCES.has(context.source)) {
      return {
        reply:
          'Solo vs Trio is open under your plan. Press "Run Solo" to score one plain prompt with the same rules.',
        ...tabFor(context, 'arena'),
      };
    }
    const solo = await askSolo(context.llm, event, context.newNonce(), context.signal);
    const soloScore =
      solo.plan === undefined ? undefined : scorePlan(event, solo.plan, context.today);
    return {
      card: arenaCard(scorePlan(event, plan, context.today), soloScore, context.memory.rounds ?? 0),
      suggestions: ['Why three agents?', 'Show the plan passport'],
    };
  });
