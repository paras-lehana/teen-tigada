/**
 * The live events and their guest reports, kept in memory.
 *
 * Responsibility: make a live event with two random, unguessable base64url values (the guest id
 * that goes on the QR, the organiser key that stays on the organiser's device, kept here only as
 * its SHA-256), file a guest's report against a guest id, and list an event's reports newest
 * first for whoever holds its key (digests compared in constant time). Limits keep memory
 * bounded: MAX_LIVE_EVENTS events (the oldest go first), LIVE_EVENT_TTL_DAYS days each and
 * MAX_REPORTS_PER_EVENT reports per event. Boundary: in memory for this process, so a server
 * update or restart clears everything (the pages say so); it never logs a key or a report.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  LIVE_EVENT_TTL_DAYS,
  type LiveEventReply,
  type LiveReport,
  MAX_LIVE_EVENTS,
  MAX_REPORTS_PER_EVENT,
} from '../../core/live/live-contracts.js';
import type { ReportKind } from '../../core/live/report-words.js';
import { type Result, err, ok } from '../../core/result.js';

const LIVE_DAY_MS = 86_400_000;
/** 128 bits: a guest id nobody can guess or count through. */
const GUEST_ID_BYTES = 16;
/** 256 bits: the organiser's key. */
const ORGANISER_KEY_BYTES = 32;

/** Why a report was not filed. */
export type FileFailure = 'unknown_event' | 'event_full';
/** Why a list was refused: no such event (or it expired), or the key does not open it. */
export type ListFailure = 'unknown_event' | 'wrong_key';

export interface LiveStore {
  create(): LiveEventReply;
  file(
    guestId: string,
    report: { kind: ReportKind; text: string },
  ): Result<LiveReport, FileFailure>;
  list(guestId: string, organiserKey: string): Result<LiveReport[], ListFailure>;
  /** Live events held now (expired ones are dropped first). */
  size(): number;
}

export interface LiveStoreOptions {
  readonly now: () => number;
  /** Random base64url text of `bytes` bytes; node:crypto by default, a fake in tests. */
  readonly newId?: (bytes: number) => string;
  readonly maxEvents?: number;
  readonly ttlMs?: number;
  readonly maxReports?: number;
}

interface LiveEvent {
  readonly keyDigest: Buffer;
  readonly createdAt: number;
  /** Oldest first; listed newest first. */
  readonly reports: LiveReport[];
  filed: number;
}

function digestOf(text: string): Buffer {
  return createHash('sha256').update(text, 'utf8').digest();
}

function randomId(bytes: number): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * A fresh, empty store on the injected clock.
 * @example
 * const store = createLiveStore({ now: Date.now });
 * const { guestId, organiserKey } = store.create();
 */
export function createLiveStore(options: LiveStoreOptions): LiveStore {
  const { now } = options;
  const newId = options.newId ?? randomId;
  const maxEvents = options.maxEvents ?? MAX_LIVE_EVENTS;
  const ttlMs = options.ttlMs ?? LIVE_EVENT_TTL_DAYS * LIVE_DAY_MS;
  const maxReports = options.maxReports ?? MAX_REPORTS_PER_EVENT;
  // A Map keeps insertion order, so the first key is always the oldest event.
  const events = new Map<string, LiveEvent>();

  const sweep = (): void => {
    const cutoff = now() - ttlMs;
    for (const [id, event] of events) {
      if (event.createdAt > cutoff) break;
      events.delete(id);
    }
  };

  const live = (guestId: string): LiveEvent | undefined => {
    sweep();
    return events.get(guestId);
  };

  return {
    create() {
      sweep();
      let guestId = newId(GUEST_ID_BYTES);
      while (events.has(guestId)) guestId = newId(GUEST_ID_BYTES);
      const organiserKey = newId(ORGANISER_KEY_BYTES);
      events.set(guestId, {
        keyDigest: digestOf(organiserKey),
        createdAt: now(),
        reports: [],
        filed: 0,
      });
      for (const oldest of events.keys()) {
        if (events.size <= maxEvents) break;
        events.delete(oldest);
      }
      return { guestId, organiserKey };
    },
    file(guestId, report) {
      const event = live(guestId);
      if (event === undefined) return err('unknown_event');
      if (event.reports.length >= maxReports) return err('event_full');
      event.filed += 1;
      const filed: LiveReport = { id: `r${String(event.filed)}`, ...report, at: now() };
      event.reports.push(filed);
      return ok(filed);
    },
    list(guestId, organiserKey) {
      const event = live(guestId);
      if (event === undefined) return err('unknown_event');
      // Equal-length digests, so the comparison takes the same time whatever the key.
      if (!timingSafeEqual(digestOf(organiserKey), event.keyDigest)) return err('wrong_key');
      return ok([...event.reports].reverse());
    },
    size() {
      sweep();
      return events.size;
    },
  };
}
