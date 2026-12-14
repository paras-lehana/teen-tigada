/**
 * The shield's tally: how many messages it stopped, and the last few reasons.
 *
 * Responsibility: count every blocked attempt (chat, voice, WhatsApp, the "Try to break it" box)
 * and keep the ten most recent with the time and the plain-English reason, for the live counter
 * on the page. Boundary: in memory for this process (a restart starts again at zero); it never
 * keeps the attempted text itself, only the reason.
 */
import type { ShieldStats, ShieldVerdict } from '../../core/schemas/assistant.js';

const RECENT = 10;

export interface ShieldLog {
  record(verdict: ShieldVerdict): void;
  stats(): ShieldStats;
}

/**
 * A fresh tally on the injected clock.
 * @example
 * const log = createShieldLog(Date.now); log.stats().blocked; // 0
 */
export function createShieldLog(now: () => number): ShieldLog {
  let blocked = 0;
  const recent: ShieldStats['recent'][number][] = [];
  return {
    record(verdict) {
      const reason = verdict.reasons[0];
      if (verdict.allowed || reason === undefined) return;
      blocked += 1;
      recent.unshift({ at: new Date(now()).toISOString(), ...reason });
      recent.length = Math.min(recent.length, RECENT);
    },
    stats() {
      return { blocked, recent: [...recent] };
    },
  };
}
