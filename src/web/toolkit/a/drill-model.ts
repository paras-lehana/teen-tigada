/**
 * Plan B drill, as the tab needs it: the one figure each drill asks for, read from the field.
 *
 * Responsibility: per disruption, the question its figure answers (minutes late or out, or how
 * many extra guests), the field's starting value (core's usual delay, or empty for a surge), and
 * `drillInput`, which turns the typed figure into core's DrillInput or a plain error.
 * Boundary: pure; the drill itself is core's runDrill.
 */
import {
  DEFAULT_DELAY,
  DRILL_DELAY_RANGE,
  type Disruption,
  type DrillInput,
} from '../../../core/tools/drills/drill-data.js';

/** What the figure field asks, per disruption. */
export const DRILL_FIGURE_LABELS: Readonly<Record<Disruption, string>> = {
  speaker_late: 'How many minutes late?',
  guest_of_honour_late: 'How many minutes late are they?',
  guests_late: 'How many minutes late are the guests?',
  heavy_rain: 'For how many minutes does the rain hold things up?',
  power_cut: 'For how many minutes is the power out?',
  vendor_no_show: 'How many minutes to get a stand-in?',
  projector_down: 'How many minutes to fix the screen?',
  guest_surge: 'How many extra guests?',
  food_short: 'How many minutes to get more food?',
  drinks_short: 'How many minutes to get more drinks?',
};

const WHOLE_NUMBER = /^\d{1,5}$/;

export const DRILL_MINUTES_HINT = `From ${String(DRILL_DELAY_RANGE.min)} to ${String(DRILL_DELAY_RANGE.max)} minutes.`;
export const DRILL_SURGE_HINT = 'Leave it empty for about one in five more than planned.';

/**
 * The figure the field starts with: the drill's usual minutes, or empty for a guest surge.
 * @example
 * drillStartFigure('speaker_late'); // '30'
 */
export function drillStartFigure(disruption: Disruption): string {
  return disruption === 'guest_surge' ? '' : String(DEFAULT_DELAY[disruption]);
}

export type DrillInputRead =
  | { readonly ok: true; readonly input: DrillInput }
  | { readonly ok: false; readonly error: string };

/**
 * The drill to run for a disruption and the typed figure (empty takes the drill's usual one).
 * @example
 * drillInput('power_cut', '45'); // { ok: true, input: { disruption: 'power_cut', delayMinutes: 45 } }
 * drillInput('power_cut', '2 hours'); // { ok: false, error: 'Use a whole number of minutes, …' }
 */
export function drillInput(disruption: Disruption, figure: string): DrillInputRead {
  const typed = figure.trim();
  if (typed === '') return { ok: true, input: { disruption } };
  const surge = disruption === 'guest_surge';
  if (!WHOLE_NUMBER.test(typed)) {
    return {
      ok: false,
      error: surge
        ? 'Use a whole number of guests, such as 40.'
        : 'Use a whole number of minutes, such as 45.',
    };
  }
  const value = Number(typed);
  if (surge) {
    return value >= 1
      ? { ok: true, input: { disruption, extraGuests: value } }
      : { ok: false, error: 'Use at least 1 extra guest.' };
  }
  return value >= DRILL_DELAY_RANGE.min && value <= DRILL_DELAY_RANGE.max
    ? { ok: true, input: { disruption, delayMinutes: value } }
    : {
        ok: false,
        error: `Use ${String(DRILL_DELAY_RANGE.min)} to ${String(DRILL_DELAY_RANGE.max)} minutes.`,
      };
}
