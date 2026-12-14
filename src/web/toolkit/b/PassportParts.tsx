/**
 * The passport's shared parts: the fresh checks and the event's facts, for the tab, its printout
 * and the verify page alike.
 *
 * Responsibility: each check as a mark and a word ("passes" or "fails", never colour alone) with
 * its note; the event and the passport's own record (type, date, guests, budget, venue, start,
 * verdict, reviews, fixes, who wrote it, issue date) as a description list in Indian formats.
 * Boundary: display only; the checks are core's passportChecks, the data core's PassportData.
 */
import type { ReactElement } from 'react';
import { formatInr } from '../../../core/format.js';
import type { PassportCheck, PassportData } from '../../../core/tools/passport.js';
import { clockWords } from '../../../core/tools/plan-words.js';
import { formatDay } from '../../lib/day-format.js';
import { EVENT_TYPE_LABELS, VENUE_LABELS } from '../../planner/labels.js';

export function PassportChecks({
  checks,
}: {
  readonly checks: readonly PassportCheck[];
}): ReactElement {
  return (
    <ul className="passport-checks plain-list" role="list">
      {checks.map((check) => (
        <li
          key={check.name}
          className={`passport-check passport-check--${check.passed ? 'pass' : 'fail'}`}
        >
          <span className="passport-check__mark" aria-hidden="true">
            {check.passed ? '✓' : '✗'}
          </span>
          <span>
            <strong>
              {check.name}: {check.passed ? 'passes' : 'fails'}.
            </strong>{' '}
            {check.note}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The verdict a passport was issued with, in the plan view's words. */
const PASSPORT_VERDICT_WORDS: Readonly<Record<PassportData['verdict'], string>> = {
  approved: 'Approved by the Devil’s Advocate',
  send_back: 'Not fully approved: some problems were still open',
};

function factsOf(data: PassportData): readonly (readonly [string, string])[] {
  const { event } = data;
  return [
    ['Event', EVENT_TYPE_LABELS[event.eventType]],
    ['Date', formatDay(event.date)],
    ['Guests', event.guests.toLocaleString('en-IN')],
    ['Budget', formatInr(event.budget)],
    ['Venue', VENUE_LABELS[event.venue]],
    ...(event.startTime === undefined ? [] : [['Starts', clockWords(event.startTime)] as const]),
    ['Verdict', PASSPORT_VERDICT_WORDS[data.verdict]],
    ['Reviews', String(data.rounds)],
    ['Problems fixed', String(data.resolved)],
    [
      'Written by',
      data.models.length === 0 ? 'Offline helper (fixed rules)' : data.models.join(', '),
    ],
    ['Issued on', formatDay(data.issuedOn)],
  ];
}

export function PassportFacts({ data }: { readonly data: PassportData }): ReactElement {
  return (
    <dl className="passport-facts">
      {factsOf(data).map(([term, value]) => (
        <div key={term} className="passport-facts__row">
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
