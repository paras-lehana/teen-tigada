/**
 * Trishund, the site's assistant: the launcher in the bottom-right corner and its chat panel.
 *
 * Responsibility: own the open state (open on arrival at chat.trishund.in or /?chat, once the page
 * is hydrated), the voice language and the conversation (use-assistant.ts,
 * so a question in flight survives closing the panel); move focus to the panel's input on open
 * and back to the launcher on close (when focus was in the panel, or nowhere); close on Escape
 * from anywhere; tell the brain what the page shows (planner session + route). The panel's code
 * loads when the launcher first opens it, behind a small announced loading state in the panel's
 * own fixed frame, so nothing on the page moves.
 * Boundary: mount it once inside the router and the PlannerSessionProvider (Layout.tsx); the
 * panel's markup is AssistantPanel's, the launcher's AssistantLauncher's.
 */
import {
  type ReactElement,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { VoiceLanguage } from '../../core/schemas/index.js';
import { LoadingState } from '../components/LoadingState.js';
import { useHydrated } from '../lib/use-hydrated.js';
import { usePlannerSession } from '../planner/planner-session.js';
import { AssistantLauncher } from './AssistantLauncher.js';
import { CHAT_PARAM, arrivedForChat } from './chat-arrival.js';
import { buildContext } from './context.js';
import { useAssistant } from './use-assistant.js';
import { useReplyActions } from './use-reply-actions.js';
import { useEscapeAnywhere, useLauncherGutter } from './use-widget-effects.js';

// Efficiency: most visits never open the chat, so its panel (the conversation, the composer and
// the voice parts) stays out of the first download and loads when the launcher opens it.
const AssistantPanel = lazy(async () => {
  const module = await import('./AssistantPanel.js');
  return { default: module.AssistantPanel };
});

export function AssistantWidget(): ReactElement {
  // A visit for the chat starts open; it shows once hydrated, so the built page still matches.
  const [wantsOpen, setOpen] = useState(arrivedForChat);
  const hydrated = useHydrated();
  const open = wantsOpen && hydrated;
  const navigate = useNavigate();
  const [language, setLanguage] = useState<VoiceLanguage>('en-IN');
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const { values, state, locks, saved } = usePlannerSession();
  const planId = saved.id;
  const { pathname, search } = useLocation();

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
    () => buildContext(values, state, pathname, { locks, planId }),
    [values, state, pathname, locks, planId],
  );
  const assistant = useAssistant({ context, language, applyAction: actions.apply });
  const hasPlan = state.status === 'done';

  // The ?chat flag has done its job once the chat is open; a reload should not open it again.
  useEffect(() => {
    if (open && new URLSearchParams(search).has(CHAT_PARAM))
      void navigate(pathname, { replace: true });
  }, [open, search, pathname, navigate]);

  useLauncherGutter();
  useEscapeAnywhere(open, closeFromEscape);

  return (
    <div className="assistant">
      {open ? (
        <Suspense
          fallback={
            <div id={panelId} className="assistant-panel">
              <div className="assistant-panel__body">
                <LoadingState label="Opening Trishund…" announce />
              </div>
            </div>
          }
        >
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
        </Suspense>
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
