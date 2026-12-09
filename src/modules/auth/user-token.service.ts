import { prisma } from '../../db/prisma.js';
import type { Prisma, TokenType } from '../../generated/prisma/client.js';
import { generateToken, hashToken } from '../../utils/crypto.js';

/*
 * Single-use tokens sent by email (email verification and password reset).
 * Only the hash is stored; the raw token exists only in the email link.
 */

/** Creates a new token and deletes older unused ones of the same type (only the newest link works). */
export async function issueUserToken(userId: string, type: TokenType, ttlMs: number) {
  const token = generateToken();

  await prisma.$transaction([
    prisma.userToken.deleteMany({ where: { userId, type, usedAt: null } }),
    prisma.userToken.create({
      data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs) },
    }),
  ]);

  return token;
}

/**
 * Uses a token once and runs `onValidToken` in the same database transaction.
 * Returns the user id, or null if the token is unknown, expired, already used
 * or of a different type.
 */
export async function consumeUserToken(
  token: string,
  type: TokenType,
  onValidToken: (tx: Prisma.TransactionClient, userId: string) => Promise<unknown>,
): Promise<string | null> {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const record = await tx.userToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!record || record.type !== type || record.usedAt || record.expiresAt <= now) return null;

    // `usedAt: null` in the filter means two requests with the same token cannot both succeed.
    const { count } = await tx.userToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (count === 0) return null;

    await onValidToken(tx, record.userId);
    return record.userId;
  });
}
