/**
 * The API client: same-origin relative paths, replies checked against core's contracts, and every
 * failure turned into a known code with words a reader can act on.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { healthResponseSchema } from '../../core/schemas/index.js';
import {
  API_PATHS,
  NETWORK_ERROR_MESSAGE,
  NETWORK_STATUS,
  REQUEST_DEADLINE_MS,
  TOO_SLOW_MESSAGE,
  UNREADABLE_RESPONSE_MESSAGE,
  fetchHealth,
  getJson,
} from '../lib/api.js';
import { TRIO_PATHS, askAdvocate, askMastermind, askWorkhorse } from '../planner/api.js';
import { HEALTH_REPLY, jsonResponse, sentBody, stubFetch } from './helpers.js';
import {
  advocateReply,
  eventFixture,
  mastermindReply,
  planFixture,
  workhorseReply,
} from './planner-helpers.js';

const TOO_SLOW = {
  ok: false,
  error: { code: 'UPSTREAM_TIMEOUT', message: TOO_SLOW_MESSAGE, status: NETWORK_STATUS },
} as const;

function abortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

/** A fetch whose reply never comes: it only ends when its signal aborts, as a browser's does. */
function untilAborted(_path: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const { signal } = init ?? {};
    if (signal?.aborted === true) reject(abortError());
    signal?.addEventListener('abort', () => {
      reject(abortError());
    });
  });
}

/** A reply whose headers arrive but whose body stops halfway until its signal aborts. */
function stalledBody(_path: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"status":'));
      init?.signal?.addEventListener('abort', () => {
        controller.error(abortError());
      });
    },
  });
  return Promise.resolve(
    new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the request deadline', () => {
  it.each([
    ['no reply at all', untilAborted],
    ['a reply that stalls halfway', stalledBody],
  ])('ends %s with words instead of waiting forever', async (_name, reply) => {
    vi.useFakeTimers();
    stubFetch().mockImplementationOnce(reply);
    const pending = fetchHealth();
    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS - 1);
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual(TOO_SLOW);
  });
});

describe('getJson and fetchHealth', () => {
  it('returns a reply that matches the contract', async () => {
    const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
    expect(await fetchHealth()).toEqual({ ok: true, value: HEALTH_REPLY });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(fetchMock.mock.calls[0]?.[0]).toBe(API_PATHS.health);
    expect(init?.credentials).toBe('same-origin');
    expect(init?.method).toBeUndefined();
  });

  it('lets the caller cancel the request', async () => {
    const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
    const controller = new AbortController();
    await getJson(API_PATHS.health, healthResponseSchema, controller.signal);
    const sent = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(sent?.aborted).toBe(false);
    controller.abort();
    const cancelled = stubFetch();
    cancelled.mockImplementationOnce(untilAborted);
    expect(await getJson(API_PATHS.health, healthResponseSchema, controller.signal)).toEqual({
      ok: false,
      error: { code: 'UNAVAILABLE', message: NETWORK_ERROR_MESSAGE, status: NETWORK_STATUS },
    });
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

describe('postJson through the three agent clients', () => {
  it('POSTs JSON to the relative route and returns the checked answer', async () => {
    const answer = mastermindReply();
    const fetchMock = stubFetch(jsonResponse(answer));
    expect(await askMastermind({ event: eventFixture() })).toEqual({ ok: true, value: answer });
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe(TRIO_PATHS.mastermind);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(sentBody(fetchMock)).toEqual({ event: eventFixture() });
  });

  it('checks each route against its own contract', async () => {
    const steps = mastermindReply().steps;
    const plan = planFixture();
    stubFetch(jsonResponse(workhorseReply()), jsonResponse(advocateReply('approved')));
    expect(await askWorkhorse({ event: eventFixture(), steps })).toMatchObject({ ok: true });
    expect(await askAdvocate({ event: eventFixture(), plan })).toMatchObject({ ok: true });
  });

  it('refuses an answer from the wrong agent as unreadable', async () => {
    stubFetch(jsonResponse(advocateReply('approved')));
    expect(await askWorkhorse({ event: eventFixture(), steps: mastermindReply().steps })).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: UNREADABLE_RESPONSE_MESSAGE, status: 200 },
    });
  });
});
