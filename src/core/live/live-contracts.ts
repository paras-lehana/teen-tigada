/**
 * Event-day contracts: the live event, guest reports and the guest chat, on the wire.
 *
 * Responsibility: one zod schema per request and reply of the event-day routes (create a live
 * event, file a report, list reports with the organiser key, ask the guest chat), the routes
 * themselves, the id format and the store's limits, shared by the server's validation and the
 * web's API client, and the shape of the live events a device remembers. Boundary: shapes, routes and limits only; the store lives in
 * src/server/live, the words in report-words.ts and guest-answer.ts.
 */
import { z } from 'zod';
import { provenanceSchema } from '../schemas/api.js';
import { userTextFieldSchema } from '../schemas/common.js';
import { guestFactsSchema } from './guest-facts.js';
import { REPORT_KINDS } from './report-words.js';

/** The event-day routes below /api; `:guestId` is the live event's public id. */
export const LIVE_ROUTES = {
  events: '/live/events',
  reports: '/live/events/:guestId/reports',
  guestChat: '/live/guest-chat',
} as const;

/** The header that carries the organiser key when the dashboard lists reports. */
export const ORGANISER_KEY_HEADER = 'x-organiser-key';

/** Live events kept at once; the oldest goes first past this. */
export const MAX_LIVE_EVENTS = 500;
/** A live event and its reports are kept for a week after it is made. */
export const LIVE_EVENT_TTL_DAYS = 7;
/** Reports one event keeps; a busy day has a few dozen. */
export const MAX_REPORTS_PER_EVENT = 200;
/** A report is a sentence or two, like a tweet. */
export const MAX_REPORT_CHARS = 280;
/** A guest's question is short; the shield screens it first. */
export const MAX_GUEST_MESSAGE_CHARS = 500;
/** The guest chat's reply is one to three sentences. */
export const MAX_GUEST_REPLY_CHARS = 600;
/** Turns of the guest chat sent back as context. */
export const MAX_GUEST_HISTORY = 6;

/** Random bytes, base64url: 22 characters for a guest id (16 bytes), 43 for a key (32 bytes). */
export const liveIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22,64}$/);

/**
 * The address of one event's reports.
 * @example
 * reportsPath('a1B2…'); // '/live/events/a1B2…/reports'
 */
export function reportsPath(guestId: string): string {
  return LIVE_ROUTES.reports.replace(':guestId', encodeURIComponent(guestId));
}

/** POST /api/live/events: the guest id goes on the QR; the organiser key stays on this device. */
export const liveEventReplySchema = z.strictObject({
  guestId: liveIdSchema,
  organiserKey: liveIdSchema,
});
export type LiveEventReply = z.infer<typeof liveEventReplySchema>;

/** Live events this device remembers (organiser side), by "<event type>|<date>". */
export const liveMemorySchema = z.record(z.string().max(40), liveEventReplySchema);

/**
 * POST /api/live/events/:guestId/reports: any message, a picked problem, or both. Without a kind
 * the server reads it from the words ('message' when they name no problem); without text, the
 * kind's label is the report.
 */
export const reportRequestSchema = z
  .strictObject({
    kind: z.enum(REPORT_KINDS).optional(),
    text: userTextFieldSchema(MAX_REPORT_CHARS).optional(),
  })
  .refine((body) => body.kind !== undefined || body.text !== undefined, {
    error: 'Write a message, or pick what needs fixing.',
  });
export type ReportRequest = z.infer<typeof reportRequestSchema>;

/** One filed report, as the organiser's feed reads it. */
export const liveReportSchema = z.strictObject({
  id: z.string().min(1).max(40),
  kind: z.enum(REPORT_KINDS),
  text: z.string().min(1).max(MAX_REPORT_CHARS),
  /** When it was filed, in epoch milliseconds (the server's clock). */
  at: z.number().int().min(0),
});
export type LiveReport = z.infer<typeof liveReportSchema>;

export const reportReplySchema = z.strictObject({ report: liveReportSchema });

/** GET /api/live/events/:guestId/reports: newest first. */
export const reportListSchema = z.strictObject({
  reports: z.array(liveReportSchema).max(MAX_REPORTS_PER_EVENT),
});
export type ReportList = z.infer<typeof reportListSchema>;

const guestTurnSchema = z.strictObject({
  role: z.enum(['guest', 'helper']),
  text: z.string().trim().min(1).max(MAX_GUEST_REPLY_CHARS),
});
export type GuestTurn = z.infer<typeof guestTurnSchema>;

/** POST /api/live/guest-chat: the facts come from the guest's own link. */
export const guestChatRequestSchema = z.strictObject({
  guestId: liveIdSchema.optional(),
  facts: guestFactsSchema,
  message: z.string().trim().min(1).max(MAX_GUEST_MESSAGE_CHARS),
  history: z.array(guestTurnSchema).max(MAX_GUEST_HISTORY).default([]),
});
export type GuestChatRequest = z.infer<typeof guestChatRequestSchema>;
export type GuestChatRequestInput = z.input<typeof guestChatRequestSchema>;

export const guestChatReplySchema = z.strictObject({
  reply: z.string().trim().min(1).max(MAX_GUEST_REPLY_CHARS),
  /** Set when the message was filed as a report for the organisers. */
  reported: z.enum(REPORT_KINDS).optional(),
  /** The shield stopped the message; the reply says why. */
  blocked: z.boolean().optional(),
  provenance: provenanceSchema,
});
export type GuestChatReply = z.infer<typeof guestChatReplySchema>;
