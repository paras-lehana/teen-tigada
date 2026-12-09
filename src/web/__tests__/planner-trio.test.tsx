/**
 * The orchestrator behind the team room (`useTrio`): the approve path, the send-back and fix path
 * (with the request bodies it sends), the fix-round limit, a failed call that keeps the turns so
 * far, a retry, and aborting on a new run or on unmount.
 */
import { type RenderHookResult, act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MAX_FIX_ROUNDS } from '../../core/schemas/index.js';
import { NETWORK_ERROR_MESSAGE } from '../lib/api.js';
import { indiaToday } from '../lib/india-time.js';
import { TRIO_PATHS } from '../planner/api.js';
import { type TrioController, useTrio } from '../planner/use-trio.js';
import { jsonResponse, sentBody, stubFetch } from './helpers.js';
import {
  advocateReply,
  approvePath,
  decisionIssue,
  eventFixture,
  issueFixture,
  mastermindReply,
  planFixture,
  sendBackPath,
  workhorseReply,
} from './planner-helpers.js';

const UNAVAILABLE_WORDS = 'This feature is switched off right now.';

/** Mounts the hook, starts a run and waits until it ends (done or failed). */
async function runToEnd(): Promise<RenderHookResult<TrioController, unknown>> {
  const view = renderHook(() => useTrio());
  act(() => {
    view.result.current.run(eventFixture());
  });
  await waitFor(() => {
    expect(['done', 'error']).toContain(view.result.current.state.status);
  });
  return view;
}

function summaries(state: TrioController['state']): string[] {
  return state.turns.map((turn) => turn.summary);
}

describe('useTrio: the approve path', () => {
  it('asks Mastermind, Workhorse and Advocate in order and ends done', async () => {
    const fetchMock = stubFetch(...approvePath());
    const { result } = await runToEnd();

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      TRIO_PATHS.mastermind,
      TRIO_PATHS.workhorse,
      TRIO_PATHS.advocate,
    ]);
    expect(sentBody(fetchMock, 0)).toEqual({ event: eventFixture() });
    expect(sentBody(fetchMock, 1)).toEqual({
      event: eventFixture(),
      steps: mastermindReply().steps,
    });
    expect(sentBody(fetchMock, 2)).toEqual({
      event: eventFixture(),
      plan: planFixture(),
      round: 0,
    });

    const { state } = result.current;
    expect(state.status).toBe('done');
    expect(state.active).toBeNull();
    expect(summaries(state)).toEqual([
      'Mastermind split the work into 4 steps',
      'Workhorse drafted the schedule, budget and checklist',
      "Devil's Advocate approved the plan",
    ]);
    expect(state.result).toMatchObject({ today: indiaToday(), review: { verdict: 'approved' } });
  });
});

describe('useTrio: send back, fix, approve', () => {
  it('sends only the Workhorse-fixable issues back with the previous plan', async () => {
    const fetchMock = stubFetch(...sendBackPath());
    const { result } = await runToEnd();

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      TRIO_PATHS.mastermind,
      TRIO_PATHS.workhorse,
      TRIO_PATHS.advocate,
      TRIO_PATHS.workhorse,
      TRIO_PATHS.advocate,
    ]);
    expect(sentBody(fetchMock, 3)).toEqual({
      event: eventFixture(),
      steps: mastermindReply().steps,
      previous: planFixture(),
      issues: [issueFixture()],
    });
    // The second review is asked about the fixed plan, not the first draft.
    expect(sentBody(fetchMock, 4)).toEqual({
      event: eventFixture(),
      plan: workhorseReply(undefined, 'Hall, power, water and a rain cover').plan,
      round: 1,
    });

    const { state } = result.current;
    expect(state.status).toBe('done');
    expect(summaries(state)).toEqual([
      'Mastermind split the work into 4 steps',
      'Workhorse drafted the schedule, budget and checklist',
      "Devil's Advocate found 2 problems and sent the plan back",
      'Workhorse fixed 1 problem',
      "Devil's Advocate approved the plan and left 1 note for you",
    ]);
    expect(state.turns.map((turn) => turn.round)).toEqual([0, 0, 0, 1, 1]);
    expect(state.turns.every((turn) => turn.provenance.source === 'gemini')).toBe(true);
    expect(state.result?.review.issues).toEqual([decisionIssue()]);
  });

  it('stops after the fix-round limit and keeps the open problem', async () => {
    const stuck = (): Response => jsonResponse(advocateReply('send_back', [issueFixture()]));
    const rounds = Array.from({ length: MAX_FIX_ROUNDS }, () => [
      jsonResponse(workhorseReply()),
      stuck(),
    ]).flat();
    const fetchMock = stubFetch(
      jsonResponse(mastermindReply()),
      jsonResponse(workhorseReply()),
      stuck(),
      ...rounds,
    );
    const { result } = await runToEnd();

    expect(fetchMock).toHaveBeenCalledTimes(3 + 2 * MAX_FIX_ROUNDS);
    const { state } = result.current;
    expect(state.status).toBe('done');
    expect(state.result?.review.verdict).toBe('send_back');
    expect(summaries(state).at(-1)).toBe(
      `Devil's Advocate stopped with 1 open problem after ${String(MAX_FIX_ROUNDS)} fix rounds`,
    );
  });

  it('does not loop when only the reader can fix what is wrong', async () => {
    const fetchMock = stubFetch(
      jsonResponse(mastermindReply()),
      jsonResponse(workhorseReply()),
      jsonResponse(advocateReply('send_back', [decisionIssue()])),
    );
    const { result } = await runToEnd();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(summaries(result.current.state).at(-1)).toBe(
      "Devil's Advocate stopped with 1 open problem",
    );
  });
});

describe('useTrio: failures and control', () => {
  it('keeps the turns so far when a call fails, then retries from the start', async () => {
    const fetchMock = stubFetch(
      jsonResponse(mastermindReply()),
      jsonResponse({ error: { code: 'UNAVAILABLE', message: UNAVAILABLE_WORDS } }, 503),
      ...approvePath(),
    );
    const { result } = await runToEnd();
    expect(result.current.state).toMatchObject({
      status: 'error',
      error: UNAVAILABLE_WORDS,
      active: null,
      result: undefined,
    });
    expect(summaries(result.current.state)).toEqual(['Mastermind split the work into 4 steps']);

    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(result.current.state.status).toBe('done');
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(TRIO_PATHS.mastermind);
  });

  it('says a lost connection in words and keeps both turns', async () => {
    const fetchMock = stubFetch(jsonResponse(mastermindReply()), jsonResponse(workhorseReply()));
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { result } = await runToEnd();
    expect(result.current.state.error).toBe(NETWORK_ERROR_MESSAGE);
    expect(result.current.state.turns).toHaveLength(2);
  });

  it('aborts the run in flight when a new run starts and when the page goes away', () => {
    const fetchMock = stubFetch();
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    const { result, unmount } = renderHook(() => useTrio());
    act(() => {
      result.current.run(eventFixture());
    });
    act(() => {
      result.current.run(eventFixture({ guests: 50 }));
    });
    const [first, second] = fetchMock.mock.calls.map((call) => call[1]?.signal);
    expect(first?.aborted).toBe(true);
    expect(second?.aborted).toBe(false);
    unmount();
    expect(second?.aborted).toBe(true);
  });
});
