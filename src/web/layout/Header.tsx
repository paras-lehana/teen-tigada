/**
 * The site header: brand link, main navigation and the theme toggle.
 *
 * Responsibility: the banner landmark on every page. NavLink marks the current page with
 * aria-current, so it is announced and underlined, not only coloured. Boundary: add a page by
 * adding a row to NAV_ITEMS and a route in App.tsx.
 */
import type { ReactElement } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { PRODUCT } from '../../core/product.js';
import { ThemeToggle } from './ThemeToggle.js';

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
] as const;

export function Header(): ReactElement {
  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <Link to="/" className="brand">
          {PRODUCT.name}
        </Link>
        <nav className="site-nav" aria-label="Main">
          <ul className="plain-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.to === '/'}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
