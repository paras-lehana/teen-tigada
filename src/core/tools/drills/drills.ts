/**
 * Plan B drills: rehearse one thing going wrong on the day and get a ready recovery.
 *
 * Responsibility: run one disruption (late speaker, heavy rain, power cut, vendor no-show, dead
 * projector, guest surge, food or drinks running out) against an event and its plan, deterministically:
 * the Devil's Advocate's cascade of knock-on effects, the Workhorse's three-step recovery, the
 * schedule before and after (re-laid by the offline repair only when a schedule rule the
 * Workhorse can fix still fails), the money moved, copyable messages for volunteers, a vendor and
 * guests, and the rules' review of the new plan. Boundary: pure; the cases live in
 * drill-timing.ts, drill-weather.ts, drill-supply.ts and drill-surge.ts, and the disruptions and
 * the message reader in drill-data.ts.
 */
import { reviewPlan } from '../../planner/checks.js';
import { CATEGORY_LABELS, EVENT_PROFILES } from '../../planner/event-types.js';
import { type BudgetAmounts, amountsByCategory } from '../../planner/plan-math.js';
import { repairPlan } from '../../planner/repair.js';
import {
  type BudgetCategory,
  type BudgetLine,
  type EventDetails,
  type EventPlan,
  MAX_GUESTS,
  MAX_PLAN_TEXT_CHARS,
  type ReviewIssue,
  type ScheduleItem,
} from '../../schemas/planner.js';
import { clipText } from '../../text.js';
import {
  type BudgetMove,
  type DrillCase,
  type DrillContext,
  type DrillMessage,
} from './drill-context.js';
import {
  DEFAULT_DELAY,
  DRILL_DELAY_RANGE,
  type Disruption,
  type DrillInput,
  VENDOR_LINES,
  type VendorLine,
} from './drill-data.js';
import { drinksShort, foodShort, vendorNoShow } from './drill-supply.js';
import { guestSurge } from './drill-surge.js';
import { guestsLate, powerCut, projectorDown, speakerLate } from './drill-timing.js';
import { heavyRain } from './drill-weather.js';
import { dayLimit, toItems, toSpans } from '../schedule-ops.js';

export type { BudgetMove, DrillMessage } from './drill-context.js';
export {
  DISRUPTIONS,
  DISRUPTION_LABELS,
  type Disruption,
  type DrillInput,
  VENDOR_LINES,
  VENDOR_NAMES,
  type VendorLine,
  matchDisruption,
} from './drill-data.js';

/** One rehearsed disruption and its recovery. */
export interface DrillResult {
  readonly disruption: Disruption;
  readonly title: string;
  /** The Devil's Advocate: knock-on effects, two to five. */
  readonly cascade: string[];
  /** The Workhorse: exactly three steps. */
  readonly recovery: [string, string, string];
  readonly before: ScheduleItem[];
  readonly after: ScheduleItem[];
  readonly budgetMoves: BudgetMove[];
  /** Copyable coordinator messages: volunteers, a vendor or caterer, and guests. */
  readonly messages: DrillMessage[];
  /** The rules' review of the plan after the disruption. */
  readonly issues: ReviewIssue[];
  /** The event and plan after the recovery, ready to apply to the page's plan. */
  readonly event: EventDetails;
  readonly plan: EventPlan;
  /** Set when locked lines kept the money where it was: the moves were not made. */
  readonly heldBack?: string;
}

/** A surge with no count given assumes a fifth more guests, and at least ten. */
const SURGE_SHARE = 0.2;
const MIN_SURGE = 10;

const CASES: Readonly<Record<Disruption, (context: DrillContext) => DrillCase>> = {
  speaker_late: speakerLate,
  guests_late: guestsLate,
  heavy_rain: heavyRain,
  power_cut: powerCut,
  vendor_no_show: vendorNoShow,
  projector_down: projectorDown,
  guest_surge: guestSurge,
  food_short: foodShort,
  drinks_short: drinksShort,
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, Math.round(value)));
}

