/**
 * The route table inside the shared layout.
 *
 * Responsibility: "/" the home page with the main job, "/about" the method page, anything else
 * the 404 page. Boundary: the caller supplies the router (BrowserRouter in main.tsx,
 * MemoryRouter in tests). Add a page here and a link in layout/Header.tsx.
 */
import { type ReactElement, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './layout/Layout.js';
import { HomePage } from './pages/HomePage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';

// Efficiency: the method page is read once, so it loads on its first visit and the home page
// paints without it in the main bundle.
const AboutPage = lazy(async () => {
  const module = await import('./pages/AboutPage.js');
  return { default: module.AboutPage };
});

export function App(): ReactElement {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
