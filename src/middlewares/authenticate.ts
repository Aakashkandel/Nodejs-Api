import type { Request, RequestHandler } from 'express';
import type { Role } from '../generated/prisma/client.js';
import { isSessionActive } from '../modules/auth/session.service.js';
import type { AuthUser } from '../types/express.js';
import { forbidden, unauthorized } from '../utils/errors.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Requires `Authorization: Bearer <access token>`.
 * The session is checked too, so logout and password reset take effect immediately.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  const payload = verifyAccessToken(token);

  const active = await isSessionActive(payload.sid, payload.sub);
  if (!active) throw unauthorized('Session has expired or was revoked', 'INVALID_TOKEN');

  req.auth = { userId: payload.sub, sessionId: payload.sid, role: payload.role };
  next();
};

/** Allows only the given roles. Use after `authenticate`. */
export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw forbidden();
    next();
  };
}

/** Returns the logged-in user set by `authenticate`. */
export function getAuthUser(req: Request): AuthUser {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
