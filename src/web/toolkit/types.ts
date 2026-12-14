/**
 * The toolkit's contract: what every tab under a finished plan receives.
 *
 * Responsibility: one props shape for the eight tabs (What if, Plan B drill, Budget risk, Reality
 * check, Event kit, Tasks, Solo vs Trio, Plan passport), so the toolkit shell can show any of them
 * and each tab runs core's engines on the same plan. Boundary: types only.
 */
import type { ReactElement } from 'react';
import type { TrioResult } from '../planner/orchestrate.js';
import type { Turn } from '../planner/turns.js';

export interface ToolTabProps {
  /** The finished run: the event, the checked plan, the final review and the day it ran. */
  readonly result: TrioResult;
  /** The team room's transcript: who worked, the rounds, the models (for the arena and passport). */
  readonly turns: readonly Turn[];
  /** Says something in the planner's one polite live region ("Copied the invite."). */
  readonly onNotice: (message: string) => void;
}

export type ToolTab = (props: ToolTabProps) => ReactElement;
