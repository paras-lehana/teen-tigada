/**
 * The live events this device remembers, so the guest QR and the dashboard find them again.
 *
 * Responsibility: keep each live event's guest id and organiser key in localStorage under the
 * plan's event type and date (an edit to the plan, such as a Plan B, keeps both), at most a few
 * events, read back through core's schema. Boundary: storage can be blocked (private mode, a
 * strict browser), so every access is guarded and the page still works for this visit.
 */
import { type LiveEventReply, liveMemorySchema } from '../../core/live/live-contracts.js';
import { STORAGE_PREFIX } from '../../core/product.js';
import type { EventDetails } from '../../core/schemas/index.js';

const LIVE_MEMORY_KEY = `${STORAGE_PREFIX}:live-events`;
/** Events remembered on one device; an organiser runs a few at most. */
const MAX_REMEMBERED_EVENTS = 8;

type EventIdentity = Pick<EventDetails, 'eventType' | 'date'>;

function slotOf(event: EventIdentity): string {
  return `${event.eventType}|${event.date}`;
}

function readMemory(): Record<string, LiveEventReply> {
  try {
    const parsed = liveMemorySchema.safeParse(
      JSON.parse(window.localStorage.getItem(LIVE_MEMORY_KEY) ?? '{}'),
    );
    return parsed.success ? parsed.data : {};
  } catch {
    // Blocked storage or a damaged entry: nothing remembered.
    return {};
  }
}

/**
 * The live event this device made for the plan's event, if any.
 * @example
 * rememberedLive(result.event); // { guestId, organiserKey } or undefined
 */
export function rememberedLive(event: EventIdentity): LiveEventReply | undefined {
  return readMemory()[slotOf(event)];
}

/**
 * Remembers a live event for the plan's event (the newest few are kept).
 * @example
 * rememberLive(result.event, made.value);
 */
export function rememberLive(event: EventIdentity, live: LiveEventReply): void {
  const kept = Object.entries(readMemory()).filter(([slot]) => slot !== slotOf(event));
  const newest = [...kept.slice(-(MAX_REMEMBERED_EVENTS - 1)), [slotOf(event), live] as const];
  try {
    window.localStorage.setItem(LIVE_MEMORY_KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // Blocked storage: the QR still works for this visit.
  }
}
