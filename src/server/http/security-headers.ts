/**
 * Security headers for every response.
 *
 * Responsibility: a strict Content-Security-Policy (same origin only: no inline scripts, styles
 * or handlers, no plugins, frames or workers, nobody may frame the app), cross-origin isolation
 * (COOP and CORP same-origin), HSTS with preload, nosniff, a strict referrer policy and a
 * Permissions-Policy that switches every powerful browser feature off.
 * Boundary: headers only; `x-powered-by` is disabled in app.ts. A product that needs a feature
 * (the microphone, say) widens exactly that one entry here, with a reason.
 */
import type { RequestHandler } from 'express';
import helmet from 'helmet';

/** Two years, the HSTS preload-list minimum. */
const HSTS_MAX_AGE_SECONDS = 63_072_000;

/** Every powerful feature off; the app needs none of them by default. */
const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'camera=()',
  'display-capture=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'usb=()',
].join(', ');

export interface SecurityHeaderOptions {
  /** Ask browsers to upgrade http sub-resources (production only: local runs are plain http). */
  readonly upgradeInsecureRequests: boolean;
}

/**
 * helmet with the app's CSP and hardening. `useDefaults: false` so every directive is written
 * here and nothing looser slips in from a library default.
 * @example
 * app.use(securityHeaders({ upgradeInsecureRequests: config.nodeEnv === 'production' }));
 */
export function securityHeaders(options: SecurityHeaderOptions): RequestHandler {
  const self = "'self'";
  const none = "'none'";
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: [self],
        scriptSrc: [self],
        scriptSrcAttr: [none],
        styleSrc: [self],
        imgSrc: [self, 'data:'],
        connectSrc: [self],
        fontSrc: [self],
        manifestSrc: [self],
        objectSrc: [none],
        frameSrc: [none],
        workerSrc: [none],
        baseUri: [self],
        frameAncestors: [none],
        formAction: [self],
        ...(options.upgradeInsecureRequests ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    strictTransportSecurity: {
      maxAge: HSTS_MAX_AGE_SECONDS,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xContentTypeOptions: true,
    xFrameOptions: { action: 'deny' },
  });
}

/**
 * Sets the Permissions-Policy header, which helmet does not manage.
 * @example
 * app.use(permissionsPolicy);
 */
export const permissionsPolicy: RequestHandler = (_req, res, next) => {
  res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
  next();
};
