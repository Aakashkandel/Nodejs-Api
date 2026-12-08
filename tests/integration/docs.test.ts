import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

const app = createApp();

describe('API documentation', () => {
  it('serves the OpenAPI spec and Swagger UI outside production', async () => {
    const spec = await request(app).get('/docs/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe('3.1.0');

    const ui = await request(app).get('/docs/');
    expect(ui.status).toBe(200);
    expect(ui.text).toContain('swagger-ui');
  });

  it('documents exactly the implemented endpoints', async () => {
    const { body } = await request(app).get('/docs/openapi.json');
    expect(Object.keys(body.paths as object).sort()).toEqual([
      '/auth/forgot-password',
      '/auth/login',
      '/auth/logout',
      '/auth/me',
      '/auth/refresh',
      '/auth/resend-verification',
      '/auth/reset-password',
      '/auth/signup',
      '/auth/verify-email',
      '/products',
      '/products/{idOrSlug}',
    ]);
  });
});
