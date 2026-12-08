import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { logger } from '../../src/config/logger.js';
import { errorHandler } from '../../src/middlewares/error-handler.js';
import { createUser, login } from '../helpers/auth.js';
import { resetDatabase } from '../helpers/db.js';
import { testEnv } from '../test-env.js';

const app = createApp();

describe('production configuration', () => {
  const secureProduction = {
    ...testEnv,
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'a-real-random-secret-that-is-at-least-32-characters',
    APP_URL: 'https://shop.example.com',
    CORS_ORIGINS: 'https://shop.example.com',
  };

  it('accepts a secure production configuration', () => {
    expect(parseEnv(secureProduction).NODE_ENV).toBe('production');
  });

  it.each([
    ['the example JWT secret', { JWT_ACCESS_SECRET: 'change-me-to-a-long-random-secret-123456' }],
    ['a plain-http APP_URL', { APP_URL: 'http://shop.example.com' }],
    ['an empty CORS allowlist', { CORS_ORIGINS: '' }],
    ['a plain-http CORS origin', { CORS_ORIGINS: 'http://shop.example.com' }],
  ])('refuses to start with %s', (_case, override) => {
    expect(() => parseEnv({ ...secureProduction, ...override })).toThrow(
      'Invalid environment configuration',
    );
  });

  it('never includes secret values in configuration errors', () => {
    const secret = 'short-secret';
    expect(() => parseEnv({ ...testEnv, JWT_ACCESS_SECRET: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(secret) }),
    );
  });
});

describe('error handling', () => {
  it('hides internal error details behind a generic 500', async () => {
    const failing = express();
    failing.use(pinoHttp({ logger }));
    failing.get('/boom', () => {
      throw new Error('connection to db-internal.local:5432 failed');
    });
    failing.use(errorHandler);

    const res = await request(failing).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
  });
});

describe('auth endpoint hardening', () => {
  beforeEach(resetDatabase);

  it('marks auth responses as non-cacheable', async () => {
    await createUser();
    const { res } = await login(app);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('rejects refresh and logout from untrusted origins (CSRF)', async () => {
    await createUser();
    const { cookies } = await login(app);

    for (const path of ['/api/v1/auth/refresh', '/api/v1/auth/logout']) {
      const res = await request(app)
        .post(path)
        .set('Origin', 'https://evil.example')
        .set('Cookie', cookies);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('UNTRUSTED_ORIGIN');
    }

    const trusted = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookies);
    expect(trusted.status).toBe(200);
  });

  it('ignores prototype pollution payloads', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"a@b.co","password":"x","__proto__":{"role":"ADMIN"}}');
    expect(res.status).toBe(400);
    expect(({} as Record<string, unknown>).role).toBeUndefined();
  });

  it('rejects non-JSON request bodies', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'text/plain')
      .send('email=a@b.co&password=x');
    expect(res.status).toBe(400);
  });
});
