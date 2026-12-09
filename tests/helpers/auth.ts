import request from 'supertest';
import type { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { prisma } from './db.js';

type App = ReturnType<typeof createApp>;

export const TEST_PASSWORD = 'CorrectHorse9';

export async function createUser(
  overrides: { email?: string; verified?: boolean; role?: 'USER' | 'ADMIN' } = {},
) {
  return prisma.user.create({
    data: {
      name: 'Test User',
      email: overrides.email ?? 'user@example.com',
      passwordHash: await hashPassword(TEST_PASSWORD),
      role: overrides.role ?? 'USER',
      emailVerifiedAt: overrides.verified === false ? null : new Date(),
    },
  });
}

/** Logs in and returns the access token and the raw `Set-Cookie` header for the refresh token. */
export async function login(app: App, email = 'user@example.com', password = TEST_PASSWORD) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed with ${res.status}`);
  const cookies = res.headers['set-cookie'] as unknown as string[];
  return { accessToken: res.body.data.accessToken as string, cookies, res };
}
