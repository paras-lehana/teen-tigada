/**
 * Editing a checked plan inside the app: lock a budget line, change an amount, apply a what-if or
 * a Plan B from the toolkit, and undo. The plan under test has three lines: venue ₹30,000, food
 * ₹60,000 and contingency ₹10,000 (planner-helpers.ts), so a venue of ₹4,000 frees ₹26,000,
 * shared 60:10 by food (+₹22,286) and contingency (+₹3,714).
 */
import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRIO_PATHS } from '../planner/api.js';
import { DESCRIBE_UNCLEAR } from '../toolkit/a/DrillDescribe.js';
import { clearPageApis, stubPageApis } from './assistant-helpers.js';
import { HEALTH_REPLY, LAZY_PART_MS, jsonResponse, renderApp } from './helpers.js';
import { advocateReply, mastermindReply, workhorseReply } from './planner-helpers.js';

beforeEach(stubPageApis);
afterEach(clearPageApis);

function pathOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** Every trio route answers at once; anything else gets the health reply. */
function stubRun(): void {
  const replies: Readonly<Record<string, unknown>> = {
    [TRIO_PATHS.mastermind]: mastermindReply(),
    [TRIO_PATHS.workhorse]: workhorseReply(),
    [TRIO_PATHS.advocate]: advocateReply('approved', []),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(jsonResponse(replies[pathOf(input)] ?? HEALTH_REPLY)),
    ),
  );
}

async function planned(): Promise<UserEvent> {
  stubRun();
  const user = userEvent.setup();
  renderApp('/');
  await user.click(screen.getByRole('button', { name: 'Birthday party' }));
  await user.click(screen.getByRole('button', { name: 'Plan my event' }));
  await screen.findByRole('heading', { name: 'Your event plan' });
  return user;
}

/** The announced edit note (the plan's); the toolkit shows a quiet copy too. */
function note(text: RegExp): HTMLElement {
  const found = screen
    .getAllByText(text)
    .map((element) => element.closest('.edit-note'))
    .find((element) => element?.getAttribute('role') === 'status');
  if (!(found instanceof HTMLElement)) throw new Error('no announced edit note');
  return found;
}

/** Opens a toolkit tab once the lazily loaded toolkit has drawn it. */
async function openTool(user: UserEvent, name: string): Promise<void> {
  await user.click(await screen.findByRole('tab', { name }, { timeout: LAZY_PART_MS }));
}

describe('editing the budget split', () => {
  it('changes one amount, shares the difference with the unlocked lines, and undoes it', async () => {
    const user = await planned();
    await user.click(screen.getByRole('button', { name: 'Change amounts' }));
    const venue = screen.getByLabelText('Venue amount in rupees');
    await user.clear(venue);
    await user.type(venue, '4000{Enter}');

    const edited = note(/Edited: Venue set to ₹4,000\./);
    expect(within(edited).getByText('Venue: ₹30,000 → ₹4,000')).toBeInTheDocument();
    expect(within(edited).getByText('Food and drinks: ₹60,000 → ₹82,286')).toBeInTheDocument();
    expect(
      within(edited).getByText('Contingency (spare money): ₹10,000 → ₹13,714'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Venue amount in rupees')).toHaveValue('₹4,000');

    await user.click(within(edited).getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText(/Edited: Venue set to/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Venue amount in rupees')).toHaveValue('₹30,000');
  });

  it('locks a line so it cannot change, and says why an amount was not taken', async () => {
    const user = await planned();
    const lock = screen.getByRole('button', { name: 'Lock Food and drinks' });
    await user.click(lock);
    expect(lock).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Locked')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change amounts' }));
    expect(screen.getByLabelText('Food and drinks amount in rupees')).toHaveAttribute('readonly');

    const venue = screen.getByLabelText('Venue amount in rupees');
    await user.clear(venue);
    await user.type(venue, 'lots{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Type the amount in rupees');
    expect(venue).toHaveAttribute('aria-invalid', 'true');

    await user.clear(venue);
    await user.type(venue, '50000{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(/hold only ₹10,000/);
  });
});

describe('applying a tool to the plan', () => {
  it('applies a what-if on a budget line, with the change and Undo above the toolkit', async () => {
    const user = await planned();
    await openTool(user, 'What if');
    await user.type(screen.getByLabelText('What would you change?'), 'venue costs 4000rs');
    await user.click(screen.getByRole('button', { name: 'Try this change' }));
    await user.click(screen.getByRole('button', { name: 'Apply to my plan' }));

    expect(screen.getAllByText(/Edited: What if: venue costs 4000rs\./)).toHaveLength(2);
    expect(note(/Edited: What if/)).toHaveTextContent('Venue: ₹30,000 → ₹4,000');
    await user.click(screen.getAllByRole('button', { name: 'Undo' })[0] ?? document.body);
    expect(screen.queryByText(/Edited: What if/)).not.toBeInTheDocument();
  });

  it('runs a Plan B from a sentence and applies it; an unclear sentence says what it reads', async () => {
    const user = await planned();
    await openTool(user, 'Plan B drill');
    const describe = screen.getByLabelText('Describe what went wrong');
    await user.type(describe, 'hello there');
    await user.click(screen.getByRole('button', { name: 'Run this Plan B' }));
    expect(screen.getByText(DESCRIBE_UNCLEAR)).toBeInTheDocument();

    await user.clear(describe);
    await user.type(describe, 'the speaker is 45 minutes late');
    await user.click(screen.getByRole('button', { name: 'Run this Plan B' }));
    expect(screen.getByRole('button', { name: /Speaker or performer is late/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Apply to my plan' }));
    expect(screen.getAllByText(/Edited: Plan B: /)).toHaveLength(2);
  });
});
