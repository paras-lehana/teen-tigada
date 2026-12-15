/**
 * The demo tour's steps: what each one points at, says and does.
 *
 * Responsibility: the order a first-time visitor (or a judge) needs to see every feature on the
 * live site in about two minutes: the job, the agents, a sample filled and run, the parts that
 * need no plan while the agents work, then the plan and each toolkit tab. Every number the steps
 * mention comes from the product's own facts. Boundary: words and data only; tour-actions.ts
 * carries out the actions and use-tour.ts moves between steps.
 */
import type { ToolkitTab } from '../../core/schemas/index.js';
import { TOOL_NAMES } from '../assistant/assistant-words.js';
import type { TourTarget } from './tour-targets.js';

/** What the tour does on arriving at a step. */
export type TourAction =
  | { readonly kind: 'fill_sample' }
  | { readonly kind: 'run_plan' }
  | { readonly kind: 'open_tool'; readonly tool: ToolkitTab };

export interface TourStep {
  readonly id: string;
  readonly target: TourTarget;
  readonly title: string;
  readonly body: string;
  /** The step shows only once a plan is on the page; until then it waits on the team room. */
  readonly needsPlan?: boolean;
  readonly action?: TourAction;
  /** Said instead of `body` when a plan was already on the page, so the tour used it. */
  readonly bodyIfPlanned?: string;
  /** Where the card sits when the part fills the screen and no side is clearly free. */
  readonly dock?: 'top' | 'bottom';
}

export const TOUR_LABEL = 'Demo tour';
export const TOUR_LINK_WORDS = 'Take the 2-minute demo tour';
export const WAITING_TITLE = 'The three agents are still working';
export const WAITING_BODY =
  'With the AI the plan takes about a minute; without it, a few seconds. This step carries on by itself as soon as the plan is ready.';
export const STOPPED_TITLE = 'The run stopped';
export const STOPPED_BODY =
  'Press "Try again" in the team room, then carry on. You can also end the tour and plan your own event.';

const TOOL_STEPS: readonly (readonly [ToolkitTab, string])[] = [
  [
    'what_if',
    'Change one thing (guests, the budget, one budget line like “venue costs 40,000”, the date or a start time) and see exactly what moves, re-checked by the same rules with no AI call. Apply to my plan makes it real, with Undo.',
  ],
  [
    'drill',
    'Say what went wrong in your own words, or pick it: rain, a late speaker, a power cut, food running out. Each drill shows the knock-on effects, three recovery steps and messages ready to send, and applies to your plan in one click.',
  ],
  [
    'budget_risk',
    'Your costs are run 1,000 times: how often you stay within budget, the likely and the bad-day total, and which line moves it most. Change any assumption and it runs again.',
  ],
  [
    'reality_check',
    'Festivals, holidays, exam season and monsoon on your date, and the permissions you may need, each with a ready letter. A desk check, not legal advice.',
  ],
  [
    'event_kit',
    'The invite, poster text, a sponsor email with tiers, volunteer roles and the registration form, all written from your plan.',
  ],
  [
    'tasks',
    'The checklist becomes tasks with owners and due dates. Anything that books or pays waits for your approval, and reminders go to your calendar.',
  ],
  [
    'arena',
    'One plain AI prompt against the three agents, both scored by the same 13 rules in code. Press Run Solo to see the difference.',
  ],
  [
    'passport',
    'A fingerprint and a QR code. Whoever opens it re-runs every check in their own browser, with nothing to trust but the plan itself.',
  ],
];

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    target: 'hero',
    title: 'Trishund AI in two minutes',
    dock: 'bottom',
    body: 'Three AI agents plan your event and check each other’s work. This tour fills a sample, runs the agents on the live site and opens every tool. Press Next, or Escape to leave at any time.',
  },
  {
    id: 'agents',
    target: 'how',
    title: 'One plans, one builds, one argues',
    body: 'The Mastermind splits the job, the Workhorse builds the schedule, budget and checklist, and the Devil’s Advocate checks the draft and sends it back until it holds up.',
  },
  {
    id: 'form',
    target: 'form',
    title: 'Your event in four answers',
    body: 'The tour filled the college fest sample: 300 guests, ₹1,50,000, outdoors. Type your own, pick a sample, or tell Trishund in one sentence and it fills this form for you.',
    bodyIfPlanned:
      'Your own plan is already on the page, so the tour uses it. Type a new event here any time, pick a sample, or tell Trishund in one sentence and it fills this form for you.',
    action: { kind: 'fill_sample' },
  },
  {
    id: 'team',
    target: 'team',
    title: 'Watch the three agents work',
    body: 'The tour pressed “Plan my event”. Every turn says who wrote it: Gemini with the seconds it took, or the offline helper. Code checks every number; the AI never decides a figure.',
    bodyIfPlanned:
      'Here the three agents worked on your plan. Every turn says who wrote it: Gemini with the seconds it took, or the offline helper. Code checks every number; the AI never decides a figure.',
    action: { kind: 'run_plan' },
  },
  {
    id: 'rules',
    target: 'rules',
    title: '13 rules checked in code',
    body: 'The budget adds up to the rupee, food per guest, a spare fund, no clashes, outdoor music off by 10 PM and more. A plan that breaks one goes back to the Workhorse.',
  },
  {
    id: 'shield',
    target: 'shield',
    title: 'Try to break it',
    body: 'Every message to the assistant passes a shield before any AI reads it: prompt injection and impossible numbers are stopped and counted. Try an attack here after the tour.',
  },
  {
    id: 'assistant',
    target: 'assistant',
    title: 'Trishund, one assistant everywhere',
    body: 'Ask in plain words: “what if 100 more people come?”, “it’s raining, what now?”. Type or talk in English or Hindi. The same assistant answers in our WhatsApp group and through an API.',
  },
  {
    id: 'theme',
    target: 'theme',
    title: 'Six colour themes',
    body: 'Marigold, Peacock, Mehendi, Rangoli, Midnight and Paper, each in light or dark, or the way your device is set.',
  },
  {
    id: 'plan',
    target: 'plan',
    title: 'The checked plan',
    body: 'An event-day schedule, a budget split that adds up to your budget, and a checklist with an owner and a due date for each task. Lock 🔒 what is booked, change any amount (the rest rebalances, Undo is one click), then share or print it. Its plan ID opens the same plan on WhatsApp or any other device, and a change on one side shows on the other.',
    needsPlan: true,
  },
  {
    id: 'menu',
    target: 'menu',
    title: 'Everything in one menu',
    body: 'Every part of the plan, the eight tools, the live dashboard for the event day and the guest QR. On a computer it sits beside the plan; on a phone, press “Go to”.',
    needsPlan: true,
  },
  ...TOOL_STEPS.map(([tool, body]): TourStep => ({
    id: tool,
    target: 'toolkit',
    title: TOOL_NAMES[tool],
    body,
    needsPlan: true,
    action: { kind: 'open_tool', tool },
  })),
  {
    id: 'done',
    target: 'form',
    title: 'Your turn',
    body: 'Change the sample or type your own event, then press “Plan my event”, or just ask Trishund. You can take this tour again from the header.',
  },
];
