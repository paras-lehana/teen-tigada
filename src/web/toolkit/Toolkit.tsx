/**
 * The toolkit as the planner mounts it: the shell with all eight tools.
 *
 * Responsibility: hand the app's registry to ToolkitShell, so the planner needs only the finished
 * run, the transcript and the live region; above it, the note of the last edit (what changed, and
 * Undo), because applying a what-if or a Plan B redraws every tool for the edited plan. Boundary:
 * composition only; the tab behaviour is ToolkitShell.tsx's and the tools are registry.ts's.
 */
import type { ReactElement } from 'react';
import { EditNote } from '../planner/plan/EditNote.js';
import { useOptionalPlannerSession } from '../planner/planner-session.js';
import { TOOLKIT_REGISTRY } from './registry.js';
import { ToolkitShell } from './ToolkitShell.js';
import type { ToolTabProps } from './types.js';

export function Toolkit({ result, turns, onNotice }: ToolTabProps): ReactElement {
  const session = useOptionalPlannerSession();
  const lastEdit = session?.lastEdit;
  return (
    <>
      {session === null || lastEdit === undefined ? null : (
        <EditNote edit={lastEdit} onUndo={session.undo} announce={false} />
      )}
      <ToolkitShell registry={TOOLKIT_REGISTRY} result={result} turns={turns} onNotice={onNotice} />
    </>
  );
}
