/**
 * Where the reader is in the plan, for the menu's "you are here" mark.
 *
 * Responsibility: follow the page as it scrolls (at most once a frame) and name the part under the
 * reading line; two parts side by side count as the one the reader last chose. Under the toolkit
 * it is the open tool, which the toolkit announces. Boundary: reading only; nothing here scrolls.
 */
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { ToolkitTab } from '../../core/schemas/index.js';
import { TOOLKIT_ID, TOOL_SHOWN_EVENT } from '../assistant/page-actions.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { toolFromDetail } from '../toolkit/tab-keys.js';
import { PLAN_PARTS, TOOL_PLACE_PREFIX } from './places.js';

/** A part counts as read once it crosses this share of the screen's height. */
const READING_LINE = 0.35;
const WATCHED: readonly string[] = [...PLAN_PARTS, ELEMENT_IDS.guestQr, TOOLKIT_ID];

/** The watched parts under the reading line, joined, so an unchanged answer re-renders nothing. */
function partsAtLine(): string {
  const line = window.innerHeight * READING_LINE;
  return WATCHED.filter((id) => {
    const box = document.getElementById(id)?.getBoundingClientRect();
    return box !== undefined && box.top <= line && box.bottom > line;
  }).join(' ');
}

function useFrameOnScroll(update: () => void): void {
  useEffect(() => {
    let frame = 0;
    const onScroll = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [update]);
}

/**
 * The menu place the reader is at; undefined above the plan.
 * @example
 * const here = useCurrentPlace(); // 'plan-budget'
 */
export function useCurrentPlace(): string | undefined {
  const { hash } = useLocation();
  const [parts, setParts] = useState('');
  const [tool, setTool] = useState<ToolkitTab | undefined>(undefined);
  const [update] = useState(() => () => setParts(partsAtLine()));
  useFrameOnScroll(update);
  useEffect(() => {
    const onShown = (event: Event): void => {
      setTool(event instanceof CustomEvent ? toolFromDetail(event.detail) : undefined);
    };
    window.addEventListener(TOOL_SHOWN_EVENT, onShown);
    return () => window.removeEventListener(TOOL_SHOWN_EVENT, onShown);
  }, []);

  const here = parts === '' ? [] : parts.split(' ');
  const chosen = hash.slice(1);
  const first = here.includes(chosen) ? chosen : here[0];
  if (first !== TOOLKIT_ID) return first;
  return tool === undefined ? undefined : `${TOOL_PLACE_PREFIX}${tool}`;
}
