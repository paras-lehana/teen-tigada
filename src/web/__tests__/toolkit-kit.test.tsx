/**
 * The Event kit for a private party as a host sees it: one plain line instead of the sponsor email
 * and tiers, and the invite's food said in invite words. A public fest keeps the sponsor pitch.
 * Expected words come from core's event kit over the same offline plan.
 */
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import type { EventType } from '../../core/schemas/index.js';
import { SPONSOR_PRIVATE_NOTE, buildEventKit } from '../../core/tools/event-kit.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { EventKitTab } from '../toolkit/b/EventKitTab.js';
import { renderAt } from './helpers.js';
import { eventFixture } from './planner-helpers.js';

const TODAY = indiaToday();

function kitFor(eventType: EventType): TrioResult {
  const event = eventFixture({ eventType, guests: 60, venue: 'indoor' });
  const plan = workhorseOffline(event, TODAY);
  return { event, plan, review: { verdict: 'approved', issues: [] }, today: TODAY };
}

describe('event kit sponsorship', () => {
  it('gives a family birthday one plain line, not a sponsor pitch', () => {
    const result = kitFor('birthday_party');
    renderAt(<EventKitTab result={result} turns={[]} onNotice={vi.fn()} />);
    expect(screen.getByText(SPONSOR_PRIVATE_NOTE)).toHaveClass('kit-text');
    expect(screen.queryByText('Sponsor email and tiers')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Sponsor tiers' })).toBeNull();
    const kit = buildEventKit(result.event, result.plan, { today: TODAY });
    expect(kit.invite).not.toMatch(/^Food:/m);
    expect(kit.invite).toMatch(/ will be served\.$/m);
  });

  it('keeps the sponsor email and tiers for a college fest', () => {
    renderAt(<EventKitTab result={kitFor('college_fest')} turns={[]} onNotice={vi.fn()} />);
    expect(screen.getByText('Sponsor email and tiers')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Sponsor tiers' })).toBeInTheDocument();
    expect(screen.queryByText(SPONSOR_PRIVATE_NOTE)).toBeNull();
  });
});
