/**
 * "Trishund everywhere": the links to the product's own subdomains (demo film, WhatsApp bot,
 * chat, product page).
 *
 * Responsibility: one labelled navigation list, drawn inline in the header on wide screens and as
 * a slim row under the header on phones and tablets (the phone header row is already full); CSS
 * shows one of the two. WhatsApp carries its own logo. Boundary: plain links that leave the app;
 * every feature they lead to also stays on the main site.
 */
import type { ReactElement } from 'react';
import { SUBDOMAIN_LINKS } from '../../core/product.js';
import { WhatsAppLogo } from '../components/WhatsAppLogo.js';

export interface EverywhereNavProps {
  /** Inline in the header (wide screens) or the row under it (narrow screens). */
  readonly variant: 'header' | 'strip';
}

export function EverywhereNav({ variant }: EverywhereNavProps): ReactElement {
  return (
    <nav className={`everywhere everywhere--${variant} no-print`} aria-label="Trishund everywhere">
      <ul className="plain-list">
        {SUBDOMAIN_LINKS.map((link) => (
          <li key={link.key}>
            <a className={`everywhere__link everywhere__link--${link.key}`} href={link.href}>
              {link.key === 'whatsapp' ? <WhatsAppLogo /> : null}
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
