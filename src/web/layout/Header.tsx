/**
 * The site header: brand mark and link, main navigation, the product's subdomains, the demo tour
 * button, the theme picker and the toran.
 *
 * Responsibility: the banner landmark on every page, with the logo's elephant head (Ganpati with
 * three trunks, one per agent) beside the name and the marigold garland strip under it (both
 * decoration). NavLink marks the current page with aria-current, so it is announced and
 * underlined, not only coloured. Under 480 px "Home" and "How it works" step aside (the brand
 * links home, the footer to How it works) so the name, the event-day dashboard and the two buttons
 * fit on one row; the subdomain links sit inline only on wide screens (Layout draws them under the
 * header elsewhere). Boundary: add a page by adding a row to NAV_ITEMS and a route in App.tsx.
 */
import type { ReactElement } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BRAND_MARK, PRODUCT } from '../../core/product.js';
import { ThemePicker } from '../theme/ThemePicker.js';
import { TourButton } from '../tour/TourButton.js';
import { EverywhereNav } from './EverywhereNav.js';

const NAV_ITEMS = [
  { to: '/', label: 'Home', className: 'site-nav__spare' },
  { to: '/live', label: 'Event day', className: undefined },
  { to: '/about', label: 'How it works', className: 'site-nav__spare' },
] as const;

export function Header(): ReactElement {
  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Link to="/" className="brand">
          <img className="brand__mark" src={BRAND_MARK} width="40" height="40" alt="" />
          {PRODUCT.name}
        </Link>
        <nav className="site-nav" aria-label="Main">
          <ul className="plain-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.to} className={item.className}>
                <NavLink to={item.to} end={item.to === '/'}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <EverywhereNav variant="header" />
        <TourButton />
        <ThemePicker />
      </div>
      <div className="toran" aria-hidden="true" />
    </header>
  );
}
