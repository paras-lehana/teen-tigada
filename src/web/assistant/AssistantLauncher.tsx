/**
 * The assistant's launcher: a round face button on a phone, a collapsed "Trishund · Online" bar
 * with a chevron from 768 px.
 *
 * Responsibility: one button (aria-expanded, named "Trishund · Online: open the Trishund AI
 * assistant", so the name starts with the bar's visible words) with the logo mark and a green
 * online dot; the bar's words are the same button seen wider. Boundary:
 * markup only; the widget owns the open state and where focus goes.
 */
import type { ReactElement, Ref } from 'react';
import { LAUNCHER_BAR, LAUNCHER_LABEL } from './assistant-words.js';
import { TrishundFace } from './TrishundFace.js';
import { tourTarget } from '../tour/tour-targets.js';

export interface AssistantLauncherProps {
  readonly ref: Ref<HTMLButtonElement>;
  readonly open: boolean;
  /** The panel's id, named in aria-controls while it is open. */
  readonly panelId: string;
  readonly onToggle: () => void;
}

export function AssistantLauncher({
  ref,
  open,
  panelId,
  onToggle,
}: AssistantLauncherProps): ReactElement {
  return (
    <button
      ref={ref}
      type="button"
      className="assistant-launcher"
      {...tourTarget('assistant')}
      aria-label={LAUNCHER_LABEL}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={onToggle}
    >
      <span className="assistant-launcher__face">
        <TrishundFace />
        <span className="assistant-online-dot" />
      </span>
      <span className="assistant-launcher__bar" aria-hidden="true">
        {LAUNCHER_BAR}
      </span>
      <svg
        className="assistant-launcher__chevron"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6 15l6-6 6 6" />
      </svg>
    </button>
  );
}
