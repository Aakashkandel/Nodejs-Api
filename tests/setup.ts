import { afterAll, beforeEach, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';

// No real email in tests: capture outgoing messages instead (see helpers/email.ts).
vi.mock('../src/email/mailer.js', () => ({ sendEmail: vi.fn(() => Promise.resolve(true)) }));

beforeEach(() => {
  vi.clearAllMocks();
});

// Close the connection pool after each test file so workers can exit.
afterAll(() => prisma.$disconnect());
