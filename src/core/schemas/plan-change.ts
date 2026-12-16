/**
 * The plan change a reply may apply to the page's plan, as core's what-if reads it (tools/what-if).
 *
 * Responsibility: one zod schema per change kind, and "several" for a message that asks for more
 * than one ("budget 18k and 50 more guests"), applied and undone together. Boundary: shapes only;
 * what-if.ts applies a change and the rules judge it.
 */
import { z } from 'zod';
import { BUDGET_CATEGORIES, VENUE_KINDS } from './planner.js';

/** One change, as the what-if parser makes it. */
export const singleChangeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('guests'), guests: z.number().int() }),
  z.strictObject({ kind: z.literal('budget'), budget: z.number().int() }),
  z.strictObject({ kind: z.literal('date'), date: z.string().max(10) }),
  z.strictObject({ kind: z.literal('start'), startTime: z.string().max(5) }),
  z.strictObject({
    kind: z.literal('move_block'),
    match: z.string().max(80),
    start: z.string().max(5),
  }),
  z.strictObject({
    kind: z.literal('end_block'),
    match: z.string().max(80),
    end: z.string().max(5),
  }),
  z.strictObject({ kind: z.literal('venue'), venue: z.enum(VENUE_KINDS) }),
  z.strictObject({
    kind: z.literal('line'),
    category: z.enum(BUDGET_CATEGORIES),
    amount: z.number().int().min(0),
  }),
]);

/** At most this many changes are read from one message. */
export const MAX_CHANGES_PER_MESSAGE = 4;

/** One change, or several from one message (two to MAX_CHANGES_PER_MESSAGE). */
export const planChangeSchema = z.union([
  singleChangeSchema,
  z.strictObject({
    kind: z.literal('several'),
    changes: z.array(singleChangeSchema).min(2).max(MAX_CHANGES_PER_MESSAGE).readonly(),
  }),
]);
