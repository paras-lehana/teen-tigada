/**
 * The event kit's programme: which plan blocks the invite and the poster name, and the food line.
 *
 * Responsibility: the highlights (blocks that are neither arrival nor food), the poster's lines
 * (the highlights and the meals, in the plan's order, each with its start time), and the invite's
 * food line in invite words ("Lunch and tea will be served."), read from the meal words in the
 * block titles, never from the titles themselves ("Dinner service" is a schedule label).
 * Boundary: pure text from the plan; event-kit.ts puts the kit together.
 */
import type { ScheduleItem } from '../schemas/planner.js';
import { capitalised, clockWords } from './plan-words.js';

/** At most this many programme blocks are named on the invite and the poster. */
const MAX_HIGHLIGHTS = 4;
/** Arrival blocks: neither a highlight nor a meal, even when tea is served. */
const ARRIVAL = /registration|gates|arriv/i;
/** The meals a block title can name, in the order a day serves them. */
const MEAL_WORDS: readonly (readonly [meal: string, pattern: RegExp])[] = [
  ['breakfast', /\bbreakfast/i],
  ['lunch', /\blunch/i],
  ['tea', /\b(?:tea|chai|coffee)\b/i],
  ['snacks', /\bsnacks?\b/i],
  ['dinner', /\bdinner/i],
  ['drinks', /\b(?:drinks|mocktails)\b/i],
];
/** A block that serves food without naming the meal ("Buffet", "Food stalls open"). */
const SERVED_FOOD = /\b(?:food|meals?|buffet|feast)\b/i;

function mealsNamed(title: string): string[] {
  return MEAL_WORDS.filter(([, pattern]) => pattern.test(title)).map(([meal]) => meal);
}

/** True when a block serves guests food or drink; an arrival block never counts. */
function servesFood(item: ScheduleItem): boolean {
  if (ARRIVAL.test(item.title)) return false;
  return mealsNamed(item.title).length > 0 || SERVED_FOOD.test(item.title);
}

/** "lunch", "lunch and tea", "breakfast, lunch and dinner". */
function andList(words: readonly string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * The programme blocks worth naming: not arrival, not food; at most four, in the plan's order.
 * @example
 * kitHighlights([{ start: '19:00', end: '20:00', title: 'Dinner', owner: 'Caterer' }]); // []
 */
export function kitHighlights(schedule: readonly ScheduleItem[]): ScheduleItem[] {
  return schedule
    .filter((item) => !servesFood(item) && !ARRIVAL.test(item.title))
    .slice(0, MAX_HIGHLIGHTS);
}

/**
 * The poster's lines: the highlights and every meal, in the plan's order, with start times.
 * @example
 * posterLines([{ start: '19:00', end: '20:00', title: 'Dinner', owner: 'Caterer' }]); // ['7:00 PM: Dinner']
 */
export function posterLines(schedule: readonly ScheduleItem[]): string[] {
  const named = new Set(kitHighlights(schedule));
  return schedule
    .filter((item) => named.has(item) || servesFood(item))
    .map((item) => `${clockWords(item.start)}: ${item.title}`);
}

/**
 * The invite's food line, or undefined when no block serves food.
 * @example
 * foodLine([{ start: '19:00', end: '20:00', title: 'Dinner service', owner: 'Caterer' }]); // 'Dinner will be served.'
 */
export function foodLine(schedule: readonly ScheduleItem[]): string | undefined {
  const served = schedule.filter(servesFood);
  if (served.length === 0) return undefined;
  const meals = new Set(served.flatMap((item) => mealsNamed(item.title)));
  const ordered = MEAL_WORDS.map(([meal]) => meal).filter((meal) => meals.has(meal));
  return `${capitalised(ordered.length === 0 ? 'food' : andList(ordered))} will be served.`;
}
