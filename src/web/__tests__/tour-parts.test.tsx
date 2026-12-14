/**
 * The demo tour's parts: where the spotlight goes, where the card docks, what the steps say and
 * do, and the hook's guard.
 */
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OPEN_TOOL_EVENT } from '../assistant/page-actions.js';
import { dockFor } from '../tour/TourLayer.js';
import { runTourAction, tourSample } from '../tour/tour-actions.js';
import { useTour } from '../tour/tour-context.js';
import { TOUR_STEPS } from '../tour/tour-steps.js';
import { TOUR_TARGETS, findTourTarget, tourTarget } from '../tour/tour-targets.js';
import { spotOf } from '../tour/use-spotlight.js';

const PHONE = { width: 390, height: 844 };

function boxed(left: number, top: number, right: number, bottom: number): HTMLElement {
  const element = document.createElement('div');
  element.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: left, y: top, width: right - left, height: bottom - top });
  return element;
}

describe('spotOf', () => {
  it('pads the part, clips it to the screen, and has nothing for a part off screen', () => {
    expect(spotOf(null, PHONE)).toBeNull();
    expect(spotOf(boxed(20, 100, 200, 300), PHONE)).toEqual({
      x: 12,
      y: 92,
      width: 196,
      height: 216,
    });
    expect(spotOf(boxed(-40, -60, 500, 2000), PHONE)).toEqual({
      x: 0,
      y: 0,
      width: 390,
      height: 844,
    });
    expect(spotOf(boxed(0, 900, 390, 1200), PHONE)).toBeNull();
  });
});

describe('dockFor', () => {
  it('docks the card on the freer side, or where the step asks when the part fills the screen', () => {
    expect(dockFor(null, PHONE)).toBe('bottom');
    expect(dockFor({ x: 0, y: 60, width: 390, height: 200 }, PHONE)).toBe('bottom');
    expect(dockFor({ x: 0, y: 600, width: 390, height: 200 }, PHONE)).toBe('top');
    const full = { x: 0, y: 0, width: 390, height: 844 };
    expect(dockFor(full, PHONE)).toBe('top');
    expect(dockFor(full, PHONE, 'bottom')).toBe('bottom');
  });
});

describe('the steps', () => {
  it('have unique ids, point at known parts, and end with the visitor’s turn', () => {
    const ids = TOUR_STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const step of TOUR_STEPS) expect(TOUR_TARGETS).toContain(step.target);
    expect(TOUR_STEPS.filter((step) => step.action?.kind === 'open_tool')).toHaveLength(8);
    expect(TOUR_STEPS.at(-1)?.id).toBe('done');
  });

  it('marks parts with a data attribute the tour finds', () => {
    const part = document.createElement('section');
    part.setAttribute('data-tour', tourTarget('rules')['data-tour']);
    document.body.append(part);
    expect(findTourTarget('rules')).toBe(part);
    expect(findTourTarget('plan')).toBeNull();
    part.remove();
  });
});

describe('runTourAction', () => {
  it('fills the college fest sample only when no plan is on the page and no run is going', () => {
    const setValues = vi.fn();
    expect(tourSample('2026-12-14')).toMatchObject({ eventType: 'college_fest', guests: '300' });
    runTourAction({ kind: 'fill_sample' }, { setValues, status: 'idle', hasPlan: false });
    expect(setValues).toHaveBeenCalledTimes(1);
    runTourAction({ kind: 'fill_sample' }, { setValues, status: 'done', hasPlan: true });
    runTourAction({ kind: 'fill_sample' }, { setValues, status: 'running', hasPlan: false });
    expect(setValues).toHaveBeenCalledTimes(1);
  });

  it('asks the toolkit to open a tool', () => {
    const heard = vi.fn();
    window.addEventListener(OPEN_TOOL_EVENT, heard);
    runTourAction(
      { kind: 'open_tool', tool: 'drill' },
      { setValues: vi.fn(), status: 'done', hasPlan: true },
    );
    window.removeEventListener(OPEN_TOOL_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('useTour', () => {
  it('needs the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Orphan(): null {
      useTour();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow(/TourProvider/);
  });
});
