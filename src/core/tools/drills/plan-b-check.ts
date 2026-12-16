/**
 * Code's last word on a written Plan B: check the model's words, then put them on code's plan.
 *
 * Responsibility: a draft is refused when it states a figure that is not in the facts (a made-up
 * time, count or rupee amount), carries a phone number, email or ID, or a link, has no message for
 * the guests or two for one recipient, or asks for a schedule change code cannot make. One change
 * ("serve Dinner at 7:30 PM") is applied by the What-if engine and the words are checked again
 * against the new times. An accepted draft replaces only the title, the knock-on effects, the steps
 * and the messages (the guests' last); the schedule, the money, the rules' review and any money
 * held back stay code's. The server and the browser run the same check. Boundary: pure.
 */
import { figuresGrounded } from '../../genai/faithfulness.js';
import { redactPii } from '../../privacy/redact.js';
import { type Result, err, ok } from '../../result.js';
import type { PlanBMade, PlanBWords } from '../../schemas/plan-b.js';
import type { BudgetCategory, EventDetails, EventPlan } from '../../schemas/planner.js';
import { type PlanChange, applyChange, parseChange } from '../what-if/what-if.js';
import type { DrillDetails } from './drill-data.js';
import type { DrillResult } from './drills.js';
import { codePlanLines, planBAllowed, planBFacts } from './plan-b-facts.js';

/** Why a draft was refused; logged as a fixed word, never with the text. */
export type PlanBRejection = 'figures' | 'personal' | 'link' | 'guests' | 'recipients' | 'change';

const PLAN_B_LINK = /https?:|www\.|\.(?:com|in|org|net)\b/i;
const TITLE_PREFIX = /^\s*plan\s*b\s*[:·-]?\s*/i;
/** The changes a written Plan B may make: when the programme starts, a block's start or its end. */
const PLAN_B_CHANGE_KINDS: ReadonlySet<PlanChange['kind']> = new Set([
  'start',
  'move_block',
  'end_block',
]);

/** Everything a check needs besides the words: the plan before and code's Plan B on it. */
export interface PlanBAsk {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly today: string;
  readonly locks: ReadonlySet<BudgetCategory>;
  readonly base: DrillResult;
  /** The figures read from the message (minutes, guests already there, needs). */
  readonly details: DrillDetails;
}

function textsOf(words: PlanBWords): string[] {
  return [
    words.title,
    ...words.cascade,
    ...words.recovery,
    ...words.messages.map((message) => message.text),
  ];
}

/**
 * The words when they pass every check, with the guests' message moved to the end.
 * @example
 * checkPlanBWords(words, facts, allowed); // { ok: false, error: 'figures' } for a made-up "9:15 PM"
 */
export function checkPlanBWords(
  words: PlanBWords,
  facts: readonly string[],
  allowed: readonly string[],
): Result<PlanBWords, PlanBRejection> {
  const texts = textsOf(words);
  if (texts.some((text) => PLAN_B_LINK.test(text))) return err('link');
  if (texts.some((text) => redactPii(text).redactions.length > 0)) return err('personal');
  if (!figuresGrounded(texts, facts, { allowed })) return err('figures');
  const recipients = words.messages.map((message) => message.to);
  if (new Set(recipients).size !== recipients.length) return err('recipients');
  const guests = words.messages.filter((message) => message.to === 'Guests');
  if (guests.length !== 1) return err('guests');
  const others = words.messages.filter((message) => message.to !== 'Guests');
  return ok({ ...words, messages: [...others, ...guests] });
}

/** Code's Plan B with the one change applied by the What-if engine, or undefined when it cannot be. */
function withChange(ask: PlanBAsk, text: string): DrillResult | undefined {
  const { base } = ask;
  const change = parseChange(text, ask.today, base.event, base.plan);
  if (change === undefined || !PLAN_B_CHANGE_KINDS.has(change.kind)) return undefined;
  const impact = applyChange(base.event, base.plan, change, ask.today, ask.locks);
  if (!impact.applied) return undefined;
  return {
    ...base,
    after: impact.plan.schedule,
    plan: impact.plan,
    event: impact.event,
    issues: impact.after,
  };
}

/**
 * Code's Plan B with the checked words in place of its own; everything else stays code's.
 * @example
 * customDrill(base, words, { kind: 'custom', model: 'gemini-x' }).after === base.after; // true
 */
export function customDrill(base: DrillResult, words: PlanBWords, made: PlanBMade): DrillResult {
  const [first, second, third] = words.recovery;
  if (first === undefined || second === undefined || third === undefined) return base;
  const title = words.title.replace(TITLE_PREFIX, '');
  return {
    ...base,
    title: title === '' ? base.title : `Plan B: ${title}`,
    cascade: [...words.cascade],
    recovery: [first, second, third],
    messages: words.messages.map((message) => ({ to: message.to, text: message.text })),
    made,
  };
}

/**
 * The model's words checked against the facts (after their one change, if any) and put on
 * code's plan, or why they were refused.
 * @example
 * acceptPlanB(ask, words, { kind: 'custom', model }); // { ok: true, value: DrillResult }
 */
export function acceptPlanB(
  ask: PlanBAsk,
  words: PlanBWords,
  made: PlanBMade,
): Result<DrillResult, PlanBRejection> {
  const asked = words.change?.trim() ?? '';
  const changed = asked === '' ? ask.base : withChange(ask, asked);
  if (changed === undefined) return err('change');
  const facts = [
    ...planBFacts({ event: ask.event, base: changed, details: ask.details }),
    ...codePlanLines(ask.base),
  ];
  const checked = checkPlanBWords(words, facts, planBAllowed(changed));
  return checked.ok ? ok(customDrill(changed, checked.value, made)) : checked;
}
