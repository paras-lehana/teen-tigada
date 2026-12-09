/**
 * GenAI barrel: the prompt fence, prompt assembly, model-output parsing and the number guard.
 *
 * Responsibility: one entry point for the pure halves of every AI job. Boundary: server-only by
 * convention; the server owns the nonce, the model call, the cache and the timing, and the web
 * never imports this barrel (it would ship the prompt text to the browser for nothing).
 */
export * from './faithfulness.js';
export * from './model-output.js';
export * from './prompt-boundary.js';
export * from './prompt.js';
