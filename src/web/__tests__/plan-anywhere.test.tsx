/**
 * A plan carried between devices, as the reader sees it: the plan ID bar with its WhatsApp message,
 * opening a plan by its ID in any spelling, by a link (the ID then leaves the address) and from the
 * chat, words for an ID that opens nothing, a change from WhatsApp shown as an undoable edit, and
 * deleting the saved copy. The server is a fetch that keeps one plan.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import { type SavedPlan, sharedPlanSchema } from '../../core/plans/plan-contracts.js';
import { indiaToday } from '../lib/india-time.js';
import { NOT_AN_ID } from '../plans/OpenPlanBox.js';
import { DELETED_NOTICE } from '../plans/PlanIdBar.js';
import { jsonResponse, renderApp } from './helpers.js';
import { eventFixture } from './planner-helpers.js';

const ID = 'TT-7K4M-92QX';
const GONE = { error: { code: 'NOT_FOUND', message: 'We could not find a plan with this ID.' } };

function savedWith(guests: number, rev: number, source: SavedPlan['source'] = 'web'): SavedPlan {
  const event = eventFixture({ guests });
  const plan = workhorseOffline(event, indiaToday());
  const review = { verdict: 'approved' as const, issues: [] };
  const shared = sharedPlanSchema.parse({ event, plan, review, locks: ['venue'] });
  return { id: ID, rev, source, keptUntil: '2027-03-01', shared };
}

let onServer: SavedPlan | undefined;
const sent: string[] = [];

beforeEach(() => {
  onServer = savedWith(300, 1);
  sent.length = 0;
  vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    sent.push(`${method} ${input}`);
    if (!input.startsWith(`/api/plans/${ID}`) || onServer === undefined) {
      return Promise.resolve(jsonResponse(GONE, 404));
    }
    if (method === 'DELETE') {
      onServer = undefined;
      return Promise.resolve(jsonResponse({ deleted: true }));
    }
    const { shared, ...stamp } = onServer;
    const whole = !input.endsWith('/revision') && method === 'GET';
    return Promise.resolve(jsonResponse(whole ? { ...stamp, shared } : stamp));
  });
});

async function openTyped(text: string) {
  const user = userEvent.setup();
  renderApp('/');
  await user.type(screen.getByLabelText('Have a plan ID?'), text);
  await user.click(screen.getByRole('button', { name: 'Open plan' }));
  return user;
}

describe('opening a plan by its ID', () => {
  it('takes any spelling, shows the plan with its locks and its ID', async () => {
    await openTyped('tt 7k4m 92qx');
    expect(await screen.findByRole('heading', { name: 'Your event plan' })).toBeVisible();
    const bar = screen.getByRole('region', { name: 'Carry on anywhere' });
    expect(within(bar).getByText(ID)).toBeVisible();
    expect(await within(bar).findByText('Saved')).toBeVisible();
    const link = within(bar).getByRole('link', { name: /Continue on WhatsApp/ });
    const message = new URL(link.getAttribute('href') ?? '').searchParams.get('text') ?? '';
    expect(message.split('\n')[0]).toBe(`Trishund, open plan ${ID}`);
    expect(message).toContain(`/?plan=${ID}`);
    // WhatsApp's own logo, hidden from screen readers: the words stay the link's name.
    const logo = link.querySelector('svg.whatsapp-logo');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo?.querySelector('.whatsapp-logo__glyph')).not.toBeNull();
    expect(screen.getByRole('button', { name: /^Lock venue/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says what an ID looks like, and when there is no such plan', async () => {
    const user = await openTyped('my plan');
    const field = screen.getByLabelText('Have a plan ID?');
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(expect.stringContaining(NOT_AN_ID)),
    );
    onServer = undefined;
    await user.clear(field);
    await user.type(field, ID);
    await user.click(screen.getByRole('button', { name: 'Open plan' }));
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(expect.stringContaining(GONE.error.message)),
    );
  });

  it('opens from a link, on the plan and on the dashboard', async () => {
    renderApp(`/live?plan=${ID}`);
    expect(await screen.findByRole('heading', { name: 'Event clock' })).toBeVisible();
    expect(sent[0]).toBe(`GET /api/plans/${ID}`);
    expect(screen.getByRole('region', { name: 'Carry on anywhere' })).toBeVisible();
  });
});

describe('the saved copy', () => {
  it('brings in a change from WhatsApp when the reader comes back, with Undo', async () => {
    const user = await openTyped(ID);
    await screen.findByText('Saved');
    onServer = savedWith(350, 2, 'whatsapp');
    document.dispatchEvent(new Event('visibilitychange'));
    expect((await screen.findAllByText(/Edited: Changed on WhatsApp/))[0]).toBeVisible();
    expect(screen.getAllByText('Guests: 300 → 350')[0]).toBeVisible();
    const undo = screen.getAllByRole('button', { name: 'Undo' })[0];
    if (undo === undefined) throw new Error('an edit can be undone');
    await user.click(undo);
    await waitFor(() => expect(sent).toContain(`PUT /api/plans/${ID}`));
  });

  it('is deleted on request, and the plan stays on the page', async () => {
    const user = await openTyped(ID);
    await screen.findByText('Saved');
    await user.click(screen.getByText('How it works, and who can open it'));
    await user.click(screen.getByRole('button', { name: 'Delete it from our server' }));
    expect(await screen.findByText(DELETED_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save it again' })).toBeVisible();
  });
});
