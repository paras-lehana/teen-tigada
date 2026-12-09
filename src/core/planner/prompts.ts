/**
 * The three agents' model prompts.
 *
 * Responsibility: tell each agent its job in plain words with the event's facts, India's date
 * today and the days left, the event type's guidance (budget weights, food floor, contingency,
 * the outdoor quiet hours) and the contract's limits. Everything the browser sent as free text
 * (the user's notes, the steps, a plan, the issues) is PII-redacted and fenced with the
 * per-request nonce, because the model must treat it as data. Boundary: strings only; the server
 * sends them and zod plus the guards judge every reply.
 */
import { formatInr, formatPercent } from '../format.js';
import { wrapUntrusted } from '../genai/prompt-boundary.js';
import { type Prompt, buildPrompt, factsBlock } from '../genai/prompt.js';
import { redactPii } from '../privacy/redact.js';
import { MINUTES_PER_HOUR, clockOf } from '../schemas/common.js';
import {
  BUDGET_CATEGORIES,
  type EventDetails,
  type EventPlan,
  MAX_CHECKLIST_ITEMS,
  MAX_MODEL_RISKS,
  MAX_PLAN_TEXT_CHARS,
  MAX_SCHEDULE_ITEMS,
  MAX_SHORT_LABEL_CHARS,
  MAX_STEPS,
  type MastermindOutput,
  PLAN_AREAS,
  type ReviewIssue,
  eventPlanSchema,
  mastermindOutputSchema,
  modelRisksSchema,
} from '../schemas/planner.js';
import { EVENT_PROFILES } from './event-types.js';
import {
  MAX_EVENT_MINUTES,
  MIN_CONTINGENCY_SHARE,
  QUIET_HOURS_END,
  QUIET_HOURS_START,
  daysLeft,
  eventStart,
  foodFloorTotal,
  minContingency,
} from './plan-math.js';

const QUIET_FROM = clockOf(QUIET_HOURS_START);
const QUIET_UNTIL = clockOf(QUIET_HOURS_END);

/** What every agent is told: the event and India's date today (the server's clock). */
export interface PlannerInput {
  readonly event: EventDetails;
  readonly today: string;
}

export interface WorkhorseDraftInput extends PlannerInput {
  readonly steps: MastermindOutput;
}

export interface WorkhorseFixInput extends WorkhorseDraftInput {
  readonly previous: EventPlan;
  readonly issues: readonly ReviewIssue[];
}

export interface AdvocateInput extends PlannerInput {
  readonly plan: EventPlan;
}

const MASTERMIND_RULES: readonly string[] = [
  'You are the Mastermind of a three-agent event-planning team. Break the planning into steps for the Workhorse, who does the detailed work.',
  `Write ${PLAN_AREAS.length} to ${MAX_STEPS} steps covering all three areas: at least one step each with area "schedule", "budget" and "checklist". Give each step a unique id such as "step-1".`,
  'Each step says in one line what the Workhorse must do, using the event facts and the user notes. Do not write the plan yourself.',
];

const WORKHORSE_RULES: readonly string[] = [
  "You are the Workhorse of a three-agent event-planning team. Complete the Mastermind's steps: a schedule, a budget split and a checklist.",
  `Schedule: at most ${MAX_SCHEDULE_ITEMS} blocks on the event day, HH:MM 24-hour times, in time order, each ending after it starts, no overlaps, and the whole day ${MAX_EVENT_MINUTES / MINUTES_PER_HOUR} hours or less.`,
  'Budget: whole rupees only. The lines must add up to exactly the total budget. Use each category at most once. Keep the food and contingency minimums given in the guidance.',
  `Checklist: at most ${MAX_CHECKLIST_ITEMS} tasks, each with an owner and "daysBefore" (0 means on the event day), never more than the days left. Every budget line that has money needs at least one task.`,
  'You may work out amounts and times from the facts; every other number must come from the facts.',
  `Keep titles and owners under ${MAX_SHORT_LABEL_CHARS} characters and notes and tasks under ${MAX_PLAN_TEXT_CHARS}.`,
];

const FIX_RULES: readonly string[] = [
  "This is a fix round: the Devil's Advocate sent your previous plan back. Return the whole corrected plan.",
  'Fix every listed issue. Keep everything that was not wrong as it was.',
];

const ADVOCATE_RULES: readonly string[] = [
  `You are the Devil's Advocate of a three-agent event-planning team. Code has already checked every number: totals, food per guest, contingency, times, overlaps, the ${QUIET_FROM} rule and due dates. Never comment on arithmetic, totals or times.`,
  `List at most ${MAX_MODEL_RISKS} soft risks the rules cannot see: weather, permissions and licences, safety and crowding, food and dietary needs, accessibility, and anything in the user notes that the plan ignores.`,
  'Severity: "high" only for a real danger or a likely failure of the event, "medium" for something the plan should add, "low" for a nice-to-have. Skip any risk that a checklist task or schedule item already covers, even in other words; return an empty list when the plan already handles these.',
  'Do not state any number that is not in the facts or the plan.',
];

