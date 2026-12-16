/**
 * One weather answer in the reality check: where the numbers came from, the numbers, the advice.
 *
 * Responsibility: a tag naming the basis (Forecast, Past 5 years, Recorded, or Typical, offline),
 * the headline in a status line whose tone and icon match the advice, the rest of core's
 * weatherLines as cards, and the source with its licence link. Without a place, the question for
 * the city replaces the chat's wording. Boundary: display only; WeatherPanel.tsx asks.
 */
import type { ReactElement } from 'react';
import type { EventDetails, EventPlan, WeatherReport } from '../../../core/schemas/index.js';
import { weatherLines } from '../../../core/tools/reality/weather-lines.js';
import { ToolIcon } from '../ToolIcon.js';

/** Said before any city is known, and when the city could not be found. */
export const WEATHER_ASK =
  'Type the town or city to see the weather on your date: the forecast within 15 days, the same week in past years before that.';

/** The tag that says where the numbers came from. */
function basisTag(report: WeatherReport): string {
  const { facts } = report;
  if (facts === undefined || facts.basis === 'normals') return 'Typical, offline';
  if (facts.basis === 'forecast') return 'Forecast';
  return facts.years === 1 ? 'Recorded' : `Past ${String(facts.years ?? 1)} years`;
}

export interface WeatherResultProps {
  readonly report: WeatherReport;
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly today: string;
}

export function WeatherResult({ report, event, plan, today }: WeatherResultProps): ReactElement {
  const { lines, tone } = weatherLines(report, event, plan, today);
  const [headline, ...rest] = report.askCity === true ? [WEATHER_ASK, ...lines.slice(1)] : lines;
  return (
    <>
      <p className={`tool-status tool-status--${tone}`}>
        <ToolIcon name={tone === 'ok' ? 'check' : 'alert'} />
        <span>
          <span className="tag">{basisTag(report)}</span> {headline}
        </span>
      </p>
      {rest.length === 0 ? null : (
        <ul className="tool-cards plain-list" role="list">
          {rest.map((line) => (
            <li key={line} className="tool-card">
              <p>{line}</p>
            </li>
          ))}
        </ul>
      )}
      {report.facts === undefined ? null : (
        <p className="tool-source">
          Source:{' '}
          <a href={report.facts.source.url} target="_blank" rel="noopener noreferrer">
            {report.facts.source.label}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
      )}
    </>
  );
}
