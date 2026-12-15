/**
 * The browser entry point.
 *
 * Responsibility: apply the saved palette and theme before the app renders (no inline script,
 * which the CSP forbids), load the stylesheets in cascade order, and mount the app in a router.
 * On a page the build rendered ahead of time ("/", "/about": the server sends its real markup),
 * React hydrates it: it adopts that markup instead of drawing it again.
 * Boundary: wiring only, excluded from coverage; behaviour lives in App and below.
 */
import { StrictMode, startTransition } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.js';
import { applySavedTheme } from './lib/theme.js';
// Stylesheets in cascade order: a later file wins ties and each split part follows the file it
// came from, so never sort these imports.
import '@fontsource-variable/eczar/wght.css';
import './styles/tokens.css';
import './styles/palettes.css';
import './styles/base.css';
import './styles/header.css';
import './styles/theme-picker.css';
import './styles/components.css';
import './styles/home/hero.css';
import './styles/home/hero-art.css';
import './styles/home/hero-slip.css';
import './styles/home/home.css';
import './styles/home/final-call.css';
import './styles/feedback.css';
import './styles/planner.css';
import './styles/team/team-transcript.css';
import './styles/team/team-empty.css';
import './styles/team/issues.css';
import './styles/team/team.css';
import './styles/team/team-status.css';
import './styles/plan/plan.css';
import './styles/plan/plan-schedule.css';
import './styles/plan/plan-budget.css';
import './styles/plan/plan-checks.css';
import './styles/toolkit/toolkit.css';
import './styles/toolkit/toolkit-a.css';
import './styles/toolkit/toolkit-b.css';
import './styles/toolkit/passport.css';
import './styles/home/shield-try.css';
import './styles/assistant/assistant.css';
import './styles/assistant/assistant-messages.css';
import './styles/tour.css';
import './styles/live/live.css';
import './styles/workspace/workspace.css';
import './styles/plans/plans.css';

applySavedTheme();

const container = document.getElementById('root');
if (container !== null) {
  const app = (
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>
  );
  if (container.hasChildNodes()) {
    // Adopting the markup keeps everything in place: nothing moves (CLS 0), focus and scroll stay
    // where a quick visitor put them, and a lazily loaded page keeps its markup on screen while
    // its code arrives. Hydration never refreshes an attribute, so markup must not depend on the
    // visitor or the day; what does (the demo tour of a /?tour link) draws right after it.
    // In a transition, React hydrates in short slices and lets the browser answer input between them.
    startTransition(() => {
      hydrateRoot(container, app);
    });
  } else {
    createRoot(container).render(app);
  }
}
