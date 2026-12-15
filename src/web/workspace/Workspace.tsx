/**
 * A finished plan's frame: the plan menu beside whatever part of it is on the page.
 *
 * Responsibility: the one layout the plan (home page) and the live dashboard share, so the same
 * menu sits in the same place on both. Boundary: layout only (workspace.css).
 */
import type { ReactElement, ReactNode } from 'react';
import { WorkspaceNav, type WorkspaceNavProps } from './WorkspaceNav.js';

export interface WorkspaceProps extends WorkspaceNavProps {
  readonly children: ReactNode;
}

export function Workspace({ page, children }: WorkspaceProps): ReactElement {
  return (
    <div className="workspace">
      <WorkspaceNav page={page} />
      <div className="workspace__main">{children}</div>
    </div>
  );
}
