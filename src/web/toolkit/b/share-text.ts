/**
 * The toolkit's outward text: poster copy, the sponsor email, Google Form questions, a mailto
 * link and a task's calendar file.
 *
 * Responsibility: turn core's event kit and tasks into the exact text a host pastes or opens
 * elsewhere: plain lines for the poster and the email, numbered questions for Google Forms, an
 * email link with the subject and body filled in, and an all-day calendar event (iCalendar,
 * RFC 5545) on a task's due date as a data link, so no object URL or server is needed.
 * Boundary: pure strings; the words inside come from core (tools/event-kit.ts, tools/tasks.ts).
 */
import { PRODUCT } from '../../../core/product.js';
import type { EventDetails } from '../../../core/schemas/index.js';
import type { EventKit, FieldType, PosterCopy } from '../../../core/tools/event-kit.js';
import { indianDate } from '../../../core/tools/plan-words.js';
import { type EventTask, reminderText } from '../../../core/tools/tasks.js';
import { addDaysIso } from '../../../core/dates.js';

/** Google Forms' own names for the question type each registration field needs. */
export const FORM_QUESTION_KINDS: Readonly<Record<FieldType, string>> = {
  text: 'Short answer',
  phone: 'Short answer (phone number)',
  email: 'Short answer (email)',
  number: 'Short answer (number)',
  choice: 'Multiple choice',
};

/** iCalendar lines end in CRLF (RFC 5545 section 3.1). */
const ICS_LINE_END = '\r\n';
/** Lines over 75 octets are folded; 60 characters keeps a line of rupee signs and quotes under it. */
const ICS_FOLD_CHARS = 60;
/** iCalendar's escapes for text values (RFC 5545 section 3.3.11). */
const ICS_ESCAPES: Readonly<Record<string, string>> = {
  '\\': '\\\\',
  ';': '\\;',
  ',': '\\,',
  '\n': '\\n',
};

/**
 * The poster as plain lines, for a designer or a WhatsApp status.
 * @example
 * posterText(kit.poster).split('\n')[0]; // 'Code Sprint'
 */
export function posterText(poster: PosterCopy): string {
  return [poster.headline, poster.subline, '', ...poster.details, '', poster.cta].join('\n');
}

/**
 * The sponsor email with its subject on top, ready to paste into any mail app.
 * @example
 * emailText(kit.sponsorEmail).startsWith('Subject: Sponsor'); // true
 */
export function emailText(email: EventKit['sponsorEmail']): string {
  return `Subject: ${email.subject}\n\n${email.body}`;
}

/**
 * A mailto link that opens the reader's mail app with the subject and body filled in.
 * @example
 * mailtoLink(kit.sponsorEmail); // 'mailto:?subject=Sponsor%20…&body=Dear%20…'
 */
export function mailtoLink(email: EventKit['sponsorEmail']): string {
  return `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
}

/**
 * The registration form as numbered questions to type into Google Forms.
 * @example
 * googleFormText(kit.registration).split('\n')[3]; // '1. Full name'
 */
export function googleFormText(registration: EventKit['registration']): string {
  const questions = registration.fields.map((field, index) => {
    const need = field.required ? 'required' : 'optional';
    const choices = field.options === undefined ? '' : `: ${field.options.join(' / ')}`;
    return `${String(index + 1)}. ${field.label}\n   ${FORM_QUESTION_KINDS[field.type]}, ${need}${choices}`;
  });
  const closes = `Responses close on ${indianDate(registration.closesOn)}.`;
  return [registration.title, closes, '', ...questions].join('\n');
}

function icsText(value: string): string {
  return value.replace(/[\\;,\n]/g, (char) => ICS_ESCAPES[char] ?? char);
}

function icsFolded(line: string): string {
  const chars = Array.from(line);
  const parts: string[] = [];
  for (let at = 0; at < chars.length; at += ICS_FOLD_CHARS) {
    parts.push(chars.slice(at, at + ICS_FOLD_CHARS).join(''));
  }
  return parts.join(`${ICS_LINE_END} `);
}

/** 2026-12-14T07:30:00.000Z as 20261214T073000Z. */
function icsStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
}

/**
 * A task as an all-day calendar event on its due date, as a `data:` link to download.
 * @example
 * taskCalendarLink(task, event, new Date()); // 'data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR…'
 */
export function taskCalendarLink(task: EventTask, event: EventDetails, now: Date): string {
  const day = task.due.replaceAll('-', '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${PRODUCT.name}//Tasks//EN`,
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${task.id}-${day}-${event.date.replaceAll('-', '')}@${PRODUCT.slug}`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART;VALUE=DATE:${day}`,
    `DTEND;VALUE=DATE:${addDaysIso(task.due, 1).replaceAll('-', '')}`,
    `SUMMARY:${icsText(task.title)}`,
    `DESCRIPTION:${icsText(reminderText(task, event))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const ics = `${lines.map(icsFolded).join(ICS_LINE_END)}${ICS_LINE_END}`;
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}
