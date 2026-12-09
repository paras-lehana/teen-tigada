/**
 * The offline twins of the Mastermind and the Workhorse.
 *
 * Responsibility: answer without a model, from the event-type tables: the Mastermind's steps
 * (one per plan area, plus a weather step outdoors and a catch-up step at short notice) and the
 * Workhorse's first draft (the template schedule from the start time, a budget split that adds up
 * exactly with the food floor and contingency kept, and the template checklist with anything
 * already late folded into one "do today" task). Boundary: pure and deterministic; today's date
 * is passed in. A feasible event's offline draft passes every Workhorse rule.
 */
import { formatInr, formatPercent } from '../format.js';
import { clockOf } from '../schemas/common.js';
import {
  type ChecklistItem,
  type EventDetails,
  type EventPlan,
  MAX_PLAN_TEXT_CHARS,
  type MastermindOutput,
  type PlanArea,
  type PlanStep,
} from '../schemas/planner.js';
import { clipText } from '../text.js';
import { balanceBudget, budgetLines, coverFunded, fitChecklist } from './builders.js';
import { EVENT_PROFILES } from './event-types.js';
import {
  MIN_CONTINGENCY_SHARE,
  QUIET_HOURS_START,
  daysLeft,
  eventStart,
  foodFloorTotal,
  layoutSchedule,
  minContingency,
} from './plan-math.js';

interface StepSpec {
  readonly area: PlanArea;
  readonly title: string;
  readonly text: string;
}

function step(id: number, spec: StepSpec): PlanStep {
  return {
    id: `step-${id}`,
    area: spec.area,
    title: spec.title,
    instructions: clipText(spec.text, MAX_PLAN_TEXT_CHARS),
  };
}

/**
 * The Mastermind's offline plan of work: 3 to 5 steps covering the schedule, the budget and the
 * checklist, with the event's own figures written into each step.
 * @example
 * mastermindOffline(event, '2026-12-09').steps.map((s) => s.area); // includes 'schedule', 'budget', 'checklist'
 */
export function mastermindOffline(event: EventDetails, today: string): MastermindOutput {
  const profile = EVENT_PROFILES[event.eventType];
  const left = daysLeft(today, event.date);
  const outdoor = event.venue === 'outdoor';
  const specs: StepSpec[] = [
    {
      area: 'schedule',
      title: 'Build the event-day schedule',
      text: `Start at ${eventStart(event)}, keep blocks in order with no overlaps${outdoor ? `, and end by ${clockOf(QUIET_HOURS_START)} for the outdoor loudspeaker rule` : ''}.`,
    },
    {
      area: 'budget',
      title: 'Split the budget',
      text: `Split ${formatInr(event.budget)} in whole rupees so the lines add up exactly; keep ${formatPercent(MIN_CONTINGENCY_SHARE)} (${formatInr(minContingency(event.budget))}) for contingency and ${formatInr(foodFloorTotal(event))} for food.`,
    },
    {
      area: 'checklist',
      title: 'Write the checklist',
      text: `List tasks with an owner and a due day; ${left} days are left, so nothing is due earlier than that.`,
    },
  ];
  if (left < profile.minLeadDays) {
    specs.push({
      area: 'checklist',
      title: 'Catch up on late bookings',
      text: `A ${profile.label.toLowerCase()} usually needs ${profile.minLeadDays} days; book the venue and food first.`,
    });
  }
  if (outdoor) {
    specs.push({
      area: 'schedule',
      title: 'Plan for the weather',
      text: 'Keep a covered backup space and a call-off time in case of rain or heat.',
    });
  }
  return {
    goal: clipText(
      `Plan a ${profile.label.toLowerCase()} for ${event.guests} guests on ${event.date} within ${formatInr(event.budget)}.`,
      MAX_PLAN_TEXT_CHARS,
    ),
    steps: specs.map((spec, index) => step(index + 1, spec)),
  };
}

/** One task for everything that should already have happened, due today. */
function doTodayTask(late: readonly ChecklistItem[], left: number): ChecklistItem[] {
  const [first] = late;
  if (first === undefined) return [];
  const list = late.map((item) => item.task).join('; ');
  return [
    {
      task: clipText(`Do today, already late: ${list}`, MAX_PLAN_TEXT_CHARS),
      category: first.category,
      daysBefore: left,
      owner: first.owner,
    },
  ];
}

/**
 * The Workhorse's offline first draft for an event.
 * @example
 * workhorseOffline(event, '2026-12-09').budget.reduce((s, l) => s + l.amount, 0) === event.budget; // true
 */
export function workhorseOffline(event: EventDetails, today: string): EventPlan {
  const profile = EVENT_PROFILES[event.eventType];
  const left = daysLeft(today, event.date);
  const amounts = balanceBudget(event, profile.weights);
  const possible = profile.tasks.filter((t) => t.daysBefore <= left);
  const late = profile.tasks.filter((t) => t.daysBefore > left);
  const checklist = coverFunded([...doTodayTask(late, left), ...possible], amounts, left);
  return {
    schedule: layoutSchedule(profile.blocks, eventStart(event), event.venue),
    budget: budgetLines(amounts, event.guests, {}),
    checklist: fitChecklist(checklist),
  };
}
