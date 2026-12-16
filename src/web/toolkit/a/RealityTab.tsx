/**
 * Reality check: what India's calendar and public rules say about this event before it is booked.
 *
 * Responsibility: the weather on the date first (WeatherPanel.tsx), then the desk-check notice,
 * the days left, the holidays, festivals, exam seasons and other big days on the date and within
 * three days of it (each with what it means, "approximate" when the date hangs on the moon, and
 * its source), then the permissions the event probably needs, each with a draft letter
 * (PermissionCard.tsx). Boundary: display only; the check runs on this device (core's
 * reality-check.ts), never as legal advice; the weather is asked of the server.
 */
import { type ReactElement, useMemo } from 'react';
import { countOf, daysLeftWords } from '../../../core/format.js';
import type { CalendarEntry, CalendarKind } from '../../../core/tools/reality/india-calendar.js';
import { capitalised } from '../../../core/tools/plan-words.js';
import { realityCheck } from '../../../core/tools/reality/reality-check.js';
import { formatDay } from '../../lib/day-format.js';
import { ToolIcon } from '../ToolIcon.js';
import type { ToolTabProps } from '../types.js';
import { PermissionCard } from './PermissionCard.js';
import { WeatherPanel } from './WeatherPanel.js';

const KIND_WORDS: Readonly<Record<CalendarKind, string>> = {
  national_holiday: 'National holiday',
  festival: 'Festival',
  exam_season: 'Exam season',
  monsoon: 'Monsoon',
  wedding_season: 'Wedding season',
};

function dates(entry: CalendarEntry): string {
  const start = formatDay(entry.start);
  return entry.end === entry.start ? start : `${start} to ${formatDay(entry.end)}`;
}

function DayCard({ entry, when }: { readonly entry: CalendarEntry; readonly when: string }) {
  return (
    <li className="tool-card">
      <p className="tool-card__title">
        {entry.name} <span className="tag">{KIND_WORDS[entry.kind]}</span>{' '}
        {entry.approximate ? <span className="tag">Approximate date</span> : null}
      </p>
      <p className="reality__when">
        {when} · {dates(entry)}
      </p>
      <p>{entry.impact}</p>
      <p className="tool-source">
        Source:{' '}
        <a href={entry.source.url} target="_blank" rel="noopener noreferrer">
          {entry.source.label}
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      </p>
    </li>
  );
}

export function RealityTab({ result, onNotice }: ToolTabProps): ReactElement {
  const { event, plan, today } = result;
  const check = useMemo(() => realityCheck(event, today, plan), [event, today, plan]);
  const clearDay = check.covered && check.conflicts.length === 0;
  return (
    <div className="reality stack">
      <WeatherPanel event={event} plan={plan} today={today} />
      <p className="tool-status tool-status--warn">
        <ToolIcon name="info" />
        {check.notice}
      </p>
      <p className="tool-facts">
        {formatDay(event.date)}: {daysLeftWords(check.daysLeft)}.
      </p>
      <h3>On your date</h3>
      {check.covered ? null : <p>{check.summary[0]}</p>}
      {clearDay ? (
        <p className="tool-status tool-status--ok">
          <ToolIcon name="check" />
          No holiday, festival, exam season or other big day falls on your date.
        </p>
      ) : null}
      <ul className="tool-cards plain-list" role="list">
        {check.conflicts.map((entry) => (
          <DayCard key={`${entry.name}:${entry.start}`} entry={entry} when="On your date" />
        ))}
        {check.nearby.map((entry) => (
          <DayCard
            key={`${entry.name}:${entry.start}`}
            entry={entry}
            when={capitalised(
              `${countOf(Math.abs(entry.daysAway), 'day')} ${entry.daysAway < 0 ? 'before' : 'after'} your date`,
            )}
          />
        ))}
      </ul>
      <h3>Permissions to sort out</h3>
      {check.requirements.length === 0 ? (
        <p>None of the usual permissions applies to this event.</p>
      ) : (
        <ul className="tool-cards plain-list" role="list">
          {check.requirements.map((requirement) => (
            <PermissionCard
              key={requirement.id}
              requirement={requirement}
              event={event}
              plan={plan}
              onNotice={onNotice}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
