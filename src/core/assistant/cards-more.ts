/**
 * The assistant's cards for the day-of and hand-off tools: a Plan B drill, the task list and the
 * event kit.
 *
 * Responsibility: turn each engine's result into a title and a few plain lines (rupees, Indian
 * dates), with the text a person would copy (an invite, a sponsor email, a coordinator message)
 * kept whole for the reply. Boundary: pure formatting; core/tools computes every value.
 */
import { formatInr } from '../format.js';
import { RULE_CHECKS, type RuleCheck } from '../planner/check-catalogue.js';
import { CATEGORY_LABELS } from '../planner/event-types.js';
import { MAX_ASSISTANT_REPLY_CHARS, type ToolCard } from '../schemas/assistant.js';
import type { Review } from '../schemas/planner.js';
import type { ArenaScore } from '../tools/arena.js';
import type { DrillResult } from '../tools/drills/drills.js';
import type { EventKit } from '../tools/event-kit.js';
import { indianDate } from '../tools/plan-words.js';
import type { EventTask, TaskAlerts } from '../tools/tasks.js';
import { toolCard } from './cards.js';

const CASCADE_LINES = 3;
const MOVE_LINES = 2;
const MESSAGE_LINES = 2;
const TASK_LINES = 6;
const ALERT_LINES = 2;

/** The kit's pieces a person can ask for by name. */
export const KIT_PIECES = ['invite', 'poster', 'sponsor', 'volunteers', 'registration'] as const;
export type KitPiece = (typeof KIT_PIECES)[number];

const PIECE_WORDS: Readonly<Record<KitPiece, RegExp>> = {
  invite: /invit|nimantran|card/i,
  poster: /poster|flyer|banner/i,
  sponsor: /sponsor/i,
  volunteers: /volunteer|crew|helper/i,
  registration: /regist|sign.?up|form|rsvp/i,
};

/**
 * Which kit piece the words ask for; the invite when none is named.
 * @example
 * kitPieceIn('write the sponsor email'); // 'sponsor'
 */
export function kitPieceIn(text: string): KitPiece {
  return KIT_PIECES.find((piece) => PIECE_WORDS[piece].test(text)) ?? 'invite';
}

