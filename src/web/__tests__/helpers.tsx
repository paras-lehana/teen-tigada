/**
 * Shared web test helpers: fetch stubs, JSON replies, routed rendering and answers derived from
 * core, so tests read as behaviour rather than plumbing.
 *
 * Responsibility: fixtures are built from the code under test (core's offline twin and the
 * response schema), never typed out by hand, so a contract change breaks them loudly.
 * Boundary: helpers only; no assertions.
 */
import type { ReactElement } from 'react';
import { type RenderResult, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { type Mock, vi } from 'vitest';
import { summariseOffline } from '../../core/example/summarise.js';
import {
  type HealthResponse,
  type Provenance,
  type SummariseResponse,
  summariseResponseSchema,
} from '../../core/schemas/index.js';
import { App } from '../App.js';
import { SAMPLES, type Sample } from '../example/samples.js';

const HTTP_OK = 200;

export const GEMINI_PROVENANCE: Provenance = {
  source: 'gemini',
  model: 'gemini-3.5-flash-lite',
  latencyMs: 1240,
};

export const HEALTH_REPLY: HealthResponse = {
  status: 'ok',
  version: '0.1.0',
  ai: { configured: true, models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] },
};

/** The first sample, which every journey uses. */
export function firstSample(): Sample {
  const sample = SAMPLES[0];
  if (sample === undefined) throw new Error('the example ships no samples');
  return sample;
}

/** The answer the server builds for the first sample with the offline twin. */
export function offlineAnswer(): SummariseResponse {
  return summariseResponseSchema.parse({
    summary: summariseOffline(firstSample().text),
    provenance: { source: 'offline' },
    redactions: [],
  });
}

/** The same summary as if Gemini wrote it, with one phone number hidden on the way. */
export function geminiAnswer(): SummariseResponse {
  return {
    ...offlineAnswer(),
    provenance: GEMINI_PROVENANCE,
    redactions: [{ type: 'phone', count: 1 }],
  };
}

/**
 * A JSON Response exactly as the server would send it.
 * @example
 * jsonResponse({ error: { code: 'RATE_LIMITED', message: 'Slow down.' } }, 429);
 */
export function jsonResponse(body: unknown, status: number = HTTP_OK): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Replaces global fetch with a mock answering `responses` in order.
 * @example
 * const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
 */
export function stubFetch(...responses: readonly Response[]): Mock<typeof fetch> {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The parsed JSON body of the fetch call at `index`. */
export function sentBody(fetchMock: Mock<typeof fetch>, index = 0): unknown {
  const init = fetchMock.mock.calls[index]?.[1];
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
}

/** Renders the whole app at `path` inside a memory router. */
export function renderApp(path = '/'): RenderResult {
  return renderAt(<App />, path);
}

/** Renders any tree at `path` inside a memory router. */
export function renderAt(ui: ReactElement, path = '/'): RenderResult {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}
