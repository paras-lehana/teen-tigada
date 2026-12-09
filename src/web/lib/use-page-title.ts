/**
 * A distinct document title per page, so tabs, history and screen readers say where the reader
 * is (WCAG 2.4.2).
 *
 * Responsibility: set `document.title` while a page is mounted. Boundary: the title text is the
 * page's; the product name comes from core's PRODUCT.
 */
import { useEffect } from 'react';
import { PRODUCT } from '../../core/product.js';

/**
 * Sets the title to "<page> · <product>" while the calling page is mounted.
 * @example
 * usePageTitle('About');
 */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${PRODUCT.name}`;
  }, [title]);
}
