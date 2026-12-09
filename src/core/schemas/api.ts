/**
 * API contracts: the shapes that cross the HTTP boundary.
 *
 * Responsibility: one zod schema per contract (health, provenance, the error envelope and the
 * example job), shared by the server's validation, the web's API client and the model-output
 * check. Boundary: shapes only; no behaviour beyond the field clean-up in `userTextFieldSchema`.
 */
import { z } from 'zod';
import { ERROR_CODES } from '../errors.js';
import { languageSchema, lineSchema, modelIdSchema, userTextFieldSchema } from './common.js';
import {
  MAX_LATENCY_MS,
  MAX_MODELS,
  MAX_SUMMARISE_INPUT_CHARS,
  MAX_SUMMARY_HEADLINE_CHARS,
  MAX_SUMMARY_POINT_CHARS,
  MAX_SUMMARY_POINTS,
  MAX_VERSION_CHARS,
} from './limits.js';
import { REDACTION_TYPES, redactionCountSchema } from './privacy.js';

/** Semantic version, as package.json, the README and `/api/health` must all print it. */
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** GET /api/health: liveness, the shipped version and whether a model is configured. */
export const healthResponseSchema = z.strictObject({
  status: z.literal('ok'),
  version: z.string().max(MAX_VERSION_CHARS).regex(SEMVER_PATTERN),
  ai: z.strictObject({
    configured: z.boolean(),
    models: z.array(modelIdSchema).max(MAX_MODELS),
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

/** Who produced an AI-backed answer: the badge reads "… with Gemini · model · 1.2 s" or "Offline rules". */
export const PROVENANCE_SOURCES = ['gemini', 'offline'] as const;
export type ProvenanceSource = (typeof PROVENANCE_SOURCES)[number];

export const provenanceSchema = z.strictObject({
  source: z.enum(PROVENANCE_SOURCES),
  /** The model that answered; absent for offline answers. */
  model: modelIdSchema.optional(),
  /** Wall time of the model call, measured by the server. */
  latencyMs: z.number().int().min(0).max(MAX_LATENCY_MS).optional(),
});
export type Provenance = z.infer<typeof provenanceSchema>;

/** The `{ error: { code, message } }` envelope every failed API call returns. */
export const publicErrorSchema = z.strictObject({
  code: z.enum(ERROR_CODES),
  message: lineSchema,
});
export const errorResponseSchema = z.strictObject({ error: publicErrorSchema });
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

// Example job "summarise" (delete or adapt at 09:45, with src/core/example/).

/** POST /api/example/summarise body. */
export const summariseRequestSchema = z.strictObject({
  text: userTextFieldSchema(MAX_SUMMARISE_INPUT_CHARS),
  language: languageSchema.default('en'),
});
export type SummariseRequest = z.infer<typeof summariseRequestSchema>;
export type SummariseRequestInput = z.input<typeof summariseRequestSchema>;

/**
 * What the model is asked to return (and what the offline twin returns). Non-strict on purpose:
 * an extra key from the model is dropped instead of failing the whole answer.
 */
export const summaryOutputSchema = z.object({
  headline: z.string().trim().min(1).max(MAX_SUMMARY_HEADLINE_CHARS),
  points: z
    .array(z.string().trim().min(1).max(MAX_SUMMARY_POINT_CHARS))
    .min(1)
    .max(MAX_SUMMARY_POINTS),
});
export type SummaryOutput = z.infer<typeof summaryOutputSchema>;

/** POST /api/example/summarise response. */
export const summariseResponseSchema = z.strictObject({
  summary: summaryOutputSchema,
  provenance: provenanceSchema,
  redactions: z.array(redactionCountSchema).max(REDACTION_TYPES.length),
});
export type SummariseResponse = z.infer<typeof summariseResponseSchema>;
