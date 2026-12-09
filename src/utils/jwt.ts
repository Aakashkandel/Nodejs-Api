import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Role } from '../generated/prisma/client.js';
import { unauthorized } from './errors.js';

// Pin the algorithm so a token signed with a different one (e.g. "none") is rejected.
const ALGORITHM = 'HS256';

/** What we put inside an access token: user id, session id and role. */
const payloadSchema = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  role: z.enum(Role),
});

type AccessTokenPayload = z.infer<typeof payloadSchema>;

export function signAccessToken(payload: AccessTokenPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

/** Checks signature, expiry, issuer and audience. Throws 401 if anything is wrong. */
export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: [ALGORITHM],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    return payloadSchema.parse(decoded);
  } catch {
    throw unauthorized('Invalid or expired access token', 'INVALID_TOKEN');
  }
}
