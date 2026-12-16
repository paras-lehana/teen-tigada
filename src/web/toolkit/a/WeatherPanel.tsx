/**
 * The weather on the event's date, at the top of the reality check.
 *
 * Responsibility: with a city on the event, ask the server (POST /api/weather) when the tab
 * opens; at any time, a city field with India's cities and a "Check weather" button. The answer
 * (WeatherResult.tsx) is announced politely. A request that fails falls back to the offline
 * averages worked out here, labelled offline. Boundary: the request goes through lib/api.ts;
 * every line is core's weatherLines.
 */
import { type ReactElement, type SubmitEvent, useEffect, useId, useState } from 'react';
import {
  type EventDetails,
  type EventPlan,
  WEATHER_ROUTE,
  type WeatherReply,
  type WeatherReport,
  weatherReplySchema,
} from '../../../core/schemas/index.js';
import { programmeWindow } from '../../../core/tools/reality/permission-letters.js';
import { averagesAt, listedPlace } from '../../../core/tools/reality/weather-lines.js';
import { Button } from '../../components/Button.js';
import { API_PREFIX, type ApiResult, postJson } from '../../lib/api.js';
import { useLatestRequest } from '../../lib/use-latest-request.js';
import { CityField } from '../../planner/form/CityField.js';
import { WEATHER_ASK, WeatherResult } from './WeatherResult.js';

const WEATHER_PATH = `${API_PREFIX}${WEATHER_ROUTE}`;
const CITY_HINT_PANEL = 'Any town in India; the listed cities need no search.';

type PanelState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'done'; readonly report: WeatherReport };

export interface WeatherPanelProps {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly today: string;
}

/** The server's answer as a report; a failed request gives the averages here, labelled offline. */
function reportOf(
  reply: ApiResult<WeatherReply>,
  ask: { readonly event: EventDetails; readonly plan: EventPlan; readonly city?: string },
): WeatherReport {
  if (reply.ok) {
    const { weather, askCity, offline } = reply.value;
    return {
      ...(weather === undefined ? {} : { facts: weather }),
      ...(askCity === true ? { askCity } : {}),
      ...(offline === undefined ? {} : { offline }),
    };
  }
  const place = listedPlace(ask.city ?? ask.event.city);
  const hours = programmeWindow(ask.event, ask.plan);
  return { facts: averagesAt(place, ask.event.date, hours), offline: 'unreachable' };
}

export function WeatherPanel(props: WeatherPanelProps): ReactElement {
  const { event, plan } = props;
  const headingId = useId();
  const [city, setCity] = useState('');
  const [state, setState] = useState<PanelState>(
    event.city === undefined ? { kind: 'idle' } : { kind: 'loading' },
  );
  const run = useLatestRequest();

  useEffect(() => {
    if (event.city === undefined) return;
    run(
      (signal) => postJson(WEATHER_PATH, weatherReplySchema, { event, plan }, signal),
      (reply) => {
        setState({ kind: 'done', report: reportOf(reply, { event, plan }) });
      },
    );
  }, [event, plan, run]);

  function check(submitted: SubmitEvent<HTMLFormElement>): void {
    submitted.preventDefault();
    const typed = city.trim();
    if (typed === '') return;
    setState({ kind: 'loading' });
    run(
      (signal) => postJson(WEATHER_PATH, weatherReplySchema, { event, plan, city: typed }, signal),
      (reply) => {
        setState({ kind: 'done', report: reportOf(reply, { event, plan, city: typed }) });
      },
    );
  }

  return (
    <section className="stack reality__weather" aria-labelledby={headingId}>
      <h3 id={headingId}>Weather on your date</h3>
      <div className="stack" aria-live="polite">
        {state.kind === 'idle' ? <p>{WEATHER_ASK}</p> : null}
        {state.kind === 'loading' ? <p>Checking the weather…</p> : null}
        {state.kind === 'done' ? <WeatherResult report={state.report} {...props} /> : null}
      </div>
      <form className="drill__describe" onSubmit={check} noValidate>
        <CityField
          label={event.city === undefined ? 'City' : 'Another city'}
          hint={CITY_HINT_PANEL}
          value={city}
          onChange={(changed) => setCity(changed.target.value)}
        />
        <Button type="submit" variant="primary" busy={state.kind === 'loading'}>
          Check weather
        </Button>
      </form>
    </section>
  );
}
