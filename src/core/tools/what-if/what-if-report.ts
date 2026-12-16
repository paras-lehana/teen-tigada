/**
 * What one what-if message did, as every door shows it: the change, the season's cautions about
 * it, and what it asked for that the plan cannot hold.
 *
 * Responsibility: read and apply the change (or take the one already read), check the season on
 * the plan as it now stands and on the person's words ("only chilled shakes and ice-cream at 9 PM"
 * on a January night, the LED wall on the open lawn with no canopy), keep only the cautions the
 * words or the change brought in, and name the menu or the stage layout when the words asked for
 * them: the plan holds neither, so nothing changed there. Also the reply line, written by code, so
 * the chat never says a change was made when it was not. Boundary: pure; the words come from code
 * and never quote what was typed; the server passes in a live forecast when it has one.
 */
import { seasonFacts, seasonIssues } from '../../planner/season.js';
import {
  GEAR_WORDS,
  OPEN_SPOT,
  SERVE_WORDS,
  gearNamed,
  listWords,
} from '../../planner/season-words.js';
import type { EventDetails, EventPlan, ReviewIssue } from '../../schemas/planner.js';
import type { WeatherFacts } from '../../schemas/weather.js';
import { sanitizeUserText } from '../../text.js';
import type { BudgetLocks } from '../edits/budget-edit.js';
import { capitalised } from '../plan-words.js';
import { type ChangeImpact, type PlanChange, applyChange, parseChange } from './what-if.js';
import { unreadClauses } from './what-if-parse.js';

/** What a message asked for that the plan has no place for. */
export type UnreadTopic = 'menu' | 'setup';

export interface WhatIfReport {
  /** The change and what it did, or why it was refused; undefined when no change was read. */
  readonly impact: ChangeImpact | undefined;
  /** The menu or the stage layout, when the words asked for them. */
  readonly unread: readonly UnreadTopic[];
  /** One "Not changed: …" line per topic. */
  readonly notChanged: readonly string[];
  /** The season's cautions the words or the change brought in. */
  readonly cautions: readonly ReviewIssue[];
  /** The weather the cautions were worked out from; its source is shown beside them. */
  readonly weather: WeatherFacts;
}

export interface WhatIfInput {
  /** The person's own words. */
  readonly said: string;
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly today: string;
  readonly locks?: BudgetLocks;
  /** A live forecast or past years for the event's date; the averages stand in without it. */
  readonly weather?: WeatherFacts;
  /** The change when it was already read (the server reads the model's rewording too). */
  readonly change?: PlanChange;
}

/** A change request is one short sentence; the season reads no more of it than the parser. */
const MAX_SAID_CHARS = 300;
const MENU_LINE =
  'Not changed: the menu. The plan keeps the food money, not the dishes; tell the caterer.';

/** The words of each topic, in the order the lines show them. */
const TOPIC_WORDS: Readonly<Record<UnreadTopic, RegExp>> = {
  menu: SERVE_WORDS,
  setup: GEAR_WORDS,
};

function topicsOf(clauses: readonly string[]): UnreadTopic[] {
  return (['menu', 'setup'] as const).filter((topic) =>
    clauses.some((clause) => TOPIC_WORDS[topic].test(clause)),
  );
}

/** "Not changed: where the LED wall and sound desk stand. …", and on an indoor plan that it stays. */
function setupLine(words: string, event: EventDetails): string {
  const gear = gearNamed(words);
  const many = gear.length > 1 || (gear[0]?.endsWith('s') ?? false);
  const verb = many ? 'stand' : 'stands';
  const named = gear.length === 0 ? 'stage gear stands' : `${listWords(gear)} ${verb}`;
  const indoors = event.venue === 'indoor' && OPEN_SPOT.test(words);
  const stays = indoors ? ' The event stays indoors.' : '';
  return `Not changed: where the ${named}. The plan has no floor layout; brief the sound and light vendor.${stays}`;
}

