/**
 * Core's root barrel (the server's entry point into the pure domain).
 *
 * Responsibility: re-export results and errors, text hygiene, formatting, dates, PII redaction,
 * every schema, the GenAI helpers and the no-key Google links. Boundary: everything here is pure.
 * The web imports the narrower `schemas/index.js` and single files (format.js, dates.js,
 * integrations/google-links.js) so its bundle stays small; the example job is imported from its
 * own file so deleting `example/` needs no edit here.
 */
export * from './dates.js';
export * from './errors.js';
export * from './format.js';
export * from './genai/index.js';
export * from './integrations/google-links.js';
export * from './privacy/redact.js';
export * from './product.js';
export * from './result.js';
export * from './schemas/index.js';
export * from './text.js';