/** The caterer when food is funded, else the best-funded other vendor line. */
function usualVendor(amounts: Readonly<BudgetAmounts>): VendorLine {
  const ranked = [...VENDOR_LINES].sort((a, b) => amounts[b] - amounts[a]);
  return amounts.food > 0 ? 'food' : (ranked[0] ?? 'food');
}

function drillContext(event: EventDetails, plan: EventPlan, input: DrillInput): DrillContext {
  const amounts = amountsByCategory(plan.budget);
  const surge = Math.max(MIN_SURGE, Math.ceil(event.guests * SURGE_SHARE));
  return {
    event,
    plan,
    spans: toSpans(plan.schedule),
    amounts,
    limit: dayLimit(event.venue),
    delay: clamp(
      input.delayMinutes ?? DEFAULT_DELAY[input.disruption],
      DRILL_DELAY_RANGE.min,
      DRILL_DELAY_RANGE.max,
    ),
    extraGuests: clamp(input.extraGuests ?? surge, 1, Math.max(1, MAX_GUESTS - event.guests)),
    vendor: input.vendor ?? usualVendor(amounts),
    label: EVENT_PROFILES[event.eventType].label.toLowerCase(),
  };
}

/** The budget after the moves: one line per moved category, a new line for a new category. */
function movedBudget(budget: readonly BudgetLine[], moves: readonly BudgetMove[]): BudgetLine[] {
  const byCategory = new Map(moves.map((move) => [move.category, move]));
  const seen = new Set<BudgetCategory>();
  const kept = budget.flatMap((line) => {
    const move = byCategory.get(line.category);
    if (move === undefined) return [line];
    if (seen.has(line.category)) return [];
    seen.add(line.category);
    return [{ ...line, amount: move.to }];
  });
  const added = moves
    .filter((move) => !seen.has(move.category) && move.to > 0)
    .map((move) => ({
      category: move.category,
      amount: move.to,
      note: clipText(move.note, MAX_PLAN_TEXT_CHARS),
    }));
  return [...kept, ...added];
}

/** The schedule re-laid by the offline repair only if a schedule rule it can fix still fails. */
function settled(event: EventDetails, plan: EventPlan, today: string): EventPlan {
  const issues = reviewPlan(event, plan, today);
  const broken = issues.some((issue) => issue.area === 'schedule' && issue.fixBy === 'workhorse');
  return broken ? { ...plan, schedule: repairPlan(event, plan, issues, today).schedule } : plan;
}

/**
 * Rehearses one disruption against the plan, deterministically. A move that would touch a
 * locked budget line holds all the money back (`heldBack` says why); the schedule still moves.
 * @example
 * runDrill(event, plan, { disruption: 'heavy_rain' }, '2026-12-14').recovery.length; // 3
 */
export function runDrill(
  event: EventDetails,
  plan: EventPlan,
  input: DrillInput,
  today: string,
  locks: ReadonlySet<BudgetCategory> = new Set(),
): DrillResult {
  const made = CASES[input.disruption](drillContext(event, plan, input));
  const next = made.guests === event.guests ? event : { ...event, guests: made.guests };
  const locked = made.moves.filter((move) => locks.has(move.category));
  const moves = locked.length === 0 ? made.moves : [];
  const draft: EventPlan = {
    schedule: toItems(made.spans),
    budget: movedBudget(plan.budget, moves),
    checklist: plan.checklist,
  };
  const final = settled(next, draft, today);
  return {
    disruption: input.disruption,
    title: made.title,
    cascade: made.cascade,
    recovery: made.recovery,
    before: plan.schedule,
    after: final.schedule,
    budgetMoves: moves,
    messages: made.messages,
    issues: reviewPlan(next, final, today),
    event: next,
    plan: final,
    ...(locked.length === 0 ? {} : { heldBack: heldBackWords(locked) }),
  };
}

/** Why a drill moved no money: the lines it needed are locked. */
function heldBackWords(locked: readonly BudgetMove[]): string {
  const names = locked.map((move) => CATEGORY_LABELS[move.category]).join(' and ');
  return `No money moved: ${names} ${locked.length === 1 ? 'is' : 'are'} locked. Unlock ${locked.length === 1 ? 'it' : 'them'} to let the drill move money, or cover the cost another way.`;
}
