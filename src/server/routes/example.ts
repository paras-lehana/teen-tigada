/**
 * POST /api/example/summarise: the example AI job (delete or adapt at 09:45, with
 * src/core/example/ and src/web/example/).
 *
 * Responsibility: show the route pattern every AI feature copies: AI rate limit, same-origin
 * guard, schema validation (which also sanitises and redacts), the generic job runner with its
 * offline twin, and a response in the core contract (`summariseResponseSchema`).
 * Boundary: wiring only; the prompt, the guard and the offline twin are core's pure functions.
 */
import type { Request, RequestHandler, Router } from 'express';
import { appError } from '../../core/errors.js';
import {
  isSummaryFaithful,
  summariseOffline,
  summarisePrompt,
} from '../../core/example/summarise.js';
import { redactPii } from '../../core/privacy/redact.js';
import { err, ok } from '../../core/result.js';
import {
  type SummariseRequest,
  type SummariseResponse,
  type SummaryOutput,
  summariseRequestSchema,
  summaryOutputSchema,
} from '../../core/schemas/api.js';
import { MAX_SUMMARISE_INPUT_CHARS } from '../../core/schemas/limits.js';
import type { RedactionCount } from '../../core/schemas/privacy.js';
import { sanitizeUserText } from '../../core/text.js';
import type { AiJob, JobRunner } from '../genai/job-runner.js';
import { abortOnClose } from '../http/respond.js';
import { validate } from '../middleware/validate.js';

/**
 * A headline and five points of 240 characters are about 400 tokens; 1,024 leaves room for the
 * JSON syntax and a Hindi answer, which costs more tokens per character.
 */
const SUMMARY_MAX_OUTPUT_TOKENS = 1_024;

/** The example job: the model proposes a summary, the figure check decides. */
export const summariseJob: AiJob<SummariseRequest, SummaryOutput> = {
  name: 'summarise',
  outputSchema: summaryOutputSchema,
  maxOutputTokens: SUMMARY_MAX_OUTPUT_TOKENS,
  prompt: (input, nonce) => summarisePrompt(input.text, input.language, nonce),
  guard: (output, input) =>
    isSummaryFaithful(output, input.text)
      ? ok(output)
      : err(appError('UPSTREAM_FAILURE', undefined, 'summary states a figure not in the text')),
  offline: (input) => summariseOffline(input.text),
};

/**
 * What the request schema redacted, counted on the raw text: the parsed value already holds
 * placeholders, so counting there would always find nothing.
 * @example
 * redactionsIn({ text: 'Call 9876543210' }); // [{ type: 'phone', count: 1 }]
 */
export function redactionsIn(body: unknown): RedactionCount[] {
  const text = typeof body === 'object' && body !== null && 'text' in body ? body.text : undefined;
  if (typeof text !== 'string') return [];
  return redactPii(sanitizeUserText(text, MAX_SUMMARISE_INPUT_CHARS)).redactions;
}

export interface ExampleRouteDeps {
  readonly runner: JobRunner;
  /** app.ts's guards for every model-backed route: the AI rate limit, then the same-origin check. */
  readonly aiGuards: readonly RequestHandler[];
}

/**
 * Mounts POST /example/summarise on the API router.
 * @example
 * registerExampleRoutes(api, { runner, aiGuards });
 */
export function registerExampleRoutes(router: Router, deps: ExampleRouteDeps): void {
  router.post(
    '/example/summarise',
    ...deps.aiGuards,
    validate(summariseRequestSchema, async (input, res, req: Request) => {
      const outcome = await deps.runner.run(summariseJob, input, abortOnClose(res));
      const body: SummariseResponse = {
        summary: outcome.output,
        provenance: outcome.provenance,
        redactions: redactionsIn(req.body),
      };
      res.json(body);
    }),
  );
}
