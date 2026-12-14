/**
 * The page shell around every route: skip link, banner, main and contentinfo landmarks, the
 * assistant (Tigada) in the corner and the demo tour over everything when it runs.
 *
 * Responsibility: one <main id="main" tabIndex={-1}> for the skip link and route focus, with the
 * routed page inside one Suspense boundary so a lazily loaded page shows an announced loading
 * state. Boundary: RouteFocus sits inside the boundary, so focus moves only once the new page is
 * on screen.
 */
import { type ReactElement, Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AssistantWidget } from '../assistant/AssistantWidget.js';
import { LoadingState } from '../components/LoadingState.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { TourLayer } from '../tour/TourLayer.js';
import { TourProvider } from '../tour/tour-context.js';
import { Footer } from './Footer.js';
import { Header } from './Header.js';
import { RouteFocus } from './RouteFocus.js';
import { SkipLink } from './SkipLink.js';

export function Layout(): ReactElement {
  return (
    <TourProvider>
      <SkipLink />
      <Header />
      <main id={ELEMENT_IDS.main} className="site-main" tabIndex={-1}>
        <div className="container">
          <Suspense fallback={<LoadingState label="Loading the page…" announce />}>
            <Outlet />
            <RouteFocus />
          </Suspense>
        </div>
      </main>
      <Footer />
      <AssistantWidget />
      <TourLayer />
    </TourProvider>
  );
}
