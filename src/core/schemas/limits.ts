/**
 * Every bound the contracts enforce, each with its reason.
 *
 * Responsibility: one home for every non-trivial number a form, a schema, a prompt, a link
 * builder and a test must agree on; nothing else hard-codes a limit. Boundary: constants only.
 */

/** Ids are short slugs ("item-12", "p1"). */
export const MAX_ID_CHARS = 40;
/** A label fits one line on a 390 px phone: a name, a title, a button. */
export const MAX_LABEL_CHARS = 80;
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

/** Maps URLs must stay under 2,048 characters; 2,000 also suits wa.me and Gmail compose links. */
export const MAX_LINK_CHARS = 2_000;
/** Event titles and mail subjects are one line; 120 characters leaves room for the details. */
export const MAX_LINK_TITLE_CHARS = 120;

/**
 * A photo the browser shrank to 1,024 px as JPEG is 100-400 kB; base64 adds a third. 1.4 million
 * characters (about 1 MB of file) also fits a short PDF; three of them stay under the server's
 * large-body limit (5 MB) with room for the rest of the request.
 */
export const MAX_ATTACHMENT_CHARS = 1_400_000;
/** One request reads a few pages or photos at most; more belongs in separate requests. */
export const MAX_ATTACHMENTS = 3;

// Example job "summarise" (delete or adapt at 09:45, with the example contracts in api.ts).

/**
 * About 600 words: a long email or a page of notes. It keeps the whole prompt far below the
 * gateway's 30,000-character message cap and inside one free-tier request.
 */
export const MAX_SUMMARISE_INPUT_CHARS = 4_000;
/** The headline is one line on a phone. */
export const MAX_SUMMARY_HEADLINE_CHARS = 120;
/** Key points a reader takes in at a glance. */
export const MAX_SUMMARY_POINTS = 5;
/** One key point is one or two short sentences. */
export const MAX_SUMMARY_POINT_CHARS = 240;
