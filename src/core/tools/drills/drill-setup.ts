/**
 * The context one Plan B runs in, built from the event, the plan and what was asked.
 *
 * Responsibility: the schedule as minute spans, rupees per budget line, the venue's last minute,
 * the delay (the drill's usual one when none was given, kept between five minutes and four
 * hours), the extra guests of a surge (a fifth more, at least ten), which vendor a no-show is
 * about (the caterer when food is funded), who is late in fixed words (the birthday person by
 * default at a birthday), the guests already there (only when 1 to the planned guests) and what
 * they need. Boundary: pure; drills.ts runs the case on it.
 */
import { EVENT_PROFILES } from '../../planner/event-types.js';
import { type BudgetAmounts, amountsByCategory } from '../../planner/plan-math.js';
import { type EventDetails, type EventPlan, MAX_GUESTS } from '../../schemas/planner.js';
import { dayLimit, toSpans } from '../schedule-ops.js';
import type { DrillContext } from './drill-context.js';
import { CUSTOM_DELAY } from './drill-custom.js';
import {
  DEFAULT_DELAY,
  DRILL_DELAY_RANGE,
  type Disruption,
  type DrillDetails,
  SUBJECT_WORDS,
  VENDOR_LINES,
  type VendorLine,
} from './drill-data.js';

/** A surge with no count given assumes a fifth more guests, and at least ten. */
const SURGE_SHARE = 0.2;
const MIN_SURGE = 10;

/** A drill's input, or a general Plan B's ('custom'). */
export type DrillCaseInput = DrillDetails & { readonly disruption: Disruption | 'custom' };

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, Math.round(value)));
}

/** The caterer when food is funded, else the best-funded other vendor line. */
function usualVendor(amounts: Readonly<BudgetAmounts>): VendorLine {
  const ranked = [...VENDOR_LINES].sort((a, b) => amounts[b] - amounts[a]);
  return amounts.food > 0 ? 'food' : (ranked[0] ?? 'food');
}

/** Who is late in words: as typed (fixed words), else the guest of honour for that drill. */
function whoWords(event: EventDetails, input: DrillCaseInput): string | undefined {
  if (input.who !== undefined) return SUBJECT_WORDS[input.who];
  if (input.disruption !== 'guest_of_honour_late') return undefined;
  return event.eventType === 'birthday_party'
    ? SUBJECT_WORDS.birthday_person
    : SUBJECT_WORDS.guest_of_honour;
}

/**
 * Everything one drill case reads.
 * @example
 * drillContextFor(event, plan, { disruption: 'speaker_late' }).delay; // 30
 */
export function drillContextFor(
  event: EventDetails,
  plan: EventPlan,
  input: DrillCaseInput,
): DrillContext {
  const amounts = amountsByCategory(plan.budget);
  const surge = Math.max(MIN_SURGE, Math.ceil(event.guests * SURGE_SHARE));
  const usual = input.disruption === 'custom' ? CUSTOM_DELAY : DEFAULT_DELAY[input.disruption];
  const who = whoWords(event, input);
  const present = input.presentGuests;
  return {
    event,
    plan,
    spans: toSpans(plan.schedule),
    amounts,
    limit: dayLimit(event.venue),
    delay: clamp(input.delayMinutes ?? usual, DRILL_DELAY_RANGE.min, DRILL_DELAY_RANGE.max),
    extraGuests: clamp(input.extraGuests ?? surge, 1, Math.max(1, MAX_GUESTS - event.guests)),
    vendor: input.vendor ?? usualVendor(amounts),
    label: EVENT_PROFILES[event.eventType].label.toLowerCase(),
    ...(who === undefined ? {} : { who }),
    ...(present !== undefined && present >= 1 && present <= event.guests
      ? { presentGuests: present }
      : {}),
    needs: input.needs ?? [],
  };
}
