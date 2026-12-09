/**
 * Google and WhatsApp deep links that need no API key, no script and no billing.
 *
 * Responsibility: build the URLs behind "Add to Calendar", "Open in Maps", "Email this" (Gmail,
 * with a mailto: fallback), "Watch how" (YouTube search) and "Share on WhatsApp". Every value is
 * URL-encoded and every link is capped at MAX_LINK_CHARS by trimming the free text, never by
 * cutting an escape sequence or half an emoji. Boundary: URL construction only; no network, no
 * keys, and only the text the user chose to share.
 */
import { INDIA_TIME_ZONE, addDaysIso } from '../dates.js';
import { hhmmSchema, isoDateSchema } from '../schemas/common.js';
import { MAX_LINK_CHARS, MAX_LINK_TITLE_CHARS } from '../schemas/limits.js';
import { ELLIPSIS } from '../text.js';

const CALENDAR_BASE = 'https://calendar.google.com/calendar/render';
const MAPS_SEARCH_BASE = 'https://www.google.com/maps/search/';
const GMAIL_BASE = 'https://mail.google.com/mail/';
const YOUTUBE_BASE = 'https://www.youtube.com/results';
const WHATSAPP_BASE = 'https://wa.me/';

/** Each trimming pass keeps 90% of the remaining text until the link fits. */
const TRIM_RATIO = 0.9;
const REPLACEMENT_CHARACTER = '\u{FFFD}';

/** A calendar event; with both times it is timed (India time), otherwise all-day. */
export interface CalendarEventInput {
  readonly title: string;
  readonly isoDate: string;
  readonly details: string;
  readonly start?: string;
  readonly end?: string;
}

/** A pre-filled email. */
export interface MailInput {
  readonly to?: string;
  readonly subject: string;
  readonly body: string;
}

/** A surrogate half without its partner would make encodeURIComponent throw. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Well-formed text cut to `max` whole characters (never half an emoji). */
function clip(text: string, max: number): string {
  return Array.from(text.replace(LONE_SURROGATE, REPLACEMENT_CHARACTER).trim())
    .slice(0, max)
    .join('');
}

/** `dates=` value for a calendar day (20261119), or undefined for an invalid date. */
function compactDate(isoDate: string): string | undefined {
  return isoDateSchema.safeParse(isoDate).success ? isoDate.replaceAll('-', '') : undefined;
}

/** Floating local time, 20261119T150000. */
function compactTime(day: string, hhmm: string): string {
  return `${day}T${hhmm.replace(':', '')}00`;
}

/** The `dates=` range of an event, all-day (end exclusive) or timed; undefined for a bad date. */
function eventRange(input: CalendarEventInput): string | undefined {
  const day = compactDate(input.isoDate);
  if (day === undefined) return undefined;
  const { start, end } = input;
  const timed =
    start !== undefined &&
    end !== undefined &&
    hhmmSchema.safeParse(start).success &&
    hhmmSchema.safeParse(end).success;
  // India has no daylight saving, so a timed event carries the zone instead of a UTC offset.
  if (timed) return `${compactTime(day, start)}/${compactTime(day, end)}&ctz=${INDIA_TIME_ZONE}`;
  return `${day}/${addDaysIso(input.isoDate, 1).replaceAll('-', '')}`;
}

/**
 * A URL from fixed parts plus one free-text parameter, trimming that text (by whole characters,
 * with an ellipsis) until the URL fits the cap.
 */
function fitLink(prefix: string, text: string): string {
  // One pass when the text fits; otherwise a few 10% trims, never one per character.
  let chars = Array.from(clip(text, MAX_LINK_CHARS));
  let candidate = chars.join('');
  while (
    chars.length > 0 &&
    prefix.length + encodeURIComponent(candidate).length > MAX_LINK_CHARS
  ) {
    chars = chars.slice(0, Math.floor(chars.length * TRIM_RATIO));
    candidate = `${chars.join('').trimEnd()}${ELLIPSIS}`;
  }
  return `${prefix}${encodeURIComponent(candidate)}`;
}

/**
 * Google Calendar "add event" link; timed when `start` and `end` are valid, otherwise all-day.
 * An invalid date still yields a usable link, just without a pre-filled date.
 * @example
 * calendarTemplateLink({ title: 'Call', isoDate: '2026-11-19', start: '15:00', end: '15:45', details: 'Agenda' });
 * // 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=Call&dates=20261119T150000/20261119T154500&ctz=Asia/Kolkata&details=Agenda'
 */
export function calendarTemplateLink(input: CalendarEventInput): string {
  const range = eventRange(input);
  const head = [
    'action=TEMPLATE',
    `text=${encodeURIComponent(clip(input.title, MAX_LINK_TITLE_CHARS))}`,
    ...(range === undefined ? [] : [`dates=${range}`]),
  ].join('&');
  return fitLink(`${CALENDAR_BASE}?${head}&details=`, input.details);
}

/**
 * Google Maps search link (Maps URLs API, no key).
 * @example
 * mapsSearchLink('public library near me'); // 'https://www.google.com/maps/search/?api=1&query=public%20library%20near%20me'
 */
export function mapsSearchLink(query: string): string {
  return fitLink(`${MAPS_SEARCH_BASE}?api=1&query=`, query);
}

/**
 * Gmail compose link with recipient, subject and body pre-filled; the body is trimmed to fit.
 * @example
 * gmailComposeLink({ subject: 'Notes', body: 'Namaste' });
 * // 'https://mail.google.com/mail/?view=cm&fs=1&su=Notes&body=Namaste'
 */
export function gmailComposeLink(input: MailInput): string {
  const to =
    input.to === undefined ? '' : `&to=${encodeURIComponent(clip(input.to, MAX_LINK_TITLE_CHARS))}`;
  const subject = `&su=${encodeURIComponent(clip(input.subject, MAX_LINK_TITLE_CHARS))}`;
  return fitLink(`${GMAIL_BASE}?view=cm&fs=1${to}${subject}&body=`, input.body);
}

/**
 * mailto: fallback for mail apps other than Gmail.
 * @example
 * mailtoLink({ subject: 'Hi', body: 'Namaste' }); // 'mailto:?subject=Hi&body=Namaste'
 */
export function mailtoLink(input: MailInput): string {
  const to = input.to === undefined ? '' : encodeURIComponent(clip(input.to, MAX_LINK_TITLE_CHARS));
  const subject = encodeURIComponent(clip(input.subject, MAX_LINK_TITLE_CHARS));
  return fitLink(`mailto:${to}?subject=${subject}&body=`, input.body);
}

/**
 * YouTube search link for a how-to (no embed, no key).
 * @example
 * youtubeSearchLink('how to file ITR-1'); // 'https://www.youtube.com/results?search_query=how%20to%20file%20ITR-1'
 */
export function youtubeSearchLink(query: string): string {
  return fitLink(`${YOUTUBE_BASE}?search_query=`, query);
}

/**
 * WhatsApp share link (wa.me) with the message pre-filled; the user picks the chat.
 * @example
 * whatsappShareLink('See you at 6'); // 'https://wa.me/?text=See%20you%20at%206'
 */
export function whatsappShareLink(text: string): string {
  return fitLink(`${WHATSAPP_BASE}?text=`, text);
}
