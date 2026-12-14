/**
 * Soft risks and the final review: the critic half of the Devil's Advocate.
 *
 * Responsibility: the offline soft risks (monsoon rain outdoors, permissions for a large crowd,
 * lighting after dark) and the merge of rule issues (first) with soft risks into one review with
 * its verdict; the guard on the model's own risks is in guards.ts. Boundary: pure. The offline
 * soft risks never send a plan back; the model's risks do only on the first review, and only
 * when rated high or medium.
 */
import { MINUTES_PER_HOUR, minutesOfDay, monthOf } from '../dates.js';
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
import { eventStart } from './plan-math.js';
import { ruleIssue } from './rule-issue.js';

/** India's south-west monsoon months, June to September: outdoor plans need a rain backup. */
export const MONSOON_MONTHS: ReadonlySet<number> = new Set([6, 7, 8, 9]);
/** Above this many guests, local police and fire offices usually expect to be told. */
const LARGE_CROWD_GUESTS = 200;
/** Roughly sunset across India in any season: later outdoor blocks need lights. */
const DUSK_MINUTES = 18 * MINUTES_PER_HOUR;

/** What the soft risks read, worked out once per event. */
interface SoftRiskFacts {
  readonly guests: number;
  readonly outdoor: boolean;
  /** 1 to 12. */
  readonly month: number;
  /** Minutes since midnight when the usual programme ends. */
  readonly ends: number;
}

/** One offline soft risk: an issue when the event runs it, otherwise nothing. */
type SoftRisk = (facts: SoftRiskFacts) => ReviewIssue | undefined;

function softRiskFacts(event: EventDetails): SoftRiskFacts {
  return {
    guests: event.guests,
    outdoor: event.venue === 'outdoor',
    month: monthOf(event.date),
    ends: minutesOfDay(eventStart(event)) + EVENT_PROFILES[event.eventType].durationMinutes,
  };
}

const monsoonRisk: SoftRisk = ({ outdoor, month }) => {
  if (!outdoor || !MONSOON_MONTHS.has(month)) return undefined;
  return ruleIssue({
    id: 'soft-monsoon',
    area: 'checklist',
    severity: 'low',
    fixBy: 'workhorse',
    message: 'An outdoor event in the monsoon months can be rained out.',
    fix: 'Book a covered backup space or waterproof tents, and decide a call-off time.',
  });
};

const crowdRisk: SoftRisk = ({ guests }) => {
  if (guests <= LARGE_CROWD_GUESTS) return undefined;
  return ruleIssue({
    id: 'soft-crowd',
    area: 'checklist',
    severity: 'medium',
    fixBy: 'you',
    message: `${guests} guests is a large crowd to manage safely.`,
    fix: 'Tell the local police station and fire office, keep exits clear and plan entry queues.',
  });
};

const lightingRisk: SoftRisk = ({ outdoor, ends }) => {
  if (!outdoor || ends <= DUSK_MINUTES) return undefined;
  return ruleIssue({
    id: 'soft-lighting',
    area: 'schedule',
    severity: 'low',
    fixBy: 'workhorse',
    message: 'The outdoor event runs after dark.',
    fix: 'Hire lights and a backup generator for the stage, paths and parking.',
  });
};

/** The offline soft risks, in the order the review shows them. */
const SOFT_RISKS: readonly SoftRisk[] = [monsoonRisk, crowdRisk, lightingRisk];

/**
 * Soft risks the rules can see without a model, from the event alone. None is the Workhorse's to
 * fix at high or medium severity, so they inform the user without looping the trio.
 * @example
 * softRisksOffline({ ...event, venue: 'outdoor', date: '2027-07-10' }).map((i) => i.id); // includes 'soft-monsoon'
 */
export function softRisksOffline(event: EventDetails): ReviewIssue[] {
  const facts = softRiskFacts(event);
  return SOFT_RISKS.flatMap((risk) => risk(facts) ?? []);
}

/**
 * The review: rule issues first (they are never cut), then soft risks, capped at the contract's
 * limit, with the verdict taken from exactly the issues shown. `modelRisks` is undefined when
 * the model did not answer; the offline soft risks stand in. The model's risks can send the
 * plan back only on the first review (`round` 0): a critic always finds something new to say, so
 * on later rounds its risks are shown at their own severity as advice and the rules alone decide.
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
          id: `risk-${index + 1}`,
          source: 'model',
          fixBy: 'workhorse',
        }));
  const issues = [...reviewPlan(event, plan, today), ...soft].slice(0, MAX_REVIEW_ISSUES);
  const deciding = round === 0 ? issues : issues.filter((issue) => issue.source !== 'model');
  return { verdict: verdictFor(deciding), issues };
}
