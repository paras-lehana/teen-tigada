/**
 * The assistant's cards: what each tool found, in a title and a few plain lines.
 *
 * Responsibility: one card per tool result (the checked plan, a what-if, the budget risk, the
 * reality check with the weather, the plan passport), at most twelve lines, every figure copied
 * from the engine's own result and written in rupees, Indian dates and 12-hour times. The tone
 * says whether the reader should relax (ok), look (warn) or act (risk). Boundary: pure
 * formatting; the engines in core/tools compute every number.
 */
import { formatInr } from '../format.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import { budgetTotal } from '../planner/plan-math.js';
import { MAX_CARD_LINES, type ToolCard } from '../schemas/assistant.js';
import type { EventDetails, EventPlan, Review, ScheduleItem } from '../schemas/planner.js';
import type { RiskReport } from '../tools/budget-risk.js';
import type { PassportCheck } from '../tools/passport.js';
import { clockWords, indianDate } from '../tools/plan-words.js';
import type { RealityCheck } from '../tools/reality/reality-check.js';
import { type WeatherLines, worseTone } from '../tools/reality/weather-lines.js';
import { NOTHING_ELSE } from '../tools/what-if/what-if-lines.js';
import { type WhatIfReport, whatIfNotes } from '../tools/what-if/what-if-report.js';

const SCHEDULE_LINES = 6;
const LIKELY_SAFE = 0.8;
const COIN_FLIP = 0.5;

const percent = (share: number): string => `${String(Math.round(share * 100))}%`;

/** ok when all is well, warn when only the milder test passes, risk when neither does. */
function toneFor(allWell: boolean, mildOnly: boolean): NonNullable<ToolCard['tone']> {
  if (allWell) return 'ok';
  return mildOnly ? 'warn' : 'risk';
}
/** A card with at most twelve lines; every tool's card is made here. */
export const toolCard = (
  title: string,
  lines: readonly string[],
  tone: ToolCard['tone'],
): ToolCard => ({
  title,
  lines: lines.slice(0, MAX_CARD_LINES),
  ...(tone === undefined ? {} : { tone }),
});

/**
 * "6:00 PM–7:30 PM Welcome" for one schedule block, minutes included (a half-hour block must not
 * read as a whole hour).
 * @example
 * blockLine({ start: '18:00', end: '19:30', title: 'Welcome', owner: 'Hosts' }); // '6:00 PM–7:30 PM Welcome'
 */
export function blockLine(item: Pick<ScheduleItem, 'start' | 'end' | 'title'>): string {
  return `${clockWords(item.start)}–${clockWords(item.end)} ${item.title}`;
}

/** "College fest · 20 Feb 2027 · 300 guests". */
export function eventTitle(event: EventDetails): string {
  return `${EVENT_TYPE_LABELS[event.eventType]} · ${indianDate(event.date)} · ${String(event.guests)} guests`;
}

/**
 * How many fix rounds the verdict came after, in words: "after 1 fix round", "on the first draft",
 * or nothing when the count is not known (a plan saved from the website does not carry it).
 */
function roundsWords(rounds: number | undefined, approved: boolean): string {
  if (rounds === undefined) return '';
  if (rounds === 0) return approved ? ' on the first draft' : '';
  return ` after ${String(rounds)} fix round${rounds === 1 ? '' : 's'}`;
}

/**
 * The checked plan: the verdict, the first blocks of the day, the money and the checklist.
 * @example
 * planCard(event, plan, { verdict: 'approved', issues: [] }, 1).tone; // 'ok'
 */
export function planCard(
  event: EventDetails,
  plan: EventPlan,
  review: Review,
  rounds?: number,
): ToolCard {
  const approved = review.verdict === 'approved';
  const after = roundsWords(rounds, approved);
  const verdict = approved
    ? `Approved by the Devil’s Advocate${after}.`
    : `${String(review.issues.length)} issue(s) still open${after}.`;
  const more = plan.schedule.length - SCHEDULE_LINES;
  return toolCard(
    eventTitle(event),
    [
      verdict,
      ...plan.schedule.slice(0, SCHEDULE_LINES).map(blockLine),
      ...(more > 0 ? [`…and ${String(more)} more block(s).`] : []),
      `Budget lines add up to ${formatInr(budgetTotal(plan.budget))} of ${formatInr(event.budget)}.`,
      `${String(plan.checklist.length)} tasks on the checklist.`,
    ],
    approved ? 'ok' : 'warn',
  );
}

/**
 * What a change does to the plan, or why nothing changed, with the season's checks and what the
 * plan could not hold; "Check this" whenever there is something to look at.
 * @example
 * whatIfCard(whatIfReport({ said: 'make it 350 guests', event, plan, today })).title; // 'What changes'
 */
export function whatIfCard(report: WhatIfReport): ToolCard {
  const { impact } = report;
  const notes = whatIfNotes(report);
  if (impact?.applied !== true) {
    return toolCard('Nothing changed', [...(impact?.lines.slice(0, 1) ?? []), ...notes], 'warn');
  }
  const [headline = '', ...rest] = impact.lines;
  const details = notes.length > 0 ? rest.filter((line) => line !== NOTHING_ELSE) : rest;
  const tone = impact.added.length > 0 || notes.length > 0 ? 'warn' : 'ok';
  return toolCard('What changes', [headline, ...notes, ...details], tone);
}

/**
 * The budget simulation: how often the plan stays within budget and what drives the swing.
 * @example
 * riskCard(report).title; // 'Budget risk · 1,000 runs'
 */
export function riskCard(report: RiskReport): ToolCard {
  const tone = toneFor(report.withinBudget >= LIKELY_SAFE, report.withinBudget >= COIN_FLIP);
  return toolCard(
    `Budget risk · ${report.runs.toLocaleString('en-IN')} runs`,
    [
      report.verdict,
      `Within the ${formatInr(report.budget)} budget in ${percent(report.withinBudget)} of runs.`,
      `Likely total (P50): ${formatInr(report.p50)}. Bad case (P90): ${formatInr(report.p90)}.`,
      ...report.drivers.map(
        (driver) => `${driver.label} drives ${percent(driver.share)} of the swing.`,
      ),
    ],
    tone,
  );
}

/**
 * The weather on the date first (when looked up, with its source as the card's link), then
 * clashes, nearby days and the permissions to look at, with the desk-check notice last. The tone
 * is the worse of the weather's and the calendar's.
 * @example
 * realityCard(check, weatherLines(report, event)).lines.at(-1); // the notice
 */
export function realityCard(
  check: RealityCheck,
  weather?: WeatherLines,
  link?: ToolCard['link'],
): ToolCard {
  const clear = check.conflicts.length === 0;
  const calendar = toneFor(clear && check.nearby.length === 0, clear);
  const tone = weather === undefined ? calendar : worseTone(calendar, weather.tone);
  const lines = [...(weather?.lines ?? []), ...check.summary].slice(0, MAX_CARD_LINES - 1);
  const card = toolCard('Reality check', [...lines, check.notice], tone);
  return link === undefined ? card : { ...card, link };
}

/**
 * The passport's id and its re-run checks.
 * @example
 * passportCard('TT-1A2B3C4D5E', checks).title; // 'Plan passport TT-1A2B3C4D5E'
 */
export function passportCard(id: string, checks: readonly PassportCheck[]): ToolCard {
  const passed = checks.every((check) => check.passed);
  return toolCard(
    `Plan passport ${id}`,
    checks.map((check) => `${check.passed ? '✓' : '✗'} ${check.name}: ${check.note}`),
    passed ? 'ok' : 'warn',
  );
}
