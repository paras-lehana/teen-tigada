/**
 * The event day's API calls: make a live event, file a report, read the reports, ask the guest
 * chat.
 *
 * Responsibility: every call goes through lib/api.ts (deadline, contract check, readable errors);
 * the reports list sends the organiser key as a request header through getJson. Boundary: no
 * state and no markup; the key never goes into an address, only into the header.
 */
import {
  type GuestChatReply,
  type GuestChatRequestInput,
  LIVE_ROUTES,
  type LiveEventReply,
  type LiveReport,
  ORGANISER_KEY_HEADER,
  type ReportList,
  type ReportRequest,
  guestChatReplySchema,
  liveEventReplySchema,
  reportListSchema,
  reportReplySchema,
  reportsPath,
} from '../../core/live/live-contracts.js';
import { ok } from '../../core/result.js';
import { type ApiResult, getJson, postJson } from '../lib/api.js';

const API_PREFIX = '/api';

/**
 * POST /api/live/events: a new live event for the guest QR.
 * @example
 * const made = await createLiveEvent(); // { ok: true, value: { guestId, organiserKey } }
 */
export function createLiveEvent(signal?: AbortSignal): Promise<ApiResult<LiveEventReply>> {
  return postJson(`${API_PREFIX}${LIVE_ROUTES.events}`, liveEventReplySchema, {}, signal);
}

/**
 * POST /api/live/events/:guestId/reports: one guest report.
 * @example
 * await sendReport(guestId, { kind: 'dustbin' });
 */
export async function sendReport(
  guestId: string,
  report: ReportRequest,
  signal?: AbortSignal,
): Promise<ApiResult<LiveReport>> {
  const sent = await postJson(
    `${API_PREFIX}${reportsPath(guestId)}`,
    reportReplySchema,
    report,
    signal,
  );
  return sent.ok ? ok(sent.value.report) : sent;
}

/**
 * POST /api/live/guest-chat: a guest's question, answered from the facts in their link.
 * @example
 * await askGuestChat({ facts, message: 'When is lunch?', guestId });
 */
export function askGuestChat(
  body: GuestChatRequestInput,
  signal?: AbortSignal,
): Promise<ApiResult<GuestChatReply>> {
  return postJson(`${API_PREFIX}${LIVE_ROUTES.guestChat}`, guestChatReplySchema, body, signal);
}

/**
 * GET /api/live/events/:guestId/reports with the organiser key: the reports, newest first.
 * @example
 * const reports = await fetchReports(guestId, organiserKey, signal);
 */
export function fetchReports(
  guestId: string,
  organiserKey: string,
  signal?: AbortSignal,
): Promise<ApiResult<ReportList>> {
  return getJson(`${API_PREFIX}${reportsPath(guestId)}`, reportListSchema, signal, {
    [ORGANISER_KEY_HEADER]: organiserKey,
  });
}
