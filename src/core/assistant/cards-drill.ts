/**
 * The assistant's Plan B card, and the made-by note every door shows with a Plan B.
 *
 * Responsibility: say first how the Plan B was made (written for the words by a named model with
 * times and money checked by code, or the closest standard Plan B and why no model words could
 * be used), then code's lines for what the message added, the knock-on effects, the three steps,
 * the money moved and the messages, and whether the rules pass the recovered plan; all within
 * one card's twelve lines, with "Plan B" said once in the title. The website, voice, WhatsApp
 * and the tool API show the same lines. Boundary: pure formatting; core/tools computes every value.
 */
import { formatInr } from '../format.js';
import { CATEGORY_LABELS } from '../planner/event-types.js';
import type { OfflineReason } from '../schemas/api.js';
import { MAX_CARD_LINES, type ToolCard } from '../schemas/assistant.js';
import { DISRUPTION_LABELS, type DrillResult } from '../tools/drills/drills.js';
import { capitalised } from '../tools/plan-words.js';
import { toolCard } from './cards.js';

/** Why no model words were used, after "The AI could not write one for your exact words". */
const PLAN_B_OFFLINE_WORDS: Readonly<Record<OfflineReason, string>> = {
  not_set_up: 'no AI is set up here',
  quota: 'today’s free AI allowance is used up',
  unavailable: 'the AI did not answer',
  rejected: 'its draft failed code’s checks',
  not_needed: 'no AI was asked',
};
const DRILL_CASCADE_LINES = 3;
const DRILL_EXTRA_LINES = 2;
const DRILL_MOVE_LINES = 2;
const DRILL_MESSAGE_LINES = 2;
/** The three steps and the rules' status line are always shown. */
const DRILL_FIXED_LINES = 4;
const PLAN_B_PREFIX = /^Plan B:\s*/;

/**
 * How the Plan B was made, in one line; nothing for a standard drill.
 * @example
 * madeByLine(written); // 'Written for your words by gemini-x; times and money checked by code.'
 */
export function madeByLine(drill: DrillResult): string | undefined {
  const { made } = drill;
  if (made.kind === 'custom') {
    return `Written for your words by ${made.model}; times and money checked by code.`;
  }
  if (made.kind !== 'closest') return undefined;
  const why = `The AI could not write one for your exact words (${PLAN_B_OFFLINE_WORDS[made.reason]}); check it fits.`;
  return drill.disruption === 'custom'
    ? `A general Plan B from code. ${why}`
    : `Closest standard Plan B: ${DISRUPTION_LABELS[drill.disruption]}. ${why}`;
}

/**
 * The drill's title without its "Plan B:" prefix, for places that say "Plan B" already.
 * @example
 * planBName(drill); // 'The birthday person is 45 minutes late'
 */
export function planBName(drill: DrillResult): string {
  return capitalised(drill.title.replace(PLAN_B_PREFIX, ''));
}

/**
 * A rehearsed disruption: how it was made, what the message added, knock-on effects, the three
 * recovery steps, money moved, messages and the rules' verdict.
 * @example
 * drillCard(runDrill(event, plan, { disruption: 'heavy_rain' }, today)).title; // 'Plan B · Heavy rain …'
 */
export function drillCard(result: DrillResult): ToolCard {
  const clean = result.issues.length === 0;
  const made = madeByLine(result);
  const head = [
    ...(made === undefined ? [] : [made]),
    ...result.extras.slice(0, DRILL_EXTRA_LINES),
  ];
  const cascade = result.cascade
    .slice(0, head.length > 0 ? DRILL_CASCADE_LINES - 1 : DRILL_CASCADE_LINES)
    .map((line) => `Knock-on: ${line}`);
  const moves = result.budgetMoves
    .slice(0, DRILL_MOVE_LINES)
    .map(
      (move) =>
        `${capitalised(CATEGORY_LABELS[move.category])}: ${formatInr(move.from)} → ${formatInr(move.to)} (${move.note})`,
    );
  const room = MAX_CARD_LINES - DRILL_FIXED_LINES - head.length - cascade.length - moves.length;
  return toolCard(
    `Plan B · ${planBName(result)}`,
    [
      ...head,
      ...cascade,
      ...result.recovery.map((step, index) => `Step ${String(index + 1)}: ${step}`),
      ...moves,
      ...result.messages
        .slice(0, Math.max(0, Math.min(DRILL_MESSAGE_LINES, room)))
        .map((message) => `To ${message.to}: “${message.text}”`),
      clean
        ? 'The rules pass the recovered plan.'
        : `${String(result.issues.length)} rule issue(s) remain after the recovery.`,
    ],
    // A Plan B for something no playbook covers (a fall, a fainting) is never shown as "looks good".
    clean && result.disruption !== 'custom' && result.made.kind !== 'custom' ? 'ok' : 'warn',
  );
}
