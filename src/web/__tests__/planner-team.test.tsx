/**
 * The team room on the home page, end to end in jsdom: a sample, a run, the agents' turns with
 * who wrote each, the problems the Advocate raised, the plan taking focus, and a failure that
 * keeps the transcript. Plus who settles each review issue, and the checklist grouping as a table.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ChecklistItem } from '../../core/schemas/index.js';
import { indiaToday } from '../lib/india-time.js';
import { groupChecklist } from '../planner/plan/checklist-groups.js';
import { Transcript } from '../planner/team/Transcript.js';
import {
  type ReviewOutcome,
  type Turn,
  advocateTurn,
  issuesFixedBy,
  mastermindTurn,
  workhorseTurn,
} from '../planner/turns.js';
import {
  HEALTH_REPLY,
  LAZY_PART_MS,
  jsonResponse,
  renderApp,
  renderAt,
  stubFetch,
} from './helpers.js';
import {
  advocateReply,
  approvePath,
  decisionIssue,
  eventFixture,
  issueFixture,
  mastermindReply,
  planFixture,
  sendBackPath,
  workhorseReply,
} from './planner-helpers.js';

const SUBMIT = 'Plan my event';

/** Renders home, fills the "College fest" sample and presses Plan my event. */
async function runSample(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  renderApp('/');
  await user.click(screen.getByRole('button', { name: 'College fest' }));
  await user.click(screen.getByRole('button', { name: SUBMIT }));
  return user;
}

