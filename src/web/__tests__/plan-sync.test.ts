/**
 * The two-way sync between the page's plan and its saved copy, without React: a new plan is saved
 * once, typing is one save, a newer version from WhatsApp comes in as an edit, an edit made at the
 * same moment is never lost or overwritten unseen, and a lost connection or a deleted copy leaves
 * the page working. The server is a small fake with real revisions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import type { PlanStamp, SavedPlan } from '../../core/plans/plan-contracts.js';
import { sharedPlanSchema } from '../../core/plans/plan-contracts.js';
import { indiaToday } from '../lib/india-time.js';
import type { ApiResult } from '../lib/api.js';
import type { PlanApi } from '../plans/plan-api.js';
import {
  type PlanSync,
  type RemoteEdit,
  SAVE_DELAY_MS,
  type SyncState,
  createPlanSync,
} from '../plans/plan-sync.js';
import { resultOfSaved } from '../plans/opened-plan.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { eventFixture } from './planner-helpers.js';

const ID = 'TT-7K4M-92QX';
const TODAY = indiaToday();
const NO_LOCKS: ReadonlySet<never> = new Set();

function resultOf(guests: number): TrioResult {
  const event = eventFixture({ guests });
  return {
    event,
    plan: workhorseOffline(event, TODAY),
    review: { verdict: 'approved', issues: [] },
    today: TODAY,
  };
}

const fail = (code: 'NOT_FOUND' | 'CONFLICT' | 'UNAVAILABLE'): ApiResult<never> => ({
  ok: false,
  error: { code, message: code, status: 0 },
});

/** One saved plan with revisions, as the server keeps it. */
class FakeServer implements PlanApi {
  saved: SavedPlan | undefined;
  calls: string[] = [];
  down = false;

  private stamp(): ApiResult<PlanStamp> {
    if (this.saved === undefined) return fail('NOT_FOUND');
    const { id, rev, source, keptUntil } = this.saved;
    return { ok: true, value: { id, rev, source, keptUntil } };
  }
  put(result: TrioResult, source: SavedPlan['source'], rev: number): void {
    const { event, plan, review } = result;
    const shared = sharedPlanSchema.parse({ event, plan, review, locks: [] });
    this.saved = { id: ID, rev, source, keptUntil: '2027-03-01', shared };
  }
  create(shared: Parameters<PlanApi['create']>[0]): Promise<ApiResult<PlanStamp>> {
    this.calls.push('create');
    if (this.down) return Promise.resolve(fail('UNAVAILABLE'));
    const parsed = sharedPlanSchema.parse(shared);
    this.saved = { id: ID, rev: 1, source: 'web', keptUntil: '2027-03-01', shared: parsed };
    return Promise.resolve(this.stamp());
  }
  read(): Promise<ApiResult<SavedPlan>> {
    this.calls.push('read');
    if (this.down) return Promise.resolve(fail('UNAVAILABLE'));
    return Promise.resolve(
      this.saved === undefined ? fail('NOT_FOUND') : { ok: true, value: this.saved },
    );
  }
  revision(): Promise<ApiResult<PlanStamp>> {
    this.calls.push('revision');
    return Promise.resolve(this.stamp());
  }
  replace(
    _id: string,
    baseRev: number,
    shared: Parameters<PlanApi['create']>[0],
  ): Promise<ApiResult<PlanStamp>> {
    this.calls.push('replace');
    if (this.down) return Promise.resolve(fail('UNAVAILABLE'));
    if (this.saved === undefined) return Promise.resolve(fail('NOT_FOUND'));
    if (this.saved.rev !== baseRev) return Promise.resolve(fail('CONFLICT'));
    this.saved = {
      ...this.saved,
      rev: baseRev + 1,
      source: 'web',
      shared: sharedPlanSchema.parse(shared),
    };
    return Promise.resolve(this.stamp());
  }
  remove(): Promise<ApiResult<{ deleted: true }>> {
    this.saved = undefined;
    return Promise.resolve({ ok: true, value: { deleted: true } });
  }
}

interface Page {
  readonly server: FakeServer;
  readonly sync: PlanSync;
  readonly states: SyncState[];
  readonly remote: RemoteEdit[];
  readonly last: () => SyncState | undefined;
}

function pageOn(server = new FakeServer()): Page {
  const sync = createPlanSync(server);
  const states: SyncState[] = [];
  const remote: RemoteEdit[] = [];
  sync.connect({ onState: (s) => states.push(s), onRemote: (edit) => remote.push(edit) });
  return { server, sync, states, remote, last: () => states.at(-1) };
}

