/**
 * The site header: brand mark and link, main navigation, the demo tour button, the theme picker
 * and the toran.
 *
 * Responsibility: the banner landmark on every page, with the three-dot brand mark (one dot per
 * agent) and the marigold garland strip under it (both decoration, aria-hidden). NavLink marks the
 * current page with aria-current, so it is announced and underlined, not only coloured. Under
 * 480 px "Home" and "About" step aside (the brand links home, the footer to About) so the name,
 * the event-day dashboard and the two buttons fit on one row. Boundary: add a page by
 * adding a row to NAV_ITEMS and a route in App.tsx.
 */
import type { ReactElement } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { PRODUCT } from '../../core/product.js';
import { ThemePicker } from '../theme/ThemePicker.js';
import { TourButton } from '../tour/TourButton.js';

const NAV_ITEMS = [
  { to: '/', label: 'Home', className: 'site-nav__spare' },
  { to: '/live', label: 'Event day', className: undefined },
  { to: '/about', label: 'About', className: 'site-nav__spare' },
] as const;

export function Header(): ReactElement {
  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Link to="/" className="brand">
          <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <line x1="16" y1="6" x2="6" y2="25" />
            <line x1="6" y1="25" x2="26" y2="25" />
            <line x1="26" y1="25" x2="16" y2="6" />
            <circle className="brand__dot--mastermind" cx="16" cy="6" r="5" />
            <circle className="brand__dot--workhorse" cx="6" cy="25" r="5" />
            <circle className="brand__dot--advocate" cx="26" cy="25" r="5" />
          </svg>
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
        <TourButton />
        <ThemePicker />
      </div>
      <div className="toran" aria-hidden="true" />
    </header>
  );
}
