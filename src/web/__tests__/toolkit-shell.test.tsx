/**
 * The toolkit shell as a keyboard and screen-reader user meets it: eight tabs in core's order,
 * one tab stop, arrows and Home/End that move selection and focus, panels named by their tabs,
 * the assistant's `tt:open-tool` event, visited tools kept and a new plan starting them afresh.
 * The first four tools are the real ones; the last four are stand-ins (they live in b/).
 */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { TOOLKIT_TABS, eventDetailsSchema } from '../../core/schemas/index.js';
import { OPEN_TOOL_EVENT, TOOLKIT_ID } from '../assistant/page-actions.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { BudgetRiskTab } from '../toolkit/a/BudgetRiskTab.js';
import { DrillTab } from '../toolkit/a/DrillTab.js';
import { RealityTab } from '../toolkit/a/RealityTab.js';
import { WhatIfTab } from '../toolkit/a/WhatIfTab.js';
import { tabAfterKey, toolFromDetail } from '../toolkit/tab-keys.js';
import { type ToolkitRegistry, ToolkitShell } from '../toolkit/ToolkitShell.js';

function standIn(name: string): () => ReactElement {
  return function StandIn(): ReactElement {
    return <p>{name} stand-in</p>;
  };
}

const REGISTRY: ToolkitRegistry = {
  what_if: { label: 'What if', tab: WhatIfTab },
  drill: { label: 'Plan B drill', tab: DrillTab },
  budget_risk: { label: 'Budget risk', tab: BudgetRiskTab },
  reality_check: { label: 'Reality check', tab: RealityTab },
  event_kit: { label: 'Event kit', tab: standIn('Event kit') },
  tasks: { label: 'Tasks', tab: standIn('Tasks') },
  arena: { label: 'Solo vs Trio', tab: standIn('Solo vs Trio') },
  passport: { label: 'Plan passport', tab: standIn('Plan passport') },
};
const LABELS = TOOLKIT_TABS.map((tool) => REGISTRY[tool].label);

/** An outdoor fest two months out with the offline Workhorse's plan (no app import, no network). */
function resultFixture(): TrioResult {
  const today = indiaToday();
  const event = eventDetailsSchema.parse({
    eventType: 'college_fest',
    date: addDaysIso(today, 60),
    budget: 150_000,
    guests: 300,
    venue: 'outdoor',
    startTime: '10:00',
  });
  const plan = workhorseOffline(event, today);
  return { event, plan, review: { verdict: 'approved', issues: [] }, today };
}

function showToolkit(result = resultFixture()) {
  const onNotice = vi.fn();
  const view = render(
    <ToolkitShell registry={REGISTRY} result={result} turns={[]} onNotice={onNotice} />,
  );
  return { onNotice, view };
}

function selectedTab(): HTMLElement {
  return screen.getByRole('tab', { selected: true });
}

describe('toolkit shell: structure', () => {
  it('is a titled section with eight tabs in order and one tab stop', () => {
    const { view } = showToolkit();
    const section = view.container.querySelector(`#${TOOLKIT_ID}`);
    expect(section).toHaveAccessibleName('Toolkit');
    expect(screen.getByRole('heading', { level: 2, name: 'Toolkit' })).toBeInTheDocument();
    const tabs = within(screen.getByRole('tablist', { name: 'Toolkit tools' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(LABELS);
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([tabs[0]]);
    expect(selectedTab()).toHaveTextContent('What if');
  });

  it('names the open panel by its tab, points every tab at its panel, and lets the panel take focus', () => {
    showToolkit();
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAccessibleName('What if');
    expect(panel).toHaveAttribute('tabindex', '0');
    for (const tab of screen.getAllByRole('tab')) {
      const controlled = document.getElementById(tab.getAttribute('aria-controls') ?? '');
      expect(controlled).toHaveAttribute('aria-labelledby', tab.id);
    }
  });
});

describe('toolkit shell: keyboard', () => {
  it('moves selection and focus with the arrows (wrapping) and Home/End', async () => {
    const user = userEvent.setup();
    showToolkit();
    await user.tab();
    expect(selectedTab()).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(selectedTab()).toHaveTextContent('Plan B drill');
    expect(selectedTab()).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Plan B drill');
    await user.keyboard('{End}');
    expect(selectedTab()).toHaveTextContent('Plan passport');
    expect(screen.getByText('Plan passport stand-in')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(selectedTab()).toHaveTextContent('What if');
    await user.keyboard('{ArrowLeft}{Home}');
    expect(selectedTab()).toHaveTextContent('What if');
    expect(selectedTab()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('reads keys as the tabs pattern says', () => {
    expect(tabAfterKey('what_if', 'ArrowLeft')).toBe('passport');
    expect(tabAfterKey('passport', 'ArrowRight')).toBe('what_if');
    expect(tabAfterKey('tasks', 'Home')).toBe('what_if');
    expect(tabAfterKey('drill', 'Enter')).toBeUndefined();
  });
});

describe('toolkit shell: switching tools', () => {
  it('opens the tab the assistant asks for and ignores anything else', () => {
    showToolkit();
    act(() => {
      window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVENT, { detail: { tool: 'reality_check' } }));
    });
    expect(selectedTab()).toHaveTextContent('Reality check');
    expect(screen.getByRole('heading', { name: 'Permissions to sort out' })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVENT, { detail: { tool: 'nope' } }));
      window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVENT, { detail: 'drill' }));
    });
    expect(selectedTab()).toHaveTextContent('Reality check');
    expect(toolFromDetail(null)).toBeUndefined();
  });

  it('keeps a visited tool’s answer, and starts afresh for a new plan', async () => {
    const user = userEvent.setup();
    const { view } = showToolkit();
    await user.click(screen.getByRole('button', { name: 'make it indoors' }));
    expect(screen.getByRole('heading', { name: 'What this changes' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tasks' }));
    expect(screen.getByText('Tasks stand-in')).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'What this changes', hidden: true }),
    ).not.toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'What if' }));
    expect(screen.getByRole('heading', { name: 'What this changes' })).toBeVisible();

    view.rerender(
      <ToolkitShell registry={REGISTRY} result={resultFixture()} turns={[]} onNotice={vi.fn()} />,
    );
    expect(screen.queryByRole('heading', { name: 'What this changes' })).not.toBeInTheDocument();
    expect(selectedTab()).toHaveTextContent('What if');
  });
});
