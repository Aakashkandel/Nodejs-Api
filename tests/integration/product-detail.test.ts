import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma, resetDatabase } from '../helpers/db.js';
import { seedProducts } from '../helpers/products.js';

const app = createApp();
const get = (idOrSlug: string) => request(app).get(`/api/v1/products/${idOrSlug}`);

beforeAll(async () => {
  await resetDatabase();
  await seedProducts();
});

describe('GET /api/v1/products/:idOrSlug', () => {
  it('returns a product by slug with public fields only', async () => {
    const res = await get('laptop-pro');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Laptop Pro',
      slug: 'laptop-pro',
      description: 'Laptop Pro description',
      price: '1499.00',
      imageUrl: null,
      createdAt: expect.any(String),
      category: { name: 'Electronics', slug: 'electronics' },
    });
  });

  it('returns the same product by id', async () => {
    const { id } = await prisma.product.findUniqueOrThrow({ where: { slug: 'laptop-pro' } });
    const res = await get(id);
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('laptop-pro');
  });

  it('returns 404 for unknown products', async () => {
    const bySlug = await get('does-not-exist');
    const byId = await get(crypto.randomUUID());

    for (const res of [bySlug, byId]) {
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found' });
    }
  });

  it('hides unpublished products behind a 404 (by slug and by id)', async () => {
    const draft = await prisma.product.findUniqueOrThrow({ where: { slug: 'secret-prototype' } });
    expect((await get('secret-prototype')).status).toBe(404);
    expect((await get(draft.id)).status).toBe(404);
  });

  it.each([
    ['uppercase characters', 'Laptop-Pro'],
    ['SQL injection', encodeURIComponent("laptop' OR '1'='1")],
    ['path traversal', '..%2F..%2Fetc%2Fpasswd'],
    ['overlong slug', 'a'.repeat(221)],
  ])('rejects an invalid identifier: %s', async (_case, idOrSlug) => {
    const res = await get(idOrSlug);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
