/**
 * The three sample events behind the "try a sample" buttons.
 *
 * Responsibility: one-tap inputs that FILL the form without running it, so a visitor sees the
 * empty form first and can still try the planner in one click. Dates are counted from today, so a
 * sample never goes stale. Boundary: data only; no personal details, and `today` is passed in.
 */
import { addDaysIso } from '../../../core/dates.js';
import { EVENT_PROFILES } from '../../../core/planner/event-types.js';
import type { EventType } from '../../../core/schemas/index.js';
import type { FormValues } from './form-model.js';

export interface Sample {
  /** The button's words, unique on the page. */
  readonly label: string;
  readonly values: FormValues;
}

/** Days a sample leaves beyond its event's planning lead, so no sample starts short of time. */
const SPARE_DAYS = 14;

/** A sample's date: the event type's planning lead plus two spare weeks from today. */
function sampleDate(today: string, eventType: EventType): string {
  return addDaysIso(today, EVENT_PROFILES[eventType].minLeadDays + SPARE_DAYS);
}

/**
 * The samples for a given "today".
 * @example
 * buildSamples('2026-12-09')[0]?.values.date; // '2027-01-22' (30 days' lead + 14 spare)
 */
export function buildSamples(today: string): readonly Sample[] {
  return [
    {
      label: 'College fest',
      values: {
        eventType: 'college_fest',
        date: sampleDate(today, 'college_fest'),
        budget: '150000',
        guests: '300',
        venue: 'outdoor',
        startTime: '10:00',
        notes: 'Vegetarian food only. Music must end by 10 PM.',
        city: 'Pune',
      },
    },
    {
      label: 'Workshop',
      values: {
        eventType: 'workshop',
        date: sampleDate(today, 'workshop'),
        budget: '40000',
        guests: '40',
        venue: 'indoor',
        startTime: '10:00',
        notes: 'Every table needs Wi-Fi and a power socket.',
        city: 'Bengaluru',
      },
    },
    {
      label: 'Birthday party',
      values: {
        eventType: 'birthday_party',
        date: sampleDate(today, 'birthday_party'),
        budget: '25000',
        guests: '30',
        venue: 'indoor',
        startTime: '18:00',
        notes: 'Kids are coming, so keep the music soft. Cake at 7 PM.',
        city: 'Delhi',
      },
    },
  ];
}
