/**
 * Plan B drills: rehearse one thing going wrong on the day and get a ready recovery.
 *
 * Responsibility: run one disruption (late speaker, late guest of honour, late guests, heavy
 * rain, power cut, vendor no-show, dead projector, guest surge, food or drinks running out), or a
 * general Plan B when the words name a problem no drill covers, against an event and its plan,
 * deterministically: the Devil's Advocate's cascade of knock-on effects, the Workhorse's
 * three-step recovery, the schedule before and after (re-laid by the offline repair only when a
 * schedule rule the Workhorse can fix still fails), the money moved, copyable messages for
 * volunteers, a vendor and guests, code's own lines for what the message added (hungry guests,
 * another problem), and the rules' review of the new plan. Boundary: pure; the cases live in the
 * other drill-*.ts files, the reading in drill-read.ts, the money in drill-money.ts.
 */
import { reviewPlan } from '../../planner/checks.js';
import { repairPlan } from '../../planner/repair.js';
import type { PlanBMade } from '../../schemas/plan-b.js';
import type {
  BudgetCategory,
  EventDetails,
  EventPlan,
  ReviewIssue,
  ScheduleItem,
} from '../../schemas/planner.js';
import {
  type BudgetMove,
  type DrillCase,
  type DrillContext,
  type DrillMessage,
} from './drill-context.js';
import { customBase } from './drill-custom.js';
import type { Disruption, DrillDetails, DrillInput } from './drill-data.js';
import { guestOfHonourLate } from './drill-honoree.js';
import { heldBackWords, movedBudget } from './drill-money.js';
import { extraLines } from './drill-needs.js';
import type { SituationRead } from './drill-read.js';
import { type DrillCaseInput, drillContextFor } from './drill-setup.js';
import { drinksShort, foodShort, vendorNoShow } from './drill-supply.js';
import { guestSurge } from './drill-surge.js';
import { guestsLate, powerCut, projectorDown, speakerLate } from './drill-timing.js';
import { heavyRain } from './drill-weather.js';
import { toItems } from '../schedule-ops.js';

export type { BudgetMove, DrillMessage } from './drill-context.js';
export {
  DISRUPTIONS,
  DISRUPTION_LABELS,
  type Disruption,
  type DrillInput,
  VENDOR_LINES,
  VENDOR_NAMES,
  type VendorLine,
} from './drill-data.js';
export {
  type DrillFit,
  type SituationRead,
  matchDisruption,
  needsWriting,
  readSituation,
} from './drill-read.js';

/** One rehearsed disruption and its recovery. */
export interface DrillResult {
  /** The drill run, or 'custom' for a general Plan B with no drill behind it. */
  readonly disruption: Disruption | 'custom';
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
  /** Code's lines for what the message added (a need, another problem), at most two. */
  readonly extras: readonly string[];
  /** How this Plan B was made, for the made-by note. */
  readonly made: PlanBMade;
}

const MAX_EXTRA_LINES = 2;

const CASES: Readonly<Record<Disruption, (context: DrillContext) => DrillCase>> = {
  speaker_late: speakerLate,
  guest_of_honour_late: guestOfHonourLate,
  guests_late: guestsLate,
  heavy_rain: heavyRain,
  power_cut: powerCut,
  vendor_no_show: vendorNoShow,
  projector_down: projectorDown,
  guest_surge: guestSurge,
  food_short: foodShort,
  drinks_short: drinksShort,
};

/** The schedule re-laid by the offline repair only if a schedule rule it can fix still fails. */
function settled(event: EventDetails, plan: EventPlan, today: string): EventPlan {
  const issues = reviewPlan(event, plan, today);
  const broken = issues.some((issue) => issue.area === 'schedule' && issue.fixBy === 'workhorse');
  return broken ? { ...plan, schedule: repairPlan(event, plan, issues, today).schedule } : plan;
}

/** Everything one rehearsal needs, in one object. */
interface Rehearsal {
  readonly plan: EventPlan;
  readonly input: DrillCaseInput;
  readonly today: string;
  readonly locks: ReadonlySet<BudgetCategory>;
  readonly also: readonly Disruption[];
  readonly made: PlanBMade;
}

function rehearse(event: EventDetails, ask: Rehearsal): DrillResult {
  const { plan, input, today } = ask;
  const context = drillContextFor(event, plan, input);
  const made =
    input.disruption === 'custom'
      ? customBase(context, input.delayMinutes !== undefined, input.thing)
      : CASES[input.disruption](context);
  const next = made.guests === event.guests ? event : { ...event, guests: made.guests };
  const locked = made.moves.filter((move) => ask.locks.has(move.category));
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
    extras: extraLines(context, made.spans, made.covers ?? [], ask.also).slice(0, MAX_EXTRA_LINES),
    made: ask.made,
  };
}

/** A drill with facts beyond its own figures was covered by code's extra lines. */
function madeOf(input: DrillDetails): PlanBMade {
  const more = (input.needs ?? []).length > 0 || input.presentGuests !== undefined;
  return { kind: more ? 'covered' : 'preset' };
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
  return rehearse(event, { plan, input, today, locks, also: [], made: madeOf(input) });
}

/**
 * The Plan B for a message read with readSituation: its drill (with a line for each other
 * problem named), a general Plan B when only a problem was named, or undefined when nothing
 * went wrong. A Plan B that fits only partly is marked as the closest one until a model's words
 * for it pass the checks.
 * @example
 * situationDrill(event, plan, readSituation('the birthday boy is late'), today)?.disruption; // 'guest_of_honour_late'
 */
export function situationDrill(
  event: EventDetails,
  plan: EventPlan,
  read: SituationRead,
  today: string,
  locks: ReadonlySet<BudgetCategory> = new Set(),
): DrillResult | undefined {
  const closest: PlanBMade = { kind: 'closest', reason: 'unavailable' };
  if (read.input !== undefined) {
    const made = read.fit === 'partial' ? closest : madeOf(read.input);
    return rehearse(event, { plan, input: read.input, today, locks, also: read.also, made });
  }
  if (!read.problem) return undefined;
  const input: DrillCaseInput = { ...read.details, disruption: 'custom' };
  return rehearse(event, { plan, input, today, locks, also: [], made: closest });
}
