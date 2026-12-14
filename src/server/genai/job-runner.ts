/**
 * Job runner: the one path every agent call takes (Mastermind, Workhorse, Devil's Advocate).
 *
 * Responsibility: build the job's text-only prompt with a fresh nonce, ask the model through the
 * LLM client (cache, single flight, failover, budget), let the job's guard accept or reject the
 * proposal ("the model proposes, code decides") and, on any failure, answer with the job's
 * deterministic offline twin. Every outcome carries provenance for the badge, and a fallback
 * logs its reason.
 * Boundary: never throws for a model problem and never shows an error page for one; the input
 * arrives already validated, sanitised and redacted by the core request schema, so it is also the
 * cache key. Domain rules live in the job (core), not here.
 */
import type { z } from 'zod';
import type { Prompt } from '../../core/genai/prompt.js';
import type { Result } from '../../core/result.js';
import type { OfflineReason, Provenance } from '../../core/schemas/api.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import type { Logger } from '../logger.js';
import type { LlmClient, LlmFailureReason } from './llm-client.js';

/** One agent call: its contract, prompt, guard and offline twin (pure halves live in core). */
export interface AiJob<I, O> {
  /** Short id for logs and the cache key ("trio-mastermind"). */
  readonly name: string;
  /** What the model must return; the offline twin returns the same shape. */
  readonly outputSchema: z.ZodType<O>;
  readonly maxOutputTokens: number;
  /** The prompt for a validated input; untrusted text is fenced with `nonce`. */
  prompt(input: I, nonce: string): Prompt;
  /** Code decides: return the output to show (possibly adjusted) or an error to reject it. */
  guard(output: O, input: I): Result<O>;
  /** The labelled deterministic answer used whenever the model cannot be. */
  offline(input: I): O;
}

/** Why the offline twin answered. */
export type FallbackReason = LlmFailureReason | 'guard_rejected';

export interface JobOutcome<O> {
  readonly output: O;
  readonly provenance: Provenance;
  /** Set only when the offline twin answered. */
  readonly fallbackReason?: FallbackReason;
}

export interface JobRunner {
  run<I, O>(job: AiJob<I, O>, input: I, signal?: AbortSignal): Promise<JobOutcome<O>>;
}

export interface JobRunnerDeps {
  readonly llm: LlmClient;
  /** A fresh hex nonce per call (randomBytes in production, a fixed value in tests). */
  readonly newNonce: () => string;
  readonly logger: Logger;
}

/** What the reader is told for each fallback (the log keeps the exact reason and hint). */
export const OFFLINE_REASON_OF: Readonly<Record<FallbackReason, OfflineReason>> = {
  not_configured: 'not_set_up',
  daily_quota: 'quota',
  upstream_error: 'unavailable',
  upstream_timeout: 'unavailable',
  client_gone: 'unavailable',
  guard_rejected: 'rejected',
};

/**
 * A runner over one LLM client.
 * @example
 * const runner = createJobRunner({ llm, newNonce: () => randomBytes(8).toString('hex'), logger });
 * const { output, provenance } = await runner.run(mastermindJob, input, abortOnClose(res));
 */
export function createJobRunner(deps: JobRunnerDeps): JobRunner {
  const { llm, newNonce, logger } = deps;

  const fallBack = <I, O>(
    job: AiJob<I, O>,
    input: I,
    reason: FallbackReason,
    hint: string,
  ): JobOutcome<O> => {
    // Not configured is a deliberate set-up, not a fault: logged quietly.
    logger.log(reason === 'not_configured' ? 'INFO' : 'WARNING', 'ai fallback', {
      job: job.name,
      reason,
      hint,
    });
    const provenance: Provenance = { source: 'offline', reason: OFFLINE_REASON_OF[reason] };
    return { output: job.offline(input), provenance, fallbackReason: reason };
  };

  return {
    async run(job, input, signal) {
      const prompt = job.prompt(input, newNonce());
      const answer = await llm.generateJson({
        cacheKey: `${job.name}\n${JSON.stringify(input)}`,
        system: prompt.system,
        user: prompt.user,
        schema: job.outputSchema,
        maxOutputTokens: job.maxOutputTokens,
        ...(signal === undefined ? {} : { signal }),
      });
      if (!answer.ok) return fallBack(job, input, answer.error.reason, answer.error.hint);
      const guarded = job.guard(answer.value.value, input);
      if (!guarded.ok) {
        return fallBack(job, input, 'guard_rejected', guarded.error.internalHint ?? 'rejected');
      }
      const { model, latencyMs } = answer.value;
      const provenance: Provenance =
        latencyMs === undefined
          ? { source: 'gemini', model }
          : { source: 'gemini', model, latencyMs: Math.min(latencyMs, MAX_LATENCY_MS) };
      return { output: guarded.value, provenance };
    },
  };
}
