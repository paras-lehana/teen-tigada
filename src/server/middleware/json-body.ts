/**
 * JSON body parser with one size cap for most routes and a larger one for named routes.
 *
 * Responsibility: parse every JSON body under /api with the small cap, except the POST routes
 * listed as large (photos or PDFs sent as data URLs), which get the large cap. A large body is
 * refused with 413 everywhere it is not expected.
 * Boundary: size only; `requireJson` (before it) refuses non-JSON bodies and each route's schema
 * decides what the body may contain.
 */
import express, { type Router } from 'express';

export interface JsonBodyLimits {
  /** The cap for every route not listed, e.g. '32kb'. */
  readonly small: string;
  /** The cap for the listed routes, e.g. '5mb'. */
  readonly large: string;
  /** POST paths relative to the /api router, e.g. '/read-photo'. */
  readonly largePaths: ReadonlySet<string>;
}

/**
 * The parser for the /api router. A listed route's parser reads the body first; the small parser
 * then skips the finished request, so each body is read once.
 * @example
 * api.use(requireJson, jsonBody({ small: '32kb', large: '5mb', largePaths: new Set(['/read-photo']) }));
 */
export function jsonBody(limits: JsonBodyLimits): Router {
  const parsers = express.Router();
  for (const path of limits.largePaths) parsers.post(path, express.json({ limit: limits.large }));
  parsers.use(express.json({ limit: limits.small }));
  return parsers;
}
