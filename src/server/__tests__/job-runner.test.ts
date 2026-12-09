/**
 * The generic job runner with a tiny test job: model answers pass the guard with provenance,
 * a rejected or missing answer falls back to the offline twin with a logged reason, a fresh nonce
 * reaches the prompt, the input is the cache key, and a job's attachments reach the model call.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { appError } from '../../core/errors.js';
import { err, ok } from '../../core/result.js';
import { MAX_LATENCY_MS } from '../../core/schemas/limits.js';
import { type AiJob, createJobRunner } from '../genai/job-runner.js';
import {
  type JsonRequest,
  type LlmClient,
  type LlmResult,
  createOfflineLlmClient,
} from '../genai/llm-client.js';
import { collectLogs } from './helpers.js';

const outputSchema = z.object({ echo: z.string() });
type Output = z.infer<typeof outputSchema>;

const echoJob: AiJob<{ text: string }, Output> = {
  name: 'echo',
  outputSchema,
  maxOutputTokens: 32,
  prompt: (input, nonce) => ({ system: 'rules', user: `${nonce}:${input.text}`, schema: {} }),
  guard: (output) =>
    output.echo === 'bad' ? err(appError('UPSTREAM_FAILURE', undefined, 'said bad')) : ok(output),
  offline: (input) => ({ echo: `offline ${input.text}` }),
};

/** A configured client that answers every request with `result` and records it. */
function scriptedLlm(result: LlmResult<unknown>): { llm: LlmClient; seen: JsonRequest<unknown>[] } {
  const seen: JsonRequest<unknown>[] = [];
  const llm: LlmClient = {
    configured: true,
    models: ['m1'],
    generateJson: <T>(req: JsonRequest<T>): Promise<LlmResult<T>> => {
      seen.push(req);
      if (!result.ok) return Promise.resolve(result);
      const parsed = req.schema.safeParse(result.value.value);
      return Promise.resolve(
        parsed.success
          ? ok({ ...result.value, value: parsed.data })
          : err({ reason: 'upstream_error', hint: 'x' }),
      );
    },
  };
  return { llm, seen };
}

const run = (llm: LlmClient, text = 'hi') => {
  const logs = collectLogs();
  const runner = createJobRunner({ llm, newNonce: () => 'n0nce', logger: logs.logger });
  return { outcome: runner.run(echoJob, { text }), logs };
};

describe('createJobRunner', () => {
  it('returns a guarded model answer with gemini provenance', async () => {
    const { llm, seen } = scriptedLlm(
      ok({ value: { echo: 'hi' }, model: 'm1', latencyMs: 900, cached: false }),
    );
    const { outcome } = run(llm);
    expect(await outcome).toEqual({
      output: { echo: 'hi' },
      provenance: { source: 'gemini', model: 'm1', latencyMs: 900 },
    });
    expect(seen[0]?.user).toBe('n0nce:hi');
    expect(seen[0]?.cacheKey).toBe('echo\n{"text":"hi"}');
  });

  it('sends the attachments of a job with the prompt, and none for a text-only job', async () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    const { llm, seen } = scriptedLlm(ok({ value: { echo: 'hi' }, model: 'm1', cached: false }));
    const runner = createJobRunner({ llm, newNonce: () => 'n', logger: collectLogs().logger });
    await runner.run({ ...echoJob, attachments: () => [photo] }, { text: 'hi' });
    await runner.run({ ...echoJob, attachments: () => [] }, { text: 'hi' });
    await runner.run(echoJob, { text: 'hi' });
    expect(seen.map((request) => request.attachments)).toEqual([[photo], undefined, undefined]);
  });

  it('omits the latency for a cached answer', async () => {
    const { llm } = scriptedLlm(ok({ value: { echo: 'hi' }, model: 'm1', cached: true }));
    expect((await run(llm).outcome).provenance).toEqual({ source: 'gemini', model: 'm1' });
  });

  it('caps an implausible latency at the contract maximum', async () => {
    const { llm } = scriptedLlm(
      ok({ value: { echo: 'hi' }, model: 'm1', latencyMs: 10_000_000, cached: false }),
    );
    expect((await run(llm).outcome).provenance.latencyMs).toBe(MAX_LATENCY_MS);
  });

  it('falls back offline when the guard rejects, and logs why', async () => {
    const { llm } = scriptedLlm(ok({ value: { echo: 'bad' }, model: 'm1', cached: false }));
    const { outcome, logs } = run(llm);
    expect(await outcome).toEqual({
      output: { echo: 'offline hi' },
      provenance: { source: 'offline' },
      fallbackReason: 'guard_rejected',
    });
    expect(logs.lines[0]).toContain('"severity":"WARNING"');
    expect(logs.lines[0]).toContain('"hint":"said bad"');
  });

  it('falls back offline with the client failure reason', async () => {
    const { llm } = scriptedLlm(err({ reason: 'upstream_timeout', hint: 'm1: timeout' }));
    expect((await run(llm).outcome).fallbackReason).toBe('upstream_timeout');
  });

  it('logs the not-configured fallback quietly, at INFO', async () => {
    const { outcome, logs } = run(createOfflineLlmClient());
    expect((await outcome).output).toEqual({ echo: 'offline hi' });
    expect(logs.lines[0]).toContain('"severity":"INFO"');
  });
});
