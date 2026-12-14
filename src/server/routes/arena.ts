/**
 * POST /api/arena/solo: the honest baseline for "Solo vs Trio" — one plain model call, no agents.
 *
 * Responsibility: take the AI guards, validate the event and return the Solo plan as it came (or
 * why there is none). The browser scores it with the same rules as the trio's plan, so the
 * comparison is fair. Boundary: wiring only; the call is `askSolo`.
 */
import type { RequestHandler, Router } from 'express';
import { ASSISTANT_ROUTES, arenaRequestSchema } from '../../core/schemas/assistant.js';
import { askSolo } from '../assistant/solo.js';
import type { LlmClient } from '../genai/llm-client.js';
import { abortOnClose } from '../http/respond.js';
import { validate } from '../middleware/validate.js';

export interface ArenaRouteDeps {
  readonly llm: LlmClient;
  readonly aiGuards: readonly RequestHandler[];
  readonly newNonce: () => string;
}

/**
 * Mounts the Solo route.
 * @example
 * registerArenaRoute(api, { llm, aiGuards, newNonce });
 */
export function registerArenaRoute(router: Router, deps: ArenaRouteDeps): void {
  router.post(
    ASSISTANT_ROUTES.arenaSolo,
    ...deps.aiGuards,
    validate(arenaRequestSchema, async ({ event }, res) => {
      res.json(await askSolo(deps.llm, event, deps.newNonce(), abortOnClose(res)));
    }),
  );
}
