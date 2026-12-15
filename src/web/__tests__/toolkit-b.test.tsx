/**
 * The toolkit's Event kit, Tasks and Solo vs Trio tabs as a reader uses them: the kit's texts
 * copied and shared exactly as core writes them, the task board's approval rule and live alerts,
 * Solo scored from a real reply (or honestly missing) beside the trio, and the black box replay.
 * Every expected value comes from core's own functions over the same fixtures.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatInr } from '../../core/format.js';
import { whatsappShareLink } from '../../core/integrations/google-links.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { PRODUCT } from '../../core/product.js';
import { workhorseResponseSchema } from '../../core/schemas/index.js';
import { scorePlan } from '../../core/tools/arena.js';
import { buildEventKit } from '../../core/tools/event-kit.js';
import { reminderText, taskAlerts, tasksFromPlan } from '../../core/tools/tasks.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { type Turn, advocateTurn, mastermindTurn, workhorseTurn } from '../planner/turns.js';
import { ArenaTab } from '../toolkit/b/ArenaTab.js';
import { EventKitTab } from '../toolkit/b/EventKitTab.js';
import { TasksTab } from '../toolkit/b/TasksTab.js';
import { googleFormText, mailtoLink } from '../toolkit/b/share-text.js';
import { APPROVE_FIRST_WORDS } from '../toolkit/b/task-board.js';
import { GEMINI_PROVENANCE, jsonResponse, renderAt, sentBody, stubFetch } from './helpers.js';
import {
  advocateReply,
  eventFixture,
  issueFixture,
  mastermindReply,
  planFixture,
  workhorseReply,
} from './planner-helpers.js';

const TODAY = indiaToday();

/** A college fest planned by the offline Workhorse, after one send-back and one fix round. */
function runFixture(): { result: TrioResult; turns: Turn[] } {
  const event = eventFixture();
  const plan = workhorseOffline(event, TODAY);
  const draft = workhorseReply(GEMINI_PROVENANCE);
  const issue = issueFixture();
  const fixed = workhorseResponseSchema.parse({ plan, provenance: GEMINI_PROVENANCE });
  const turns = [
    mastermindTurn(mastermindReply(GEMINI_PROVENANCE)),
    workhorseTurn(draft, 0, []),
    advocateTurn(advocateReply('send_back', [issue], GEMINI_PROVENANCE), 0, true),
    workhorseTurn(fixed, 1, [issue], draft.plan),
    advocateTurn(advocateReply('approved', [], GEMINI_PROVENANCE), 1, false),
  ];
  return {
    result: { event, plan, review: { verdict: 'approved', issues: [] }, today: TODAY },
    turns,
  };
}

function textOf(text: string) {
  return (_: string, node: Element | null): boolean => node?.textContent === text;
}

