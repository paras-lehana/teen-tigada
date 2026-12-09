/**
 * The site footer: what the product is, its boundary, and how its AI is used.
 *
 * Responsibility: the contentinfo landmark, with the pitch, the "information, not advice" line and
 * a link to the method page. Boundary: words only; the product's boundary is that a plan is
 * information to confirm locally (venue rules, permissions, prices), not advice, and the method
 * page explains the checks and the privacy in full.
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
            <strong>{PRODUCT.name}</strong>: {PRODUCT.pitch}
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