/** Untrusted text: redacted again (the plan and issues come from the browser), then fenced. */
function fence(label: string, text: string, nonce: string): string {
  return wrapUntrusted(label, redactPii(text).text, nonce);
}

function eventFacts({ event, today }: PlannerInput): string {
  const profile = EVENT_PROFILES[event.eventType];
  const usual = event.startTime === undefined ? ' (usual for this kind of event)' : '';
  return factsBlock([
    `Event: ${profile.label} for ${event.guests} guests, ${event.venue}.`,
    `Date: ${event.date}. Today in India is ${today}, so ${daysLeft(today, event.date)} days are left.`,
    `Total budget: ${event.budget} rupees (${formatInr(event.budget)}).`,
    `Start time: ${eventStart(event)}${usual}.`,
  ]);
}

function guidance({ event }: PlannerInput): string {
  const profile = EVENT_PROFILES[event.eventType];
  const weights = BUDGET_CATEGORIES.map((c) => `${c} ${formatPercent(profile.weights[c])}`);
  return factsBlock([
    `Usual length: about ${Math.round(profile.durationMinutes / MINUTES_PER_HOUR)} hours.`,
    `Food: at least ${profile.foodFloorPerGuest} rupees a guest, so at least ${foodFloorTotal(event)} rupees in total.`,
    `Contingency: at least ${minContingency(event.budget)} rupees (${formatPercent(MIN_CONTINGENCY_SHARE)} of the budget).`,
    `Usual budget weights: ${weights.join(', ')}.`,
    ...(event.venue === 'outdoor'
      ? [
          `Outdoor venue: India's Noise Pollution Rules, 2000 bar loudspeakers in the open from ${QUIET_FROM} to ${QUIET_UNTIL}, so every block must start at or after ${QUIET_UNTIL} and end by ${QUIET_FROM}.`,
        ]
      : []),
  ]);
}

function notesBlock({ event }: PlannerInput, nonce: string): string {
  return `Notes from the user:\n${event.notes === undefined ? 'None.' : fence('NOTES', event.notes, nonce)}`;
}

function stepLines(steps: MastermindOutput): string {
  const lines = steps.steps.map((s) => `[${s.id}] (${s.area}) ${s.title}: ${s.instructions}`);
  return [`Goal: ${steps.goal}`, ...lines].join('\n');
}

/**
 * The Mastermind's prompt: the event and the user's fenced notes.
 * @example
 * mastermindPrompt({ event, today: '2026-12-09' }, 'a1b2c3d4').user.includes('days are left'); // true
 */
export function mastermindPrompt(input: PlannerInput, nonce: string): Prompt {
  const user = `Event facts:\n${eventFacts(input)}\n\n${notesBlock(input, nonce)}`;
  return buildPrompt(MASTERMIND_RULES, user, mastermindOutputSchema);
}

/**
 * The Workhorse's prompt: a first draft from the steps, or, given the previous plan and the
 * open issues, a fix of that plan.
 * @example
 * workhorsePrompt({ event, today, steps }, 'a1b2c3d4').system.includes('Workhorse'); // true
 */
export function workhorsePrompt(
  input: WorkhorseDraftInput | WorkhorseFixInput,
  nonce: string,
): Prompt {
  const parts = [
    `Event facts:\n${eventFacts(input)}`,
    `Planning guidance:\n${guidance(input)}`,
    `Steps from the Mastermind:\n${fence('STEPS', stepLines(input.steps), nonce)}`,
    notesBlock(input, nonce),
  ];
  if (!('previous' in input)) {
    return buildPrompt(WORKHORSE_RULES, parts.join('\n\n'), eventPlanSchema);
  }
  const issues = input.issues.map(
    (i) => `[${i.id}] (${i.area}, ${i.severity}) ${i.message} Fix: ${i.fix}`,
  );
  parts.push(
    `Previous plan:\n${fence('PLAN', JSON.stringify(input.previous), nonce)}`,
    `Issues to fix:\n${fence('ISSUES', issues.join('\n') || 'None listed: recheck every rule.', nonce)}`,
  );
  return buildPrompt([...WORKHORSE_RULES, ...FIX_RULES], parts.join('\n\n'), eventPlanSchema);
}

/**
 * The Devil's Advocate's prompt: soft risks only, for the fenced plan.
 * @example
 * advocatePrompt({ event, today, plan }, 'a1b2c3d4').system.includes('Never comment on arithmetic'); // true
 */
export function advocatePrompt(input: AdvocateInput, nonce: string): Prompt {
  const user = [
    `Event facts:\n${eventFacts(input)}`,
    `Plan to review:\n${fence('PLAN', JSON.stringify(input.plan), nonce)}`,
    notesBlock(input, nonce),
  ].join('\n\n');
  return buildPrompt(ADVOCATE_RULES, user, modelRisksSchema);
}
