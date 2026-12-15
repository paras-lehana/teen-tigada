/**
 * The demo tour, driven the way a visitor uses it: start it, move through it, leave it, and let
 * it fill a sample, run the three agents, wait for the plan and open each tool.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRIO_PATHS } from '../planner/api.js';
import { TOUR_LABEL, TOUR_STEPS, WAITING_TITLE } from '../tour/tour-steps.js';
import { clearPageApis, stubPageApis } from './assistant-helpers.js';
import { HEALTH_REPLY, LAZY_PART_MS, jsonResponse, renderApp, stubFetch } from './helpers.js';
import { advocateReply, mastermindReply, workhorseReply } from './planner-helpers.js';

const FIRST = 'Teen Tigada in two minutes';
const STEP_COUNT = TOUR_STEPS.length;

beforeEach(stubPageApis);
afterEach(clearPageApis);

function card(title: string): HTMLElement {
  return screen.getByRole('dialog', { name: title });
}

/** The first step's card, once the tour's lazily loaded code has drawn it. */
function firstCard(): Promise<HTMLElement> {
  return screen.findByRole('dialog', { name: FIRST }, { timeout: LAZY_PART_MS });
}

async function next(user: UserEvent, times = 1): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await user.click(screen.getByRole('button', { name: /^(Next|Waiting for the plan…)$/ }));
  }
}

/** The trio's replies by route; the Mastermind's waits until `release` is called. */
function stubTrio(): {
  readonly fetchMock: ReturnType<typeof vi.fn>;
  readonly release: () => void;
} {
  let release = (): void => undefined;
  const held = new Promise<Response>((resolve) => {
    release = () => {
      resolve(jsonResponse(mastermindReply()));
    };
  });
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (path === TRIO_PATHS.mastermind) return held;
    if (path === TRIO_PATHS.workhorse) return Promise.resolve(jsonResponse(workhorseReply()));
    if (path === TRIO_PATHS.advocate) {
      return Promise.resolve(jsonResponse(advocateReply('approved', [])));
    }
    return Promise.resolve(jsonResponse(HEALTH_REPLY));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, release };
}

describe('the demo tour', () => {
  it('starts from the header, moves with Next and Back, and Escape ends it', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    const button = screen.getByRole('button', { name: TOUR_LABEL });
    await user.click(button);

    const first = await firstCard();
    expect(first).toHaveTextContent(`Demo tour · step 1 of ${String(STEP_COUNT)}`);
    expect(screen.getByRole('heading', { name: FIRST })).toHaveFocus();
    expect(within(first).queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    await next(user);
    expect(card('One plans, one builds, one argues')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(card(FIRST)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: FIRST })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('ends from its own button too', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: TOUR_LABEL }));
    await firstCard();
    await user.click(screen.getByRole('button', { name: 'End the tour' }));
    expect(screen.queryByRole('dialog', { name: FIRST })).not.toBeInTheDocument();
  });

  it('fills a sample, runs the agents, waits for the plan, then opens each tool', async () => {
    const { fetchMock, release } = stubTrio();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: /take the 2-minute demo tour/i }));
    await firstCard();
    await next(user, 2);
    expect(card('Your event in four answers')).toHaveTextContent('college fest sample');
    expect(screen.getByLabelText('Number of guests')).toHaveValue('300');

    await next(user);
    await waitFor(() => {
      expect(fetchMock.mock.calls.map((call) => String(call[0]))).toContain(TRIO_PATHS.mastermind);
    });
    // The spotlight's scroll to the team room comes after the planner's own scroll to the form.
    const scrolled = vi.mocked(Element.prototype.scrollIntoView).mock.contexts;
    expect(scrolled.at(-1)).toHaveAttribute('data-tour', 'team');
    await next(user, 5);
    const waiting = card(WAITING_TITLE);
    const wait = within(waiting).getByRole('button', { name: 'Waiting for the plan…' });
    expect(wait).toHaveAttribute('aria-disabled', 'true');
    await user.click(wait);
    expect(card(WAITING_TITLE)).toHaveTextContent(`step 9 of ${String(STEP_COUNT)}`);

    release();
    expect(await screen.findByRole('dialog', { name: 'The checked plan' })).toBeInTheDocument();
    // The toolkit loads lazily; a person reads this step while it does, so the test waits too.
    await screen.findByRole('tablist', { name: 'Toolkit tools' }, { timeout: LAZY_PART_MS });
    await next(user);
    expect(card('Everything in one menu')).toBeInTheDocument();
    await next(user);
    expect(card('What if')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'What if' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await next(user);
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Plan B drill' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
    await next(user, STEP_COUNT - 12);
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.queryByRole('dialog', { name: 'Your turn' })).not.toBeInTheDocument();
  });

  it('starts by itself from a shared /?tour link', async () => {
    stubFetch();
    renderApp('/?tour');
    expect(await firstCard()).toBeInTheDocument();
  });

  it('goes home first when started from another page', async () => {
    stubFetch(jsonResponse(HEALTH_REPLY));
    const user = userEvent.setup();
    renderApp('/about');
    await user.click(await screen.findByRole('button', { name: TOUR_LABEL }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /plan your event with/i }),
    ).toBeInTheDocument();
    expect(await firstCard()).toBeInTheDocument();
  });

  it('uses a plan already on the page instead of replacing it', async () => {
    const { fetchMock, release } = stubTrio();
    release();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Birthday party' }));
    await user.click(screen.getByRole('button', { name: 'Plan my event' }));
    await screen.findByRole('heading', { name: 'Your event plan' });
    const runs = (): number =>
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/trio')).length;
    const before = runs();

    await user.click(screen.getByRole('button', { name: TOUR_LABEL }));
    await firstCard();
    await next(user, 2);
    expect(card('Your event in four answers')).toHaveTextContent('already on the page');
    expect(screen.getByLabelText('Number of guests')).toHaveValue('30');
    await next(user);
    expect(runs()).toBe(before);
  });
});
