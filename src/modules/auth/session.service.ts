import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { generateToken, hashToken } from '../../lib/crypto.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Refresh tokens look like `<sessionId>.<secret>`. Only the hash of the session's
 * current secret is stored, and a new secret is issued on every refresh (rotation).
 */
const buildRefreshToken = (sessionId: string, secret: string) => `${sessionId}.${secret}`;

const refreshTokenSchema = z
  .string()
  .max(200)
  .transform((token) => token.split('.'))
  .pipe(z.tuple([z.uuid(), z.string().regex(/^[\w-]{43}$/)]));

function parseRefreshToken(token: unknown) {
  const parsed = refreshTokenSchema.safeParse(token);
  return parsed.success ? { sessionId: parsed.data[0], secret: parsed.data[1] } : null;
}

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

async function revokeSession(sessionId: string) {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * Exchanges a refresh token for a new one. Returns null when the token is invalid.
 *
 * Reuse detection: a well-formed token for a live session whose secret is not the
 * current one must be an already-rotated (possibly stolen) token, so the whole
 * session is revoked and both the attacker and the user must log in again.
 */
export async function rotateSession(refreshToken: unknown) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return null;

  const session = await prisma.session.findUnique({
    where: { id: parsed.sessionId },
    select: { userId: true, revokedAt: true, expiresAt: true, user: { select: { role: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;

  const newSecret = generateToken();
  // Compare-and-set on the current hash: concurrent use of one token lets only one request win.
  const { count } = await prisma.session.updateMany({
    where: { id: parsed.sessionId, refreshTokenHash: hashToken(parsed.secret), revokedAt: null },
    data: { refreshTokenHash: hashToken(newSecret) },
  });
  if (count !== 1) {
    await revokeSession(parsed.sessionId);
    return null;
  }

  return {
    sessionId: parsed.sessionId,
    userId: session.userId,
    role: session.user.role,
    refreshToken: buildRefreshToken(parsed.sessionId, newSecret),
    expiresAt: session.expiresAt,
  };
}

/** Revokes the session the refresh token belongs to, if the token is its current one. */
export async function endSession(refreshToken: unknown) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return;
  await prisma.session.updateMany({
    where: { id: parsed.sessionId, refreshTokenHash: hashToken(parsed.secret), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