describe('team room', () => {
  it('shows each agent turn with its provenance and ends on the focused plan', async () => {
    stubFetch(...sendBackPath());
    const user = await runSample();

    const heading = await screen.findByRole('heading', { name: 'Your event plan' });
    expect(heading).toHaveFocus();

    const transcript = document.querySelector('ol.transcript');
    expect(transcript).toHaveAttribute('aria-live', 'polite');
    const lines = [...(transcript?.querySelectorAll('.turn__summary') ?? [])].map(
      (line) => line.textContent,
    );
    expect(lines).toEqual([
      'Mastermind split the work into 4 steps',
      'Workhorse drafted the schedule, budget and checklist',
      "Devil's Advocate found 2 problems and sent the plan back",
      'Workhorse fixed 1 problem',
      "Devil's Advocate approved the plan and left 1 note for you",
    ]);
    expect(
      screen.getByText('Planned with Gemini · gemini-3.5-flash-lite · 1.2 s'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Built with Gemini · gemini-3.5-flash-lite · 1.2 s')).toHaveLength(
      2,
    );
    expect(screen.getAllByText('Checked with Gemini · gemini-3.5-flash-lite · 1.2 s')).toHaveLength(
      2,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Your plan is ready.');
    expect(screen.getAllByText('Done')).toHaveLength(3);

    // The fix says what changed in the plan it was sent back.
    await user.click(screen.getByText('See what changed'));
    expect(
      screen.getByText('Venue: now covers Hall, power, water and a rain cover'),
    ).toBeInTheDocument();

    // The Mastermind's steps open up; the Advocate's problems say who found them.
    await user.click(screen.getByText('See the steps'));
    expect(
      screen.getByText(mastermindReply().steps.steps[0]?.title ?? '', { exact: false }),
    ).toBeVisible();
    await user.click(screen.getAllByText('See the problems')[0] ?? document.body);
    expect(screen.getAllByText('Checked by code').length).toBeGreaterThan(0);
    expect(screen.getAllByText('AI risk review').length).toBeGreaterThan(0);
  });

  it('labels offline answers as the offline helper on every turn', async () => {
    stubFetch(...approvePath());
    await runSample();
    await screen.findByRole('heading', { name: 'Your event plan' });
    expect(screen.getAllByText('Offline helper · the AI model was not available')).toHaveLength(3);
  });

  it('announces a failure, keeps the turns so far and runs again from Try again', async () => {
    const fetchMock = stubFetch(
      jsonResponse(mastermindReply()),
      jsonResponse(
        { error: { code: 'RATE_LIMITED', message: 'You are going a little fast.' } },
        429,
      ),
      ...approvePath(),
    );
    const user = await runSample();

    expect(await screen.findByRole('alert')).toHaveTextContent('You are going a little fast.');
    expect(screen.getByText('Mastermind split the work into 4 steps')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your event plan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Your event plan' })).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('keeps the form, the transcript and the plan after a visit to the About page', async () => {
    const fetchMock = stubFetch(...approvePath(), jsonResponse(HEALTH_REPLY));
    const user = await runSample();
    await screen.findByRole('heading', { name: 'Your event plan' });
    const nav = screen.getByRole('navigation', { name: 'Main' });

    await user.click(within(nav).getByRole('link', { name: 'How it works' }));
    // About is a lazy chunk: under the full suite's load its import can outlast the default 1 s.
    expect(
      await screen.findByRole('heading', { level: 1, name: /works$/ }, { timeout: LAZY_PART_MS }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your event plan' })).not.toBeInTheDocument();
    await user.click(within(nav).getByRole('link', { name: 'Home' }));

    expect(screen.getByRole('heading', { name: 'Your event plan' })).toBeInTheDocument();
    expect(screen.getByText('Mastermind split the work into 4 steps')).toBeInTheDocument();
    expect(screen.getByLabelText('Number of guests')).toHaveValue('300');
    // Three agent calls and the About page's health check; coming back runs nothing again.
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

describe('review moments in the transcript', () => {
  const cases: [ReviewOutcome, string, Turn][] = [
    ['approved', 'Approved', advocateTurn(advocateReply('approved'), 0, false)],
    ['sent-back', 'Sent back', advocateTurn(advocateReply('send_back', [issueFixture()]), 0, true)],
    ['stopped', 'Stopped', advocateTurn(advocateReply('send_back', [decisionIssue()]), 2, false)],
  ];

  it.each(cases)('marks a %s review with its class and stamp', (outcome, word, review) => {
    expect(review.details).toMatchObject({ kind: 'review', outcome });
    const view = renderAt(
      <Transcript
        turns={[mastermindTurn(mastermindReply()), workhorseTurn(workhorseReply(), 0, []), review]}
      />,
    );
    const turns = [...view.container.querySelectorAll('li.turn')];
    expect(turns.map((turn) => turn.className)).toEqual([
      'turn turn--mastermind',
      'turn turn--workhorse',
      `turn turn--advocate turn--${outcome}`,
    ]);
    const stamps = [...view.container.querySelectorAll('.stamp')];
    expect(stamps).toHaveLength(1);
    expect(stamps[0]).toHaveClass(`stamp--${outcome}`);
    expect(stamps[0]).toHaveAttribute('data-stamp', word);
    expect(stamps[0]).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('issuesFixedBy', () => {
  it('splits a review between the Workhorse and the reader, each in the review order', () => {
    const [first, mine, second] = [
      issueFixture(),
      decisionIssue(),
      issueFixture({ id: 'issue-2' }),
    ];
    const { review } = advocateReply('send_back', [first, mine, second]);
    expect(issuesFixedBy(review, 'workhorse')).toEqual([first, second]);
    expect(issuesFixedBy(review, 'you')).toEqual([mine]);
  });
});

describe('groupChecklist', () => {
  const task = (daysBefore: number): ChecklistItem => ({
    task: 'Book the venue',
    category: 'venue',
    daysBefore,
    owner: 'Host',
  });

  it.each([
    ['2026-12-09', '2026-12-30', 21, 'week'],
    ['2026-12-09', '2026-12-30', 14, 'week'],
    ['2026-12-09', '2026-12-30', 9, 'fortnight'],
    ['2026-12-09', '2026-12-30', 1, 'fortnight'],
    ['2026-12-09', '2027-01-05', 5, 'later'],
    ['2026-12-09', '2026-12-30', 0, 'day'],
  ])('puts today %s, event %s, %i days before in "%s"', (today, date, daysBefore, group) => {
    expect(groupChecklist([task(daysBefore)], date, today).map((entry) => entry.id)).toEqual([
      group,
    ]);
  });

  it('keeps every due date of a server plan on or after today', () => {
    const today = indiaToday();
    const groups = groupChecklist(planFixture().checklist, eventFixture().date, today);
    expect(groups.flatMap((group) => group.tasks).every((entry) => entry.due >= today)).toBe(true);
  });
});
