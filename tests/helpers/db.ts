import { prisma } from '../../src/db/prisma.js';

/** Removes all rows so each test starts from a clean database. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "user_tokens", "sessions", "users", "products", "categories" CASCADE',
  );
}

export { prisma };
