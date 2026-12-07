import { PrismaClient } from '@prisma/client';
import { isProduction } from '../config/env.js';

/** Shared Prisma client. All queries are parameterized by Prisma. */
export const prisma = new PrismaClient({
  log: isProduction ? ['error'] : ['warn', 'error'],
});
