/**
 * The browser entry point.
 *
 * Responsibility: apply the saved palette and theme before the first paint (no flash of the wrong theme, and no
 * inline script, which the CSP forbids), load the stylesheets in cascade order, and mount the app
 * in a router.
 * Boundary: wiring only, excluded from coverage; behaviour lives in App and below.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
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

applySavedTheme();

const container = document.getElementById('root');
if (container !== null) {
  createRoot(container).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
}
