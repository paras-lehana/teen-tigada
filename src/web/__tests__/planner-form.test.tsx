/**
 * The event form on the home page, as a reader uses it: it opens empty, a sample fills it
 * without running anything, every problem is tied to its field with focus on the first, and a
 * valid form sends exactly the event the contract expects.
 */
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { EVENT_PROFILES } from '../../core/planner/event-types.js';
import { daysLeft } from '../../core/planner/plan-math.js';
import { PRODUCT } from '../../core/product.js';
import { MAX_NOTES_CHARS } from '../../core/schemas/index.js';
import { indiaToday } from '../lib/india-time.js';
import { TRIO_PATHS } from '../planner/api.js';
import { EMPTY_FORM, validateForm } from '../planner/form/form-model.js';
import { renderApp, sentBody, stubFetch } from './helpers.js';
import { approvePath } from './planner-helpers.js';

const SUBMIT = 'Plan my event';
const TYPE = 'Event type';
const DATE = 'Event date';
const BUDGET = 'Budget in ₹';
const GUESTS = 'Number of guests';
const START = 'Start time (optional)';
const NOTES = 'Notes (optional)';

describe('event form: opening state and samples', () => {
  it('opens with the one job as the heading, every field empty and no plan', () => {
    stubFetch();
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Plan your event with three AI agents that check each other',
    );
    expect(screen.getByLabelText(TYPE)).toHaveValue('');
    expect(screen.getByLabelText(DATE)).toHaveValue('');
    expect(screen.getByLabelText(DATE)).toHaveAttribute('min', indiaToday());
    expect(screen.getByLabelText(BUDGET)).toHaveValue('');
    expect(screen.getByLabelText(GUESTS)).toHaveValue('');
    expect(screen.getByLabelText(START)).toHaveValue('');
    expect(screen.getByLabelText(NOTES)).toHaveValue('');
    expect(screen.getByRole('radio', { name: 'Indoor' })).toBeChecked();
    expect(screen.getByText('The team is waiting for your event.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your event plan' })).not.toBeInTheDocument();
    expect(document.title).toBe(`Plan your event · ${PRODUCT.fullName}`);
  });

  it.each([
    ['College fest', 'college_fest'],
    ['Workshop', 'workshop'],
    ['Birthday party', 'birthday_party'],
  ] as const)('the %s sample fills the form from today without running it', async (label, type) => {
    const fetchMock = stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: label }));

    expect(screen.getByLabelText(TYPE)).toHaveValue(type);
    // A sample never starts short of time: its date leaves the event type's usual planning lead.
    const date = screen.getByLabelText<HTMLInputElement>(DATE).value;
    expect(daysLeft(indiaToday(), date)).toBeGreaterThanOrEqual(EVENT_PROFILES[type].minLeadDays);
    expect(screen.getByLabelText(BUDGET)).not.toHaveValue('');
    expect(screen.getByLabelText(GUESTS)).not.toHaveValue('');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(`Sample “${label}” filled in`);
  });
});

