/**
 * The theme picker's open panel: six palettes and a light / dark / system switch.
 *
 * Responsibility: two radio groups (native radios, so arrow keys move and preview the choice),
 * each palette named by its word and described by its colours, with a three-dot swatch drawn by
 * classes (no inline style, strict CSP); focus lands on the chosen palette when it opens.
 * Boundary: markup only; applying and remembering is use-theme-choice.ts's.
 */
import { type ReactElement, useEffect, useRef } from 'react';
import { PALETTE_IDS, THEME_MODES } from '../lib/theme.js';
import { MODE_LABELS, PALETTE_INFO, SWATCH_PARTS } from './palettes.js';
import type { ThemeChoice } from './use-theme-choice.js';

export interface ThemePanelProps {
  /** The panel's id (the picker button's aria-controls); the inner ids derive from it. */
  readonly id: string;
  readonly choice: ThemeChoice;
}

export function ThemePanel({ id, choice }: ThemePanelProps): ReactElement {
  const chosenRef = useRef<HTMLInputElement>(null);
  const titleId = `${id}-title`;

  useEffect(() => {
    chosenRef.current?.focus();
  }, []);

  return (
    <div id={id} className="theme-picker__panel" role="dialog" aria-labelledby={titleId}>
      <p id={titleId} className="theme-picker__title">
        Theme
      </p>
      <fieldset className="theme-picker__group">
        <legend>Background</legend>
        <ul role="list" className="plain-list theme-picker__palettes">
          {PALETTE_IDS.map((palette) => {
            const chosen = choice.palette === palette;
            return (
              <li key={palette}>
                <label className="theme-picker__palette">
                  <input
                    ref={chosen ? chosenRef : undefined}
                    type="radio"
                    name={`${id}-palette`}
                    value={palette}
                    checked={chosen}
                    aria-labelledby={`${id}-${palette}-name`}
                    aria-describedby={`${id}-${palette}-hint`}
                    onChange={() => {
                      choice.setPalette(palette);
                    }}
                  />
                  <span className="swatch" aria-hidden="true">
                    {SWATCH_PARTS.map((part) => (
                      <span key={part} className={`swatch__dot swatch--${palette}-${part}`} />
                    ))}
                  </span>
                  <span className="theme-picker__words">
                    <span id={`${id}-${palette}-name`} className="theme-picker__name">
                      {PALETTE_INFO[palette].name}
                    </span>
                    <span id={`${id}-${palette}-hint`} className="theme-picker__hint">
                      {PALETTE_INFO[palette].description}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <fieldset className="theme-picker__group">
        <legend>Light or dark</legend>
        <div className="segmented">
          {THEME_MODES.map((mode) => (
            <label key={mode} className="segmented__option">
              <input
                className="segmented__input"
                type="radio"
                name={`${id}-mode`}
                value={mode}
                checked={choice.mode === mode}
                onChange={() => {
                  choice.setMode(mode);
                }}
              />
              <span>{MODE_LABELS[mode]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
