/**
 * Tests for the event-day contracts: the reports path, the id format, a report's cleaning and
 * cap, and the guest chat's request defaults. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  LIVE_ROUTES,
  MAX_REPORT_CHARS,
  guestChatRequestSchema,
  liveIdSchema,
  liveMemorySchema,
  reportRequestSchema,
  reportsPath,
} from '../live/live-contracts.js';

const GUEST_ID = 'AbCdEfGhIjKlMnOpQrStUv';

describe('event-day contracts', () => {
  it('builds the reports path from the route', () => {
    expect(LIVE_ROUTES.reports).toBe('/live/events/:guestId/reports');
    expect(reportsPath(GUEST_ID)).toBe(`/live/events/${GUEST_ID}/reports`);
  });

  it.each([
    [GUEST_ID, true],
    ['k'.repeat(43), true],
    ['short', false],
    ['has space in it and is long enough', false],
    ['x'.repeat(65), false],
  ])('reads %s as an id: %s', (id, valid) => {
    expect(liveIdSchema.safeParse(id).success).toBe(valid);
  });

  it('cleans a report’s text and caps it', () => {
    expect(
      reportRequestSchema.parse({ kind: 'broken', text: ' Fan broken, call 9876543210 ' }),
    ).toEqual({
      kind: 'broken',
      text: 'Fan broken, call [PHONE]',
    });
    expect(reportRequestSchema.parse({ kind: 'noise' })).toEqual({ kind: 'noise' });
    const long = { kind: 'other', text: 'x'.repeat(MAX_REPORT_CHARS + 1) };
    expect(reportRequestSchema.safeParse(long).success).toBe(false);
    expect(reportRequestSchema.safeParse({ kind: 'fire' }).success).toBe(false);
  });

  it('defaults the guest chat’s history and checks remembered events', () => {
    const facts = {
      kind: 'meetup',
      date: '2027-01-20',
      venue: 'indoor',
      start: '18:00',
      schedule: [{ start: '18:00', end: '19:00', title: 'Talk' }],
    };
    expect(guestChatRequestSchema.parse({ facts, message: 'Hi' }).history).toEqual([]);
    expect(guestChatRequestSchema.safeParse({ facts, message: ' ' }).success).toBe(false);
    const memory = { 'meetup|2027-01-20': { guestId: GUEST_ID, organiserKey: 'k'.repeat(43) } };
    expect(liveMemorySchema.parse(memory)).toEqual(memory);
    expect(liveMemorySchema.safeParse({ x: { guestId: 'short' } }).success).toBe(false);
  });
});