describe('event form: problems', () => {
  it('ties every problem to its field, focuses the first and sends nothing', async () => {
    const fetchMock = stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: SUBMIT }));

    const type = screen.getByLabelText(TYPE);
    expect(type).toHaveAttribute('aria-invalid', 'true');
    expect(type).toHaveAccessibleDescription('Choose the kind of event.');
    expect(type).toHaveFocus();
    expect(screen.getByLabelText(DATE)).toHaveAccessibleDescription('Pick the event date.');
    expect(screen.getByLabelText(BUDGET)).toHaveAccessibleDescription(
      expect.stringContaining('Enter your budget in rupees'),
    );
    expect(screen.getByLabelText(GUESTS)).toHaveAccessibleDescription(
      'Enter how many guests are coming.',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    await user.selectOptions(type, 'meetup');
    expect(type).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Choose the kind of event.')).not.toBeInTheDocument();
    expect(screen.getByText('Pick the event date.')).toBeInTheDocument();
  });

  it.each([
    [BUDGET, '500', 'The budget must be at least ₹1,000.'],
    [BUDGET, '2 crore', 'Use digits only, for example 150000.'],
    [BUDGET, '999999999', 'The budget can be at most ₹1,00,00,000.'],
    [GUESTS, '0', 'Plan for at least 1 guest.'],
    [GUESTS, '12.5', 'Use a whole number of guests, for example 120.'],
    [GUESTS, '9999', 'We plan for at most 5,000 guests.'],
  ])('says what is wrong with %s "%s"', async (label, value, words) => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.type(screen.getByLabelText(label), value);
    await user.click(screen.getByRole('button', { name: SUBMIT }));
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(
      expect.stringContaining(words),
    );
  });

  it('refuses a date before today in India', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    fireEvent.change(screen.getByLabelText(DATE), {
      target: { value: addDaysIso(indiaToday(), -1) },
    });
    await user.click(screen.getByRole('button', { name: SUBMIT }));
    expect(screen.getByLabelText(DATE)).toHaveAccessibleDescription('Pick today or a later date.');
  });

  it('refuses a start time, typed or usual, that has already passed today, and only then', () => {
    const today = '2026-12-09';
    const values = {
      ...EMPTY_FORM,
      eventType: 'meetup',
      date: today,
      budget: '50000',
      guests: '40',
      startTime: '09:00',
    };
    expect(validateForm(values, today, '10:15')).toEqual({
      ok: false,
      errors: {
        startTime:
          'The start time has passed: it is already 10:15 in India today. Pick a later start time or another day.',
      },
    });
    expect(validateForm(values, today, '09:00').ok).toBe(true);
    // No time typed: a meetup's usual 17:30 start is checked instead.
    const untimed = { ...values, startTime: '' };
    expect(validateForm(untimed, today, '17:00').ok).toBe(true);
    expect(validateForm(untimed, today, '21:00')).toMatchObject({
      ok: false,
      errors: { startTime: expect.stringMatching(/^This kind of event usually starts at 17:30/) },
    });
    expect(validateForm({ ...values, date: addDaysIso(today, 1) }, today, '23:00').ok).toBe(true);
  });

  it('counts the notes as they are typed', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.type(screen.getByLabelText(NOTES), 'Jain food');
    expect(screen.getByLabelText(NOTES)).toHaveAccessibleDescription(
      expect.stringContaining(`9 of ${String(MAX_NOTES_CHARS)} characters.`),
    );
  });
});

describe('event form: sending', () => {
  it('sends the typed event with a venue default, and leaves blank optional fields out', async () => {
    const fetchMock = stubFetch(...approvePath());
    const user = userEvent.setup();
    renderApp('/');
    const date = addDaysIso(indiaToday(), 30);
    await user.selectOptions(screen.getByLabelText(TYPE), 'meetup');
    fireEvent.change(screen.getByLabelText(DATE), { target: { value: date } });
    await user.type(screen.getByLabelText(BUDGET), '₹1,50,000');
    await user.type(screen.getByLabelText(GUESTS), '120');
    await user.click(screen.getByRole('button', { name: SUBMIT }));

    await screen.findByRole('heading', { name: 'Your event plan' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(TRIO_PATHS.mastermind);
    expect(sentBody(fetchMock)).toEqual({
      event: { eventType: 'meetup', date, budget: 150_000, guests: 120, venue: 'indoor' },
    });
  });

  it('shows the busy state: a working agent, a disabled-but-focusable button, no second run', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Workshop' }));
    const submit = screen.getByRole('button', { name: SUBMIT });
    await user.click(submit);

    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(submit).toHaveFocus();
    expect(submit.querySelector('.button__spinner')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('region', { name: 'Your team' })).toHaveClass('team-room--running');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mastermind is splitting the job into steps…',
    );
    expect(screen.getByText('Working')).toBeInTheDocument();
    await user.click(submit);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
