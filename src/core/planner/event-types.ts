/**
 * Event-type tables: what a usual event of each kind looks like in India.
 *
 * Responsibility: one profile per `EventType` (label, usual start, schedule template, budget
 * weights, a food floor per guest, how many days of planning it needs and a checklist template),
 * plus reader labels for the budget lines. The planner's breadth lives here as data, so a new
 * event type is one table row and a missing one is a compile error.
 * Boundary: data only; the rules that judge a plan read these figures, they never restate them.
 */
import type { BudgetCategory, EventType } from '../schemas/planner.js';

/** One block of a usual event day, laid out back to back from the start time. */
export interface ScheduleBlock {
  readonly title: string;
  readonly minutes: number;
  readonly owner: string;
}

/** One usual task, due `daysBefore` days ahead of the event. */
export interface TaskTemplate {
  readonly task: string;
  readonly category: BudgetCategory;
  readonly daysBefore: number;
  readonly owner: string;
}

/** Share of the budget per line; every row sums to 1. */
export type BudgetWeights = Readonly<Record<BudgetCategory, number>>;

export interface EventProfile {
  readonly label: string;
  /** HH:MM the event usually starts when the user gives no start time. */
  readonly usualStart: string;
  /** Sum of the template blocks. */
  readonly durationMinutes: number;
  readonly blocks: readonly ScheduleBlock[];
  readonly weights: BudgetWeights;
  /** Rupees per guest below which the food cannot be a proper meal or snack spread (2026 prices). */
  readonly foodFloorPerGuest: number;
  /** Days of planning the venue and vendors usually need; fewer is short notice. */
  readonly minLeadDays: number;
  readonly tasks: readonly TaskTemplate[];
}

/** Weights in the order of `BUDGET_CATEGORIES`, so each row fits on one line. */
type WeightRow = readonly [number, number, number, number, number, number, number];

function weightsOf(row: WeightRow): BudgetWeights {
  const [venue, food, decor, entertainment, logistics, printing_gifts, contingency] = row;
  return { venue, food, decor, entertainment, logistics, printing_gifts, contingency };
}

function block(title: string, minutes: number, owner: string): ScheduleBlock {
  return { title, minutes, owner };
}

function task(text: string, category: BudgetCategory, days: number, owner: string): TaskTemplate {
  return { task: text, category, daysBefore: days, owner };
}

function profile(spec: Omit<EventProfile, 'durationMinutes'>): EventProfile {
  return { ...spec, durationMinutes: spec.blocks.reduce((sum, b) => sum + b.minutes, 0) };
}

/** How a budget line reads in a sentence. */
export const CATEGORY_LABELS: Readonly<Record<BudgetCategory, string>> = {
  venue: 'venue',
  food: 'food',
  decor: 'decor',
  entertainment: 'entertainment',
  logistics: 'logistics',
  printing_gifts: 'printing and gifts',
  contingency: 'contingency',
};

/** What each budget line usually pays for, used as the line's note. */
export const CATEGORY_NOTES: Readonly<Record<BudgetCategory, string>> = {
  venue: 'Hall or ground hire, chairs, tables and power.',
  food: 'Meals, snacks, water and serving staff.',
  decor: 'Flowers, lights, stage and signage.',
  entertainment: 'Performers, DJ, speakers or games.',
  logistics: 'Transport, sound, security, first aid and cleaning.',
  printing_gifts: 'Invitations, banners, certificates and return gifts.',
  contingency: 'Kept aside for surprises: extra guests or price rises.',
};

/**
 * Every event type's profile. Food floors are per head for a simple Indian menu in 2026: snacks
 * and a meal coupon at a college fest (₹150), a home-style party dinner (₹250), a corporate
 * buffet (₹400). Contingency is 8% everywhere, above the 5% the rules demand.
 */
