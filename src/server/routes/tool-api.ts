/**
 * GET /api/v1/tools, POST /api/v1/tools/:name and POST /api/v1/chat: everything the assistant can
 * do, as an API for other programs, behind a key.
 *
 * Responsibility: check `Authorization: Bearer <key>` against the configured keys' SHA-256 digests
 * in constant time (no keys configured switches the API off), list the tools with what each needs,
 * run one tool directly with its arguments and the caller's event and plan, or hold a whole
 * conversation through the same brain as the website. Answers carry the plan back, so a caller
 * can chain calls (plan, then what-if, then passport). Boundary: wiring only; the same tool
 * registry and brain serve every door.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler, Router } from 'express';
import { z } from 'zod';
import { NEEDS_PLAN, TOOL_GUIDE } from '../../core/assistant/knowledge.js';
import { routerArgsSchema } from '../../core/assistant/router.js';
import { appError } from '../../core/errors.js';
import {
  ASSISTANT_TOOLS,
  MAX_ASSISTANT_MESSAGE_CHARS,
  assistantContextSchema,
  assistantRequestSchema,
} from '../../core/schemas/assistant.js';
import { type BrainDeps, converse } from '../assistant/brain.js';
import { keepPlan } from '../assistant/saved-plans.js';
import { TOOL_RUNNERS } from '../assistant/tools.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { validate } from '../middleware/validate.js';
import { serverToday, memoryFrom } from './assistant.js';

export const TOOL_API_ROUTES = {
  list: '/v1/tools',
  run: '/v1/tools/:name',
  chat: '/v1/chat',
} as const;

const toolCallSchema = z.strictObject({
  args: routerArgsSchema.optional(),
  message: z.string().trim().max(MAX_ASSISTANT_MESSAGE_CHARS).optional(),
  context: assistantContextSchema.optional(),
});
const toolNameSchema = z.enum(ASSISTANT_TOOLS);

export interface ToolApiDeps {
  readonly brain: BrainDeps;
  /** SHA-256 hex of each accepted key. */
  readonly keyHashes: readonly string[];
  readonly limiter: RequestHandler;
  readonly now: () => number;
}

/**
 * True when the bearer token's digest matches one of the accepted digests (each compared in
 * constant time).
 * @example
 * keyMatches('Bearer abc', [sha256Hex('abc')]); // true
 */
export function keyMatches(header: string | undefined, hashes: readonly string[]): boolean {
  const token = /^Bearer\s+(\S{24,200})$/.exec(header ?? '')?.[1];
  if (token === undefined) return false;
  const digest = createHash('sha256').update(token, 'utf8').digest();
  return hashes.some((hash) => timingSafeEqual(digest, Buffer.from(hash, 'hex')));
}

function requireKey(hashes: readonly string[]): RequestHandler {
  return (req, res, next) => {
    if (hashes.length === 0) sendError(res, appError('UNAVAILABLE'));
    else if (keyMatches(req.header('authorization'), hashes)) next();
    else sendError(res, appError('FORBIDDEN', 'A valid API key is required.'));
  };
}

/** The tool list a caller reads first. */
export function toolList(): { name: string; does: string; needsPlan: boolean }[] {
  return ASSISTANT_TOOLS.map((name) => ({
    name,
    does: TOOL_GUIDE[name],
    needsPlan: NEEDS_PLAN.has(name),
  }));
}

/**
 * Mounts the key-protected API.
 * @example
 * registerToolApi(api, { brain, keyHashes, limiter, now: Date.now });
 */
export function registerToolApi(router: Router, deps: ToolApiDeps): void {
  const { brain } = deps;
  const guards = [deps.limiter, requireKey(deps.keyHashes)];

  router.get(TOOL_API_ROUTES.list, ...guards, (_req, res) => {
    res.json({ tools: toolList() });
  });

  router.post(
    TOOL_API_ROUTES.run,
    ...guards,
    validate(toolCallSchema, async (input, res) => {
      const name = toolNameSchema.safeParse(res.req.params.name);
      if (!name.success) {
        sendError(
          res,
          appError('NOT_FOUND', 'There is no tool by that name. See GET /api/v1/tools.'),
        );
        return;
      }
      const memory = memoryFrom(input.context);
      if (NEEDS_PLAN.has(name.data) && memory.plan === undefined) {
        sendError(
          res,
          appError('VALIDATION_FAILED', 'This tool needs context.event and context.plan.'),
        );
        return;
      }
      const today = serverToday(deps.now);
      const outcome = await TOOL_RUNNERS[name.data]({
        args: input.args ?? {},
        message: input.message ?? '',
        today,
        source: 'api',
        memory,
        runner: brain.runner,
        llm: brain.plannerLlm,
        fastLlm: brain.llm,
        logger: brain.logger,
        ...(brain.weather === undefined ? {} : { weather: brain.weather }),
        newNonce: brain.newNonce,
        signal: abortOnClose(res),
      });
      const { memory: after, ...answer } = outcome;
      const kept = keepPlan(brain.plans, {
        before: memory,
        after: after ?? memory,
        made: name.data === 'plan_event',
        source: 'api',
        today,
      }).memory;
      res.json({
        tool: name.data,
        ...answer,
        event: after?.event,
        plan: after?.plan,
        planId: kept.planId,
      });
    }),
  );

  router.post(
    TOOL_API_ROUTES.chat,
    ...guards,
    validate(assistantRequestSchema, async (input, res) => {
      const { reply, memory } = await converse(brain, {
        message: input.message,
        history: input.history,
        memory: memoryFrom(input.context),
        source: 'api',
        today: serverToday(deps.now),
        signal: abortOnClose(res),
      });
      res.json({ ...reply, event: memory.event, plan: memory.plan });
    }),
  );
}