/** Cuts a long text at a line break so it fits one reply. */
function clip(text: string): string {
  if (text.length <= MAX_ASSISTANT_REPLY_CHARS) return text;
  const cut = text.slice(0, MAX_ASSISTANT_REPLY_CHARS - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf('\n'), 0)).trimEnd()}…`;
}

/**
 * A rehearsed disruption: knock-on effects, the three recovery steps, money moved, messages.
 * @example
 * drillCard(runDrill(event, plan, { disruption: 'heavy_rain' }, today)).title; // 'Plan B · Heavy rain …'
 */
export function drillCard(result: DrillResult): ToolCard {
  const clean = result.issues.length === 0;
  return toolCard(
    `Plan B · ${result.title}`,
    [
      ...result.cascade.slice(0, CASCADE_LINES).map((line) => `Knock-on: ${line}`),
      ...result.recovery.map((step, index) => `Step ${String(index + 1)}: ${step}`),
      ...result.budgetMoves
        .slice(0, MOVE_LINES)
        .map(
          (move) =>
            `${CATEGORY_LABELS[move.category]}: ${formatInr(move.from)} → ${formatInr(move.to)} (${move.note})`,
        ),
      ...result.messages
        .slice(0, MESSAGE_LINES)
        .map((message) => `To ${message.to}: “${message.text}”`),
      clean
        ? 'The rules pass the recovered plan.'
        : `${String(result.issues.length)} rule issue(s) remain after the recovery.`,
    ],
    clean ? 'ok' : 'warn',
  );
}

const taskLine = (task: EventTask): string =>
  `${indianDate(task.due)} · ${task.title} (${task.owner})${task.needsApproval ? ' · needs approval' : ''}`;

/**
 * The task list: what needs attention, then the next open tasks by due date.
 * @example
 * tasksCard(tasks, taskAlerts(tasks, today)).title; // 'Tasks · 9'
 */
export function tasksCard(tasks: readonly EventTask[], alerts: TaskAlerts): ToolCard {
  const open = tasks
    .filter((task) => task.status !== 'done')
    .sort((a, b) => a.due.localeCompare(b.due));
  const late = alerts.overdue.length + alerts.blocked.length > 0;
  let tone: ToolCard['tone'] = 'ok';
  if (late) tone = 'risk';
  else if (alerts.dueSoon.length > 0) tone = 'warn';
  return toolCard(
    `Tasks · ${String(tasks.length)}`,
    [
      ...alerts.impact.slice(0, ALERT_LINES),
      ...open.slice(0, TASK_LINES).map(taskLine),
      ...alerts.recovery.slice(0, ALERT_LINES),
    ],
    tone,
  );
}

/**
 * The kit at a glance: poster headline, sponsor tiers, volunteers and the form.
 * @example
 * kitCard(kit).title; // 'Event kit'
 */
export function kitCard(kit: EventKit): ToolCard {
  const volunteers = kit.volunteers.reduce((sum, role) => sum + role.count, 0);
  return toolCard(
    'Event kit',
    [
      `Poster: ${kit.poster.headline} — ${kit.poster.subline}`,
      `Sponsors: ${kit.sponsorTiers.map((tier) => `${tier.name} ${formatInr(tier.amount)}`).join(', ')}`,
      `Volunteers: ${String(volunteers)} (${kit.volunteers.map((role) => role.role).join(', ')})`,
      `${kit.registration.title}: ${String(kit.registration.fields.length)} fields, closes ${indianDate(kit.registration.closesOn)}`,
    ],
    'ok',
  );
}

/**
 * The piece's full text, ready to copy into WhatsApp or an email.
 * @example
 * kitText(kit, 'invite') === kit.invite; // true
 */
export function kitText(kit: EventKit, piece: KitPiece): string {
  const texts: Readonly<Record<KitPiece, () => string>> = {
    invite: () => kit.invite,
    poster: () =>
      [kit.poster.headline, kit.poster.subline, ...kit.poster.details, kit.poster.cta].join('\n'),
    sponsor: () => `Subject: ${kit.sponsorEmail.subject}\n\n${kit.sponsorEmail.body}`,
    volunteers: () =>
      kit.volunteers
        .map(
          (role) => `${role.role} × ${String(role.count)}, ${role.shift}: ${role.tasks.join('; ')}`,
        )
        .join('\n'),
    registration: () =>
      [
        `${kit.registration.title} (closes ${indianDate(kit.registration.closesOn)})`,
        ...kit.registration.fields.map(
          (field) =>
            `• ${field.label}${field.required ? ' *' : ''}${field.options === undefined ? '' : `: ${field.options.join(' / ')}`}`,
        ),
      ].join('\n'),
  };
  return clip(texts[piece]());
}

const RULE_GROUPS: readonly (readonly [RuleCheck['group'], string])[] = [
  ['money', 'Money'],
  ['time', 'Time'],
  ['tasks', 'Tasks'],
];

/**
 * The Devil's Advocate's rules by group, or the open issues of the chat's plan when it has some.
 * @example
 * rulesCard(undefined).lines[0]; // 'Code, not the AI, has the last word …'
 */
export function rulesCard(review: Review | undefined): ToolCard {
  if (review !== undefined && review.issues.length > 0) {
    return toolCard(
      'Why the plan was sent back',
      review.issues.map((issue) => issue.message),
      'warn',
    );
  }
  return toolCard(
    `The Devil’s Advocate’s ${String(RULE_CHECKS.length)} rules`,
    [
      'Code, not the AI, has the last word on money, dates and times.',
      ...RULE_GROUPS.map(
        ([group, label]) =>
          `${label}: ${RULE_CHECKS.filter((check) => check.group === group)
            .map((check) => check.words)
            .join(' ')}`,
      ),
    ],
    'ok',
  );
}

/** The Solo plan's faults in words, only the ones it has. */
function faultLines(score: ArenaScore): string[] {
  const counted: readonly (readonly [number, string])[] = [
    [score.overlaps, 'clashing block(s)'],
    [score.afterQuiet, 'outdoor block(s) after 10 PM'],
    [score.lateTasks, 'task(s) already overdue'],
    [score.missingEssentials, 'missing essential(s) (food floor, 5% spare, unspent lines)'],
  ];
  return [
    ...(score.overspend > 0 ? [`Solo overspends by ${formatInr(score.overspend)}.`] : []),
    ...counted
      .filter(([count]) => count > 0)
      .map(([count, words]) => `Solo has ${String(count)} ${words}.`),
  ];
}

/**
 * Solo vs Trio: both plans scored by the same rules; Solo is one plain prompt with no review.
 * @example
 * arenaCard(trio, solo, 2).title; // 'Solo vs Trio'
 */
export function arenaCard(
  trio: ArenaScore,
  solo: ArenaScore | undefined,
  rounds: number,
): ToolCard {
  const trioLine = `Trio (three agents, ${String(rounds)} fix round${rounds === 1 ? '' : 's'}): ${String(trio.score)}/100, ${String(trio.issues.length)} rule issue(s).`;
  if (solo === undefined) {
    return toolCard(
      'Solo vs Trio',
      [trioLine, 'The single AI call did not return a plan this time.'],
      'warn',
    );
  }
  return toolCard(
    'Solo vs Trio',
    [
      trioLine,
      `Solo (one plain prompt, no review): ${String(solo.score)}/100, ${String(solo.issues.length)} rule issue(s).`,
      ...faultLines(solo),
      `The same ${String(RULE_CHECKS.length)} rules score both plans.`,
    ],
    trio.score >= solo.score ? 'ok' : 'warn',
  );
}
