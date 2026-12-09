import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { forbidden } from '../utils/errors.js';

/** Stops browsers and proxies from caching responses that contain tokens or personal data. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/**
 * CSRF defense in depth for cookie-authenticated endpoints (on top of SameSite=Strict):
 * browsers always send `Origin` on cross-site POSTs, so reject origins not on the allowlist.
 * Non-browser clients that send no Origin are unaffected.
 */
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const { origin } = req.headers;
  if (origin && !env.CORS_ORIGINS.includes(origin)) {
    throw forbidden('Request origin is not allowed', 'UNTRUSTED_ORIGIN');
  }
  next();
};
