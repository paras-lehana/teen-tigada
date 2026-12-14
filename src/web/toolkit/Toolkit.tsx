/**
 * The toolkit as the planner mounts it: the shell with all eight tools.
 *
 * Responsibility: hand the app's registry to ToolkitShell, so the planner needs only the finished
 * run, the transcript and the live region. Boundary: composition only; the tab behaviour is
 * ToolkitShell.tsx's and the tools are registry.ts's.
 */
import type { ReactElement } from 'react';
import { TOOLKIT_REGISTRY } from './registry.js';
import { ToolkitShell } from './ToolkitShell.js';
import type { ToolTabProps } from './types.js';

export function Toolkit({ result, turns, onNotice }: ToolTabProps): ReactElement {
  return (
    <ToolkitShell registry={TOOLKIT_REGISTRY} result={result} turns={turns} onNotice={onNotice} />
  );
}
