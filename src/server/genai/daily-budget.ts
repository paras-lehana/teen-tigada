/**
 * Daily budget guard: keeps every model under its free-tier daily cap.
 *
 * Responsibility: count requests per model for the current quota day, report a model spent at
 * its limit (or marked spent early when Google says its daily quota is gone), and start every
 * model afresh when the quota day changes at midnight Pacific time.
 * Boundary: in memory, per process (a restart forgets the count, which errs towards Google's own
 * limit answering 429, handled by llm-client.ts); the clock is injected.
 */
import { localDate } from '../../core/dates.js';

/** Google resets the Gemini API's daily quotas at midnight Pacific time. */
const QUOTA_TIME_ZONE = 'America/Los_Angeles';

export interface DailyBudget {
  /** True while `model` has requests left today. */
  available(model: string): boolean;
  /** Records one request (Google counts failed ones too). */
  spend(model: string): void;
  /** Marks `model` spent for the rest of the quota day (a per-day 429). */
  exhaust(model: string): void;
}

export interface DailyBudgetOptions {
  readonly dailyLimit: number;
  readonly now: () => number;
  /**
   * Models billed to a credit rather than a free daily allowance (Vertex AI): never counted
   * against `dailyLimit`, only stopped for the day when Google says their quota is gone.
   */
  readonly uncapped?: ReadonlySet<string>;
}

/**
 * A guard allowing `dailyLimit` requests per model per quota day.
 * @example
 * const budget = createDailyBudget({ dailyLimit: 450, now: Date.now });
 * budget.available('gemini-3.5-flash-lite'); // true
 */
export function createDailyBudget(options: DailyBudgetOptions): DailyBudget {
  const { dailyLimit, now } = options;
  const uncapped = options.uncapped ?? new Set<string>();
  let day = localDate(now(), QUOTA_TIME_ZONE);
  const used = new Map<string, number>();
  const spent = new Set<string>();
  /** A new quota day starts with every count at zero. */
  const rollOver = (): void => {
    const today = localDate(now(), QUOTA_TIME_ZONE);
    if (today === day) return;
    used.clear();
    spent.clear();
    day = today;
  };
  const usedToday = (model: string): number => used.get(model) ?? 0;
  return {
    available(model) {
      rollOver();
      if (spent.has(model)) return false;
      return uncapped.has(model) || usedToday(model) < dailyLimit;
    },
    spend(model) {
      rollOver();
      used.set(model, usedToday(model) + 1);
    },
    exhaust(model) {
      rollOver();
      spent.add(model);
    },
  };
}
