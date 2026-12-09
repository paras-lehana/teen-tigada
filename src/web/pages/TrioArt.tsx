/**
 * The hero picture: the three agents on a triangle, with the plan running round it.
 *
 * Responsibility: one decorative drawing of the method. Mastermind at the top, Workhorse and
 * Devil's Advocate below, a marigold spark that travels Mastermind → Workhorse → Devil's Advocate
 * and back, and each agent's ring glowing as the spark reaches it. Boundary: decoration only
 * (aria-hidden); the words around it say the same thing. Motion lives in hero-art.css and stops
 * under reduced motion.
 */
import type { ReactElement } from 'react';

/** The loop the plan travels: Mastermind (top), Workhorse (left), Devil's Advocate (right). */
const LOOP = 'M180 62 L62 262 L298 262 Z';

export function TrioArt(): ReactElement {
  return (
    <svg className="trio-art" viewBox="0 0 360 340" aria-hidden="true" focusable="false">
      <circle className="trio-art__halo" cx="180" cy="190" r="150" />
      <path className="trio-art__edge" d={LOOP} />
      <path className="trio-art__run" d={LOOP} pathLength={100} />

      <g className="trio-art__chip" transform="translate(70 128) rotate(-8)">
        <rect width="92" height="30" rx="15" />
        <text x="46" y="20">
          ₹ adds up
        </text>
      </g>
      <g className="trio-art__chip" transform="translate(212 136) rotate(7)">
        <rect width="98" height="30" rx="15" />
        <text x="49" y="20">
          no clashes
        </text>
      </g>

      <g className="trio-art__node trio-art__node--mastermind">
        <circle className="trio-art__ring" cx="180" cy="62" r="40" />
        <circle className="trio-art__disc" cx="180" cy="62" r="34" />
        <path className="trio-art__glyph" d="M165 50h30M165 62h22M165 74h26" />
        <circle className="trio-art__dot" cx="160" cy="50" r="3" />
        <circle className="trio-art__dot" cx="160" cy="62" r="3" />
        <circle className="trio-art__dot" cx="160" cy="74" r="3" />
      </g>
      <g className="trio-art__node trio-art__node--workhorse">
        <circle className="trio-art__ring" cx="62" cy="262" r="40" />
        <circle className="trio-art__disc" cx="62" cy="262" r="34" />
        <rect className="trio-art__glyph" x="46" y="248" width="32" height="30" rx="5" />
        <path className="trio-art__glyph" d="M46 258h32M54 243v10M70 243v10M53 268l5 5 10-10" />
      </g>
      <g className="trio-art__node trio-art__node--advocate">
        <path className="trio-art__horns" d="M272 236l-6-20 16 12zM324 236l6-20-16 12z" />
        <circle className="trio-art__ring" cx="298" cy="262" r="40" />
        <circle className="trio-art__disc" cx="298" cy="262" r="34" />
        <circle className="trio-art__glyph" cx="294" cy="258" r="11" />
        <path className="trio-art__glyph" d="M302 266l12 12" />
      </g>

      <text className="trio-art__label" x="180" y="13">
        Mastermind
      </text>
      <text className="trio-art__label" x="62" y="322">
        Workhorse
      </text>
      <text className="trio-art__label" x="298" y="322">
        Devil’s Advocate
      </text>
      <g className="trio-art__stamp" transform="translate(132 214) rotate(-10)">
        <rect width="96" height="34" rx="6" />
        <text x="48" y="23">
          CHECKED
        </text>
      </g>
    </svg>
  );
}
