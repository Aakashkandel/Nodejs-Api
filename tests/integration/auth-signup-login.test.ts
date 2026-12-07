import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUser, login, TEST_PASSWORD } from '../helpers/auth.js';
import { prisma, resetDatabase } from '../helpers/db.js';

const app = createApp();
const signupBody = { name: 'Jane Doe', email: 'Jane@Example.com', password: 'Str0ngPassword' };

beforeEach(resetDatabase);

describe('POST /api/v1/auth/signup', () => {
  it('creates an unverified user with a hashed password and normalized email', async () => {
    const res = await request(app).post('/api/v1/auth/signup').send(signupBody);

    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain('password');

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'jane@example.com' } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe('USER');
  });

  it('returns the same response for an existing email (no account enumeration)', async () => {
    const first = await request(app).post('/api/v1/auth/signup').send(signupBody);
    const second = await request(app).post('/api/v1/auth/signup').send(signupBody);

    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
    expect(await prisma.user.count()).toBe(1);
  });

  it('rejects extra fields such as role (mass assignment)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/signup')
      .send({ ...signupBody, role: 'ADMIN' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.user.count()).toBe(0);
  });

  it.each([
    ['invalid email', { email: 'not-an-email' }],
    ['short password', { password: 'Ab1' }],
    ['password without a number', { password: 'onlyletters' }],
    ['overlong password', { password: `A1${'a'.repeat(200)}` }],
    ['HTML in name', { name: '<script>alert(1)</script>' }],
    ['non-string email (injection attempt)', { email: { $gt: '' } }],
  ])('rejects %s', async (_case, override) => {
    const res = await request(app)
      .post('/api/v1/auth/signup')
      .send({ ...signupBody, ...override });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/auth/login', () => {
  it('returns an access token and sets a secure refresh cookie', async () => {
    await createUser();
    const { res, accessToken, cookies } = await login(app);

    expect(accessToken).toEqual(expect.any(String));
    expect(res.body.data).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { email: 'user@example.com', role: 'USER' },
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    const cookie = cookies.find((c) => c.startsWith('refresh_token='));
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');
  });

  it('accepts the email case-insensitively', async () => {
    await createUser();
    await expect(login(app, 'USER@example.com')).resolves.toBeDefined();
  });

  it('returns the same error for unknown email and wrong password', async () => {
    await createUser();
    const wrongPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: 'WrongPass1' });
    const unknownEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'WrongPass1' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('blocks unverified users only after a correct password', async () => {
    await createUser({ verified: false });

    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: 'WrongPass1' });
    expect(wrong.status).toBe(401);

    const right = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: TEST_PASSWORD });
    expect(right.status).toBe(403);
    expect(right.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('locks the account after repeated failures (brute force protection)', async () => {
    const user = await createUser();
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'user@example.com', password: 'WrongPass1' });
    }

    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: TEST_PASSWORD });
    expect(locked.status).toBe(401);

    // Once the lock expires, the correct password works again and resets the counter.
    await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(0) } });
    await expect(login(app)).resolves.toBeDefined();
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.lockedUntil).toBeNull();
    expect(after.failedLoginAttempts).toBe(0);
  });

  it('rejects non-string credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: { $ne: null } });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/auth/me', () => {
  it('returns the authenticated user profile without sensitive fields', async () => {
    await createUser();
    const { accessToken } = await login(app);

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(
      ['createdAt', 'email', 'emailVerifiedAt', 'id', 'name', 'role'].sort(),
    );
  });

  it('requires a bearer token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it.each([
    ['garbage token', () => 'not-a-jwt'],
    ['token signed with another secret', () => jwt.sign({ sub: 'x' }, 'other-secret')],
    [
      'unsigned token (alg: none)',
      () => jwt.sign({ sub: 'x', sid: 'y', role: 'ADMIN' }, '', { algorithm: 'none' }),
    ],
  ])('rejects a %s', async (_case, makeToken) => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${makeToken()}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects an expired token', async () => {
    const user = await createUser();
    const { accessToken } = await login(app);
    const { sid } = jwt.decode(accessToken) as { sid: string };
    const expired = jwt.sign(
      { sub: user.id, sid, role: 'USER', exp: Math.floor(Date.now() / 1000) - 10 },
      process.env.JWT_ACCESS_SECRET ?? '',
      { issuer: 'ecommerce-api', audience: 'ecommerce-client' },
    );

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('rejects a token whose session was revoked', async () => {
    await createUser();
    const { accessToken } = await login(app);
    await prisma.session.updateMany({ data: { revokedAt: new Date() } });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
  });
});
