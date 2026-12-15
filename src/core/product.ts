/**
 * Product identity: the one place the product's name, slug and pitch live.
 *
 * Responsibility: every page title, share text, file name and the model's system rules read these
 * values, so they always agree. Boundary: constants only; no logic.
 */

/** Name, full name, file-name slug and one-line pitch, exactly as the README and the page titles show them. */
export const PRODUCT = {
  name: 'Trishund AI',
  fullName: 'Trishund AI - Event Manager',
  slug: 'trishund',
  pitch:
    'Three AI agents plan your event together and check each other, so the schedule, budget split and checklist come out right.',
} as const;

/**
 * The prefix of everything the site keeps in the browser (theme, chat, last plan, task ticks).
 * It keeps the product's first name, so nothing a visitor saved before the rename is lost.
 */
export const STORAGE_PREFIX = 'teen-tigada';

/**
 * The pages the web app has. The server answers these with the shell and status 200, and any
 * other page path with the same shell (which renders the not-found page) and status 404.
 */
export const PAGE_PATHS: readonly string[] = ['/', '/about', '/passport', '/live', '/guest'];

/** The public address search engines should index; the lehana.in and aidhunik.com names serve the same app. */
export const SITE_URL = 'https://trishund.in';

/**
 * The product's own subdomains, linked from the header: the demo film, the product page, the
 * WhatsApp bot and the chat. Every feature also stays on the main site.
 */
export const SUBDOMAIN_LINKS = [
  { key: 'demo', label: 'Demo', href: 'https://demo.trishund.in' },
  { key: 'whatsapp', label: 'WhatsApp', href: 'https://whatsapp.trishund.in' },
  { key: 'chat', label: 'Chat', href: 'https://chat.trishund.in' },
  { key: 'about', label: 'About', href: 'https://about.trishund.in' },
] as const;

/** The logo's elephant head (Ganpati with three trunks), square, on its navy ground. */
export const BRAND_MARK = '/brand/trishund-mark.webp';
