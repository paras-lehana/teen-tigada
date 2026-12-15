/**
 * The toolkit under a finished plan: eight tools in one row of tabs, one open at a time.
 *
 * Responsibility: the WAI-ARIA tabs pattern (roving tabindex; Left, Right, Home, End; a focusable
 * panel named by its tab); the tab the assistant or the demo tour asks for (`tt:open-tool`), and word of the tab now open (`tt:tool-shown`); each
 * visited tool kept mounted (hidden) so its answer survives a look at another tab, every tool fresh
 * for a new plan; on a phone the tab row scrolls sideways, keeping the open tab in view. Boundary:
 * the tools come as a registry (registry.ts; stand-ins in tests) and announce through `onNotice`.
 */
import {
  type KeyboardEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { TOOLKIT_TABS, type ToolkitTab } from '../../core/schemas/index.js';
import { TOOLKIT_ID, firstToolkitTab } from '../assistant/page-actions.js';
import { tabAfterKey } from './tab-keys.js';
import type { ToolTab, ToolTabProps } from './types.js';
import { useToolEvents } from './use-tool-events.js';
import { tourTarget } from '../tour/tour-targets.js';

/** One tool in the row: the tab's words and the panel's component. */
export interface ToolEntry {
  readonly label: string;
  readonly tab: ToolTab;
}

export type ToolkitRegistry = Readonly<Record<ToolkitTab, ToolEntry>>;

export interface ToolkitShellProps extends ToolTabProps {
  readonly registry: ToolkitRegistry;
}

const FIRST_TAB: ToolkitTab = TOOLKIT_TABS[0];

/** The id of a tool's tab or panel, unique per toolkit on the page. */
function partId(baseId: string, part: 'tab' | 'panel', tool: ToolkitTab): string {
  return `${baseId}-${part}-${tool}`;
}

export function ToolkitShell({
  registry,
  result,
  turns,
  onNotice,
}: ToolkitShellProps): ReactElement {
  const baseId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<ToolkitTab>(() => firstToolkitTab(FIRST_TAB));
  const [visited, setVisited] = useState<ReadonlySet<ToolkitTab>>(() => new Set([active]));
  const [run, setRun] = useState({ result, count: 0 });
  const tabId = (tool: ToolkitTab): string => partId(baseId, 'tab', tool);
  const panelId = (tool: ToolkitTab): string => partId(baseId, 'panel', tool);

  if (run.result !== result) {
    // A new plan: every tool starts afresh on it, so no answer about the old plan stays on screen.
    setRun({ result, count: run.count + 1 });
    setVisited(new Set([active]));
  }

  const open = useCallback((tool: ToolkitTab) => {
    setActive(tool);
    setVisited((seen) => (seen.has(tool) ? seen : new Set([...seen, tool])));
  }, []);
  useToolEvents(active, open);

  useEffect(() => {
    // Keeps the open tab in view in the phone's sideways-scrolling row (no-op when all fit).
    const row = list.current;
    const tab = document.getElementById(partId(baseId, 'tab', active));
    if (row === null || tab === null) return;
    row.scrollLeft = Math.max(0, tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2);
  }, [active, baseId]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const next = tabAfterKey(active, event.key);
    if (next === undefined) return;
    event.preventDefault();
    open(next);
    document.getElementById(tabId(next))?.focus();
  }

  return (
    <section
      id={TOOLKIT_ID}
      className="card toolkit no-print"
      aria-labelledby={`${baseId}-title`}
      {...tourTarget('toolkit')}
    >
      <h2 id={`${baseId}-title`}>Toolkit</h2>
      <p className="tool-lead">
        Test this plan before the day: change one thing, rehearse a problem, check the money and the
        calendar. Each tool works on your device, on the plan above.
      </p>
      <div ref={list} className="toolkit__tabs" role="tablist" aria-label="Toolkit tools">
        {TOOLKIT_TABS.map((tool) => (
          <button
            key={tool}
            id={tabId(tool)}
            type="button"
            role="tab"
            className="toolkit__tab"
            aria-selected={tool === active}
            aria-controls={panelId(tool)}
            tabIndex={tool === active ? 0 : -1}
            onClick={() => open(tool)}
            onKeyDown={onKeyDown}
          >
            {registry[tool].label}
          </button>
        ))}
      </div>
      {TOOLKIT_TABS.map((tool) => {
        const Tool = registry[tool].tab;
        return (
          <div
            key={tool}
            id={panelId(tool)}
            role="tabpanel"
            className="toolkit__panel"
            aria-labelledby={tabId(tool)}
            tabIndex={0}
            hidden={tool !== active}
          >
            {visited.has(tool) ? (
              <Tool key={run.count} result={result} turns={turns} onNotice={onNotice} />
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
