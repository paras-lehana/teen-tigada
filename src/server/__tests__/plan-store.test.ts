/**
 * The saved-plan store on a real SQLite database: ids, revisions that never overwrite each other,
 * undo, deletion with the history, expiry after the event, the cap, and a file that survives a
 * restart.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eventOf, goodPlan } from '../../core/__tests__/planner-fixtures.js';
import { PLAN_KEEP_DAYS, type SharedPlan } from '../../core/plans/plan-contracts.js';
import { utcMidnight } from '../../core/dates.js';
import { createPlanStore } from '../plans/plan-store.js';
import { START_MS, fakeClock } from './helpers.js';

const DAY_MS = 86_400_000;

function sharedOf(guests = 50, overrides: Parameters<typeof eventOf>[0] = {}): SharedPlan {
  const event = eventOf({ guests, ...overrides });
  return { event, plan: goodPlan(event), review: { verdict: 'approved', issues: [] }, locks: [] };
}

describe('createPlanStore', () => {
  it('saves a plan under a fresh id and reads it back whole', () => {
    const store = createPlanStore({ now: () => START_MS });
    const shared = { ...sharedOf(), locks: ['venue' as const], rounds: 1 };
    const made = store.create(shared, 'web');
    expect(made).toMatchObject({ rev: 1, source: 'web' });
    expect(store.read(made.id)).toEqual(made);
    expect(store.create(shared, 'web').id).not.toBe(made.id);
    expect(store.read('TT-2222-3333')).toBeUndefined();
  });

  it('draws again when an id is taken', () => {
    let calls = 0;
    const draws = [3, 3, 4];
    const store = createPlanStore({
      now: () => START_MS,
      newBytes: (count) => new Uint8Array(count).fill(draws[calls++] ?? 5),
    });
    const first = store.create(sharedOf(), 'web');
    const second = store.create(sharedOf(), 'web');
    expect(second.id).not.toBe(first.id);
    expect(calls).toBe(3);
  });

  it('saves only on top of the version it was made from', () => {
    const store = createPlanStore({ now: () => START_MS });
    const { id } = store.create(sharedOf(50), 'web');
    const second = store.save(id, 1, sharedOf(80), 'whatsapp');
    expect(second).toMatchObject({ ok: true, value: { rev: 2, source: 'whatsapp' } });
    expect(store.save(id, 1, sharedOf(99), 'web')).toEqual({ ok: false, error: 'changed' });
    expect(store.read(id)?.shared.event.guests).toBe(80);
    expect(store.save('TT-2222-3333', 1, sharedOf(), 'web')).toEqual({
      ok: false,
      error: 'unknown',
    });
  });

  it('undoes one version at a time, each as the newest', () => {
    const store = createPlanStore({ now: () => START_MS });
    const { id } = store.create(sharedOf(50), 'web');
    store.save(id, 1, sharedOf(60), 'web');
    store.save(id, 2, sharedOf(70), 'web');
    expect(store.undo(id, 'whatsapp')).toMatchObject({ rev: 4, shared: { event: { guests: 60 } } });
    expect(store.undo(id, 'whatsapp')).toMatchObject({ rev: 5, shared: { event: { guests: 50 } } });
    expect(store.undo(id, 'whatsapp')).toBeUndefined();
    expect(store.read(id)?.shared.event.guests).toBe(50);
  });

  it('deletes a plan with its versions', () => {
    const store = createPlanStore({ now: () => START_MS });
    const { id } = store.create(sharedOf(), 'web');
    store.save(id, 1, sharedOf(60), 'web');
    expect(store.remove(id)).toBe(true);
    expect(store.read(id)).toBeUndefined();
    expect(store.undo(id, 'web')).toBeUndefined();
    expect(store.remove(id)).toBe(false);
  });

  it('keeps a plan until the days after its event are over', () => {
    const clock = fakeClock();
    const store = createPlanStore({ now: clock.now });
    const { id, shared } = store.create(sharedOf(), 'web');
    const lastDay = utcMidnight(shared.event.date) + PLAN_KEEP_DAYS * DAY_MS;
    clock.advance(lastDay - clock.now());
    expect(store.read(id)).toBeDefined();
    clock.advance(DAY_MS);
    expect(store.read(id)).toBeUndefined();
  });

  it('makes room by dropping the plan that expires first', () => {
    const store = createPlanStore({ now: () => START_MS, maxPlans: 2 });
    const soon = store.create(sharedOf(50, { date: '2026-12-20' }), 'web');
    const later = store.create(sharedOf(50, { date: '2027-03-20' }), 'web');
    const latest = store.create(sharedOf(50, { date: '2027-04-20' }), 'web');
    expect(store.read(soon.id)).toBeUndefined();
    expect(store.read(later.id)).toBeDefined();
    expect(store.read(latest.id)).toBeDefined();
  });

  it('survives a restart in its file, with the place a door was on', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'teen-tigada-plans-')), 'plans.db');
    const before = createPlanStore({ path, now: () => START_MS });
    const { id } = before.create(sharedOf(), 'whatsapp');
    before.setPlace('whatsapp', id);
    const after = createPlanStore({ path, now: () => START_MS });
    expect(after.placeOf('whatsapp')).toBe(id);
    expect(after.placeOf('elsewhere')).toBeUndefined();
    expect(after.read(id)?.shared.event.guests).toBe(50);
  });
});
