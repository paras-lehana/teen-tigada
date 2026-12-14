/**
 * Guest facts: the part of a plan a guest may see, and how it rides in the guest QR's link.
 *
 * Responsibility: the guest-safe shape (event kind, an optional name, the date, indoors or
 * outdoors, the start and the schedule's times and titles), built from an event and its plan so
 * the budget, the notes, the owners and the checklist never leave the organiser's page; and a
 * compact, size-capped, zod-checked packing for the link's fragment (a JSON tuple in base64url,
 * so a full day still fits a QR code a phone can read). Boundary: pure; no Buffer, no network.
 * The fragment never reaches the server; the guest's browser unpacks it.
 */
import { z } from 'zod';
import { appError } from '../errors.js';
import { type Result, err, ok } from '../result.js';
import { hhmmSchema, isoDateSchema, userTextFieldSchema } from '../schemas/common.js';
import {
  EVENT_TYPES,
  type EventDetails,
  type EventPlan,
  MAX_SCHEDULE_ITEMS,
  MAX_SHORT_LABEL_CHARS,
  VENUE_KINDS,
} from '../schemas/planner.js';

/** An event's name is a few words, like the Event kit's name field ("Techno Utsav 2027"). */
export const MAX_EVENT_NAME_CHARS = 60;
/**
 * The longest packed facts accepted: 16 blocks with 60-character titles pack to about 1,900
 * characters, so anything past this was not made by this page.
 */
export const MAX_GUEST_FACTS_CHARS = 2_600;
/** The packing's format number, first in the tuple, so a later format can be told apart. */
const FACTS_FORMAT = 1;
const URL_SAFE_TEXT = /^[A-Za-z0-9_-]+$/;
/** Base64 text comes in blocks of four characters; the packing drops the padding. */
const BLOCK_CHARS = 4;
const BROKEN_LINK_WORDS =
  'This event link could not be read. It may have been cut short when it was copied.';

const titleSchema = userTextFieldSchema(MAX_SHORT_LABEL_CHARS);
const nameSchema = userTextFieldSchema(MAX_EVENT_NAME_CHARS);

/** One block of the guests' day: when it runs and what it is called. */
export const guestBlockSchema = z.strictObject({
  start: hhmmSchema,
  end: hhmmSchema,
  title: titleSchema,
});
export type GuestBlock = z.infer<typeof guestBlockSchema>;

/** What a guest sees: never the budget, the notes, the owners or the checklist. */
export const guestFactsSchema = z.strictObject({
  kind: z.enum(EVENT_TYPES),
  name: nameSchema.optional(),
  date: isoDateSchema,
  venue: z.enum(VENUE_KINDS),
  start: hhmmSchema,
  schedule: z.array(guestBlockSchema).min(1).max(MAX_SCHEDULE_ITEMS),
});
export type GuestFacts = z.infer<typeof guestFactsSchema>;

/** The link's form: [format, kind, date, venue, start, [[start, end, title], …], name or null]. */
const packedFactsSchema = z.tuple([
  z.literal(FACTS_FORMAT),
  z.enum(EVENT_TYPES),
  isoDateSchema,
  z.enum(VENUE_KINDS),
  hhmmSchema,
  z
    .array(z.tuple([hhmmSchema, hhmmSchema, titleSchema]))
    .min(1)
    .max(MAX_SCHEDULE_ITEMS),
  nameSchema.nullable(),
]);

/**
 * The guest-safe facts of an event and its plan, in schedule order; a name that is empty after
 * cleaning is left out.
 * @example
 * guestFactsFrom(event, plan, 'Techno Utsav').schedule[0]; // { start: '10:00', end: '10:30', title: 'Registration' }
 */
export function guestFactsFrom(event: EventDetails, plan: EventPlan, name = ''): GuestFacts {
  const schedule = [...plan.schedule]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(({ start, end, title }) => ({ start, end, title }));
  const cleanName = nameSchema.safeParse(name);
  return {
    kind: event.eventType,
    ...(cleanName.success ? { name: cleanName.data } : {}),
    date: event.date,
    venue: event.venue,
    // A plan always has a first block (the schema's minimum); midnight only satisfies the type.
    start: event.startTime ?? schedule[0]?.start ?? '00:00',
    schedule,
  };
}

/** UTF-8 text as unpadded base64url. */
function urlSafeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Unpadded base64url back to UTF-8 text; throws on bad characters or bad UTF-8. */
function textOfUrlSafe(packed: string): string {
  const standard = packed.replaceAll('-', '+').replaceAll('_', '/');
  const width = Math.ceil(standard.length / BLOCK_CHARS) * BLOCK_CHARS;
  const bytes = Uint8Array.from(atob(standard.padEnd(width, '=')), (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * The facts packed for a URL fragment.
 * @example
 * `/guest?e=${guestId}#${packGuestFacts(facts)}`;
 */
export function packGuestFacts(facts: GuestFacts): string {
  const blocks = facts.schedule.map((block) => [block.start, block.end, block.title]);
  const tuple = [
    FACTS_FORMAT,
    facts.kind,
    facts.date,
    facts.venue,
    facts.start,
    blocks,
    facts.name ?? null,
  ];
  return urlSafeBase64(JSON.stringify(tuple));
}

/**
 * Unpacks and checks the facts in a link's fragment (a leading '#' is allowed). Too long, not
 * base64url, not JSON or not the facts' shape gives an error result, never a throw.
 * @example
 * unpackGuestFacts(packGuestFacts(facts)); // { ok: true, value: facts }
 * unpackGuestFacts('#not-facts').ok; // false
 */
export function unpackGuestFacts(text: string): Result<GuestFacts> {
  const packed = text.trim().replace(/^#/, '');
  if (packed.length > MAX_GUEST_FACTS_CHARS) {
    return err(appError('PAYLOAD_TOO_LARGE', BROKEN_LINK_WORDS, 'guest facts: too long'));
  }
  if (!URL_SAFE_TEXT.test(packed)) {
    return err(appError('VALIDATION_FAILED', BROKEN_LINK_WORDS, 'guest facts: not base64url'));
  }
  let raw: unknown;
  try {
    raw = JSON.parse(textOfUrlSafe(packed));
  } catch {
    return err(appError('VALIDATION_FAILED', BROKEN_LINK_WORDS, 'guest facts: not JSON'));
  }
  const parsed = packedFactsSchema.safeParse(raw);
  if (!parsed.success) {
    return err(appError('VALIDATION_FAILED', BROKEN_LINK_WORDS, 'guest facts: wrong shape'));
  }
  const [, kind, date, venue, start, blocks, name] = parsed.data;
  return ok({
    kind,
    ...(name === null ? {} : { name }),
    date,
    venue,
    start,
    schedule: blocks.map(([from, to, title]) => ({ start: from, end: to, title })),
  });
}
