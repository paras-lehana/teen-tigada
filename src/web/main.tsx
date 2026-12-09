/**
 * The browser entry point.
 *
 * Responsibility: apply the theme before the first paint (no flash of the wrong theme, and no
 * inline script, which the CSP forbids), load the stylesheets in cascade order, and mount the app
 * in a router.
 * Boundary: wiring only, excluded from coverage; behaviour lives in App and below.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.js';
import { applyTheme, initialTheme } from './lib/theme.js';
// Stylesheets in cascade order: a later file wins ties and each split part follows the file it
// came from, so never sort these imports.
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/hero.css';
import './styles/hero-art.css';
import './styles/feedback.css';
import './styles/planner.css';
import './styles/team-transcript.css';
import './styles/team-empty.css';
import './styles/issues.css';
import './styles/team.css';
import './styles/team-status.css';
import './styles/plan.css';
import './styles/plan-schedule.css';
import './styles/plan-budget.css';
import './styles/plan-checks.css';

applyTheme(initialTheme());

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
