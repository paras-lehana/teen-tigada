/**
 * The live store on its own: random ids, the key check, newest-first reports and every limit
 * (oldest event evicted, the week's expiry, the report cap), on a fake clock.
 */
import { describe, expect, it } from 'vitest';
import {
  LIVE_EVENT_TTL_DAYS,
  MAX_LIVE_EVENTS,
  liveEventReplySchema,
} from '../../core/live/live-contracts.js';
import { createLiveStore } from '../live/live-store.js';
import { fakeClock } from './helpers.js';

const DAY_MS = 86_400_000;
const REPORT = { kind: 'dustbin', text: 'Dustbin full near gate 2' } as const;

describe('createLiveStore', () => {
  it('makes base64url ids of 16 and 32 random bytes, different every time', () => {
    const store = createLiveStore({ now: fakeClock().now });
    const first = liveEventReplySchema.parse(store.create());
    const second = store.create();
    expect(first.guestId).toHaveLength(22);
    expect(first.organiserKey).toHaveLength(43);
    expect(second.guestId).not.toBe(first.guestId);
    expect(second.organiserKey).not.toBe(first.organiserKey);
    expect(store.size()).toBe(2);
  });

  it('draws again when a guest id is already taken', () => {
    const ids = ['taken', 'key-1', 'taken', 'fresh', 'key-2'];
    const store = createLiveStore({ now: fakeClock().now, newId: () => ids.shift() ?? 'spare' });
    expect(store.create().guestId).toBe('taken');
    expect(store.create()).toEqual({ guestId: 'fresh', organiserKey: 'key-2' });
  });

  it('files reports and lists them newest first, only for the right key', () => {
    const clock = fakeClock();
    const store = createLiveStore({ now: clock.now });
    const { guestId, organiserKey } = store.create();
    const first = store.file(guestId, REPORT);
    clock.advance(60_000);
    const second = store.file(guestId, { kind: 'noise', text: 'Too loud' });
    expect(first.ok && second.ok).toBe(true);
    const listed = store.list(guestId, organiserKey);
    expect(listed.ok ? listed.value.map((report) => report.kind) : []).toEqual([
      'noise',
      'dustbin',
    ]);
    expect(listed.ok ? listed.value[1] : undefined).toEqual({
      id: 'r1',
      ...REPORT,
      at: clock.now() - 60_000,
    });
    expect(store.list(guestId, `${organiserKey}x`)).toEqual({ ok: false, error: 'wrong_key' });
    expect(store.list(guestId, '')).toEqual({ ok: false, error: 'wrong_key' });
  });

  it('refuses reports and lists for an event it does not hold', () => {
    const store = createLiveStore({ now: fakeClock().now });
    expect(store.file('no-such-event', REPORT)).toEqual({ ok: false, error: 'unknown_event' });
    expect(store.list('no-such-event', 'key')).toEqual({ ok: false, error: 'unknown_event' });
  });

  it('keeps at most the report cap per event', () => {
    const store = createLiveStore({ now: fakeClock().now, maxReports: 2 });
    const { guestId } = store.create();
    expect(store.file(guestId, REPORT).ok).toBe(true);
    expect(store.file(guestId, REPORT).ok).toBe(true);
    expect(store.file(guestId, REPORT)).toEqual({ ok: false, error: 'event_full' });
  });

  it('evicts the oldest event past the event cap', () => {
    const store = createLiveStore({ now: fakeClock().now, maxEvents: 3 });
    const made = [store.create(), store.create(), store.create(), store.create()];
    expect(store.size()).toBe(3);
    const [oldest, ...kept] = made;
    expect(store.file(oldest?.guestId ?? '', REPORT).ok).toBe(false);
    for (const event of kept) expect(store.file(event.guestId, REPORT).ok).toBe(true);
  });

  it(`forgets an event ${String(LIVE_EVENT_TTL_DAYS)} days after it was made`, () => {
    const clock = fakeClock();
    const store = createLiveStore({ now: clock.now });
    const { guestId, organiserKey } = store.create();
    clock.advance(LIVE_EVENT_TTL_DAYS * DAY_MS - 1);
    expect(store.list(guestId, organiserKey).ok).toBe(true);
    clock.advance(1);
    expect(store.list(guestId, organiserKey)).toEqual({ ok: false, error: 'unknown_event' });
    expect(store.size()).toBe(0);
  });

  it(`defaults to ${String(MAX_LIVE_EVENTS)} events`, () => {
    const store = createLiveStore({ now: fakeClock().now });
    for (let made = 0; made <= MAX_LIVE_EVENTS; made += 1) store.create();
    expect(store.size()).toBe(MAX_LIVE_EVENTS);
  });
});
