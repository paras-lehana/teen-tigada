/**
 * The last plan, kept on this device, so a reload or the event day itself finds it again.
 *
 * Responsibility: save the plan as edited (its event, plan and review) in localStorage, read it
 * back through core's schemas with the rules run again for today, and forget it on request. A
 * plan whose day has passed is not offered, and a sample is never saved over a real plan.
 * Boundary: storage can be blocked (private mode, a strict browser), so every access is guarded;
 * nothing is sent anywhere.
 */
import { z } from 'zod';
import { isPastDate } from '../../core/dates.js';
import { eventDetailsSchema, eventPlanSchema, reviewSchema } from '../../core/schemas/index.js';
import { reviewEdited } from '../../core/tools/edits/plan-edit.js';
import type { TrioResult } from './orchestrate.js';

const SAVED_PLAN_KEY = 'teen-tigada:last-plan';

const savedPlanSchema = z.object({
  event: eventDetailsSchema,
  plan: eventPlanSchema,
  review: reviewSchema,
});

/**
 * Keeps this plan as the device's last one (a sample is left out).
 * @example
 * savePlan(state.result);
 */
export function savePlan({ event, plan, review, sample }: TrioResult): void {
  if (sample === true) return;
  try {
    window.localStorage.setItem(SAVED_PLAN_KEY, JSON.stringify({ event, plan, review }));
  } catch {
    // Blocked storage: the plan lasts for this visit.
  }
}

/**
 * The device's last plan, checked again for `today`; undefined when there is none, its day has
 * passed or the entry is damaged.
 * @example
 * savedPlan('2026-12-15')?.event.date; // '2027-01-17'
 */
export function savedPlan(today: string): TrioResult | undefined {
  try {
    const read = savedPlanSchema.safeParse(
      JSON.parse(window.localStorage.getItem(SAVED_PLAN_KEY) ?? 'null'),
    );
    if (!read.success || isPastDate(read.data.event.date, today)) return undefined;
    const { event, plan, review } = read.data;
    return { event, plan, review: reviewEdited(event, plan, review, today), today };
  } catch {
    // Blocked storage or a damaged entry: nothing saved.
    return undefined;
  }
}

/**
 * Forgets the device's last plan.
 * @example
 * forgetPlan(); // savedPlan(today) is undefined from now on
 */
export function forgetPlan(): void {
  try {
    window.localStorage.removeItem(SAVED_PLAN_KEY);
  } catch {
    // Blocked storage: there was nothing to forget.
  }
}
