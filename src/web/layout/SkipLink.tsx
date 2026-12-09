/**
 * The skip link: the first Tab stop on every page, straight to the main content (WCAG 2.4.1).
 *
 * Responsibility: hidden until focused, then on top of the header. Boundary: the target id comes
 * from ELEMENT_IDS, which Layout gives to <main>.
 */
import type { ReactElement } from 'react';
import { ELEMENT_IDS } from '../lib/element-ids.js';

export function SkipLink(): ReactElement {
  return (
    <a className="skip-link" href={`#${ELEMENT_IDS.main}`}>
      Skip to main content
    </a>
  );
}