function sameIssue(a: ReviewIssue, b: ReviewIssue): boolean {
  return a.id === b.id && a.severity === b.severity && a.message === b.message;
}

/**
 * The season's cautions worth showing: those the words raised (not on the plan as it stands) and
 * those the change itself brought in (moving outdoors in January, or into the monsoon).
 */
function cautionsFor(
  words: string,
  input: WhatIfInput,
  after: { readonly event: EventDetails; readonly plan: EventPlan },
): ReviewIssue[] {
  const { weather } = input;
  const extra = weather === undefined ? {} : { weather };
  const heard = seasonIssues({ ...after, said: words, ...extra });
  const now = seasonIssues({ ...after, ...extra });
  const was = seasonIssues({ event: input.event, plan: input.plan, ...extra });
  const unheard = now.filter((issue) => !heard.some((other) => other.id === issue.id));
  return [...heard, ...unheard].filter(
    (issue) =>
      !now.some((other) => sameIssue(other, issue)) || !was.some((other) => other.id === issue.id),
  );
}

/**
 * Reads, applies and checks one what-if message.
 * @example
 * whatIfReport({ said: 'serve only ice-cream at 9 pm', event, plan, today }).unread; // ['menu']
 */
export function whatIfReport(input: WhatIfInput): WhatIfReport {
  const { event, plan, today } = input;
  const words = sanitizeUserText(input.said, MAX_SAID_CHARS).toLowerCase();
  const change = input.change ?? parseChange(words, today, event, plan);
  const impact =
    change === undefined ? undefined : applyChange(event, plan, change, today, input.locks);
  const after = impact?.applied === true ? impact : { event, plan };
  const unread = topicsOf(unreadClauses(words, today, event, plan));
  return {
    impact,
    unread,
    notChanged: unread.map((topic) => (topic === 'menu' ? MENU_LINE : setupLine(words, event))),
    cautions: cautionsFor(words, input, after),
    weather: seasonFacts(after.event, after.plan, input.weather),
  };
}

/** True when the report has nothing to show: no change, no caution, nothing the plan lacks. */
export function emptyReport(report: WhatIfReport): boolean {
  return report.impact === undefined && report.unread.length === 0 && report.cautions.length === 0;
}

/**
 * The lines a report adds to the impact: each caution as "Check: …", each "Not changed: …",
 * and the source of the weather figures.
 * @example
 * whatIfNotes(report)[0]; // 'Check: Only chilled shakes and ice-cream at 9 PM on …'
 */
export function whatIfNotes(report: WhatIfReport): string[] {
  const checks = report.cautions.map((issue) => `Check: ${issue.message} ${issue.fix}`);
  const source = checks.length === 0 ? [] : [`Weather figures: ${report.weather.source.label}.`];
  return [...checks, ...report.notChanged, ...source];
}

/** "The menu and the stage layout are not part of the plan, so tell the vendors." */
function notPartWords(unread: readonly UnreadTopic[]): string {
  if (unread.length === 0) return '';
  const names = unread.map((topic) => (topic === 'menu' ? 'the menu' : 'the stage layout'));
  const verb = names.length > 1 ? 'are' : 'is';
  return ` ${capitalised(listWords(names))} ${verb} not part of the plan, so tell the vendors.`;
}

/**
 * The chat's reply to a what-if, written by code from what really happened, short enough to be
 * read aloud: what changed, or that nothing did and why, and a pointer to any weather check.
 * @example
 * whatIfReply(report); // 'Nothing in the plan changed. The event is already outdoors. …'
 */
export function whatIfReply(report: WhatIfReport): string {
  const { impact } = report;
  const weather = report.cautions.length > 0 ? ' Please read the weather check below.' : '';
  const notPart = notPartWords(report.unread);
  if (impact?.applied === true) {
    return `Here is what that change does to your plan.${notPart}${weather}`;
  }
  const why = impact === undefined ? '' : ` ${impact.lines[0] ?? ''}`;
  return `Nothing in the plan changed.${why}${notPart}${weather}`;
}
