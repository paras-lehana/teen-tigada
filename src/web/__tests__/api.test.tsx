/**
 * The API client: same-origin relative paths, replies checked against core's contracts, and every
 * failure turned into a known code with words a reader can act on.
 */
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '../../core/schemas/index.js';
import { summarise } from '../example/api.js';
import {
  API_PATHS,
  NETWORK_ERROR_MESSAGE,
  NETWORK_STATUS,
  UNREADABLE_RESPONSE_MESSAGE,
  fetchHealth,
  getJson,
} from '../lib/api.js';
import { HEALTH_REPLY, jsonResponse, offlineAnswer, sentBody, stubFetch } from './helpers.js';

describe('getJson and fetchHealth', () => {
  it('returns a reply that matches the contract', async () => {
    const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
    expect(await fetchHealth()).toEqual({ ok: true, value: HEALTH_REPLY });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(fetchMock.mock.calls[0]?.[0]).toBe(API_PATHS.health);
    expect(init?.credentials).toBe('same-origin');
    expect(init?.method).toBeUndefined();
  });

  it('passes the abort signal through', async () => {
    const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
    const controller = new AbortController();
    await getJson(API_PATHS.health, healthResponseSchema, controller.signal);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });

  it.each([
    ['an off-contract body', jsonResponse({ status: 'ok' }), 200],
    ['a body that is not JSON', new Response('<html>', { status: 200 }), 200],
    ['an error without the envelope', jsonResponse({ oops: true }, 502), 502],
  ])('turns %s into the unreadable-reply words', async (_name, response, status) => {
    stubFetch(response);
    expect(await fetchHealth()).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: UNREADABLE_RESPONSE_MESSAGE, status },
    });
  });

  it('keeps the server envelope code and its user-safe words', async () => {
    const message = 'This feature is switched off right now.';
    stubFetch(jsonResponse({ error: { code: 'UNAVAILABLE', message } }, 503));
    expect(await fetchHealth()).toEqual({
      ok: false,
      error: { code: 'UNAVAILABLE', message, status: 503 },
    });
  });

  it('says a request that never left in words, with the network status', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await fetchHealth()).toEqual({
      ok: false,
      error: { code: 'UNAVAILABLE', message: NETWORK_ERROR_MESSAGE, status: NETWORK_STATUS },
    });
  });
});

describe('postJson through the example client', () => {
  it('POSTs JSON to the relative route and returns the checked answer', async () => {
    const answer = offlineAnswer();
    const fetchMock = stubFetch(jsonResponse(answer));
    expect(await summarise({ text: 'Rent is due on the 5th.' })).toEqual({
      ok: true,
      value: answer,
    });
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe('/api/example/summarise');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(sentBody(fetchMock)).toEqual({ text: 'Rent is due on the 5th.' });
  });
});
