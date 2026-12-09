/**
 * Product identity: the one place the product's name, slug and pitch live.
 *
 * Responsibility: name the product for the model's system rules, page titles and share text, so
 * a rename touches one file (`scripts/rename.mjs` fills the placeholders). Boundary: constants
 * only; no logic.
 */

/** Name, URL slug and one-line pitch, exactly as the README and the page titles show them. */
export const PRODUCT = {
  name: 'Teen Tigada',
  slug: 'teen-tigada',
  pitch:
    'Three AI agents plan your event together and check each other, so the schedule, budget split and checklist come out right.',
} as const;
