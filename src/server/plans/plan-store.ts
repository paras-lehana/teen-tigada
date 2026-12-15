/**
 * The saved plans, in one SQLite file (or in memory when no file is configured).
 *
 * Responsibility: create a plan under a fresh id, read it, save a new version only on top of the
 * revision it was made from (`changed` otherwise, so two doors never overwrite each other), step
 * one version back, delete it with its history, and remember which plan a door was on. Expired
 * plans go first, and the number held is bounded. Boundary: SQL and ids only; what a plan may hold
 * is core's schema, which every row passes again on the way out, and nothing here logs an id.
 */
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { INDIA_TIME_ZONE, localDate } from '../../core/dates.js';
import {
  MAX_PLAN_VERSIONS,
  MAX_SAVED_PLANS,
  type PlanSource,
  type SavedPlan,
  type SharedPlan,
  keptUntil,
  savedPlanSchema,
} from '../../core/plans/plan-contracts.js';
import { planIdFrom } from '../../core/plans/plan-id.js';
import { type Result, err, ok } from '../../core/result.js';

const ID_BYTES = 8;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL, source TEXT NOT NULL,
    kept_until TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS plans_kept_until ON plans (kept_until);
  CREATE TABLE IF NOT EXISTS versions (
    id TEXT NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (id, rev)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS places (name TEXT PRIMARY KEY, id TEXT NOT NULL) STRICT;
`;

/** Why a save was refused: no such plan (any more), or someone saved a newer version first. */
export type SaveFailure = 'unknown' | 'changed';

export interface PlanStore {
  create(shared: SharedPlan, source: PlanSource): SavedPlan;
  read(id: string): SavedPlan | undefined;
  save(
    id: string,
    baseRev: number,
    shared: SharedPlan,
    source: PlanSource,
  ): Result<SavedPlan, SaveFailure>;
  /** The version before the current one, saved as the newest; undefined when there is none. */
  undo(id: string, source: PlanSource): SavedPlan | undefined;
  remove(id: string): boolean;
  /** The plan a door without a page is on ("whatsapp"), so a restart does not lose it. */
  placeOf(door: string): string | undefined;
  setPlace(door: string, id: string): void;
}

export interface PlanStoreOptions {
  /** The database file; left out, plans last until the server restarts. */
  readonly path?: string | undefined;
  readonly now: () => number;
  readonly newBytes?: (count: number) => Uint8Array;
  readonly maxPlans?: number;
}

/**
 * Opens the store, making its tables on first use.
 * @example
 * const plans = createPlanStore({ path: '/data/plans.db', now: Date.now });
 * plans.create(shared, 'web').id; // 'TT-7K4M-92QX'
 */
export function createPlanStore(options: PlanStoreOptions): PlanStore {
  const { now, newBytes = randomBytes, maxPlans = MAX_SAVED_PLANS } = options;
  const db = new DatabaseSync(options.path ?? ':memory:');
  // WAL lets a backup read the file while the server writes; a busy file waits instead of failing.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 2000;');
  db.exec(SCHEMA);
  const sql = {
    insert: db.prepare(
      'INSERT INTO plans (id, rev, body, source, kept_until) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET rev = excluded.rev, body = excluded.body, source = excluded.source, kept_until = excluded.kept_until',
    ),
    one: db.prepare('SELECT id, rev, body, source, kept_until FROM plans WHERE id = ?'),
    count: db.prepare('SELECT count(*) AS held FROM plans'),
    soonest: db.prepare('SELECT id FROM plans ORDER BY kept_until LIMIT ?'),
    expired: db.prepare('SELECT id FROM plans WHERE kept_until < ?'),
    drop: db.prepare('DELETE FROM plans WHERE id = ?'),
    dropVersions: db.prepare('DELETE FROM versions WHERE id = ?'),
    keepVersion: db.prepare('INSERT OR REPLACE INTO versions (id, rev, body) VALUES (?, ?, ?)'),
    lastVersion: db.prepare(
      'SELECT rev, body FROM versions WHERE id = ? ORDER BY rev DESC LIMIT 1',
    ),
    dropVersion: db.prepare('DELETE FROM versions WHERE id = ? AND rev = ?'),
    trimVersions: db.prepare('DELETE FROM versions WHERE id = ? AND rev <= ?'),
    place: db.prepare('SELECT id FROM places WHERE name = ?'),
    setPlace: db.prepare('INSERT OR REPLACE INTO places (name, id) VALUES (?, ?)'),
  };

  const remove = (id: string): boolean => {
    sql.dropVersions.run(id);
    return Number(sql.drop.run(id).changes) > 0;
  };

  /** Plans past their day go, then the soonest to expire when the store is full. */
  const sweep = (): void => {
    const today = localDate(now(), INDIA_TIME_ZONE);
    for (const row of sql.expired.all(today)) remove(String(row.id));
    const over = Number(sql.count.get()?.held ?? 0) - maxPlans;
    if (over > 0) for (const row of sql.soonest.all(over)) remove(String(row.id));
  };

  const write = (id: string, rev: number, shared: SharedPlan, source: PlanSource): SavedPlan => {
    const until = keptUntil(shared.event.date);
    sql.insert.run(id, rev, JSON.stringify(shared), source, until);
    return { id, rev, source, keptUntil: until, shared };
  };

  const read = (id: string): SavedPlan | undefined => {
    const row = sql.one.get(id);
    if (row === undefined || String(row.kept_until) < localDate(now(), INDIA_TIME_ZONE)) {
      return undefined;
    }
    const shared: unknown = JSON.parse(String(row.body));
    const parsed = savedPlanSchema.safeParse({
      id: row.id,
      rev: row.rev,
      source: row.source,
      keptUntil: row.kept_until,
      shared,
    });
    return parsed.success ? parsed.data : undefined;
  };

  const freshId = (): string => {
    for (;;) {
      const id = planIdFrom(newBytes(ID_BYTES));
      if (id !== undefined && sql.one.get(id) === undefined) return id;
    }
  };

  return {
    create(shared, source) {
      const made = write(freshId(), 1, shared, source);
      sweep();
      return made;
    },
    read,
    save(id, baseRev, shared, source) {
      const current = read(id);
      if (current === undefined) return err('unknown');
      if (current.rev !== baseRev) return err('changed');
      sql.keepVersion.run(id, current.rev, JSON.stringify(current.shared));
      sql.trimVersions.run(id, current.rev - MAX_PLAN_VERSIONS);
      return ok(write(id, current.rev + 1, shared, source));
    },
    undo(id, source) {
      const current = read(id);
      const before = sql.lastVersion.get(id);
      if (current === undefined || before === undefined) return undefined;
      const shared = savedPlanSchema.shape.shared.safeParse(JSON.parse(String(before.body)));
      sql.dropVersion.run(id, Number(before.rev));
      return shared.success ? write(id, current.rev + 1, shared.data, source) : undefined;
    },
    remove,
    placeOf(door) {
      const row = sql.place.get(door);
      return row === undefined ? undefined : String(row.id);
    },
    setPlace(door, id) {
      sql.setPlace.run(door, id);
    },
  };
}
