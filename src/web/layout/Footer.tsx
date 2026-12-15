/**
 * The site footer: what the product is, its boundary, and how its AI is used.
 *
 * Responsibility: the contentinfo landmark, with the pitch, the "information, not advice" line and
 * a link to the method page. Boundary: words and a link only; the full boundary (confirm venue
 * rules, permissions and prices locally) and the privacy notes live on AboutPage.
 */
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT } from '../../core/product.js';

export function Footer(): ReactElement {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner container">
        <div>
          <p>
            <strong>{PRODUCT.fullName}</strong>: {PRODUCT.pitch}
          </p>
          <p>
            Information, not advice. The AI drafts; code checks every answer, and each one says who
            wrote it.
          </p>
        </div>
        <div>
          <p>No account needed. Personal numbers are hidden before any text reaches the AI.</p>
          <Link to="/about">How it works</Link>
        </div>
      </div>
    </footer>
  );
}
