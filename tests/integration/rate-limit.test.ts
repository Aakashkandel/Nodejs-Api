import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

describe('rate limiting', () => {
  it('limits login attempts per client', async () => {
    // Reload modules so the app picks up a low limit for this file only.
    vi.resetModules();
    vi.stubEnv('AUTH_RATE_LIMIT_MAX', '3');
    const { createApp } = await import('../../src/app.js');
    const app = createApp();

    const attempt = () =>
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'WrongPass1' });

    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);

    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers.ratelimit).toBeDefined();
  });

  it('ignores spoofed X-Forwarded-For when no proxy is trusted', async () => {
    vi.resetModules();
    vi.stubEnv('AUTH_RATE_LIMIT_MAX', '2');
    const { createApp } = await import('../../src/app.js');
    const app = createApp();

    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', `10.0.0.${i}`)
        .send({ email: 'nobody@example.com', password: 'WrongPass1' });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([401, 401, 429]);
  });
});
