import { afterAll } from 'vitest';
import { prisma } from '../src/db/prisma.js';

// Close the connection pool after each test file so workers can exit.
afterAll(() => prisma.$disconnect());
