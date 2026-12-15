/**
 * Each page's head for search engines and link previews: the meta description the browser shows
 * after a visit, and the values the build-time prerender collects to write into the served HTML.
 */
import { render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PRODUCT, SITE_URL } from '../../core/product.js';
import { App } from '../App.js';
import { type PageMeta, PageMetaContext, usePageTitle } from '../lib/use-page-title.js';
import { HEALTH_REPLY, LAZY_PART_MS, jsonResponse, stubFetch } from './helpers.js';

/** Search results cut a description at about this many characters. */
const DESCRIPTION_MAX = 160;
/** Shorter than this, a description says too little to be worth a search result's snippet. */
const DESCRIPTION_MIN = 70;

let meta: HTMLMetaElement;

beforeEach(() => {
  meta = document.createElement('meta');
  meta.name = 'description';
  document.head.append(meta);
});

afterEach(() => {
  meta.remove();
});

describe('usePageTitle', () => {
  it('sets the page’s own description, and the product pitch for a page without one', () => {
    renderHook(() => {
      usePageTitle('About', '/about', 'How it works.');
    });
    expect(meta.content).toBe('How it works.');
    renderHook(() => {
      usePageTitle('Page not found');
    });
    expect(meta.content).toBe(PRODUCT.pitch);
  });
});

describe('the prerender’s page head', () => {
  it.each(['/', '/about'])(
    'collects %s’s title, address and a snippet-sized description',
    async (path) => {
      // Each page may ask for the AI set-up once or twice; each answer is its own Response.
      stubFetch(...Array.from({ length: 3 }, () => jsonResponse(HEALTH_REPLY)));
      const collected: PageMeta[] = [];
      render(
        <PageMetaContext value={(head) => collected.push(head)}>
          <MemoryRouter initialEntries={[path]}>
            <App />
          </MemoryRouter>
        </PageMetaContext>,
      );
      // The about page loads lazily; its heading shows once it has rendered.
      await screen.findByRole('heading', { level: 1 }, { timeout: LAZY_PART_MS });
      const head = collected.at(-1);
      expect(head?.url).toBe(`${SITE_URL}${path}`);
      expect(head?.title).toMatch(new RegExp(` · ${PRODUCT.fullName}$`));
      expect(head?.description).not.toBe(PRODUCT.pitch);
      expect(head?.description.length).toBeGreaterThanOrEqual(DESCRIPTION_MIN);
      expect(head?.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    },
  );
});
