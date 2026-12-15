/**
 * The plan menu and the plan this device keeps: every place is a link in one named menu, the
 * phone's "Go to" button opens and closes it (Escape gives focus back), a place takes focus to its
 * part of the plan or opens its tool, and a saved plan is offered, opened, forgotten and never
 * offered once its day has passed or its entry is damaged.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { TOOLKIT_TABS } from '../../core/schemas/index.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { forgetPlan, savePlan, savedPlan } from '../planner/saved-plan.js';
import { PLACE_GROUPS, labelOfPlace, toolOfPlace } from '../workspace/places.js';
import { LAZY_PART_MS, renderApp, stubFetch } from './helpers.js';
import { eventFixture } from './planner-helpers.js';

const TODAY = indiaToday();
const EVENT = eventFixture();
const SAVED: TrioResult = {
  event: EVENT,
  plan: workhorseOffline(EVENT, TODAY),
  review: { verdict: 'approved', issues: [] },
  today: TODAY,
};

/** The home page with the saved plan opened, as a returning visitor does it. */
async function openSavedPlan(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  savePlan(SAVED);
  stubFetch();
  renderApp('/');
  await user.click(await screen.findByRole('button', { name: 'Open my last plan' }));
  return user;
}

describe('places', () => {
  it('cover the plan, every tool and the event day, each once', () => {
    const places = PLACE_GROUPS.flatMap((group) => group.places);
    expect(new Set(places.map((place) => place.id)).size).toBe(places.length);
    expect(places.flatMap((place) => toolOfPlace(place.id) ?? [])).toEqual([...TOOLKIT_TABS]);
    expect(labelOfPlace('live')).toBe('Live dashboard');
    expect(labelOfPlace(undefined)).toBeUndefined();
  });
});

describe('the plan menu', () => {
  it('opens and closes on a phone, and Escape gives focus back to its button', async () => {
    const user = await openSavedPlan();
    const menu = screen.getByRole('navigation', { name: 'Plan menu' });
    const button = within(menu).getByRole('button', { name: /^Go to/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    await user.click(button);
    await user.click(screen.getByRole('heading', { name: 'Your event plan' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it(
    'goes to a part of the plan, opens a tool and finds the guest QR',
    { timeout: 4 * LAZY_PART_MS },
    async () => {
      const user = await openSavedPlan();
      await screen.findByRole('heading', { name: 'Toolkit' }, { timeout: 2 * LAZY_PART_MS });
      const menu = screen.getByRole('navigation', { name: 'Plan menu' });
      await user.click(within(menu).getByRole('link', { name: 'Budget' }));
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Budget split' })).toHaveFocus();
      });
      await user.click(within(menu).getByRole('link', { name: 'Budget risk' }));
      await waitFor(() => {
        expect(screen.getByRole('tab', { name: 'Budget risk' })).toHaveFocus();
      });
      expect(screen.getByRole('tab', { name: 'Budget risk' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await user.click(within(menu).getByRole('link', { name: 'Guest QR' }));
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Guest QR for the venue' })).toHaveFocus();
      });
    },
  );
});

describe('the plan this device keeps', () => {
  it('is offered by name and forgotten on request', async () => {
    const user = userEvent.setup();
    savePlan(SAVED);
    stubFetch();
    renderApp('/');
    expect(await screen.findByText(/Your last plan is on this device/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Forget it' }));
    expect(screen.queryByText(/Your last plan is on this device/)).toBeNull();
    expect(savedPlan(TODAY)).toBeUndefined();
  });

  it('is checked again when read, and never a sample, a past day or a damaged entry', () => {
    savePlan(SAVED);
    expect(savedPlan(TODAY)).toMatchObject({ event: EVENT, plan: SAVED.plan, today: TODAY });
    expect(savedPlan(addDaysIso(EVENT.date, 1))).toBeUndefined();
    forgetPlan();
    savePlan({ ...SAVED, sample: true });
    expect(savedPlan(TODAY)).toBeUndefined();
    window.localStorage.setItem('teen-tigada:last-plan', '{"event":');
    expect(savedPlan(TODAY)).toBeUndefined();
    window.localStorage.setItem('teen-tigada:last-plan', '{"event":{}}');
    expect(savedPlan(TODAY)).toBeUndefined();
  });
});
