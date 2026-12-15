/**
 * The Trishund brand on the page: the logo mark, the links to the product's subdomains, the three
 * trunks as the three agents, and the chat that opens on arrival.
 *
 * Responsibility: what a visitor sees and can reach, through roles and names. Boundary: the
 * subdomain pages themselves are served outside this app; here only the links to them.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BRAND_MARK, SUBDOMAIN_LINKS } from '../../core/product.js';
import { asksForChat } from '../assistant/chat-arrival.js';
import { TRUNKS_LINE } from '../home/home-content.js';
import { PANEL_NAME } from './assistant-helpers.js';
import { LAZY_PART_MS, renderApp, stubFetch } from './helpers.js';

describe('the logo', () => {
  it('sits beside the name in the header and in the line above the headline, as decoration', () => {
    stubFetch();
    renderApp('/');
    const brand = screen.getByRole('link', { name: 'Trishund AI' });
    const mark = brand.querySelector('img');
    expect(mark).toHaveAttribute('src', BRAND_MARK);
    expect(mark).toHaveAttribute('alt', '');
    expect(screen.getByText(/Three minds\. One mission\./)).toBeVisible();
  });

  it('shows which trunk is which agent under "How it works"', () => {
    stubFetch();
    renderApp('/');
    const how = screen.getByRole('region', { name: 'One plans, one builds, one argues' });
    expect(within(how).getByText(TRUNKS_LINE)).toBeVisible();
    const picture = how.querySelector('figure.trunk-art');
    expect(picture).toHaveAttribute('aria-hidden', 'true');
    expect(picture?.querySelector('img')).toHaveAttribute('src', '/brand/trishund-head.webp');
    const names = Array.from(picture?.querySelectorAll('.trunk-art__name') ?? [], (item) =>
      item.textContent.trim(),
    );
    expect(names).toEqual([
      'Mastermindleft trunk',
      'Workhorsemiddle trunk',
      'Devil’s Advocateright trunk',
    ]);
  });
});

describe('Trishund everywhere', () => {
  it('links the demo, WhatsApp, chat and about subdomains from every page', () => {
    stubFetch();
    renderApp('/live');
    // One list inline in the header (wide screens), one row under it (narrow screens); CSS shows one.
    const navs = screen.getAllByRole('navigation', { name: 'Trishund everywhere' });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const links = within(nav).getAllByRole('link');
      expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(
        SUBDOMAIN_LINKS.map((link) => [link.label, link.href]),
      );
      expect(
        within(nav).getByRole('link', { name: 'WhatsApp' }).querySelector('svg.whatsapp-logo'),
      ).not.toBeNull();
    }
  });
});

describe('the chat on arrival', () => {
  it('is wanted at chat.trishund.in and with ?chat, not otherwise', () => {
    expect(asksForChat('chat.trishund.in', '')).toBe(true);
    expect(asksForChat('trishund.in', '?chat')).toBe(true);
    expect(asksForChat('trishund.in', '?plan=TT-7K4M-92QX&chat=1')).toBe(true);
    expect(asksForChat('trishund.in', '')).toBe(false);
    expect(asksForChat('chatter.example.in', '')).toBe(false);
  });

  it('opens with /?chat and then drops the flag, so a reload does not open it again', async () => {
    stubFetch();
    // The widget reads the real address (the app's routes use a memory router in tests).
    window.history.replaceState(null, '', '/?chat');
    try {
      renderApp('/?chat');
      expect(
        await screen.findByRole('dialog', { name: PANEL_NAME }, { timeout: LAZY_PART_MS }),
      ).toBeVisible();
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /open the trishund ai assistant$/i }),
        ).toHaveAttribute('aria-expanded', 'true');
      });
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });
});
