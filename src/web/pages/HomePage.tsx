/**
 * The home page: the product's name, its one-line pitch, and the main job.
 *
 * Responsibility: the page's h1 and lead, then the work area. Boundary: the work area is the
 * example job "summarise" until 09:45, when the product's own job replaces <SummariseJob />
 * (and src/web/example/ is deleted or adapted).
 */
import type { ReactElement } from 'react';
import { PRODUCT } from '../../core/product.js';
import { SummariseJob } from '../example/SummariseJob.js';
import { usePageTitle } from '../lib/use-page-title.js';

export function HomePage(): ReactElement {
  usePageTitle('Home');
  return (
    <div className="stack">
      <h1>{PRODUCT.name}</h1>
      <p className="lead">{PRODUCT.pitch}</p>
      <SummariseJob />
    </div>
  );
}
