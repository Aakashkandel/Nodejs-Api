import { PrismaPg } from '@prisma/adapter-pg';
import { env, isProduction } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

/** Shared Prisma client. All queries are parameterized by Prisma. */
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  log: isProduction ? ['error'] : ['warn', 'error'],
});
