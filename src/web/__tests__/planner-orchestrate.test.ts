/**
 * The trio's run outside React (`runTrio`), with the three agent calls faked: every report in
 * order on the send-back path, the requests it sends, the fix-round cap, a failed or crashing call
 * at each step, a stop before or during each step, and a report callback that throws (on a step's
 * report or on a failure's report).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type EventPlan, MAX_FIX_ROUNDS, type Review } from '../../core/schemas/index.js';
import type { ApiError, ApiResult } from '../lib/api.js';
import type { askAdvocate, askMastermind, askWorkhorse } from '../planner/api.js';
import type { AgentId } from '../planner/labels.js';
import { type Progress, UNEXPECTED_STOP_MESSAGE, runTrio } from '../planner/orchestrate.js';
import { type Turn, advocateTurn, mastermindTurn, workhorseTurn } from '../planner/turns.js';
import {
  advocateReply,
  decisionIssue,
  eventFixture,
  issueFixture,
  mastermindReply,
  workhorseReply,
} from './planner-helpers.js';

const agents = vi.hoisted(() => ({
  askMastermind: vi.fn<typeof askMastermind>(),
  askWorkhorse: vi.fn<typeof askWorkhorse>(),
  askAdvocate: vi.fn<typeof askAdvocate>(),
}));
vi.mock('../planner/api.js', () => agents);

const TODAY = '2026-12-09';
const FAILURE: ApiError = { code: 'UPSTREAM_FAILURE', message: 'The model is busy.', status: 502 };
const EVENT = eventFixture();
const MIND = mastermindReply();
const DRAFT = workhorseReply();
const FIXED = workhorseReply(undefined, 'Hall, power, water and a rain cover');
const SENT_BACK = advocateReply('send_back', [issueFixture(), decisionIssue()]);
const APPROVED = advocateReply('approved', [decisionIssue()]);

/** What goes wrong in one agent call: a failed reply, a crash, or a stop while it runs. */
type Twist = 'fail' | 'throw' | 'abort' | 'abort-fail' | 'abort-throw';

interface Setup {
  /** Which report (0-5) stops the run from inside the callback. */
  readonly abortAtReport?: number;
  /** Which report (counted from 0) throws, once. */
  readonly throwAtReport?: number;
  readonly throwAlways?: boolean;
  readonly abortFirst?: boolean;
}

let controller: AbortController;
let calls: AgentId[];
let reports: Progress[];

beforeEach(() => {
  controller = new AbortController();
  calls = [];
  reports = [];
  agents.askMastermind.mockReset();
  agents.askWorkhorse.mockReset();
  agents.askAdvocate.mockReset();
});

async function answer<T>(agent: AgentId, value: T, twist?: Twist): Promise<ApiResult<T>> {
  await Promise.resolve();
  calls.push(agent);
  if (twist?.startsWith('abort') === true) controller.abort();
  if (twist === 'throw' || twist === 'abort-throw') throw new Error('agent crashed');
  if (twist === 'fail' || twist === 'abort-fail') return { ok: false, error: FAILURE };
  return { ok: true, value };
}

/** Scripts the send-back path: Mastermind, Workhorse, Advocate (sends back), Workhorse, Advocate. */
function scriptSendBack(twistAt = -1, twist: Twist = 'fail'): void {
  const at = (index: number): Twist | undefined => (index === twistAt ? twist : undefined);
  agents.askMastermind.mockImplementationOnce(() => answer('mastermind', MIND, at(0)));
  agents.askWorkhorse
    .mockImplementationOnce(() => answer('workhorse', DRAFT, at(1)))
    .mockImplementationOnce(() => answer('workhorse', FIXED, at(3)));
  agents.askAdvocate
    .mockImplementationOnce(() => answer('advocate', SENT_BACK, at(2)))
    .mockImplementationOnce(() => answer('advocate', APPROVED, at(4)));
}

