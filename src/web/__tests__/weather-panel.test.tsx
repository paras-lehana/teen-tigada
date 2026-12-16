/**
 * The weather at the top of the reality check, as a reader sees it: with a city on the event it
 * asks the server at once and shows where the numbers came from, the advice and the source link;
 * without one it waits for a city typed in the field (the listed cities offered); when the
 * server cannot be reached it shows the offline averages, labelled so. The event form gains an
 * optional city that opens empty. Every expected line comes from core.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { type EventDetailsInput, eventDetailsSchema } from '../../core/schemas/index.js';
import { normalsFor } from '../../core/tools/reality/india-climate.js';
import { programmeWindow } from '../../core/tools/reality/permission-letters.js';
import { weatherHeadline } from '../../core/tools/reality/weather-words.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { RealityTab } from '../toolkit/a/RealityTab.js';
import { WEATHER_ASK } from '../toolkit/a/WeatherResult.js';
import { jsonResponse, renderApp, sentBody, stubFetch } from './helpers.js';

const TODAY = indiaToday();

function resultOf(overrides: Partial<EventDetailsInput> = {}): TrioResult {
  const event = eventDetailsSchema.parse({
    eventType: 'birthday_party',
    date: addDaysIso(TODAY, 40),
    budget: 25_000,
    guests: 30,
    venue: 'outdoor',
    notes: 'Only cold drinks and ice creams.',
    ...overrides,
  });
  const plan = workhorseOffline(event, TODAY);
  return { event, plan, review: { verdict: 'approved', issues: [] }, today: TODAY };
}

const show = (result: TrioResult) =>
  render(<RealityTab result={result} turns={[]} onNotice={() => undefined} />);

/** What the server answers for Delhi: the offline averages, as a test server would. */
function delhiReply(result: TrioResult) {
  const hours = programmeWindow(result.event, result.plan);
  return { weather: normalsFor('north', result.event.date, hours, 'Delhi'), offline: 'off' };
}

describe('the weather panel', () => {
  it('asks the server at once for an event with a city and shows the answer with its source', async () => {
    const result = resultOf({ city: 'Delhi', date: '2027-01-06' });
    const reply = delhiReply(result);
    const fetchMock = stubFetch(jsonResponse(reply));
    show(result);
    expect(await screen.findByText(weatherHeadline(reply.weather))).toBeInTheDocument();
    expect(screen.getByText('Typical, offline')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open-Meteo\.com/ })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/weather');
    expect(sentBody(fetchMock)).toEqual({ event: result.event, plan: result.plan });
    expect(screen.getByLabelText('Another city')).toHaveValue('');
  });

  it('waits for a typed city when the event has none, and sends only that city', async () => {
    const result = resultOf({ date: '2027-01-06' });
    const fetchMock = stubFetch(jsonResponse(delhiReply(result)));
    const user = userEvent.setup();
    show(result);
    expect(screen.getByText(WEATHER_ASK)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    const field = screen.getByLabelText('City');
    expect(field).toHaveAttribute('list');
    await user.type(field, 'Delhi');
    await user.click(screen.getByRole('button', { name: 'Check weather' }));
    expect(await screen.findByText(/hot drinks such as chai or coffee/)).toBeInTheDocument();
    expect(sentBody(fetchMock)).toMatchObject({ city: 'Delhi' });
  });

  it('shows the offline averages, labelled, when the server cannot be reached', async () => {
    const result = resultOf({ city: 'Mumbai', date: addDaysIso(TODAY, 200) });
    stubFetch(jsonResponse({ error: { code: 'INTERNAL', message: 'Down.' } }, 500));
    show(result);
    const hours = programmeWindow(result.event, result.plan);
    const expected = normalsFor('west_coast', result.event.date, hours, 'Mumbai');
    expect(await screen.findByText(weatherHeadline(expected))).toBeInTheDocument();
    expect(screen.getByText('Typical, offline')).toBeInTheDocument();
  });
});

describe('the city on the event form', () => {
  it('opens empty, offers the listed cities, and fills from a sample', async () => {
    stubFetch(jsonResponse({}));
    const user = userEvent.setup();
    renderApp('/');
    const city = screen.getByLabelText('City (optional)');
    expect(city).toHaveValue('');
    const list = document.getElementById(city.getAttribute('list') ?? '');
    expect(list?.querySelector('option[value="Navi Mumbai"]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'College fest' }));
    expect(city).toHaveValue('Pune');
  });
});