describe('event kit tab', () => {
  it('shows core’s invite, copies it and shares it on WhatsApp', async () => {
    const user = userEvent.setup();
    const { result } = runFixture();
    const onNotice = vi.fn();
    renderAt(<EventKitTab result={result} turns={[]} onNotice={onNotice} />);
    const kit = buildEventKit(result.event, result.plan, { today: TODAY });
    expect(screen.getByText(textOf(kit.invite))).toHaveClass('kit-text');
    await user.click(screen.getByRole('button', { name: 'Copy invite' }));
    expect(await navigator.clipboard.readText()).toBe(kit.invite);
    expect(onNotice).toHaveBeenCalledWith('Invite copied.');
    const share = screen.getByRole('link', { name: /Share on WhatsApp/ });
    expect(share).toHaveAttribute('href', whatsappShareLink(kit.invite));
    expect(share).toHaveAttribute('target', '_blank');
    expect(share.querySelector('svg.whatsapp-logo')).not.toBeNull();
  });

  it('re-runs the kit with the name, host and place the reader types', async () => {
    const user = userEvent.setup();
    const { result } = runFixture();
    renderAt(<EventKitTab result={result} turns={[]} onNotice={vi.fn()} />);
    await user.type(screen.getByLabelText('Event name'), 'Techno Utsav');
    await user.type(screen.getByLabelText('Host'), 'The Fest Committee');
    await user.type(screen.getByLabelText('Place'), 'Main Ground');
    const options = { name: 'Techno Utsav', host: 'The Fest Committee', place: 'Main Ground' };
    const kit = buildEventKit(result.event, result.plan, { ...options, today: TODAY });
    expect(screen.getByText('Techno Utsav')).toHaveClass('poster__headline');
    expect(screen.getByText(textOf(kit.invite))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in your mail app' })).toHaveAttribute(
      'href',
      mailtoLink(kit.sponsorEmail),
    );
    for (const tier of kit.sponsorTiers)
      expect(screen.getByText(formatInr(tier.amount))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy as Google Form questions' }));
    expect(await navigator.clipboard.readText()).toBe(googleFormText(kit.registration));
  });

  it('prints the poster alone and clears the sheet when printing ends', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { result } = runFixture();
    renderAt(<EventKitTab result={result} turns={[]} onNotice={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Print poster' }));
    expect(print).toHaveBeenCalledOnce();
    expect(document.documentElement).toHaveClass('printing-sheet');
    expect(document.body.querySelector(':scope > .print-sheet .poster')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    expect(document.documentElement).not.toHaveClass('printing-sheet');
    expect(document.body.querySelector('.print-sheet')).toBeNull();
  });
});

describe('tasks tab', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('refuses Done on an unapproved booking, says why, and allows it once approved', async () => {
    const user = userEvent.setup();
    const { result } = runFixture();
    const onNotice = vi.fn();
    renderAt(<TasksTab result={result} turns={[]} onNotice={onNotice} />);
    const booking = tasksFromPlan(result.event, result.plan, TODAY).find((t) => t.needsApproval);
    if (booking === undefined) throw new Error('the fixture has no booking task');
    const status = screen.getByLabelText(`Status of “${booking.title}”`);
    await user.selectOptions(status, 'done');
    expect(status).toHaveValue('todo');
    expect(screen.getByText(APPROVE_FIRST_WORDS)).toBeInTheDocument();
    expect(onNotice).toHaveBeenLastCalledWith(APPROVE_FIRST_WORDS);
    await user.click(screen.getByLabelText(`Approved by the host: “${booking.title}”`));
    await user.selectOptions(status, 'done');
    expect(status).toHaveValue('done');
    expect(onNotice).toHaveBeenLastCalledWith(`“${booking.title}” is now Done.`);
  });

  it('recomputes the alerts live and keeps the board for this browser tab', async () => {
    const user = userEvent.setup();
    const { result } = runFixture();
    const view = renderAt(<TasksTab result={result} turns={[]} onNotice={vi.fn()} />);
    const tasks = tasksFromPlan(result.event, result.plan, TODAY);
    const [first] = tasks;
    if (first === undefined) throw new Error('no tasks');
    await user.selectOptions(screen.getByLabelText(`Status of “${first.title}”`), 'blocked');
    const counts = screen.getByRole('list', { name: 'What needs attention' });
    expect(within(counts).getAllByRole('listitem')[1]).toHaveTextContent('Blocked: 1');
    const marked = tasks.map((task) =>
      task.id === first.id ? { ...task, status: 'blocked' as const } : task,
    );
    for (const line of taskAlerts(marked, TODAY).impact)
      expect(screen.getByText(line)).toBeVisible();
    view.unmount();
    renderAt(<TasksTab result={result} turns={[]} onNotice={vi.fn()} />);
    expect(screen.getByLabelText(`Status of “${first.title}”`)).toHaveValue('blocked');
  });

  it('offers a WhatsApp reminder and a calendar file for each task', () => {
    const { result } = runFixture();
    renderAt(<TasksTab result={result} turns={[]} onNotice={vi.fn()} />);
    const [first] = tasksFromPlan(result.event, result.plan, TODAY);
    if (first === undefined) throw new Error('no tasks');
    // jsdom drops the space before the new-tab note, so the name is matched by its start.
    const remind = screen.getByRole('link', {
      name: (name) => name.startsWith(`Remind on WhatsApp: “${first.title}”`),
    });
    expect(remind).toHaveAttribute('href', whatsappShareLink(reminderText(first, result.event)));
    const calendar = screen.getByRole('link', { name: `Add to calendar: “${first.title}”` });
    expect(calendar).toHaveAttribute('download', `${PRODUCT.slug}-${first.id}.ics`);
    const ics = decodeURIComponent(calendar.getAttribute('href') ?? '');
    expect(ics.startsWith('data:text/calendar;charset=utf-8,BEGIN:VCALENDAR')).toBe(true);
    expect(ics).toContain(`DTSTART;VALUE=DATE:${first.due.replaceAll('-', '')}`);
  });
});

describe('solo vs trio tab', () => {
  it('scores the trio at once and Solo from a real reply, with the same checks', async () => {
    const user = userEvent.setup();
    const solo = planFixture();
    const fetchMock = stubFetch(jsonResponse({ plan: solo, provenance: GEMINI_PROVENANCE }));
    const { result, turns } = runFixture();
    const onNotice = vi.fn();
    renderAt(<ArenaTab result={result} turns={turns} onNotice={onNotice} />);
    const trioScore = scorePlan(result.event, result.plan, TODAY).score;
    const soloScore = scorePlan(result.event, solo, TODAY).score;
    expect(screen.getByRole('row', { name: /^Score/ })).toHaveTextContent(
      `${trioScore} / 100Not run yet`,
    );
    await user.click(screen.getByRole('button', { name: 'Run Solo' }));
    await waitFor(() => {
      expect(screen.getByRole('row', { name: /^Score/ })).toHaveTextContent(
        `${trioScore} / 100${soloScore} / 100`,
      );
    });
    // Solo's badge, and the Mastermind's step in the replay below.
    expect(screen.getAllByText(/Planned with Gemini/)).toHaveLength(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/arena/solo');
    expect(sentBody(fetchMock)).toEqual({ event: result.event });
    expect(onNotice).toHaveBeenLastCalledWith(
      `Solo scored ${soloScore} out of 100; the trio scored ${trioScore}.`,
    );
  });

  it('says why when there is no Solo plan, and never makes one up', async () => {
    const user = userEvent.setup();
    const why = 'The AI did not answer in time.';
    stubFetch(
      jsonResponse({ unavailable: why, provenance: { source: 'offline', reason: 'unavailable' } }),
    );
    const { result, turns } = runFixture();
    renderAt(<ArenaTab result={result} turns={turns} onNotice={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Run Solo' }));
    expect(await screen.findByText('Solo could not run.')).toBeInTheDocument();
    expect(screen.getByText(why)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Score/ })).toHaveTextContent('Not run yet');
  });

  it('steps through the trio’s turns with Previous, Next and the step list', async () => {
    const user = userEvent.setup();
    const { result, turns } = runFixture();
    const onNotice = vi.fn();
    renderAt(<ArenaTab result={result} turns={turns} onNotice={onNotice} />);
    const panelText = (): string => document.querySelector('.replay__title')?.textContent ?? '';
    expect(screen.getByText(`Step 1 of ${turns.length}`)).toBeInTheDocument();
    expect(panelText()).toBe(`Mastermind: ${turns[0]?.summary ?? ''}`);
    await user.click(screen.getByRole('button', { name: 'Previous step' }));
    expect(onNotice).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText(`Step 2 of ${turns.length}`)).toBeInTheDocument();
    expect(panelText()).toBe(`Workhorse: ${turns[1]?.summary ?? ''}`);
    const fix = screen.getByRole('button', { name: 'Workhorse, fix round 1' });
    await user.click(fix);
    expect(fix).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Problems it fixed:')).toBeInTheDocument();
    expect(onNotice).toHaveBeenLastCalledWith(
      `Step 4 of ${turns.length}. Workhorse, fix round 1: ${turns[3]?.summary ?? ''}`,
    );
  });
});
