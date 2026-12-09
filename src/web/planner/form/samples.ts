/**
 * The three sample events behind the "try a sample" buttons.
 *
 * Responsibility: one-tap inputs that FILL the form without running it, so a visitor sees the
 * empty form first and can still try the planner in one click. Dates are counted from today, so a
 * sample never goes stale. Boundary: data only; no personal details, and `today` is passed in.
 */
import { addDaysIso } from '../../../core/dates.js';
import type { FormValues } from './form-model.js';

export interface Sample {
  /** The button's words, unique on the page. */
  readonly label: string;
  readonly values: FormValues;
}

/** Days from today to each sample's date: far enough to plan, near enough to feel real. */
const COLLEGE_FEST_DAYS_AHEAD = 21;
const WORKSHOP_DAYS_AHEAD = 10;
const BIRTHDAY_DAYS_AHEAD = 6;

/**
 * The samples for a given "today".
 * @example
 * buildSamples('2026-12-09')[0]?.values.date; // '2026-12-30'
 */
export function buildSamples(today: string): readonly Sample[] {
  return [
    {
      label: 'College fest',
      values: {
        eventType: 'college_fest',
        date: addDaysIso(today, COLLEGE_FEST_DAYS_AHEAD),
        budget: '150000',
        guests: '300',
        venue: 'outdoor',
        startTime: '10:00',
        notes: 'Vegetarian food only. Music must end by 10 PM.',
      },
    },
    {
      label: 'Workshop',
      values: {
        eventType: 'workshop',
        date: addDaysIso(today, WORKSHOP_DAYS_AHEAD),
        budget: '40000',
        guests: '40',
        venue: 'indoor',
        startTime: '10:00',
        notes: 'Every table needs Wi-Fi and a power socket.',
      },
    },
    {
      label: 'Birthday party',
      values: {
        eventType: 'birthday_party',
        date: addDaysIso(today, BIRTHDAY_DAYS_AHEAD),
        budget: '25000',
        guests: '30',
        venue: 'indoor',
        startTime: '18:00',
        notes: 'Kids are coming, so keep the music soft. Cake at 7 PM.',
      },
    },
  ];
}
