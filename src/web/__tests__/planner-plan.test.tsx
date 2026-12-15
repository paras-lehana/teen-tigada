/**
 * The finished plan as a reader sees it: the focused heading, the schedule in time order, the
 * budget split with its total, per-guest figure and bars, the checklist with due dates derived
 * from the event date, the verified-by-the-Advocate section with "Needs your decision", and the
 * five actions.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { formatDay } from '../lib/day-format.js';
import { COPIED_WORDS, COPY_FAILED_WORDS, DOWNLOADED_WORDS } from '../planner/plan/PlanActions.js';
import { PlanView } from '../planner/plan/PlanView.js';
import { budgetSummary } from '../planner/plan/plan-view-model.js';
import { renderAt } from './helpers.js';
import {
  decisionIssue,
  eventFixture,
  issueFixture,
  planFixture,
  resultFixture,
} from './planner-helpers.js';

function showPlan(result = resultFixture(), onNotice: (words: string) => void = vi.fn()) {
  return { onNotice, view: renderAt(<PlanView result={result} onNotice={onNotice} />) };
}

describe('plan view: content', () => {
  it('takes focus on its heading and has the four sections', () => {
    showPlan();
    expect(screen.getByRole('heading', { name: 'Your event plan' })).toHaveFocus();
    for (const name of ['Schedule', 'Budget split', 'Checklist', 'Checked']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    expect(screen.getByText(/Verified by the Devil’s Advocate: approved/)).toBeInTheDocument();
  });

  it('lists the schedule in time order whatever order it arrived in', () => {
    showPlan();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      '09:00–10:30Set up the stageLogistics',
      '10:30–12:30Main showStage team',
      '12:30–14:00LunchFood team',
    ]);
  });

  it('shows each budget line with its share, the total and the rupees per guest', () => {
    const { view } = showPlan();
    expect(screen.getByText('₹30,000 · 30%')).toBeInTheDocument();
    expect(screen.getByText('₹60,000 · 60%')).toBeInTheDocument();
    expect(screen.getByText('₹10,000 · 10%')).toBeInTheDocument();
    expect(screen.getByText('Total planned ₹1,00,000')).toBeInTheDocument();
    expect(screen.getByText(/of your ₹1,50,000 budget · ₹333 per guest/)).toBeInTheDocument();
    const widths = [...view.container.querySelectorAll('rect.bar__fill')].map((rect) =>
      rect.getAttribute('width'),
    );
    expect(widths).toEqual(['30', '60', '10']);
    const starts = [...view.container.querySelectorAll('rect.stack-bar__seg')].map((rect) =>
      rect.getAttribute('x'),
    );
    expect(starts).toEqual(['0', '30', '90']);
    expect(view.container.querySelector('[style]')).toBeNull();
  });

  it('starts each budget line where the shares before it end, in list order', () => {
    const { lines } = budgetSummary(planFixture(), eventFixture().guests);
    expect(lines.map((entry) => entry.share)).toEqual([0.3, 0.6, 0.1]);
    // Each offset is the exact running sum of the earlier shares, unrounded (0.3 + 0.6 is not 0.9).
    expect(lines.map((entry) => entry.offset)).toEqual([0, 0.3, 0.3 + 0.6]);
  });

  it('derives every due date from the event date and groups tasks by how soon', async () => {
    const user = userEvent.setup();
    showPlan();
    const { date } = eventFixture();
    const due = (daysBefore: number): string =>
      `Due ${formatDay(addDaysIso(date, -daysBefore), false)}`;
    const groups: [string, string, number][] = [
      ['Next 7 days', 'Book the venue', 55],
      ['In 8 to 21 days', 'Confirm the caterer', 45],
      ['Later', 'Print the passes', 20],
      ['On the day', 'Open the gates', 0],
    ];
    for (const [group, task, daysBefore] of groups) {
      const box = within(screen.getByRole('group', { name: group })).getByRole('checkbox', {
        name: new RegExp(task),
      });
      expect(box).toHaveAccessibleName(expect.stringContaining(due(daysBefore)));
    }
    expect(screen.getByText('0 of 4 tasks done')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Book the venue/ }));
    expect(screen.getByText('1 of 4 tasks done')).toBeInTheDocument();
  });
});

describe('plan view: what the Devil’s Advocate checked', () => {
  it('says approved with nothing open', () => {
    showPlan();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByText(/No open problems/)).toBeInTheDocument();
    expect(screen.queryByText('Needs your decision')).not.toBeInTheDocument();
  });

  it('shows "Needs your decision" with the advice and how the issue was found', () => {
    showPlan(resultFixture('approved', [decisionIssue()]));
    const heading = screen.getByRole('heading', { name: 'Needs your decision' });
    const block = within(heading.parentElement ?? heading);
    expect(block.getByText(decisionIssue().message)).toBeInTheDocument();
    expect(block.getByText(decisionIssue().fix)).toBeInTheDocument();
    expect(block.getByText('AI risk review')).toBeInTheDocument();
  });

  it('shows the advice left on an approved plan without blocking it', () => {
    showPlan(resultFixture('approved', [{ ...issueFixture(), severity: 'low' }]));
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Worth checking' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Still open' })).not.toBeInTheDocument();
  });

  it('lists what is still open when the team could not settle it', () => {
    showPlan(resultFixture('send_back', [issueFixture()]));
    expect(screen.getByText('Not fully approved')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Still open' })).toBeInTheDocument();
    expect(screen.getByText('Checked by code')).toBeInTheDocument();
    expect(screen.getByText(/some problems are still open/)).toBeInTheDocument();
  });
});

describe('plan view: actions', () => {
  it('copies the plan as plain text and announces it', async () => {
    const user = userEvent.setup();
    const { onNotice } = showPlan();
    await user.click(screen.getByRole('button', { name: 'Copy plan' }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('SCHEDULE');
    expect(copied).toContain('Total planned: ₹1,00,000, ₹333 per guest');
    expect(copied).toContain(
      `[ ] Book the venue (due ${formatDay(addDaysIso(eventFixture().date, -55), false)}, Host)`,
    );
    expect(onNotice).toHaveBeenCalledWith(COPIED_WORDS);
  });

  it('points to Download when the clipboard is blocked', async () => {
    const user = userEvent.setup();
    const { onNotice } = showPlan();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Copy plan' }));
    expect(onNotice).toHaveBeenCalledWith(COPY_FAILED_WORDS);
  });

  it('downloads a .txt through an object URL', async () => {
    const user = userEvent.setup();
    const created: Blob[] = [];
    const revoked: string[] = [];
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        created.push(blob);
        return 'blob:plan';
      },
      revokeObjectURL: (url: string) => revoked.push(url),
    });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { onNotice } = showPlan();
    await user.click(screen.getByRole('button', { name: 'Download plan' }));
    await vi.runAllTimersAsync();
    vi.useRealTimers();

    expect(names).toEqual([`trishund-plan-${eventFixture().date}.txt`]);
    expect(created[0]?.type).toBe('text/plain;charset=utf-8');
    expect(await created[0]?.text()).toContain('CHECKLIST');
    expect(revoked).toEqual(['blob:plan']);
    expect(onNotice).toHaveBeenCalledWith(DOWNLOADED_WORDS);
  });

  it('links to Google Calendar for the schedule span and to WhatsApp with a short summary', () => {
    showPlan();
    const day = eventFixture().date.replaceAll('-', '');
    const calendar = screen.getByRole('link', { name: /Add to Google Calendar/ });
    expect(calendar.getAttribute('href')).toContain(
      `dates=${day}T090000/${day}T140000&ctz=Asia/Kolkata`,
    );
    const details = new URL(calendar.getAttribute('href') ?? '').searchParams.get('details');
    expect(details?.split('\n')).toEqual([
      '09:00-10:30 Set up the stage',
      '10:30-12:30 Main show',
      '12:30-14:00 Lunch',
    ]);
    const whatsapp = screen.getByRole('link', { name: /Share on WhatsApp/ });
    expect(whatsapp.querySelector('svg.whatsapp-logo')).toHaveAttribute('aria-hidden', 'true');
    const text = decodeURIComponent(whatsapp.getAttribute('href') ?? '');
    expect(text).toMatch(
      /^https:\/\/wa\.me\/\?text=College fest on .*300 guests, ₹1,50,000 budget/,
    );
    for (const link of [calendar, whatsapp]) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    }
  });

  it('prints through the browser', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    showPlan();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
  });
});