export const EVENT_PROFILES: Readonly<Record<EventType, EventProfile>> = {
  college_fest: profile({
    label: 'College fest',
    usualStart: '10:00',
    foodFloorPerGuest: 150,
    minLeadDays: 30,
    weights: weightsOf([0.15, 0.25, 0.12, 0.25, 0.1, 0.05, 0.08]),
    blocks: [
      block('Gates open and registration', 60, 'Volunteer lead'),
      block('Inauguration', 30, 'Host'),
      block('Competitions, first round', 120, 'Event heads'),
      block('Lunch break', 60, 'Caterer'),
      block('Competition finals', 120, 'Event heads'),
      block('Cultural night', 90, 'Stage manager'),
      block('Prizes and closing', 60, 'Host'),
    ],
    tasks: [
      task('Book the ground or auditorium with the college office', 'venue', 30, 'Fest secretary'),
      task('Book the band, DJ and competition judges', 'entertainment', 21, 'Cultural head'),
      task('Order trophies, certificates and fest T-shirts', 'printing_gifts', 21, 'Merch lead'),
      task('Fix food stalls and a caterer with veg options', 'food', 14, 'Hospitality lead'),
      task('Order stage, lights and decor', 'decor', 10, 'Decor lead'),
      task('Arrange first aid, security and parking volunteers', 'logistics', 7, 'Volunteer lead'),
      task(
        'Set aside the contingency fund and name who approves it',
        'contingency',
        7,
        'Treasurer',
      ),
      task('Final run-through with all event heads', 'logistics', 1, 'Fest secretary'),
    ],
  }),
  workshop: profile({
    label: 'Workshop',
    usualStart: '10:00',
    foodFloorPerGuest: 300,
    minLeadDays: 7,
    weights: weightsOf([0.3, 0.3, 0.03, 0.05, 0.12, 0.12, 0.08]),
    blocks: [
      block('Registration and tea', 30, 'Volunteer lead'),
      block('Opening and introductions', 15, 'Host'),
      block('First session', 90, 'Speaker'),
      block('Lunch', 45, 'Caterer'),
      block('Hands-on session', 120, 'Speaker'),
      block('Tea break', 15, 'Caterer'),
      block('Questions and certificates', 45, 'Host'),
    ],
    tasks: [
      task('Book a room with a projector and Wi-Fi', 'venue', 7, 'Host'),
      task('Confirm the speaker and the session plan', 'entertainment', 7, 'Host'),
      task('Order lunch and two tea breaks', 'food', 3, 'Host'),
      task('Print handouts, name tags and certificates', 'printing_gifts', 3, 'Volunteer lead'),
      task('Send joining details and a reminder to participants', 'logistics', 2, 'Host'),
      task('Put up signage and a welcome board', 'decor', 1, 'Volunteer lead'),
      task('Keep the contingency fund for last-minute needs', 'contingency', 1, 'Host'),
      task('Test the projector, mics and extension boards', 'logistics', 0, 'Volunteer lead'),
    ],
  }),
  birthday_party: profile({
    label: 'Birthday party',
    usualStart: '18:30',
    foodFloorPerGuest: 250,
    minLeadDays: 7,
    weights: weightsOf([0.2, 0.35, 0.15, 0.12, 0.05, 0.05, 0.08]),
    blocks: [
      block('Guests arrive, welcome drinks', 30, 'Host'),
      block('Games and activities', 45, 'Entertainer'),
      block('Cake cutting', 15, 'Host'),
      block('Dinner', 60, 'Caterer'),
      block('Music and dancing', 30, 'DJ'),
    ],
    tasks: [
      task('Book the venue or clear the party space', 'venue', 7, 'Host'),
      task('Send invitations and track replies', 'logistics', 7, 'Host'),
      task('Order the cake and fix the dinner menu', 'food', 4, 'Host'),
      task('Book an entertainer or plan the games', 'entertainment', 4, 'Host'),
      task('Buy return gifts', 'printing_gifts', 3, 'Host'),
      task('Get balloons and decorations', 'decor', 2, 'Host'),
      task('Keep cash aside for last-minute needs', 'contingency', 1, 'Host'),
      task('Decorate and set up the music', 'decor', 0, 'Family helpers'),
    ],
  }),
  meetup: profile({
    label: 'Meetup',
    usualStart: '17:30',
    foodFloorPerGuest: 200,
    minLeadDays: 10,
    weights: weightsOf([0.3, 0.35, 0.05, 0.05, 0.1, 0.07, 0.08]),
    blocks: [
      block('Check-in and networking', 30, 'Volunteer lead'),
      block('Welcome and agenda', 10, 'Host'),
      block('Talks', 60, 'Speakers'),
      block('Snacks break', 20, 'Caterer'),
      block('Open discussion', 30, 'Host'),
    ],
    tasks: [
      task("Book the venue or a sponsor's office space", 'venue', 10, 'Organiser'),
      task('Confirm speakers and talk titles', 'entertainment', 10, 'Organiser'),
      task('Publish the event page and open sign-ups', 'logistics', 7, 'Organiser'),
      task('Print name tags and the sponsor banner', 'printing_gifts', 3, 'Volunteer lead'),
      task('Order snacks and tea for the confirmed count', 'food', 2, 'Volunteer lead'),
      task('Keep the contingency fund for extra sign-ups', 'contingency', 2, 'Organiser'),
      task('Arrange simple stage decor and signage', 'decor', 1, 'Volunteer lead'),
      task('Test the projector, mic and live stream', 'logistics', 0, 'Volunteer lead'),
    ],
  }),
  office_party: profile({
    label: 'Office party',
    usualStart: '18:30',
    foodFloorPerGuest: 400,
    minLeadDays: 14,
    weights: weightsOf([0.25, 0.35, 0.1, 0.12, 0.05, 0.05, 0.08]),
    blocks: [
      block('Arrival and welcome drinks', 30, 'HR lead'),
      block('Leadership address', 20, 'Host'),
      block('Awards and recognition', 40, 'HR lead'),
      block('Games and performances', 50, 'Emcee'),
      block('Dinner', 60, 'Caterer'),
      block('Music and close', 10, 'DJ'),
    ],
    tasks: [
      task('Shortlist and book the banquet hall', 'venue', 14, 'HR lead'),
      task('Book the emcee, DJ or performers', 'entertainment', 10, 'HR lead'),
      task('Fix the caterer and a menu with veg and Jain options', 'food', 7, 'HR lead'),
      task('Order awards, trophies and gifts', 'printing_gifts', 7, 'HR lead'),
      task('Get the contingency fund approved', 'contingency', 7, 'Finance'),
      task('Plan the theme and decor', 'decor', 5, 'Culture committee'),
      task('Arrange cabs for late-night drops home', 'logistics', 3, 'Admin team'),
      task('Share the agenda and dress code with staff', 'logistics', 2, 'HR lead'),
    ],
  }),
  family_function: profile({
    label: 'Family function',
    usualStart: '11:00',
    foodFloorPerGuest: 350,
    minLeadDays: 21,
    weights: weightsOf([0.25, 0.35, 0.15, 0.05, 0.07, 0.05, 0.08]),
    blocks: [
      block('Guests arrive and welcome', 60, 'Family hosts'),
      block('Puja or main ceremony', 90, 'Priest'),
      block('Lunch', 90, 'Caterer'),
      block('Music and family games', 60, 'DJ'),
      block('Photos and blessings', 45, 'Photographer'),
      block('Send-off', 15, 'Family hosts'),
    ],
    tasks: [
      task('Book the hall, lawn or community centre', 'venue', 21, 'Family hosts'),
      task('Fix the caterer and taste the menu', 'food', 14, 'Family hosts'),
      task('Book the priest, photographer and music', 'entertainment', 14, 'Family hosts'),
      task('Send invitations and confirm the guest count', 'logistics', 10, 'Family hosts'),
      task('Book the decorator and flowers', 'decor', 7, 'Family hosts'),
      task('Buy return gifts and print cards', 'printing_gifts', 7, 'Family hosts'),
      task('Keep cash aside for tips and surprises', 'contingency', 3, 'Family hosts'),
      task('Arrange parking, seats for elders and a ramp', 'logistics', 1, 'Family hosts'),
    ],
  }),
};
