/**
 * The event-day routes: make a live event, file and list guest reports, and the guest chat.
 *
 * Responsibility: POST /api/live/events makes a live event (201 { guestId, organiserKey });
 * POST /api/live/events/:guestId/reports files a guest's report after the shield screens it
 * (201 { report }; 400 when the shield refuses it, 404 for an unknown or expired event, 429 when
 * the event already holds its limit); GET on the same path lists the reports newest first for the
 * holder of the organiser key in the x-organiser-key header (403 when it is missing or wrong);
 * POST /api/live/guest-chat answers a guest from the facts in their link. Creating and chatting
 * take the AI guards (the AI per-minute limit and the same-origin check); filing and listing
 * reports take the same-origin check under the API's own, wider limit. Boundary: wiring only; the store and the chat live
 * in src/server/live, and nothing here logs a key or a report's text.
 */
import type { Request, RequestHandler, Router } from 'express';
import { appError } from '../../core/errors.js';
import {
  LIVE_EVENT_TTL_DAYS,
  LIVE_ROUTES,
  MAX_REPORTS_PER_EVENT,
  ORGANISER_KEY_HEADER,
  guestChatRequestSchema,
  liveIdSchema,
  reportRequestSchema,
} from '../../core/live/live-contracts.js';
import { REPORT_KIND_LABELS, reportKindIn } from '../../core/live/report-words.js';
import { screenText } from '../../core/tools/shield.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { type GuestChatDeps, answerGuest } from '../live/guest-chat.js';
import { requireSameOrigin } from '../middleware/same-origin.js';
import { validate } from '../middleware/validate.js';

const EVENT_GONE = `This event is no longer live on our server. Events and their reports are kept for up to ${String(LIVE_EVENT_TTL_DAYS)} days, and a server update clears them.`;
const KEY_REFUSED = 'This organiser key does not open this event’s reports.';
const EVENT_FULL = `This event already has ${String(MAX_REPORTS_PER_EVENT)} reports, the most it keeps. Please tell a volunteer at the venue.`;

export interface LiveRouteDeps {
  /** The guest chat's model, the store, the shield's tally, the log and the clock. */
  readonly chat: GuestChatDeps;
  readonly aiGuards: readonly RequestHandler[];
}

/** The live event's id from the path, or undefined when it cannot be one. */
function guestIdOf(req: Request): string | undefined {
  const parsed = liveIdSchema.safeParse(req.params.guestId);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Mounts the event-day routes.
 * @example
 * registerLiveRoutes(api, { chat: { llm, store, shield, logger, newNonce, now }, aiGuards });
 */
export function registerLiveRoutes(router: Router, deps: LiveRouteDeps): void {
  const { store, shield } = deps.chat;

  router.post(LIVE_ROUTES.events, ...deps.aiGuards, (_req, res) => {
    res.status(201).json(store.create());
  });

  // Many guests share one address on a venue's Wi-Fi, so reports take the API's wider limit.
  router.post(
    LIVE_ROUTES.reports,
    requireSameOrigin,
    validate(reportRequestSchema, (input, res) => {
      const guestId = guestIdOf(res.req);
      if (guestId === undefined) {
        sendError(res, appError('NOT_FOUND', EVENT_GONE));
        return;
      }
      const kind = input.kind ?? reportKindIn(input.text ?? '') ?? 'message';
      const text = input.text ?? REPORT_KIND_LABELS[kind];
      const verdict = screenText(text);
      shield.record(verdict);
      const reason = verdict.reasons[0];
      if (!verdict.allowed && reason !== undefined) {
        sendError(res, appError('VALIDATION_FAILED', reason.explanation));
        return;
      }
      const filed = store.file(guestId, { kind, text });
      if (filed.ok) res.status(201).json({ report: filed.value });
      else if (filed.error === 'event_full') sendError(res, appError('RATE_LIMITED', EVENT_FULL));
      else sendError(res, appError('NOT_FOUND', EVENT_GONE));
    }),
  );

  router.get(LIVE_ROUTES.reports, requireSameOrigin, (req, res) => {
    const guestId = guestIdOf(req);
    const key = req.get(ORGANISER_KEY_HEADER) ?? '';
    if (guestId === undefined) {
      sendError(res, appError('NOT_FOUND', EVENT_GONE));
      return;
    }
    if (key === '') {
      sendError(res, appError('FORBIDDEN', KEY_REFUSED));
      return;
    }
    const listed = store.list(guestId, key);
    if (listed.ok) res.json({ reports: listed.value });
    else if (listed.error === 'wrong_key') sendError(res, appError('FORBIDDEN', KEY_REFUSED));
    else sendError(res, appError('NOT_FOUND', EVENT_GONE));
  });

  router.post(
    LIVE_ROUTES.guestChat,
    ...deps.aiGuards,
    validate(guestChatRequestSchema, async (input, res) => {
      res.json(await answerGuest(deps.chat, input, abortOnClose(res)));
    }),
  );
}
