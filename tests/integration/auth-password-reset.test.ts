import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { generateToken } from '../../src/utils/crypto.js';
import { createUser, login, TEST_PASSWORD } from '../helpers/auth.js';
import { prisma, resetDatabase } from '../helpers/db.js';
import { lastTokenSentTo, sentEmails } from '../helpers/email.js';

const app = createApp();
const email = 'user@example.com';
const NEW_PASSWORD = 'BrandNewPass42';

const forgot = (address: string) =>
  request(app).post('/api/v1/auth/forgot-password').send({ email: address });
const reset = (token: unknown, password: unknown = NEW_PASSWORD) =>
  request(app).post('/api/v1/auth/reset-password').send({ token, password });

beforeEach(resetDatabase);

describe('POST /api/v1/auth/forgot-password', () => {
  it('emails a reset link to an existing account', async () => {
    await createUser();
    const res = await forgot(email);

    expect(res.status).toBe(202);
    expect(sentEmails()[0]?.subject).toBe('Reset your password');
    expect(sentEmails()[0]?.text).toContain('http://localhost:5173/reset-password?token=');
  });

  it('responds identically for unknown emails and sends nothing', async () => {
    await createUser();
    const known = await forgot(email);
    const unknown = await forgot('nobody@example.com');

    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    expect(sentEmails().map((e) => e.to)).toEqual([email]);
  });
});

describe('POST /api/v1/auth/reset-password', () => {
  it('changes the password so only the new one works', async () => {
    await createUser();
    await forgot(email);

    const res = await reset(lastTokenSentTo(email));
    expect(res.status).toBe(200);

    await expect(login(app, email, NEW_PASSWORD)).resolves.toBeDefined();
    await expect(login(app, email, TEST_PASSWORD)).rejects.toThrow();
  });

  it('revokes all existing sessions', async () => {
    await createUser();
    const { accessToken } = await login(app);
    await forgot(email);
    await reset(lastTokenSentTo(email));

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(401);
    expect(await prisma.session.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('clears an account lockout and verifies the email', async () => {
    const user = await createUser({ verified: false });
    await prisma.user.update({
      where: { id: user.id },
      data: { lockedUntil: new Date(Date.now() + 60_000), failedLoginAttempts: 3 },
    });
    await forgot(email);
    await reset(lastTokenSentTo(email));

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.lockedUntil).toBeNull();
    expect(updated.failedLoginAttempts).toBe(0);
    expect(updated.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects a reused token', async () => {
    await createUser();
    await forgot(email);
    const token = lastTokenSentTo(email);
    await reset(token);

    const reused = await reset(token, 'AnotherPass99');
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe('INVALID_TOKEN');
    await expect(login(app, email, NEW_PASSWORD)).resolves.toBeDefined();
  });

  it('rejects an expired token', async () => {
    await createUser();
    await forgot(email);
    const token = lastTokenSentTo(email);
    await prisma.userToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await reset(token)).status).toBe(400);
    await expect(login(app)).resolves.toBeDefined();
  });

  it('invalidates an older link when a new one is requested', async () => {
    await createUser();
    await forgot(email);
    const first = lastTokenSentTo(email);
    await forgot(email);

    expect((await reset(first)).status).toBe(400);
    expect((await reset(lastTokenSentTo(email))).status).toBe(200);
  });

  it('rejects unknown tokens and email verification tokens', async () => {
    await createUser({ verified: false });
    await request(app).post('/api/v1/auth/resend-verification').send({ email });
    const verificationToken = lastTokenSentTo(email);

    expect((await reset(generateToken())).status).toBe(400);
    expect((await reset(verificationToken)).status).toBe(400);
  });

  it('enforces the password policy', async () => {
    await createUser();
    await forgot(email);

    const res = await reset(lastTokenSentTo(email), 'weak');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('accepts a token only once under concurrent requests', async () => {
    await createUser();
    await forgot(email);
    const token = lastTokenSentTo(email);

    const results = await Promise.all(Array.from({ length: 5 }, () => reset(token)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });
});
