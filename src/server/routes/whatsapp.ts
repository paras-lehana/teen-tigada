/**
 * POST /api/whatsapp/inbound: the team group's messages, handed in by WhatAsk.
 *
 * Responsibility: mount before the API's 32 kB JSON parser with room for a voice note, check the
 * shared secret header in constant time, validate the body, answer 202 at once (WhatAsk waits only
 * 15 seconds and never retries), and let the WhatsApp door answer in the background. A refused
 * secret is 403 and is logged without the header's value; every message is logged as answered,
 * limited, failed or skipped with a reason, never with its text. Boundary: wiring only; the door
 * decides what to answer and sends it.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type RequestHandler, type Router } from 'express';
import { appError } from '../../core/errors.js';
import { sendError } from '../http/respond.js';
import type { Logger } from '../logger.js';
import { requireJson } from '../middleware/require-json.js';
import { validate } from '../middleware/validate.js';
import { type WhatsAppDoor, inboundSchema } from '../whatsapp/door.js';

export const WHATSAPP_INBOUND_PATH = '/whatsapp/inbound';
/** A three-minute voice note as base64 plus the message fields. */
const INBOUND_BODY_LIMIT = '3mb';
const SECRET_HEADER = 'x-whatask-secret';

/**
 * True when the two secrets match; compares fixed-length digests so the time taken says nothing.
 * @example
 * sameSecret('a', 'a'); // true
 */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (text: string): Buffer => createHash('sha256').update(text, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(expected));
}

function secretGuard(expected: string, logger: Logger): RequestHandler {
  return (req, res, next) => {
    if (sameSecret(req.header(SECRET_HEADER) ?? '', expected)) {
      next();
      return;
    }
    logger.log('WARNING', 'whatsapp inbound refused', { reason: 'secret' });
    sendError(res, appError('FORBIDDEN'));
  };
}

export interface WhatsAppRouteDeps {
  readonly door: WhatsAppDoor;
  readonly secret: string;
  readonly logger: Logger;
  readonly now: () => number;
}

/**
 * Mounts the inbound route.
 * @example
 * registerWhatsAppRoute(api, { door, secret, logger });
 */
export function registerWhatsAppRoute(router: Router, deps: WhatsAppRouteDeps): void {
  const { door, logger, now } = deps;
  router.post(
    WHATSAPP_INBOUND_PATH,
    secretGuard(deps.secret, logger),
    requireJson,
    express.json({ limit: INBOUND_BODY_LIMIT }),
    validate(inboundSchema, (message, res) => {
      res.status(202).json({ queued: true });
      const started = now();
      void door.handle(message).then(
        (result) => {
          // Every message gets one line, a skip with its reason too, so a quiet group is explainable.
          if (result.outcome === 'ignored') {
            logger.log('INFO', 'whatsapp skipped', { reason: result.reason, type: message.type });
          } else {
            logger.log('INFO', 'whatsapp answer', { outcome: result.outcome, ms: now() - started });
          }
        },
        () => {
          logger.log('ERROR', 'whatsapp answer failed', { type: message.type });
        },
      );
    }),
  );
}
