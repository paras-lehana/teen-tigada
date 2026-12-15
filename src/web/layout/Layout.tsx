/**
 * The page shell around every route: skip link, banner, the subdomain row (narrow screens), main
 * and contentinfo landmarks, the assistant (Trishund) in the corner and the demo tour over
 * everything when it runs.
 *
 * Responsibility: one <main id="main" tabIndex={-1}> for the skip link and route focus, with the
 * routed page inside one Suspense boundary so a lazily loaded page shows an announced loading
 * state; the demo tour's code loads only once a visitor starts it (or arrives on /?tour), with an
 * announced loading card in the corner where the tour card then appears. Boundary: RouteFocus
 * sits inside the boundary, so focus moves only once the new page is on screen.
 */
import { type ReactElement, Suspense, lazy } from 'react';
import { Outlet } from 'react-router-dom';
import { AssistantWidget } from '../assistant/AssistantWidget.js';
import { LoadingState } from '../components/LoadingState.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { useHydrated } from '../lib/use-hydrated.js';
import { TourProvider, useTour } from '../tour/tour-context.js';
import { EverywhereNav } from './EverywhereNav.js';
import { Footer } from './Footer.js';
import { Header } from './Header.js';
import { RouteFocus } from './RouteFocus.js';
import { SkipLink } from './SkipLink.js';

// Efficiency: the spotlight, the step card and the steps' actions are needed only while the tour
// runs, so a first visit loads none of them.
const TourLayer = lazy(async () => {
  const module = await import('../tour/TourLayer.js');
  return { default: module.TourLayer };
});

/**
 * The tour once it runs. Never while React adopts a prerendered page (whose markup has no tour,
 * so drawing it then would not match); right after, a /?tour link starts it as usual.
 */
function DemoTour(): ReactElement | null {
  const { index } = useTour();
  const hydrated = useHydrated();
  if (index === null || !hydrated) return null;
  return (
    <Suspense
      fallback={
        <div className="tour-card tour-card--bottom">
          <LoadingState label="Starting the tour…" announce />
        </div>
      }
    >
      <TourLayer />
    </Suspense>
  );
}

export function Layout(): ReactElement {
  return (
    <TourProvider>
      <SkipLink />
      <Header />
      <EverywhereNav variant="strip" />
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
      <DemoTour />
    </TourProvider>
  );
}
