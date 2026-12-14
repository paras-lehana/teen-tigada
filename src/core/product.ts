/**
 * Product identity: the one place the product's name, slug and pitch live.
 *
 * Responsibility: every page title, share text, file name and the model's system rules read these
 * values, so they always agree. Boundary: constants only; no logic.
 */

/** Name, URL slug and one-line pitch, exactly as the README and the page titles show them. */
export const PRODUCT = {
  name: 'Teen Tigada',
  slug: 'teen-tigada',
  pitch:
    'Three AI agents plan your event together and check each other, so the schedule, budget split and checklist come out right.',
} as const;

/**
 * The pages the web app has. The server answers these with the shell and status 200, and any
 * other page path with the same shell (which renders the not-found page) and status 404.
 */
export const PAGE_PATHS: readonly string[] = ['/', '/about', '/passport', '/live', '/guest'];

/** The public address search engines should index; the aidhunik.com mirror points here. */
export const SITE_URL = 'https://teen-tigada.lehana.in';
