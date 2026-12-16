/**
 * What the assistant knows about Trishund AI itself: the facts it may quote and the tools it has.
 *
 * Responsibility: the product facts (what it does, the three agents, the tested rules, limits,
 * privacy, the AI behind it, every toolkit feature) as short lines the prompt prints and the
 * offline helper answers from, plus one line per tool saying when to use it and which arguments it
 * takes. Boundary: constants built from core's own tables, so a limit or a rule changed there
 * changes here; no logic beyond joining.
 */
import { formatInr, formatPercent } from '../format.js';
import { RULE_CHECKS } from '../planner/check-catalogue.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import { MIN_CONTINGENCY_SHARE } from '../planner/plan-math.js';
import { PLAN_KEEP_DAYS } from '../plans/plan-contracts.js';
import { EXAMPLE_PLAN_ID } from '../plans/plan-id.js';
import { PRODUCT, SITE_URL } from '../product.js';
import type { AssistantTool } from '../schemas/assistant.js';
import {
  EVENT_TYPES,
  MAX_BUDGET_INR,
  MAX_FIX_ROUNDS,
  MAX_GUESTS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
} from '../schemas/planner.js';

/** The assistant's name in every door. */
export const ASSISTANT_NAME = 'Trishund';

const EVENT_KINDS_TEXT = EVENT_TYPES.map((type) => EVENT_TYPE_LABELS[type].toLowerCase()).join(
  ', ',
);

/** Facts about the product; the only things the assistant may say about it. */
export const PRODUCT_FACTS: readonly string[] = [
  `${PRODUCT.fullName} (${SITE_URL}): ${PRODUCT.pitch}`,
  'The name Trishund means “three trunks”: three agents work as one head, so the plan comes out right.',
  'Three agents: the Mastermind splits the job into steps, the Workhorse builds the schedule, budget split and checklist, and the Devil’s Advocate checks the draft and sends it back.',
  `The Devil’s Advocate runs ${String(RULE_CHECKS.length)} tested code rules and can send a plan back up to ${String(MAX_FIX_ROUNDS)} times. Code, not the AI, has the last word on money, dates and times.`,
  `The budget lines must add up to exactly the budget, at least ${formatPercent(MIN_CONTINGENCY_SHARE)} stays spare, and food gets enough per guest.`,
  'Outdoor music and loudspeakers stop by 10 PM (India’s noise rules); an outdoor plan that runs later is sent back. The 10 PM limit is for outdoor events only: indoors a party can run later, within the venue’s own hours.',
  `It plans a ${EVENT_KINDS_TEXT}, indoors or outdoors, for ${String(MIN_GUESTS)} to ${MAX_GUESTS.toLocaleString('en-IN')} guests and ${formatInr(MIN_BUDGET_INR)} to ${formatInr(MAX_BUDGET_INR)}.`,
  'It is free and needs no account. Phone numbers, emails and ID numbers typed into the notes or the chat are hidden before any AI sees them.',
  'The AI is Google’s Gemini, called from the server. Every answer shows the model and the seconds it took; if the AI is down, an offline helper with fixed rules answers and says so.',
  'After a plan: a toolkit with What if (change guests, budget, date or a time and see the impact), Plan B drill (rain, a late speaker, a power cut and more), Budget risk (1,000 simulated runs), Reality check (festivals, holidays, exams and permissions), Event kit (invite, poster, sponsor email, volunteers), Tasks (owners, deadlines, reminders), Solo vs Trio (one plain prompt against the three agents) and a Plan passport with a checkable ID.',
  'On the day: “Event day” in the header opens the live dashboard (the event clock, “Something happened?” for a Plan B or a change such as “extend the games to 8 PM”, and guests’ messages); the guest QR is in the Event kit. The plan menu lists every part, and the last plan is kept on the visitor’s own device.',
  `Every plan is saved under a short plan ID (like ${EXAMPLE_PLAN_ID}) until ${String(PLAN_KEEP_DAYS)} days after the event. Type the ID in this chat, in the WhatsApp group or on the website to carry on with the same plan; a change on one side shows up on the other. Anyone with the ID can open and change the plan, and it can be deleted from the plan’s page.`,
  'Exports: Google Calendar and .ics, WhatsApp share, copy, download and print.',
  'The assistant speaks and listens in English and Hindi (voice by Sarvam), and also answers on WhatsApp.',
  'Amounts are planning splits, not vendor quotes; permissions in the reality check are a desk check, not legal advice.',
];

/** When to use each tool and its arguments, for the router prompt. */
export const TOOL_GUIDE: Readonly<Record<AssistantTool, string>> = {
  fill_form:
    'The person describes an event (type, date, guests, budget, indoor/outdoor, start time, city, notes) but did not ask to start planning. args: eventType, date (YYYY-MM-DD), guests, budget (whole rupees: "2 lakh" = 200000), venue, startTime (HH:MM 24 h), city (the town or city, as named), notes.',
  plan_event:
    'The person asks to plan / make the plan now and gives (or already gave) event type, date, guests and budget. Same args as fill_form.',
  what_if:
    'A change to the current plan: more or fewer guests, a new budget, one budget line ("venue costs 40,000", "cut décor by 20%"), date, start time, moving a block ("move lunch to 1 PM"), a block running longer or ending at another time ("extend the games to 8 PM", "30 more minutes for dinner"), indoor/outdoor, or several of these in one message ("budget is now 18k and 30 more guests are coming"). Your reply only says you are checking the change; code writes what changed. args: change = the person’s words copied exactly, every change they asked for; never add, subtract or convert their figures ("cut the budget to 18k" stays as it is, it is not 18k less).',
  drill:
    'Something goes wrong on the day: speaker or chief guest late, the birthday person, bride, groom or couple late, guests arriving late, rain, power cut, a vendor or the entertainment cancelled (DJ, games, band), projector down, more guests turn up, food short, water or drinks running out, guests hungry or waiting, or anything else that goes wrong (a Plan B is written for it). args: change = the whole description copied exactly (who, how late, how many guests and what they need), delayMinutes, extraGuests.',
  budget_risk:
    'Will we stay within budget / what could cost more / how risky is the money. No args.',
  reality_check:
    'Festivals, holidays, exams, permissions (police, fire, music licence, college approval), or the weather: real weather for the date and city (forecast, cold, heat, rain chance, fog, what to serve for the weather). args: topic, city (only when the person names a town or city).',
  event_kit:
    'Invitation, WhatsApp invite, poster text, sponsor email, volunteer list or registration form. args: topic = which one.',
  tasks: 'Who does what by when, reminders, overdue or blocked work. No args.',
  passport:
    'A verifiable summary / proof of what was checked, for someone else to re-check. No args.',
  saved_plan:
    'The saved plan’s ID and carrying on elsewhere: "what is my plan ID", "send this to WhatsApp", "continue on the website / my phone", "save my plan". No args.',
  arena: 'Compare one plain AI prompt with the three agents, or "why three agents". No args.',
  explain_rules: 'What the rules check, why a plan was sent back, the 10 PM rule. args: topic.',
  faq: 'Anything else about Trishund AI (how it works, privacy, cost, AI, languages) or small talk. No tool work.',
};

/** The tools that need a finished plan on the page (or earlier in the chat). */
export const NEEDS_PLAN: ReadonlySet<AssistantTool> = new Set<AssistantTool>([
  'what_if',
  'drill',
  'budget_risk',
  'event_kit',
  'tasks',
  'passport',
  'arena',
]);
