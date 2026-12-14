/**
 * The route table inside the shared layout.
 *
 * Responsibility: "/" the home page with the main job, "/about" the method page, "/passport" the
 * plan passport's verify page (reached by a passport's link or QR code), anything else the 404
 * page, all inside one planner session so a plan outlasts a visit to another page.
 * Boundary: the caller supplies the router (BrowserRouter in main.tsx,
 * MemoryRouter in tests). Add a page here and a link in layout/Header.tsx.
 */
import { type ReactElement, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './layout/Layout.js';
import { HomePage } from './pages/HomePage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { PlannerSessionProvider } from './planner/planner-session.js';

// Efficiency: the method page is read once, so it loads on its first visit and the home page
// paints without it in the main bundle.
const AboutPage = lazy(async () => {
  const module = await import('./pages/AboutPage.js');
  return { default: module.AboutPage };
});

// The verify page opens only from a passport's link, so it stays out of the main bundle too.
const PassportPage = lazy(async () => {
  const module = await import('./pages/PassportPage.js');
  return { default: module.PassportPage };
});

export function App(): ReactElement {
  return (
    <PlannerSessionProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="passport" element={<PassportPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </PlannerSessionProvider>
  );
}