const settle = (ms = SAVE_DELAY_MS): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createPlanSync', () => {
  it('saves a new plan once, then each burst of edits as one save', async () => {
    const { server, sync, last } = pageOn();
    const base = resultOf(300);
    sync.follow(base, base, NO_LOCKS);
    await settle();
    expect(last()).toMatchObject({ status: 'saved', id: ID, rev: 1 });
    for (const guests of [310, 320, 330]) sync.follow(base, resultOf(guests), NO_LOCKS);
    await settle();
    expect(server.calls).toEqual(['create', 'replace']);
    expect(server.saved?.shared.event.guests).toBe(330);
    sync.follow(base, resultOf(330), new Set(['venue'] as const));
    await settle();
    expect(server.saved?.shared.locks).toEqual(['venue']);
  });

  it('never saves a sample, and starts afresh for a new run', async () => {
    const { server, sync, last } = pageOn();
    const sample: TrioResult = { ...resultOf(30), sample: true };
    sync.follow(sample, sample, NO_LOCKS);
    await settle();
    expect(server.calls).toEqual([]);
    const run = resultOf(40);
    sync.follow(run, run, NO_LOCKS);
    await settle();
    expect(last()?.status).toBe('saved');
    sync.follow(undefined, undefined, NO_LOCKS);
    expect(last()).toEqual({ status: 'off' });
  });

  it('brings a change made on WhatsApp onto the page once', async () => {
    const { server, sync, remote } = pageOn();
    const base = resultOf(300);
    sync.follow(base, base, NO_LOCKS);
    await settle();
    await sync.look();
    expect(remote).toEqual([]);
    server.put(resultOf(350), 'whatsapp', 2);
    await sync.look();
    expect(remote[0]).toMatchObject({ label: 'Changed on WhatsApp', saved: { rev: 2 } });
    sync.follow(base, resultOf(350), NO_LOCKS);
    await settle();
    await sync.look();
    expect(remote).toHaveLength(1);
    expect(server.calls).not.toContain('replace');
  });

  it('takes the other side’s version first when both changed, and can put its own back', async () => {
    const { server, sync, remote } = pageOn();
    const base = resultOf(300);
    sync.follow(base, base, NO_LOCKS);
    await settle();
    server.put(resultOf(350), 'whatsapp', 2);
    sync.follow(base, resultOf(310), NO_LOCKS);
    await settle();
    expect(remote).toHaveLength(1);
    expect(server.saved?.shared.event.guests).toBe(350);
    sync.follow(base, resultOf(350), NO_LOCKS);
    await settle();
    // Undo on the page: the reader's own version again, saved on top this time.
    sync.follow(base, resultOf(310), NO_LOCKS);
    await settle();
    expect(server.saved).toMatchObject({ rev: 3, shared: { event: { guests: 310 } } });
  });

  it('opens a plan from its ID with the newest version, keeping edits made offline', async () => {
    const server = new FakeServer();
    server.put(resultOf(300), 'web', 4);
    if (server.saved === undefined) throw new Error('saved above');
    const opened = resultOfSaved(server.saved, TODAY);
    const same = pageOn(server);
    same.sync.follow(opened, opened, NO_LOCKS);
    await settle();
    expect(server.calls).toEqual(['read']);
    expect(same.last()).toMatchObject({ status: 'saved', rev: 4 });

    const offline = { ...opened, event: eventFixture({ guests: 320 }) };
    const later = pageOn(server);
    later.sync.follow(offline, offline, NO_LOCKS);
    await settle();
    expect(server.saved).toMatchObject({ rev: 5, shared: { event: { guests: 320 } } });
    expect(later.remote).toEqual([]);
  });

  it('says so when a save fails, and saves everything on the next try', async () => {
    const { server, sync, last } = pageOn();
    const base = resultOf(300);
    server.down = true;
    sync.follow(base, base, NO_LOCKS);
    await settle();
    expect(last()?.status).toBe('failed');
    server.down = false;
    sync.retry();
    await settle(0);
    expect(last()).toMatchObject({ status: 'saved', id: ID });
  });

  it('stops after a delete, here or elsewhere, and can save the plan again', async () => {
    const { server, sync, last } = pageOn();
    const base = resultOf(300);
    sync.follow(base, base, NO_LOCKS);
    await settle();
    expect(await sync.remove()).toBe(true);
    sync.follow(base, resultOf(310), NO_LOCKS);
    await settle();
    expect(last()?.status).toBe('gone');
    expect(server.saved).toBeUndefined();
    sync.retry();
    await settle(0);
    expect(server.saved?.shared.event.guests).toBe(310);
    server.saved = undefined;
    await sync.look();
    expect(last()).toEqual({ status: 'gone' });
    expect(await sync.remove()).toBe(false);
  });
});
