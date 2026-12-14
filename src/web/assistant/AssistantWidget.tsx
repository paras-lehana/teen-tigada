/**
 * Tigada, the site's assistant: the launcher in the bottom-right corner and its chat panel.
 *
 * Responsibility: own the open state, the voice language and the conversation (use-assistant.ts,
 * so a question in flight survives closing the panel); move focus to the panel's input on open
 * and back to the launcher on close (when focus was in the panel, or nowhere); close on Escape
 * from anywhere; tell the brain what the page shows (planner session + route). Boundary: mount it
 * once inside the router and the PlannerSessionProvider (Layout.tsx); the panel's markup is
 * AssistantPanel's, the launcher's AssistantLauncher's.
 */
import { type ReactElement, useCallback, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { VoiceLanguage } from '../../core/schemas/index.js';
import { usePlannerSession } from '../planner/planner-session.js';
import { AssistantLauncher } from './AssistantLauncher.js';
import { AssistantPanel } from './AssistantPanel.js';
import { buildContext } from './context.js';
import { useAssistant } from './use-assistant.js';
import { useReplyActions } from './use-reply-actions.js';
import { useEscapeAnywhere, useLauncherGutter } from './use-widget-effects.js';

export function AssistantWidget(): ReactElement {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<VoiceLanguage>('en-IN');
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const { values, state } = usePlannerSession();
  const { pathname } = useLocation();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) launcherRef.current?.focus();
  }, []);

  /** Back to the launcher when focus was in the panel or nowhere; else leave it on the page. */
  const closeFromEscape = useCallback(() => {
    const focused = document.activeElement;
    const lost = focused === null || focused === document.body;
    close(lost || panelRef.current?.contains(focused) === true);
  }, [close]);

  const closeSheet = useCallback(() => {
    close(false);
  }, [close]);

  const actions = useReplyActions(closeSheet);
  const context = useCallback(
    () => buildContext(values, state, pathname),
    [values, state, pathname],
  );
  const assistant = useAssistant({ context, language, applyAction: actions.apply });
  const hasPlan = state.status === 'done';

  useLauncherGutter();
  useEscapeAnywhere(open, closeFromEscape);

  return (
    <div className="assistant">
      {open ? (
        <AssistantPanel
          ref={panelRef}
          id={panelId}
          assistant={assistant}
          hasPlan={hasPlan}
          language={language}
          onLanguage={setLanguage}
          onPlanNow={actions.planNow}
          onClose={() => {
            close(true);
          }}
        />
      ) : null}
      <AssistantLauncher
        ref={launcherRef}
        open={open}
        panelId={panelId}
        onToggle={() => {
          if (open) close(true);
          else setOpen(true);
        }}
      />
    </div>
  );
}
