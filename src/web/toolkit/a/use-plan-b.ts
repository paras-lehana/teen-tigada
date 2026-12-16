/**
 * Plan B on this device: code's drill at once, and words written for the situation when it fits
 * only partly.
 *
 * Responsibility: a chip runs core's drill here; a sentence is read with core's readSituation and
 * code's closest Plan B shows at once. When the drill fits the words only partly (or none fits but
 * a problem was named), the server's fast model is asked once for words; they are checked again
 * here with the same core code (every figure from the facts, the guests' message last, any one
 * change applied by code) before they replace code's words; otherwise the closest Plan B stays,
 * saying why. A newer request drops an older answer. `requestPlanB` is the same ask for the
 * dashboard. Boundary: state and one request; the reading and the checks are core's.
 */
import { useState } from 'react';
import type { OfflineReason } from '../../../core/schemas/api.js';
import { PLAN_B_ROUTE, type PlanBMade, planBReplySchema } from '../../../core/schemas/plan-b.js';
import type { BudgetCategory } from '../../../core/schemas/planner.js';
import {
  type DrillInput,
  type DrillResult,
  type SituationRead,
  needsWriting,
  readSituation,
  runDrill,
  situationDrill,
} from '../../../core/tools/drills/drills.js';
import { acceptPlanB } from '../../../core/tools/drills/plan-b-check.js';
import { API_PREFIX, postJson } from '../../lib/api.js';
import { useLatestRequest } from '../../lib/use-latest-request.js';
import type { TrioResult } from '../../planner/orchestrate.js';

const PLAN_B_PATH = `${API_PREFIX}${PLAN_B_ROUTE}`;
/** The route reads at most one short sentence. */
const MAX_ASK_CHARS = 300;
export const WRITING_NOTICE = 'Writing a Plan B for your exact words…';

/** One situation to ask about: the plan, its locks, the words, how they read and code's base. */
export interface PlanBPageAsk {
  readonly result: TrioResult;
  readonly locks: ReadonlySet<BudgetCategory>;
  readonly message: string;
  readonly read: SituationRead;
  readonly base: DrillResult;
}

function closest(base: DrillResult, reason: OfflineReason): DrillResult {
  return { ...base, made: { kind: 'closest', reason } };
}

/**
 * Asks the server for words written for the situation and checks them here; the closest Plan B
 * (with why) when there are none or they fail the checks.
 * @example
 * const drill = await requestPlanB({ result, locks, message, read, base }, signal);
 */
export async function requestPlanB(ask: PlanBPageAsk, signal?: AbortSignal): Promise<DrillResult> {
  const { result, locks, base } = ask;
  const reply = await postJson(
    PLAN_B_PATH,
    planBReplySchema,
    {
      message: ask.message.trim().slice(0, MAX_ASK_CHARS),
      event: result.event,
      plan: result.plan,
      locks: [...locks],
    },
    signal,
  );
  if (!reply.ok) return closest(base, 'unavailable');
  const { words, provenance } = reply.value;
  const model = provenance.model;
  if (words === undefined || model === undefined) {
    return closest(base, provenance.reason ?? 'unavailable');
  }
  const latency = provenance.latencyMs === undefined ? {} : { latencyMs: provenance.latencyMs };
  const made: PlanBMade = { kind: 'custom', model, ...latency };
  const details = ask.read.input ?? ask.read.details;
  const ok = acceptPlanB(
    { event: result.event, plan: result.plan, today: result.today, locks, base, details },
    words,
    made,
  );
  return ok.ok ? ok.value : closest(base, 'rejected');
}

export interface PlanB {
  readonly drill: DrillResult | undefined;
  /** True while the model writes a Plan B for the words. */
  readonly writing: boolean;
  /** Runs one drill as chosen (a chip or the figure field); a Plan B still being written is dropped. */
  readonly rehearse: (input: DrillInput) => void;
  /** Reads the words and shows their Plan B; undefined when nothing going wrong was named. */
  readonly describe: (text: string) => SituationRead | undefined;
}

/**
 * The Plan B tab's state over the plan on the page.
 * @example
 * const planB = usePlanB(result, locks, onNotice);
 * planB.describe('the birthday boy is late and the cake fell');
 */
export function usePlanB(
  result: TrioResult,
  locks: ReadonlySet<BudgetCategory> | undefined,
  onNotice: (message: string) => void,
): PlanB {
  const [drill, setDrill] = useState<DrillResult | undefined>(undefined);
  const [writing, setWriting] = useState(false);
  const run = useLatestRequest();
  const kept = locks ?? new Set<BudgetCategory>();

  function show(made: DrillResult): void {
    setWriting(false);
    setDrill(made);
    onNotice(`${made.title}: three recovery steps ready.`);
  }

  /** Drops the answer of a Plan B still being written (a newer request supersedes it). */
  function cancel(): void {
    run(
      () => Promise.resolve(undefined),
      () => undefined,
    );
  }

  function rehearse(input: DrillInput): void {
    cancel();
    show(runDrill(result.event, result.plan, input, result.today, kept));
  }

  function describe(text: string): SituationRead | undefined {
    const read = readSituation(text);
    const base = situationDrill(result.event, result.plan, read, result.today, kept);
    if (base === undefined) return undefined;
    if (!needsWriting(read)) {
      cancel();
      show(base);
      return read;
    }
    setDrill(base);
    setWriting(true);
    onNotice(WRITING_NOTICE);
    run((signal) => requestPlanB({ result, locks: kept, message: text, read, base }, signal), show);
    return read;
  }

  return { drill, writing, rehearse, describe };
}
