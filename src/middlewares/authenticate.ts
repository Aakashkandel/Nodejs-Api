import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../lib/errors.js';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';
import { isSessionActive } from '../modules/auth/session.service.js';

export interface AuthContext {
  userId: string;
  sessionId: string;
  role: AccessTokenPayload['role'];
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

/**
 * Requires a valid `Authorization: Bearer <access token>` whose session is still active,
 * so logout and password resets take effect immediately rather than at token expiry.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  const payload = verifyAccessToken(token);
  if (!(await isSessionActive(payload.sid, payload.sub))) {
    throw unauthorized('Session has expired or was revoked', 'INVALID_TOKEN');
  }

  req.auth = { userId: payload.sub, sessionId: payload.sid, role: payload.role };
  next();
};

/** Restricts a route to the given roles. Use after `authenticate`. */
export const authorize =
  (...roles: AuthContext['role'][]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw forbidden();
    next();
  };

/** Returns the auth context set by `authenticate`. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
