/**
 * The toolkit's two window events: a tab asked for from elsewhere, and the tab now open.
 *
 * Responsibility: open the tab each `tt:open-tool` event names (the assistant, the demo tour and
 * the plan menu send it) and announce the open one with `tt:tool-shown`, which the plan menu marks.
 * Boundary: events only; the tabs and their state are ToolkitShell.tsx's.
 */
import { useEffect } from 'react';
import type { ToolkitTab } from '../../core/schemas/index.js';
import { OPEN_TOOL_EVENT, TOOL_SHOWN_EVENT } from '../assistant/page-actions.js';
import { toolFromDetail } from './tab-keys.js';

/**
 * Listens for asked-for tabs and announces the open one.
 * @example
 * useToolEvents(active, open);
 */
export function useToolEvents(active: ToolkitTab, open: (tool: ToolkitTab) => void): void {
  useEffect(() => {
    function onOpen(event: Event): void {
      const tool = event instanceof CustomEvent ? toolFromDetail(event.detail) : undefined;
      if (tool !== undefined) open(tool);
    }
    window.addEventListener(OPEN_TOOL_EVENT, onOpen);
    return () => {
      window.removeEventListener(OPEN_TOOL_EVENT, onOpen);
    };
  }, [open]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(TOOL_SHOWN_EVENT, { detail: { tool: active } }));
  }, [active]);
}
