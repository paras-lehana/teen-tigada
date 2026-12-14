/**
 * The guest page's own shell: a skip link and one main landmark, nothing else.
 *
 * Responsibility: a guest who scans the venue's QR code gets a calm page with no planner header,
 * footer or assistant; the routed page loads inside one Suspense boundary with an announced
 * loading state. Boundary: App.tsx mounts it as the /guest route's element outside Layout; the
 * skip link and the main's id are the shared ones.
 */
import { type ReactElement, Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { LoadingState } from '../components/LoadingState.js';
import { SkipLink } from '../layout/SkipLink.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';

export function GuestShell(): ReactElement {
  return (
    <>
      <SkipLink />
      <main id={ELEMENT_IDS.main} className="site-main guest-main" tabIndex={-1}>
        <div className="container guest-page">
          <Suspense fallback={<LoadingState label="Loading the event…" announce />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </>
  );
}
