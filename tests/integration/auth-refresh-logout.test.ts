import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { generateToken } from '../../src/utils/crypto.js';
import { createUser, login } from '../helpers/auth.js';
import { prisma, resetDatabase } from '../helpers/db.js';

const app = createApp();

/** `refresh_token=<value>` from a Set-Cookie header list. */
const refreshCookie = (setCookie: string[] | undefined) =>
  setCookie?.find((c) => c.startsWith('refresh_token='))?.split(';')[0] ?? '';

const refresh = (cookie?: string) => {
  const req = request(app).post('/api/v1/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
};
const logout = (cookie?: string) => {
  const req = request(app).post('/api/v1/auth/logout');
  return cookie ? req.set('Cookie', cookie) : req;
};
const me = (accessToken: string) =>
  request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);

async function loginCookie() {
  const { cookies, accessToken } = await login(app);
  return { cookie: refreshCookie(cookies), accessToken };
}

beforeEach(async () => {
  await resetDatabase();
  await createUser();
});

describe('POST /api/v1/auth/refresh', () => {
  it('issues a new access token and rotates the refresh token', async () => {
    const { cookie } = await loginCookie();

    const res = await refresh(cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect((await me(res.body.data.accessToken)).status).toBe(200);

    const rotated = refreshCookie(res.headers['set-cookie'] as unknown as string[]);
    expect(rotated).not.toBe(cookie);
    expect((await refresh(rotated)).status).toBe(200);
  });

  it('detects reuse of a rotated token and revokes the session', async () => {
    const { cookie } = await loginCookie();
    const first = await refresh(cookie);
    const current = refreshCookie(first.headers['set-cookie'] as unknown as string[]);

    // An attacker replays the old token.
    const replay = await refresh(cookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    // The legitimate holder is logged out too, and so is their access token.
    expect((await refresh(current)).status).toBe(401);
    expect((await me(first.body.data.accessToken)).status).toBe(401);
  });

  it('lets only one of several concurrent refreshes with the same token succeed', async () => {
    const { cookie } = await loginCookie();
    const results = await Promise.all(Array.from({ length: 4 }, () => refresh(cookie)));
    expect(results.filter((r) => r.status === 200).length).toBeLessThanOrEqual(1);
  });

  it.each([
    ['no cookie', undefined],
    ['a malformed cookie', 'refresh_token=garbage'],
    ['an unknown session', `refresh_token=${crypto.randomUUID()}.${generateToken()}`],
  ])('rejects %s and clears the cookie', async (_case, cookie) => {
    const res = await refresh(cookie);
    expect(res.status).toBe(401);
    expect(refreshCookie(res.headers['set-cookie'] as unknown as string[])).toBe('refresh_token=');
  });

  it('rejects an expired session', async () => {
    const { cookie } = await loginCookie();
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await refresh(cookie)).status).toBe(401);
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('ends the session: refresh and access tokens stop working', async () => {
    const { cookie, accessToken } = await loginCookie();

    const res = await logout(cookie);
    expect(res.status).toBe(204);
    expect(refreshCookie(res.headers['set-cookie'] as unknown as string[])).toBe('refresh_token=');

    expect((await refresh(cookie)).status).toBe(401);
    expect((await me(accessToken)).status).toBe(401);
  });

  it('only ends the current session', async () => {
    const phone = await loginCookie();
    const laptop = await loginCookie();

    await logout(phone.cookie);
    expect((await me(laptop.accessToken)).status).toBe(200);
  });

  it('is idempotent and succeeds without a cookie', async () => {
    expect((await logout()).status).toBe(204);
    expect((await logout('refresh_token=garbage')).status).toBe(204);
  });
});
