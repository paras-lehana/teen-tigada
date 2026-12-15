/**
 * A distinct document title per page, so tabs, history and screen readers say where the reader
 * is (WCAG 2.4.2), plus the page's canonical address and summary for search engines.
 *
 * Responsibility: set `document.title`, the meta description (the page's own, else the product's
 * pitch) and, for a real page, point the canonical link at its address on the main domain (so the
 * aidhunik.com mirror is not indexed twice). While the build prerenders a page, hand the same
 * values to the PageMetaContext collector, which writes them into that page's HTML head (effects
 * never run there). Boundary: the title text, path and description are the page's; the product
 * name and address come from core's product.ts; the not-found page passes no path (its 404 status
 * already keeps it out of search).
 */
import { createContext, useContext, useEffect } from 'react';
import { PRODUCT, SITE_URL } from '../../core/product.js';

/** What a page tells search engines and link previews. */
export interface PageMeta {
  /** The full document title: "<page> · <product>". */
  readonly title: string;
  readonly description: string;
  /** The canonical address, absent on the not-found page. */
  readonly url?: string;
}

/**
 * Receives each page's head values while it renders. Only the build-time prerender (vite.config.ts)
 * provides one; in the browser it is null and the effect in usePageTitle does the work.
 */
export const PageMetaContext = createContext<((meta: PageMeta) => void) | null>(null);

/**
 * Sets the title to "<page> · <product's full name>", the meta description and, with a `path`, the canonical
 * link.
 * @example
 * usePageTitle('About', '/about', 'How the three agents check each other.');
 */
export function usePageTitle(title: string, path?: string, description?: string): void {
  const collect = useContext(PageMetaContext);
  const fullTitle = `${title} · ${PRODUCT.fullName}`;
  const summary = description ?? PRODUCT.pitch;
  const url = path === undefined ? undefined : `${SITE_URL}${path}`;
  collect?.({ title: fullTitle, description: summary, ...(url === undefined ? {} : { url }) });
  useEffect(() => {
    document.title = fullTitle;
    document.querySelector('meta[name="description"]')?.setAttribute('content', summary);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical !== null && url !== undefined) canonical.href = url;
  }, [fullTitle, summary, url]);
}
