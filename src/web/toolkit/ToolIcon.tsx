/**
 * The toolkit's small line icons: share actions and status marks.
 *
 * Responsibility: one 24 px stroke icon per name, drawn in the text colour around it and hidden
 * from screen readers, so the words beside it stay the accessible name and a status never rests
 * on colour alone (the icon's shape tells it too). Boundary: decoration only; toolkit.css sizes it.
 */
import type { ReactElement } from 'react';

/** Stroke paths on a 24 px grid. */
const TOOL_ICON_PATHS = {
  copy: 'M9 9h11v12H9zM5 15H4V4h11v1',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  whatsapp: 'M20.5 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-4.8A8.5 8.5 0 1 1 20.5 12z',
  check: 'M4 12.5l5 5L20 6.5',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v6M12 7.5v.01',
  moved: 'M4 12h15M14 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
} as const;

export type ToolIconName = keyof typeof TOOL_ICON_PATHS;

export function ToolIcon({ name }: { readonly name: ToolIconName }): ReactElement {
  return (
    <svg className="tool-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TOOL_ICON_PATHS[name]} />
    </svg>
  );
}
