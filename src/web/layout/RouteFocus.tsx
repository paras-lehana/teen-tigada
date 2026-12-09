/**
 * Where focus goes after a page change, for keyboard and screen-reader users.
 *
 * Responsibility: after client-side navigation, scroll to the top and focus the new page's h1 (or
 * <main> when a page has none), so the page change is announced (WCAG 2.4.3). Boundary: the first
 * load is left to the browser, and focus already inside <main> (a page that placed it) is kept.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { ELEMENT_IDS } from '../lib/element-ids.js';

export function RouteFocus(): null {
  const { pathname } = useLocation();
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    const before = previousPath.current;
    previousPath.current = pathname;
    const main = document.getElementById(ELEMENT_IDS.main);
    if (main === null || before === null || before === pathname) return;
    const active = document.activeElement;
    if (active !== null && active !== main && main.contains(active)) return;
    const target = main.querySelector<HTMLElement>('h1') ?? main;
    // A heading only takes focus from code with tabindex="-1" (it stays out of the Tab order).
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    window.scrollTo(0, 0);
    target.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
