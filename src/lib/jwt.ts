import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { unauthorized } from './errors.js';

const ALGORITHM = 'HS256';

const accessTokenPayload = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  role: z.enum(['USER', 'ADMIN']),
});

export type AccessTokenPayload = z.infer<typeof accessTokenPayload>;

export function signAccessToken(payload: AccessTokenPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

/** Verifies signature, algorithm, expiry, issuer and audience; throws 401 on any failure. */
export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: [ALGORITHM],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    return accessTokenPayload.parse(decoded);
  } catch {
    throw unauthorized('Invalid or expired access token', 'INVALID_TOKEN');
  }
}
