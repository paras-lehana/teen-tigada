/**
 * Soft risks and the final review: the critic half of the Devil's Advocate.
 *
 * Responsibility: the offline soft risks (monsoon rain outdoors, permissions for a large crowd,
 * lighting after dark), the code-side guard on the model's risks (a risk that states a figure the
 * event and plan do not contain is dropped: arithmetic belongs to the rules), and the merge of
 * rule issues (first) with soft risks into one review with its verdict. Boundary: pure. The
 * offline soft risks never send a plan back; the model's risks do only on the first review, and
 * only when rated high or medium.
 */
import { figuresGrounded } from '../genai/faithfulness.js';
import { ok, type Result } from '../result.js';
import { MINUTES_PER_HOUR, minutesOfDay } from '../schemas/common.js';
import {
  type EventDetails,
  type EventPlan,
  MAX_REVIEW_ISSUES,
  type ModelRisks,
  type Review,
  type ReviewIssue,
} from '../schemas/planner.js';
import { reviewPlan, verdictFor } from './checks.js';
import { EVENT_PROFILES } from './event-types.js';
import {
  QUIET_FROM_12H,
  QUIET_FROM_CLOCK,
  QUIET_UNTIL_12H,
  QUIET_UNTIL_CLOCK,
  eventStart,
} from './plan-math.js';
import { ruleIssue } from './rule-issue.js';

/** India's south-west monsoon months, June to September: outdoor plans need a rain backup. */
const MONSOON_MONTHS: ReadonlySet<number> = new Set([6, 7, 8, 9]);
/** Above this many guests, local police and fire offices usually expect to be told. */
const LARGE_CROWD_GUESTS = 200;
/** Roughly sunset across India in any season: later outdoor blocks need lights. */
const DUSK_MINUTES = 18 * MINUTES_PER_HOUR;
/** Figures the review prompt itself states, so a risk may quote the quiet hours. */
const QUIET_HOUR_FIGURES: readonly string[] = [
  QUIET_FROM_CLOCK,
  QUIET_UNTIL_CLOCK,
  QUIET_FROM_12H,
  QUIET_UNTIL_12H,
  'Rules, 2000',
];

/** The month (1 to 12) of a YYYY-MM-DD date. */
function monthOf(isoDate: string): number {
  const [, month = ''] = isoDate.split('-');
  return Number(month);
}

/**
 * Soft risks the rules can see without a model, from the event alone. None is the Workhorse's to
 * fix at high or medium severity, so they inform the user without looping the trio.
 * @example
 * softRisksOffline({ ...event, venue: 'outdoor', date: '2027-07-10' }).map((i) => i.id); // includes 'soft-monsoon'
 */
export function softRisksOffline(event: EventDetails): ReviewIssue[] {
  const outdoor = event.venue === 'outdoor';
  const month = monthOf(event.date);
  const ends = minutesOfDay(eventStart(event)) + EVENT_PROFILES[event.eventType].durationMinutes;
  const risks: ReviewIssue[] = [];
  if (outdoor && MONSOON_MONTHS.has(month)) {
    risks.push(
      ruleIssue({
        id: 'soft-monsoon',
        area: 'checklist',
        severity: 'low',
        fixBy: 'workhorse',
        message: 'An outdoor event in the monsoon months can be rained out.',
        fix: 'Book a covered backup space or waterproof tents, and decide a call-off time.',
      }),
    );
  }
  if (event.guests > LARGE_CROWD_GUESTS) {
    risks.push(
      ruleIssue({
        id: 'soft-crowd',
        area: 'checklist',
        severity: 'medium',
        fixBy: 'you',
        message: `${event.guests} guests is a large crowd to manage safely.`,
        fix: 'Tell the local police station and fire office, keep exits clear and plan entry queues.',
      }),
    );
  }
  if (outdoor && ends > DUSK_MINUTES) {
    risks.push(
      ruleIssue({
        id: 'soft-lighting',
        area: 'schedule',
        severity: 'low',
        fixBy: 'workhorse',
        message: 'The outdoor event runs after dark.',
        fix: 'Hire lights and a backup generator for the stage, paths and parking.',
      }),
    );
  }
  return risks;
}

/** Every figure the model was shown: a risk may quote these, and nothing else. */
function shownFacts(event: EventDetails, plan: EventPlan, today: string): string[] {
  return [JSON.stringify(event), JSON.stringify(plan), today, ...QUIET_HOUR_FIGURES];
}

/**
 * The guard on the model's risks: keeps only risks whose figures all appear in the event or plan.
 * It never rejects the whole answer, because a review without soft risks is still a review.
 * @example
 * guardModelRisks({ risks: [{ area: 'budget', severity: 'high', message: 'Over by ₹999', fix: 'Cut it' }] }, event, plan, today); // ok({ risks: [] })
 */
export function guardModelRisks(
  output: ModelRisks,
  event: EventDetails,
  plan: EventPlan,
  today: string,
): Result<ModelRisks> {
  const facts = shownFacts(event, plan, today);
  return ok({ risks: output.risks.filter((r) => figuresGrounded([r.message, r.fix], facts)) });
}

/**
 * The review: rule issues first (they are never cut), then soft risks, capped at the contract's
 * limit, with the verdict taken from exactly the issues shown. `modelRisks` is undefined when
 * the model did not answer; the offline soft risks stand in. The model's risks can send the
 * plan back only on the first review (`round` 0): a critic always finds something new to say, so
 * on later rounds its risks are shown as low-severity advice and the rules alone decide.
 * @example
 * buildReview(event, plan, today, undefined).verdict; // 'approved' or 'send_back'
 */
export function buildReview(
  event: EventDetails,
  plan: EventPlan,
  today: string,
  modelRisks: ModelRisks | undefined,
  round = 0,
): Review {
  const soft =
    modelRisks === undefined
      ? softRisksOffline(event)
      : modelRisks.risks.map((risk, index): ReviewIssue => ({
          ...risk,
          severity: round === 0 ? risk.severity : 'low',
          id: `risk-${index + 1}`,
          source: 'model',
          fixBy: 'workhorse',
        }));
  const issues = [...reviewPlan(event, plan, today), ...soft].slice(0, MAX_REVIEW_ISSUES);
  return { verdict: verdictFor(issues), issues };
}
