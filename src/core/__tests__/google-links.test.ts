/**
 * Tests for integrations/google-links.ts: the Google Calendar and WhatsApp links.
 *
 * Responsibility: every builder returns the documented URL; what the user types is encoded (an
 * ampersand or a hash cannot add a parameter); long text is trimmed to the link cap without
 * breaking an escape sequence or half an emoji; a lone surrogate is survived; a bad date or time
 * falls back to an undated or all-day event; links point only at the allowed hosts over https.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import * as links from '../integrations/google-links.js';
import { MAX_LINK_CHARS, MAX_LINK_TITLE_CHARS } from '../schemas/limits.js';

const BASE = { title: 'Call', isoDate: '2026-11-19', details: 'Agenda' };
const CALENDAR = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=Call';
const HUGE = 'समय पर मिलें 🙏 '.repeat(1_000);
const ALLOWED_HOSTS = ['calendar.google.com', 'wa.me'];

describe('link builders return the documented URL', () => {
  it.each([
    [
      'a timed event',
      links.calendarTemplateLink({ ...BASE, start: '15:00', end: '15:45' }),
      `${CALENDAR}&dates=20261119T150000/20261119T154500&ctz=Asia/Kolkata&details=Agenda`,
    ],
    [
      'an all-day event',
      links.calendarTemplateLink(BASE),
      `${CALENDAR}&dates=20261119/20261120&details=Agenda`,
    ],
    [
      'a month rollover',
      links.calendarTemplateLink({ ...BASE, isoDate: '2026-11-30' }),
      `${CALENDAR}&dates=20261130/20261201&details=Agenda`,
    ],
    [
      'a bad date',
      links.calendarTemplateLink({ ...BASE, isoDate: '2026-02-31' }),
      `${CALENDAR}&details=Agenda`,
    ],
    [
      'a bad time falling back to all-day',
      links.calendarTemplateLink({ ...BASE, start: '25:00', end: '26:00' }),
      `${CALENDAR}&dates=20261119/20261120&details=Agenda`,
    ],
    [
      'a start without an end falling back to all-day',
      links.calendarTemplateLink({ ...BASE, start: '15:00' }),
      `${CALENDAR}&dates=20261119/20261120&details=Agenda`,
    ],
    [
      'a WhatsApp share',
      links.whatsappShareLink('See you at 6'),
      'https://wa.me/?text=See%20you%20at%206',
    ],
  ])('%s', (_name, link, expected) => expect(link).toBe(expected));
});

describe('what the user types cannot change the link', () => {
  it('encodes ampersands, hashes and quotes so they add no parameter', () => {
    const link = links.whatsappShareLink('a&b=c#d "e"');
    expect(link).toBe('https://wa.me/?text=a%26b%3Dc%23d%20%22e%22');
    expect(new URL(link).searchParams.get('text')).toBe('a&b=c#d "e"');
    const calendar = new URL(links.calendarTemplateLink({ ...BASE, details: 'x&action=EDIT' }));
    expect(calendar.searchParams.getAll('action')).toEqual(['TEMPLATE']);
    expect(calendar.searchParams.get('details')).toBe('x&action=EDIT');
  });

  it('clips a title to one line', () => {
    const link = new URL(links.calendarTemplateLink({ ...BASE, title: 'T'.repeat(500) }));
    expect(link.searchParams.get('text')).toHaveLength(MAX_LINK_TITLE_CHARS);
  });
});

describe('long and odd text', () => {
  const builders: readonly (readonly [string, (text: string) => string])[] = [
    ['calendar', (text) => links.calendarTemplateLink({ ...BASE, details: text })],
    ['whatsapp', links.whatsappShareLink],
  ];

  it.each(builders)(
    '%s stays within the cap and decodes, even with a lone surrogate',
    (_name, build) => {
      for (const text of [HUGE, `${HUGE}\uD83D`, '\uDE00 half emoji']) {
        const link = build(text);
        expect(link.length).toBeLessThanOrEqual(MAX_LINK_CHARS);
        expect(() => decodeURIComponent(link)).not.toThrow();
      }
      expect(build(HUGE)).toContain(encodeURIComponent('…'));
    },
  );

  it('points only at allowed hosts over https', () => {
    for (const [, build] of builders) {
      const url = new URL(build('x'));
      expect(url.protocol).toBe('https:');
      expect(ALLOWED_HOSTS).toContain(url.host);
    }
  });
});