/** Runs the trio and returns every report it made (a throwing report is recorded first). */
async function runScripted(setup: Setup = {}): Promise<Progress[]> {
  if (setup.abortFirst === true) controller.abort();
  await runTrio({
    event: EVENT,
    today: TODAY,
    signal: controller.signal,
    report: (update) => {
      const index = reports.push(update) - 1;
      if (index === setup.abortAtReport) controller.abort();
      const crash = setup.throwAlways === true || index === setup.throwAtReport;
      if (crash) throw new Error('report crashed');
    },
  });
  return reports;
}

function progress(turns: readonly Turn[], active: AgentId | null, error?: string): Progress {
  return { turns, active, error, result: undefined };
}

/** The last report of a run that finished with `plan` and `review`. */
function finished(turns: readonly Turn[], plan: EventPlan, review: Review): Progress {
  const result = { event: EVENT, plan, review, today: TODAY };
  return { turns, active: null, error: undefined, result };
}

/** The turns the send-back path is expected to record, in order. */
const TURNS = {
  mind: mastermindTurn(MIND),
  draft: workhorseTurn(DRAFT, 0, []),
  sentBack: advocateTurn(SENT_BACK, 0, true),
  fixed: workhorseTurn(FIXED, 1, [issueFixture()]),
  approved: advocateTurn(APPROVED, 1, false),
};

const CALL_ORDER = ['mastermind', 'workhorse', 'advocate', 'workhorse', 'advocate'] as const;
const STEPS = [0, 1, 2, 3, 4];
const PATH = [TURNS.mind, TURNS.draft, TURNS.sentBack, TURNS.fixed, TURNS.approved];

/** The six reports of the send-back path; report k (with the k turns so far) precedes call k. */
const SEND_BACK_REPORTS: readonly Progress[] = [
  ...CALL_ORDER.map((agent, k) => progress(PATH.slice(0, k), agent)),
  finished(PATH, FIXED.plan, APPROVED.review),
];

/** The reports up to and including report k, then the run's end with `error`. */
function endedAt(step: number, error: string): Progress[] {
  const before = SEND_BACK_REPORTS.slice(0, step + 1);
  return [...before, progress(SEND_BACK_REPORTS[step]?.turns ?? [], null, error)];
}

describe('runTrio: a full run', () => {
  it('reports each step in order and ends with the result', async () => {
    scriptSendBack();
    expect(await runScripted()).toStrictEqual(SEND_BACK_REPORTS);
    expect(calls).toEqual(CALL_ORDER);
  });

  it('sends each agent the event, the steps, the plan, the fixable issues and the round', async () => {
    scriptSendBack();
    await runScripted();
    const signal = controller.signal;
    const steps = MIND.steps;
    expect(agents.askMastermind.mock.calls).toEqual([[{ event: EVENT }, signal]]);
    expect(agents.askWorkhorse.mock.calls).toEqual([
      [{ event: EVENT, steps }, signal],
      [{ event: EVENT, steps, previous: DRAFT.plan, issues: [issueFixture()] }, signal],
    ]);
    expect(agents.askAdvocate.mock.calls).toEqual([
      [{ event: EVENT, plan: DRAFT.plan, round: 0 }, signal],
      [{ event: EVENT, plan: FIXED.plan, round: 1 }, signal],
    ]);
  });

  it('stops sending the plan back after the last fix round', async () => {
    const back = advocateReply('send_back', [issueFixture()]);
    agents.askMastermind.mockImplementation(() => answer('mastermind', MIND));
    agents.askWorkhorse.mockImplementation(() => answer('workhorse', DRAFT));
    agents.askAdvocate.mockImplementation(() => answer('advocate', back));
    await runScripted();
    const turns: Turn[] = [TURNS.mind, TURNS.draft, advocateTurn(back, 0, true)];
    for (let round = 1; round <= MAX_FIX_ROUNDS; round += 1) {
      turns.push(workhorseTurn(DRAFT, round, [issueFixture()]));
      turns.push(advocateTurn(back, round, round < MAX_FIX_ROUNDS));
    }
    expect(reports.at(-1)).toStrictEqual(finished(turns, DRAFT.plan, back.review));
    expect(reports).toHaveLength(2 + 2 * (MAX_FIX_ROUNDS + 1));
    expect(calls).toHaveLength(1 + 2 * (MAX_FIX_ROUNDS + 1));
  });

  it('ends without a fix round when only the reader can settle the issues', async () => {
    const back = advocateReply('send_back', [decisionIssue()]);
    agents.askMastermind.mockImplementationOnce(() => answer('mastermind', MIND));
    agents.askWorkhorse.mockImplementationOnce(() => answer('workhorse', DRAFT));
    agents.askAdvocate.mockImplementationOnce(() => answer('advocate', back));
    expect(await runScripted()).toStrictEqual([
      ...SEND_BACK_REPORTS.slice(0, 3),
      finished([TURNS.mind, TURNS.draft, advocateTurn(back, 0, false)], DRAFT.plan, back.review),
    ]);
    expect(calls).toEqual(CALL_ORDER.slice(0, 3));
  });
});

