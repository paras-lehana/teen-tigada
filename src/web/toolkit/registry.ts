/**
 * The toolkit's eight tools, in the tab order core's TOOLKIT_TABS sets.
 *
 * Responsibility: one entry per tab, its name (TOOL_NAMES, which the assistant also says) and its
 * component, keyed by the closed ToolkitTab union so a missing tool is a compile error. Boundary:
 * data only; the shell is ToolkitShell.tsx, the first four tools live in a/ and the last four in b/.
 */
import type { ToolkitTab } from '../../core/schemas/index.js';
import { TOOL_NAMES } from '../assistant/assistant-words.js';
import { BudgetRiskTab } from './a/BudgetRiskTab.js';
import { DrillTab } from './a/DrillTab.js';
import { RealityTab } from './a/RealityTab.js';
import { WhatIfTab } from './a/WhatIfTab.js';
import { ArenaTab } from './b/ArenaTab.js';
import { EventKitTab } from './b/EventKitTab.js';
import { PassportTab } from './b/PassportTab.js';
import { TasksTab } from './b/TasksTab.js';
import type { ToolEntry } from './ToolkitShell.js';

export const TOOLKIT_REGISTRY: Readonly<Record<ToolkitTab, ToolEntry>> = {
  what_if: { label: TOOL_NAMES.what_if, tab: WhatIfTab },
  drill: { label: TOOL_NAMES.drill, tab: DrillTab },
  budget_risk: { label: TOOL_NAMES.budget_risk, tab: BudgetRiskTab },
  reality_check: { label: TOOL_NAMES.reality_check, tab: RealityTab },
  event_kit: { label: TOOL_NAMES.event_kit, tab: EventKitTab },
  tasks: { label: TOOL_NAMES.tasks, tab: TasksTab },
  arena: { label: TOOL_NAMES.arena, tab: ArenaTab },
  passport: { label: TOOL_NAMES.passport, tab: PassportTab },
};
