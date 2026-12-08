import { prisma } from '../../db/prisma.js';
import type { Prisma, TokenType } from '../../generated/prisma/client.js';
import { generateToken, hashToken } from '../../lib/crypto.js';

/**
 * Creates a single-use email token (verification or password reset).
 * Any earlier unused token of the same type is removed, so only the newest link works.
 * Returns the raw token; only its hash is stored.
 */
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
 * Atomically marks a valid token as used and runs `onConsume` in the same transaction.
 * Returns the user id, or null if the token is unknown, expired, already used, of
 * another type, or was consumed concurrently by another request.
 */
export async function consumeUserToken(
  token: string,
  type: TokenType,
  onConsume: (tx: Prisma.TransactionClient, userId: string) => Promise<unknown>,
): Promise<string | null> {
  const tokenHash = hashToken(token);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const record = await tx.userToken.findUnique({ where: { tokenHash } });
    if (!record || record.type !== type || record.usedAt || record.expiresAt <= now) return null;

    // The `usedAt: null` condition makes this a compare-and-set: only one request can win.
    const { count } = await tx.userToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (count !== 1) return null;

    await onConsume(tx, record.userId);
    return record.userId;
  });
}
