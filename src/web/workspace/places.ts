/**
 * The plan menu's places: every part of a finished plan, every tool, and the event day.
 *
 * Responsibility: one list, in groups, that the sidebar and the phone's drop-down both show; each
 * place is an ordinary link (a part of the home page by its hash, or the dashboard's own page), so
 * it can be opened from any page and shared. Boundary: data only; go-to-place.ts carries out a
 * hash and WorkspaceNav.tsx draws the list.
 */
import { TOOLKIT_TABS, type ToolkitTab } from '../../core/schemas/index.js';
import { TOOL_NAMES } from '../assistant/assistant-words.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';

/** The dashboard's place in the menu (it is a page of its own). */
export const LIVE_PLACE = 'live';
/** A tool's hash is this plus its tab: "#tool-drill". */
export const TOOL_PLACE_PREFIX = 'tool-';

export interface Place {
  /** The hash without "#", or LIVE_PLACE. */
  readonly id: string;
  readonly label: string;
  readonly to: string;
}

export interface PlaceGroup {
  readonly title: string;
  readonly places: readonly Place[];
}

function onHome(id: string, label: string): Place {
  return { id, label, to: `/#${id}` };
}

function toolPlace(tool: ToolkitTab): Place {
  return onHome(`${TOOL_PLACE_PREFIX}${tool}`, TOOL_NAMES[tool]);
}

export const PLACE_GROUPS: readonly PlaceGroup[] = [
  {
    title: 'Your plan',
    places: [
      onHome(ELEMENT_IDS.planOverview, 'Overview'),
      onHome(ELEMENT_IDS.planSchedule, 'Schedule'),
      onHome(ELEMENT_IDS.planBudget, 'Budget'),
      onHome(ELEMENT_IDS.planChecklist, 'Checklist'),
      onHome(ELEMENT_IDS.planChecked, 'Checked'),
      onHome(ELEMENT_IDS.planId, 'WhatsApp & plan ID'),
    ],
  },
  { title: 'Tools', places: TOOLKIT_TABS.map(toolPlace) },
  {
    title: 'Event day',
    places: [
      { id: LIVE_PLACE, label: 'Live dashboard', to: '/live' },
      onHome(ELEMENT_IDS.guestQr, 'Guest QR'),
    ],
  },
  { title: 'Start again', places: [onHome(ELEMENT_IDS.planner, 'Edit or new event')] },
];

/** The parts of the plan the menu follows while the page scrolls, in page order. */
export const PLAN_PARTS: readonly string[] = [
  ELEMENT_IDS.planOverview,
  ELEMENT_IDS.planSchedule,
  ELEMENT_IDS.planBudget,
  ELEMENT_IDS.planChecklist,
  ELEMENT_IDS.planChecked,
];

/**
 * The tool a place opens, if it is one.
 * @example
 * toolOfPlace('tool-drill'); // 'drill'
 */
export function toolOfPlace(id: string): ToolkitTab | undefined {
  return TOOLKIT_TABS.find((tool) => id === `${TOOL_PLACE_PREFIX}${tool}`);
}

/**
 * A place's words in the menu.
 * @example
 * labelOfPlace('plan-budget'); // 'Budget'
 */
export function labelOfPlace(id: string | undefined): string | undefined {
  return PLACE_GROUPS.flatMap((group) => group.places).find((place) => place.id === id)?.label;
}
