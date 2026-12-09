/**
 * The shared field limits, each with its reason.
 *
 * Responsibility: one home for the bounds that several contracts, link builders and tests must
 * agree on (ids, display lines, model ids, versions, latency, share links). The planner's own
 * limits live beside their schemas in `planner.ts`. Boundary: constants only.
 */

/** Ids are short slugs ("item-12", "p1"). */
export const MAX_ID_CHARS = 40;
/** One sentence of display text or one quoted phrase. */
export const MAX_LINE_CHARS = 400;
/** Model ids such as "gemini-3.5-flash-lite", with room for a provider prefix. */
export const MAX_MODEL_ID_CHARS = 60;
/** A failover chain: the primary model plus up to three fallbacks. */
export const MAX_MODELS = 4;
/** A semantic version with a pre-release tag ("1.2.3-rc.1"). */
export const MAX_VERSION_CHARS = 32;
/** Two minutes: any model call slower than this has already timed out upstream. */
export const MAX_LATENCY_MS = 120_000;

/** Browsers and link previews handle URLs up to about 2,048 characters; 2,000 leaves a margin. */
export const MAX_LINK_CHARS = 2_000;
/** A calendar or message title is one line; 120 characters leaves room for the details. */
export const MAX_LINK_TITLE_CHARS = 120;
