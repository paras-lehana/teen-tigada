/**
 * Keeps the plan on the page and its saved copy the same, whichever side changed.
 *
 * Responsibility: save a new plan under an ID, save each edit a moment after it (one save at a
 * time), and ask now and then whether WhatsApp or another device saved a newer version. The newer
 * version then comes onto the page as one undoable edit; an edit made here at the same time stays
 * one Undo away, and nothing is ever overwritten unseen. Without a connection the page works on
 * and says the plan is not saved online. Boundary: no React and no markup; the calls are
 * plan-api.ts's, the hook use-plan-sync.ts's.
 */
import { canonicalJson } from '../../core/canonical-json.js';
import {
  PLAN_SOURCE_WORDS,
  type PlanStamp,
  type SavedPlan,
} from '../../core/plans/plan-contracts.js';
import type { BudgetCategory, EventDetails, EventPlan, Review } from '../../core/schemas/index.js';
import type { TrioResult } from '../planner/orchestrate.js';
import type { PlanApi } from './plan-api.js';

/** An edit is saved this long after the last one, so typing an amount is one save. */
export const SAVE_DELAY_MS = 700;

export type SaveStatus = 'off' | 'saving' | 'saved' | 'failed' | 'gone';

/** What the page shows about the saved copy. */
export interface SyncState {
  readonly status: SaveStatus;
  readonly id?: string;
  readonly rev?: number;
  readonly keptUntil?: string;
}

/** A newer version made somewhere else, ready to become the page's plan. */
export interface RemoteEdit {
  readonly saved: SavedPlan;
  /** "Changed on WhatsApp". */
  readonly label: string;
}

export interface SyncListener {
  readonly onState: (state: SyncState) => void;
  readonly onRemote: (edit: RemoteEdit) => void;
}

export interface PlanSync {
  /** Who hears about the saved copy; returns how to stop listening. */
  connect(listener: SyncListener): () => void;
  /** The page's plan now: `base` is the run or the opened plan its edits belong to. */
  follow(
    base: TrioResult | undefined,
    result: TrioResult | undefined,
    locks: ReadonlySet<BudgetCategory>,
  ): void;
  /** Asks whether a newer version was saved somewhere else. */
  look(): Promise<void>;
  /** Tries again after a failed save, or saves a deleted plan afresh. */
  readonly retry: () => void;
  /** Deletes the saved copy; the page keeps its plan. */
  readonly remove: () => Promise<boolean>;
}

interface Contents {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly locks: readonly BudgetCategory[];
}

interface Version extends Contents {
  readonly review: Review;
  readonly key: string;
}

/** Two versions with the same contents have the same key, whoever wrote them. */
function keyOf({ event, plan, locks }: Contents): string {
  return canonicalJson([event, plan, [...locks].sort()]);
}

/**
 * The sync for one page.
 * @example
 * const sync = createPlanSync(planApi);
 * const stop = sync.connect({ onState, onRemote });
 * sync.follow(base, result, locks);
 */
export function createPlanSync(api: PlanApi, delayMs: number = SAVE_DELAY_MS): PlanSync {
  let listener: SyncListener | undefined;
  let base: TrioResult | undefined;
  let state: SyncState = { status: 'off' };
  /** The page's version; undefined while there is none to save (or a newer one is on its way). */
  let local: Version | undefined;
  /** The key both sides agree on. */
  let agreed: string | undefined;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (next: SyncState): void => {
    state = next;
    listener?.onState(next);
  };
  const stamp = ({ id, rev, keptUntil }: PlanStamp): void => {
    show({ status: 'saved', id, rev, keptUntil });
  };
  const unsaved = (): boolean => local !== undefined && local.key !== agreed;

  /** The newest saved version; it comes onto the page when the page has an older one. */
  const takeNewest = async (id: string, seen: number): Promise<void> => {
    const mine = base;
    const read = await api.read(id);
    if (base !== mine) return;
    if (!read.ok) {
      show(read.error.code === 'NOT_FOUND' ? { status: 'gone' } : { ...state, status: 'failed' });
      return;
    }
    const saved = read.value;
    const theirs = keyOf(saved.shared);
    const same = local?.key === theirs;
    stamp(saved);
    if (same || saved.rev > seen) agreed = theirs;
    if (same || saved.rev <= seen) return;
    // The page takes it as one edit and then follows with the same contents.
    local = undefined;
    listener?.onRemote({ saved, label: `Changed on ${PLAN_SOURCE_WORDS[saved.source]}` });
  };

  const save = async (version: Version): Promise<void> => {
    const mine = base;
    const { key, ...shared } = version;
    const body = { ...shared, locks: [...shared.locks] };
    const { id, rev } = state;
    show({ ...state, status: 'saving' });
    const known = id !== undefined && rev !== undefined;
    const sent = known ? await api.replace(id, rev, body) : await api.create(body);
    if (base !== mine) return;
    if (sent.ok) {
      agreed = key;
      stamp(sent.value);
    } else if (sent.error.code === 'CONFLICT' && known) await takeNewest(id, rev);
    else if (sent.error.code === 'NOT_FOUND') show({ status: 'gone' });
    else show({ ...state, status: 'failed' });
  };

  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void saveNow(), delayMs);
  };

  /** One call at a time; what changed meanwhile is saved right after. */
  const exclusively = async (job: () => Promise<void>): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      await job();
    } catch {
      show({ ...state, status: 'failed' });
    } finally {
      busy = false;
    }
    if (unsaved() && state.status !== 'failed' && state.status !== 'gone') schedule();
  };

  const saveNow = (): Promise<void> =>
    exclusively(async () => {
      if (local !== undefined && unsaved()) await save(local);
    });

  return {
    connect(next) {
      listener = next;
      next.onState(state);
      return () => {
        if (listener === next) listener = undefined;
      };
    },
    follow(nextBase, result, locks) {
      const opened = nextBase === base ? undefined : nextBase?.saved;
      if (nextBase !== base) {
        base = nextBase;
        agreed = undefined;
        clearTimeout(timer);
        show(
          opened === undefined
            ? { status: 'off' }
            : { status: 'saving', id: opened.id, rev: opened.rev },
        );
      }
      if (result === undefined || result.sample === true) {
        local = undefined;
        return;
      }
      const { event, plan, review } = result;
      const contents = { event, plan, locks: [...locks] };
      local = { ...contents, review, key: keyOf(contents) };
      // Opened from its saved copy: see what is there before saving anything over it.
      if (opened !== undefined) void exclusively(() => takeNewest(opened.id, opened.rev));
      else if (unsaved() && state.status !== 'gone') schedule();
    },
    look: () =>
      exclusively(async () => {
        const { id, rev = 0, status } = state;
        if (status !== 'saved' || id === undefined || local === undefined || unsaved()) return;
        const found = await api.revision(id);
        if (found.ok && found.value.rev > rev) await takeNewest(id, rev);
        else if (!found.ok && found.error.code === 'NOT_FOUND') show({ status: 'gone' });
      }),
    retry() {
      agreed = undefined;
      if (state.status === 'gone') show({ status: 'saving' });
      void saveNow();
    },
    async remove() {
      const { id } = state;
      if (id === undefined || busy) return false;
      const removed = await api.remove(id);
      if (removed.ok) show({ status: 'gone' });
      return removed.ok;
    },
  };
}
