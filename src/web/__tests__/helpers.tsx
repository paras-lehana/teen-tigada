/**
 * Shared web test helpers: fetch stubs, JSON replies and routed rendering, so tests read as
 * behaviour rather than plumbing.
 *
 * Responsibility: the fetch mock every web test drives, the checked-reply builder and the router
 * wrapper; planner fixtures (built through core's response schemas) are in planner-helpers.tsx.
 * Boundary: helpers only; no assertions.
 */
import type { ReactElement } from 'react';
import { type RenderResult, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { type Mock, vi } from 'vitest';
import type { PlanStamp } from '../../core/plans/plan-contracts.js';
import type { HealthResponse, Provenance } from '../../core/schemas/index.js';
import { App } from '../App.js';

const HTTP_OK = 200;

/**
 * How long a test waits for a lazily loaded part (the demo tour, the chat panel, the toolkit):
 * its first load in a test file transforms its modules, which can take a few seconds. 0.10.0's
 * toolkit (weather panel, Plan B writer) took 7 s to arrive under coverage in a full run, so 10 s.
 */
export const LAZY_PART_MS = 10_000;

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

/** What the server says when it saves a plan. */
export const PLAN_STAMP: PlanStamp = {
  id: 'TT-7K4M-92QX',
  rev: 1,
  source: 'web',
  keptUntil: '2027-03-01',
};

/** The page saves every plan by itself; those calls never use up a test's queued replies. */
function isPlanSave(input: Parameters<typeof fetch>[0]): boolean {
  return typeof input === 'string' && input.startsWith('/api/plans');
}

/**
 * Replaces global fetch with a mock answering `responses` in order (saves of a plan apart).
 * @example
 * const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
 */
export function stubFetch(...responses: readonly Response[]): Mock<typeof fetch> {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  const answer: typeof fetch = (input, init) =>
    isPlanSave(input) ? Promise.resolve(jsonResponse(PLAN_STAMP, 201)) : fetchMock(input, init);
  vi.stubGlobal('fetch', answer);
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
