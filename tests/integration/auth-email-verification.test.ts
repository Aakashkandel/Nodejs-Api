import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { generateToken, hashToken } from '../../src/utils/crypto.js';
import { createUser, login } from '../helpers/auth.js';
import { prisma, resetDatabase } from '../helpers/db.js';
import { lastTokenSentTo, sentEmails } from '../helpers/email.js';

const app = createApp();
const email = 'jane@example.com';

const signup = () =>
  request(app)
    .post('/api/v1/auth/signup')
    .send({ name: 'Jane', email, password: 'Str0ngPassword' });
const verify = (token: unknown) => request(app).post('/api/v1/auth/verify-email').send({ token });
const resend = (address: string) =>
  request(app).post('/api/v1/auth/resend-verification').send({ email: address });

beforeEach(resetDatabase);

describe('email verification', () => {
  it('sends a verification link on signup and stores only the token hash', async () => {
    await signup();

    const emails = sentEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]?.subject).toBe('Verify your email address');
    expect(emails[0]?.text).toContain('http://localhost:5173/verify-email?token=');

    const token = lastTokenSentTo(email);
    const stored = await prisma.userToken.findFirstOrThrow();
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(stored.tokenHash).not.toBe(token);
  });

  it('does not email anyone when signing up with an existing address', async () => {
    await createUser({ email });
    await signup();
    expect(sentEmails()).toHaveLength(0);
  });

  it('verifies the email and allows login', async () => {
    await signup();
    const res = await verify(lastTokenSentTo(email));

    expect(res.status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(login(app, email, 'Str0ngPassword')).resolves.toBeDefined();
  });

  it('rejects a token that was already used', async () => {
    await signup();
    const token = lastTokenSentTo(email);
    await verify(token);

    const reused = await verify(token);
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects an expired token', async () => {
    await signup();
    const token = lastTokenSentTo(email);
    await prisma.userToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect((await verify(token)).status).toBe(400);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeNull();
  });

  it('rejects unknown tokens and tokens issued for another purpose', async () => {
    const user = await createUser({ verified: false });
    const resetToken = generateToken();
    await prisma.userToken.create({
      data: {
        userId: user.id,
        type: 'PASSWORD_RESET',
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    expect((await verify(generateToken())).status).toBe(400);
    expect((await verify(resetToken)).status).toBe(400);
  });

  it.each([['too short'], [''], [{ $ne: null }], ['../../etc/passwd'.padEnd(43, 'x')]])(
    'rejects malformed token %j',
    async (token) => {
      const res = await verify(token);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it('verifies only once when the same token is used concurrently', async () => {
    await signup();
    const token = lastTokenSentTo(email);

    const results = await Promise.all(Array.from({ length: 5 }, () => verify(token)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });
});

describe('resend verification email', () => {
  it('sends a new link and invalidates the previous one', async () => {
    await signup();
    const oldToken = lastTokenSentTo(email);

    const res = await resend(email);
    expect(res.status).toBe(202);
    const newToken = lastTokenSentTo(email);
    expect(newToken).not.toBe(oldToken);

    expect((await verify(oldToken)).status).toBe(400);
    expect((await verify(newToken)).status).toBe(200);
  });

  it('gives the same answer for verified, unknown and unverified accounts', async () => {
    await createUser({ email: 'verified@example.com' });
    await createUser({ email: 'pending@example.com', verified: false });

    const verified = await resend('verified@example.com');
    const unknown = await resend('nobody@example.com');
    const pending = await resend('pending@example.com');

    expect(verified.body).toEqual(pending.body);
    expect(unknown.body).toEqual(pending.body);
    expect(sentEmails().map((e) => e.to)).toEqual(['pending@example.com']);
  });
});
