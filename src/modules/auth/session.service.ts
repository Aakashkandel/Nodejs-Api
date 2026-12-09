import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { generateToken, hashToken, isValidTokenFormat } from '../../utils/crypto.js';

/*
 * A session is one logged-in device.
 * Its refresh token looks like `<sessionId>.<secret>`. Only the hash of the secret is
 * stored, and every refresh replaces the secret with a new one (token rotation).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const buildRefreshToken = (sessionId: string, secret: string) => `${sessionId}.${secret}`;

/** Splits a refresh token into its parts. Returns null if it is malformed. */
function parseRefreshToken(token: unknown) {
  if (typeof token !== 'string' || token.length > 200) return null;

  const [sessionId, secret, ...rest] = token.split('.');
  if (rest.length > 0 || !sessionId || !secret) return null;
  if (!z.uuid().safeParse(sessionId).success || !isValidTokenFormat(secret)) return null;

  return { sessionId, secret };
}

export async function createSession(userId: string) {
  const secret = generateToken();
  const session = await prisma.session.create({
    data: {
      userId,
      refreshTokenHash: hashToken(secret),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
    },
  });

  return {
    sessionId: session.id,
    refreshToken: buildRefreshToken(session.id, secret),
    expiresAt: session.expiresAt,
  };
}

/** True when the session belongs to the user and is not revoked or expired. */
export async function isSessionActive(sessionId: string, userId: string) {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  return session !== null;
}

/**
 * Exchanges a refresh token for a new one. Returns null if the token is invalid.
 *
 * Reuse detection: if the session is still active but the secret is not the current
 * one, an old (possibly stolen) token was used. We revoke the whole session so both
 * the attacker and the real user must log in again.
 */
export async function rotateSession(refreshToken: unknown) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return null;

  const session = await prisma.session.findUnique({
    where: { id: parsed.sessionId },
    include: { user: { select: { role: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;

  // Update only if the stored hash still matches. If two requests use the same token
  // at the same time, only one of them can win.
  const newSecret = generateToken();
  const { count } = await prisma.session.updateMany({
    where: { id: session.id, refreshTokenHash: hashToken(parsed.secret), revokedAt: null },
    data: { refreshTokenHash: hashToken(newSecret) },
  });

  if (count === 0) {
    await revokeSession(session.id);
    return null;
  }

  return {
    sessionId: session.id,
    userId: session.userId,
    role: session.user.role,
    refreshToken: buildRefreshToken(session.id, newSecret),
    expiresAt: session.expiresAt,
  };
}

/** Logs out: revokes the session, but only if the token is its current one. */
export async function endSession(refreshToken: unknown) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return;

  await prisma.session.updateMany({
    where: { id: parsed.sessionId, refreshTokenHash: hashToken(parsed.secret), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function revokeSession(sessionId: string) {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
