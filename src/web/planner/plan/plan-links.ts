/**
 * The plan's outward links: Google Calendar and WhatsApp.
 *
 * Responsibility: the "Add to Google Calendar" link for the event day (first start to last end of
 * the schedule, all-day when the schedule gives no same-day span) and the "Share on WhatsApp"
 * link, both from core's key-free link builders. Boundary: pure; opening a link is the reader's
 * click on a normal anchor.
 */
import { PRODUCT } from '../../../core/product.js';
import {
  calendarTemplateLink,
  whatsappShareLink,
} from '../../../core/integrations/google-links.js';
import { EVENT_TYPE_LABELS } from '../labels.js';
import type { TrioResult } from '../orchestrate.js';
import { scheduleSpan, sortedSchedule } from './plan-view-model.js';
import { shareSummary } from './plan-text.js';

/**
 * Google Calendar's "add event" link for the event day.
 * @example
 * calendarLink(result); // 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=…'
 */
export function calendarLink(result: TrioResult): string {
  const { event, plan } = result;
  const span = scheduleSpan(plan);
  return calendarTemplateLink({
    title: `${EVENT_TYPE_LABELS[event.eventType]} (${PRODUCT.name} plan)`,
    isoDate: event.date,
    details: sortedSchedule(plan)
      .map((item) => `${item.start} ${item.title}`)
      .join('\n'),
    ...(span ?? {}),
  });
}

/**
 * The WhatsApp share link with the short summary filled in.
 * @example
 * whatsappLink(result); // 'https://wa.me/?text=College%20fest%20on%20…'
 */
export function whatsappLink(result: TrioResult): string {
  return whatsappShareLink(shareSummary(result));
}
