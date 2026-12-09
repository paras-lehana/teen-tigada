/**
 * The 404 page for any address the app does not know.
 *
 * Responsibility: say plainly that the page does not exist and give one clear way home.
 * Boundary: client-side only; the server answers unknown page paths with the app shell, and
 * unknown /api paths with a JSON 404.
 */
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../lib/use-page-title.js';

export function NotFoundPage(): ReactElement {
  usePageTitle('Page not found');
  return (
    <div className="stack reading">
      <h1>Page not found</h1>
      <p>There is no page at this address. The link may be old or have a typo.</p>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </div>
  );
}
