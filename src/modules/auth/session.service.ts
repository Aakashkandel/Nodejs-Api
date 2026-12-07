import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { generateToken, hashToken } from '../../lib/crypto.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Refresh tokens look like `<sessionId>.<secret>`; only the secret's hash is stored. */
const buildRefreshToken = (sessionId: string, secret: string) => `${sessionId}.${secret}`;

export async function createSession(userId: string) {
  const secret = generateToken();
  const session = await prisma.session.create({
    data: {
      userId,
      refreshTokenHash: hashToken(secret),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
    },
    select: { id: true, expiresAt: true },
  });
  return {
    sessionId: session.id,
    refreshToken: buildRefreshToken(session.id, secret),
    expiresAt: session.expiresAt,
  };
}

/** True when the session exists, belongs to the user, and is neither revoked nor expired. */
export async function isSessionActive(sessionId: string, userId: string) {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  return session !== null;
}
