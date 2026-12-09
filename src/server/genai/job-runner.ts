/**
 * Job runner: the one generic path every AI feature takes.
 *
 * Responsibility: build the job's prompt with a fresh nonce, ask the model through the LLM client
 * (cache, single flight, failover, budget), let the job's guard accept or reject the proposal
 * ("the model proposes, code decides") and, on any failure, answer with the job's deterministic
 * offline twin. Every outcome carries provenance for the badge, and a fallback logs its reason.
 * Boundary: never throws for a model problem and never shows an error page for one; the input
 * arrives already validated, sanitised and redacted by the core request schema, so it is also the
 * cache key. Domain rules live in the job (core), not here.
 */
import type { z } from 'zod';
import type { Prompt } from '../../core/genai/prompt.js';
import type { Result } from '../../core/result.js';
import type { Provenance } from '../../core/schemas/api.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import type { Logger } from '../logger.js';
import type { LlmClient, LlmFailureReason } from './llm-client.js';

/** One AI feature: its contract, prompt, guard and offline twin (pure halves live in core). */
export interface AiJob<I, O> {
  /** Short id for logs and the cache key ("summarise"). */
  readonly name: string;
  /** What the model must return; the offline twin returns the same shape. */
  readonly outputSchema: z.ZodType<O>;
  readonly maxOutputTokens: number;
  /** The prompt for a validated input; untrusted text is fenced with `nonce`. */
  prompt(input: I, nonce: string): Prompt;
  /**
   * Optional: the photos or PDFs (data URLs from core's `attachmentsSchema`) the model should read
   * with the prompt. They are part of the validated input, so they are also in the cache key.
   */
  attachments?(input: I): readonly string[];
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

const OFFLINE: Provenance = { source: 'offline' };

/**
 * A runner over one LLM client.
 * @example
 * const runner = createJobRunner({ llm, newNonce: () => randomBytes(8).toString('hex'), logger });
 * const { output, provenance } = await runner.run(summariseJob, input, abortOnClose(res));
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
    return { output: job.offline(input), provenance: OFFLINE, fallbackReason: reason };
  };

  return {
    async run(job, input, signal) {
      const prompt = job.prompt(input, newNonce());
      const attachments = job.attachments?.(input) ?? [];
      const answer = await llm.generateJson({
        cacheKey: `${job.name}\n${JSON.stringify(input)}`,
        system: prompt.system,
        user: prompt.user,
        schema: job.outputSchema,
        maxOutputTokens: job.maxOutputTokens,
        ...(attachments.length === 0 ? {} : { attachments }),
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
