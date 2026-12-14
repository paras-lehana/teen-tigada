/**
 * The tour's spotlight: the page dimmed, with a lit, ringed window over the part being shown.
 *
 * Responsibility: one full-screen SVG (decoration, hidden from assistive technology, letting
 * every click through to the page) whose mask cuts a rounded window at the measured box. The box
 * is drawn with SVG geometry attributes, so the strict style policy (no inline styles) holds.
 * Boundary: drawing only; use-spotlight.ts measures, TourCard.tsx explains.
 */
import { type ReactElement, useId } from 'react';
import type { Spot, Viewport } from './use-spotlight.js';

const CORNER = 14;

export interface TourVeilProps {
  readonly spot: Spot | null;
  readonly view: Viewport;
}

export function TourVeil({ spot, view }: TourVeilProps): ReactElement {
  const maskId = useId();
  const box =
    spot === null
      ? null
      : { x: spot.x, y: spot.y, width: spot.width, height: spot.height, rx: CORNER };
  return (
    <svg
      className="tour-veil"
      viewBox={`0 0 ${String(view.width)} ${String(view.height)}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <mask id={maskId}>
          <rect width={view.width} height={view.height} fill="white" />
          {box === null ? null : <rect {...box} fill="black" />}
        </mask>
      </defs>
      <rect
        className="tour-veil__shade"
        width={view.width}
        height={view.height}
        mask={`url(#${maskId})`}
      />
      {box === null ? null : <rect className="tour-veil__ring" {...box} />}
    </svg>
  );
}
