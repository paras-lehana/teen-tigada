/**
 * The home page's words: the proof line, the three steps and the questions people ask.
 *
 * Responsibility: one table per section, with every number taken from the contract or the rule
 * catalogue, so a changed limit changes the page too. Boundary: words only; the components in
 * this folder lay them out, and the planner's own words stay in planner/labels.ts.
 */
import { RULE_CHECKS } from '../../core/planner/check-catalogue.js';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { MIN_CONTINGENCY_SHARE } from '../../core/planner/plan-math.js';
import { formatInr, formatPercent } from '../../core/format.js';
import {
  EVENT_TYPES,
  MAX_BUDGET_INR,
  MAX_FIX_ROUNDS,
  MAX_GUESTS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
} from '../../core/schemas/index.js';
import type { AgentId } from '../planner/labels.js';

/** How many rules check every plan in code (one line each in the rule catalogue). */
export const RULE_COUNT = RULE_CHECKS.length;

/** Short facts beside the hero's action: each one is true of every plan. */
export const HERO_PROOFS = [
  `${String(RULE_COUNT)} rules in code check every plan`,
  'Budget adds up to the rupee',
  'Free, no sign-up',
] as const;

/** Under the "How it works" heading: the name, and which trunk is which agent. */
export const TRUNKS_LINE =
  'Trishund means “three trunks”, and each trunk is an agent: the left one plans, the middle one builds and the right one checks. Three minds, one mission.';

/** What the AI half of the review looks for: the things no rule can see (core/planner/prompts.ts). */
export const RISK_REVIEW_WORDS =
  'Then the AI reads the plan for what rules cannot see: weather, permissions, safety and crowding, food and dietary needs, access for everyone, and anything in your notes the plan ignores. A high or medium risk sends the plan back too.';

export interface Step {
  readonly agent: AgentId;
  readonly name: string;
  readonly verb: string;
  readonly words: string;
}

export const STEPS: readonly Step[] = [
  {
    agent: 'mastermind',
    name: 'Mastermind',
    verb: 'Splits the job',
    words:
      'Reads your event and breaks the work into steps for the schedule, the budget and the checklist.',
  },
  {
    agent: 'workhorse',
    name: 'Workhorse',
    verb: 'Builds the plan',
    words:
      'Drafts the event-day schedule, a budget split in whole rupees and a checklist where every task has an owner and a due date.',
  },
  {
    agent: 'advocate',
    name: 'Devil’s Advocate',
    verb: 'Argues until it holds',
    words: `Runs ${String(RULE_COUNT)} rules in code and an AI risk review, and sends the plan back to be fixed, up to ${String(MAX_FIX_ROUNDS)} times.`,
  },
];

/** The kinds of event the planner knows, as one readable list. */
const EVENT_LIST = new Intl.ListFormat('en-IN', { type: 'disjunction' }).format(
  EVENT_TYPES.map((type) => EVENT_TYPE_LABELS[type].toLowerCase()),
);

export interface Question {
  readonly question: string;
  readonly answer: string;
}

export const QUESTIONS: readonly Question[] = [
  {
    question: 'Is it free? Do I need an account?',
    answer:
      'It is free, with no account and no sign-in. Nothing is booked or paid for you: you get a plan to act on.',
  },
  {
    question: 'What do I get at the end?',
    answer:
      'An event-day schedule, a budget split in whole rupees that adds up to your budget, and a checklist with an owner and a due date for every task. Copy it, download it, add it to Google Calendar, share it on WhatsApp or print it.',
  },
  {
    question: 'Why three agents and not one chatbot?',
    answer: `One model writing alone gives a plan that looks right. Here one agent plans, one builds and one checks the draft and sends it back, up to ${String(MAX_FIX_ROUNDS)} times. You can open every turn and read what each agent said.`,
  },
  {
    question: 'Can the AI get the money wrong?',
    answer: `The AI never has the last word on arithmetic. Code checks that the lines add up to exactly your budget, that at least ${formatPercent(MIN_CONTINGENCY_SHARE)} stays spare and that food gets enough per guest, and sends the plan back when they do not.`,
  },
  {
    question: 'Which AI does it use, and what if it is down?',
    answer:
      'Google’s Gemini, called from our server. Every turn shows the model and how long it took. If the AI is busy or down, an offline helper with fixed rules answers instead and says so, so the planner keeps working.',
  },
  {
    question: 'Does it help on the day itself?',
    answer:
      'Yes. “Event day” at the top opens a dashboard that follows your plan’s clock. Say what happened (“the speaker is late”) or what to change (“extend the games to 8 PM”) and apply the answer with one press, with Undo. Guests scan a QR to see the timings, ask questions and send you messages.',
  },
  {
    question: 'Can I carry on with a plan on WhatsApp or another phone?',
    answer:
      'Yes. Every plan gets a short plan ID. Type it on this site on any device, or send it to Trishund in your WhatsApp group, and carry on with the same plan: a change on one side shows up on the other, and each side can undo. Anyone with the ID can change the plan, so share it only with your team.',
  },
  {
    question: 'What happens to what I type?',
    answer:
      'Phone numbers, emails and ID numbers (Aadhaar, PAN, bank and card numbers) are hidden before any text reaches the AI. Our server does not log what you type. It keeps your finished plan, without those numbers, until 30 days after the event, so its plan ID can open it on WhatsApp or another device; you can delete it there at any time. The rest goes to Google’s Gemini, at times on its free tier, which Google may use to improve its products, so keep private details out of the notes.',
  },
  {
    question: 'Which events can it plan?',
    answer: `A ${EVENT_LIST}, indoors or in the open, for ${String(MIN_GUESTS)} to ${MAX_GUESTS.toLocaleString('en-IN')} guests and a budget from ${formatInr(MIN_BUDGET_INR)} to ${formatInr(MAX_BUDGET_INR)}.`,
  },
  {
    question: 'Are the amounts real quotes?',
    answer:
      'No. The split shares out your budget by what each kind of event usually needs. Confirm venue rules, permissions and prices locally: this is information, not advice.',
  },
];
