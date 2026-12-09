/**
 * API contracts: the shapes that cross the HTTP boundary.
 *
 * Responsibility: one zod schema per contract (health, provenance and the error envelope),
 * shared by the server's validation, the web's API client and the model-output
 * check. Boundary: shapes only. The planner's own contracts live in `planner.ts`.
 */
import { z } from 'zod';
import { ERROR_CODES } from '../errors.js';
import { lineSchema, modelIdSchema } from './common.js';
import { MAX_LATENCY_MS, MAX_MODELS, MAX_VERSION_CHARS } from './limits.js';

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