describe('runTrio: a call that fails or crashes', () => {
  it.each(STEPS)('call %i failing ends the run with its own words', async (step) => {
    scriptSendBack(step, 'fail');
    expect(await runScripted()).toStrictEqual(endedAt(step, FAILURE.message));
    expect(calls).toEqual(CALL_ORDER.slice(0, step + 1));
  });

  it.each(STEPS)('call %i throwing ends the run with the unexpected-stop words', async (step) => {
    scriptSendBack(step, 'throw');
    expect(await runScripted()).toStrictEqual(endedAt(step, UNEXPECTED_STOP_MESSAGE));
    expect(calls).toEqual(CALL_ORDER.slice(0, step + 1));
  });
});

describe('runTrio: a stopped run reports nothing more', () => {
  const twists: Twist[] = ['abort', 'abort-fail', 'abort-throw'];
  const cases = STEPS.flatMap((step) => twists.map((twist) => [step, twist] as const));

  it.each(cases)('stopped during call %i (%s)', async (step, twist) => {
    scriptSendBack(step, twist);
    expect(await runScripted()).toStrictEqual(SEND_BACK_REPORTS.slice(0, step + 1));
    expect(calls).toEqual(CALL_ORDER.slice(0, step + 1));
  });

  it.each(STEPS)('stopped just before call %i', async (step) => {
    scriptSendBack();
    await runScripted({ abortAtReport: step });
    expect(reports).toStrictEqual(SEND_BACK_REPORTS.slice(0, step + 1));
    expect(calls).toEqual(CALL_ORDER.slice(0, step + 1));
  });

  it('stopped before it started: no report, and only the first call goes out', async () => {
    scriptSendBack();
    expect(await runScripted({ abortFirst: true })).toEqual([]);
    expect(calls).toEqual(['mastermind']);
  });
});

describe('runTrio: a report callback that throws', () => {
  it.each([0, 1, 2, 3, 4, 5])('report %i throwing once ends the run unexpectedly', async (step) => {
    scriptSendBack();
    await runScripted({ throwAtReport: step });
    expect(reports).toStrictEqual(endedAt(step, UNEXPECTED_STOP_MESSAGE));
    expect(calls).toEqual(CALL_ORDER.slice(0, step));
  });

  it.each(STEPS)('the failure report of call %i throwing once rejects the run', async (step) => {
    scriptSendBack(step, 'fail');
    await expect(runScripted({ throwAtReport: step + 1 })).rejects.toThrow('report crashed');
    expect(reports).toStrictEqual(endedAt(step, FAILURE.message));
    expect(calls).toEqual(CALL_ORDER.slice(0, step + 1));
  });

  it('a report that always throws rejects the run with its error', async () => {
    scriptSendBack();
    await expect(runScripted({ throwAlways: true })).rejects.toThrow('report crashed');
    const stopped = progress([], null, UNEXPECTED_STOP_MESSAGE);
    expect(reports).toStrictEqual([progress([], 'mastermind'), stopped]);
    expect(calls).toEqual([]);
  });
});
