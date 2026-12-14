/**
 * The registration form of an event kit: which fields a sign-up asks for, by event type.
 *
 * Responsibility: name, WhatsApp number and email for everyone; a few fields that fit the event
 * type (college and course for a fest, experience level for a workshop, how many are coming for a
 * family do); the food preference, with Non-veg left out when the notes say the food is veg only;
 * and access needs. Boundary: pure field lists; the web or a form builder renders them.
 */
import type { EventDetails, EventPlan, EventType } from '../schemas/planner.js';
import { MEAL_PATTERN } from './plan-words.js';

export const FIELD_TYPES = ['text', 'phone', 'email', 'number', 'choice'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** One field of the registration form. */
export interface RegistrationField {
  readonly label: string;
  readonly type: FieldType;
  readonly required: boolean;
  /** The choices of a 'choice' field. */
  readonly options?: readonly string[];
}

const MAX_EVENT_CHOICES = 6;
const YES_NO = ['Yes', 'No'] as const;
/** Notes that rule out non-veg food. */
const VEG_ONLY =
  /\b(?:pure\s*veg|veg(?:etarian)?\s+only|only\s+veg(?:etarian)?|no\s+non-?veg|sirf\s+veg|jain\s+food\s+only)\b/i;
const NOT_A_CHOICE = /registration|check-in|arriv|gates|welcome|introduc|clos|wrap|thank|cleanup/i;

function field(
  label: string,
  type: FieldType,
  required: boolean,
  options?: readonly string[],
): RegistrationField {
  return options === undefined ? { label, type, required } : { label, type, required, options };
}

/** The programme blocks a fest guest may sign up for. */
function sessionChoices(plan: EventPlan): string[] {
  const titles = plan.schedule
    .map((item) => item.title)
    .filter((title) => !MEAL_PATTERN.test(title) && !NOT_A_CHOICE.test(title));
  return [...new Set(titles)].slice(0, MAX_EVENT_CHOICES);
}

function typeFields(type: EventType, plan: EventPlan): RegistrationField[] {
  const choices = sessionChoices(plan);
  const fields: Record<EventType, RegistrationField[]> = {
    college_fest: [
      field('College', 'text', true),
      field('Course and year', 'text', true),
      ...(choices.length > 0 ? [field('Events you want to join', 'choice', false, choices)] : []),
    ],
    workshop: [
      field('College or organisation', 'text', false),
      field('Experience level', 'choice', true, ['Beginner', 'Some experience', 'Advanced']),
      field('Will you bring a laptop?', 'choice', true, YES_NO),
    ],
    meetup: [
      field('Organisation', 'text', false),
      field('Role', 'text', false),
      field('What would you like to talk about?', 'text', false),
    ],
    office_party: [
      field('Team or department', 'text', true),
      field('Bringing a guest?', 'choice', true, YES_NO),
    ],
    birthday_party: [
      field('How many people are coming?', 'number', true),
      field('How many of them are children?', 'number', false),
    ],
    family_function: [
      field('How many people are coming?', 'number', true),
      field('Relation to the family', 'text', false),
    ],
  };
  return fields[type];
}

/** Types where strangers sign up, so an email is needed to send the joining details. */
const EMAIL_REQUIRED: ReadonlySet<EventType> = new Set(['college_fest', 'workshop', 'meetup']);

/**
 * The registration form fields for an event.
 * @example
 * registrationFields(event, plan)[0]; // { label: 'Full name', type: 'text', required: true }
 */
export function registrationFields(event: EventDetails, plan: EventPlan): RegistrationField[] {
  const vegOnly = VEG_ONLY.test(event.notes ?? '');
  const food = vegOnly ? ['Veg', 'Jain', 'Vegan'] : ['Veg', 'Non-veg', 'Jain', 'Vegan'];
  return [
    field('Full name', 'text', true),
    field('WhatsApp number', 'phone', true),
    field('Email', 'email', EMAIL_REQUIRED.has(event.eventType)),
    ...typeFields(event.eventType, plan),
    field('Food preference', 'choice', true, food),
    field('Any access needs (wheelchair, hearing, other)', 'text', false),
  ];
}
