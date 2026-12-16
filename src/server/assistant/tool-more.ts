/**
 * The assistant's day-of and hand-off tools: Plan B drills, tasks, the event kit and Solo vs Trio.
 *
 * Responsibility: read what the person asked for (which disruption, which kit piece), run core's
 * engine on the chat's plan and answer with its card. A drill never changes the plan: it is a
 * rehearsal, run with the page's locked lines; when it fits the words only partly, the fast model
 * writes a Plan B for them (checked by code) and the card says how it was made. On the website
 * the matching toolkit tab opens; elsewhere (WhatsApp, the API) the text a person would forward
 * comes in the reply, and the arena makes its one Solo call here.
 * Boundary: every value is the engine's; this file picks the engine and packs the answer.
 */
import { drillCard } from '../../core/assistant/cards-drill.js';
import {
  arenaCard,
  kitCard,
  kitPieceIn,
  kitText,
  tasksCard,
} from '../../core/assistant/cards-more.js';
import { scorePlan } from '../../core/tools/arena.js';
import {
  DISRUPTION_LABELS,
  type SituationRead,
  needsWriting,
  readSituation,
  situationDrill,
} from '../../core/tools/drills/drills.js';
import { buildEventKit } from '../../core/tools/event-kit.js';
import { reminderText, taskAlerts, tasksFromPlan } from '../../core/tools/tasks.js';
import { writePlanB } from './plan-b.js';
import { askSolo } from './solo.js';
import { tabFor, withPlan } from './tool-checks.js';
import { PAGE_SOURCES, type ToolContext, type ToolOutcome } from './types.js';

const DRILL_HELP =
  'Which problem should we rehearse? Try "the speaker is 45 minutes late", "the birthday person is 30 minutes late", "guests are 30 minutes late", "heavy rain at 5", "power cut", "the DJ cancelled", "projector down", "50 extra guests" or "food is running short".';
const DRILL_SUGGESTIONS = [
  'Run a power cut drill',
  'What if 50 extra guests come?',
  'Show the task list',
];

/** The situation in the person's own words first, then the router's copy (their figures win too). */
function situationOf(context: ToolContext): SituationRead {
  const own = readSituation(context.message);
  const copied = readSituation(context.args.change ?? '');
  const read = own.input === undefined && copied.input !== undefined ? copied : own;
  if (read.input === undefined) return read;
  const { delayMinutes, extraGuests } = context.args;
  return {
    ...read,
    input: {
      ...(delayMinutes === undefined ? {} : { delayMinutes }),
      ...(extraGuests === undefined ? {} : { extraGuests }),
      ...read.input,
    },
  };
}

/** The drill's own words: a Plan B is a rehearsal, so the plan stays as it is until applied. */
const PLAN_B_REPLY = 'Here is a Plan B for that. Your plan stays as it is unless you apply it.';

export const drill = (context: ToolContext): ToolOutcome | Promise<ToolOutcome> =>
  withPlan(context, async (event, plan) => {
    const read = situationOf(context);
    const locks = new Set(context.memory.locks ?? []);
    const base = situationDrill(event, plan, read, context.today, locks);
    if (base === undefined) return { reply: DRILL_HELP };
    const shown = needsWriting(read)
      ? (
          await writePlanB(
            {
              llm: context.fastLlm,
              newNonce: context.newNonce,
              ...(context.logger === undefined ? {} : { logger: context.logger }),
            },
            {
              event,
              plan,
              today: context.today,
              locks,
              base,
              details: read.input ?? read.details,
              message: context.message,
              ...(context.signal === undefined ? {} : { signal: context.signal }),
            },
          )
        ).drill
      : base;
    const [other] = read.also;
    return {
      reply: PLAN_B_REPLY,
      card: drillCard(shown),
      ...tabFor(context, 'drill'),
      suggestions: [
        ...(other === undefined ? [] : [`Plan B for: ${DISRUPTION_LABELS[other].toLowerCase()}`]),
        ...DRILL_SUGGESTIONS,
      ],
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
      suggestions: [
        kit.sponsored ? 'Write the sponsor email' : 'Write the invite',
        'Make the poster text',
        'List the volunteers',
      ],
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
