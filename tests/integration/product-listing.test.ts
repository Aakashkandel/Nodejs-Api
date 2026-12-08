import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetDatabase } from '../helpers/db.js';
import { seedProducts } from '../helpers/products.js';

const app = createApp();
const list = (query: Record<string, string | string[]> = {}) =>
  request(app).get('/api/v1/products').query(query);
const names = (res: request.Response) => (res.body.data as { name: string }[]).map((p) => p.name);

beforeAll(async () => {
  await resetDatabase();
  await seedProducts();
});

describe('GET /api/v1/products', () => {
  it('lists only published products, newest first, with pagination metadata', async () => {
    const res = await list();

    expect(res.status).toBe(200);
    expect(names(res)).toEqual([
      '100% Cotton Bag',
      'TypeScript Handbook',
      'Budget Phone',
      'Laptop Pro',
    ]);
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it('returns only public fields with prices as strings', async () => {
    const res = await list({ search: 'laptop' });
    expect(res.body.data[0]).toEqual({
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

  it('paginates', async () => {
    const page2 = await list({ page: '2', limit: '3' });
    expect(names(page2)).toEqual(['Laptop Pro']);
    expect(page2.body.meta).toMatchObject({
      page: 2,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });

    const beyond = await list({ page: '5', limit: '3' });
    expect(beyond.body.data).toEqual([]);
  });

  it('searches by name, case-insensitively', async () => {
    expect(names(await list({ search: 'PHONE' }))).toEqual(['Budget Phone']);
  });

  it('treats LIKE wildcards in search literally', async () => {
    expect(names(await list({ search: '%' }))).toEqual(['100% Cotton Bag']);
    expect(names(await list({ search: '_' }))).toEqual([]);
  });

  it('never returns unpublished products, even when searched for', async () => {
    expect(names(await list({ search: 'Secret' }))).toEqual([]);
  });

  it('filters by category', async () => {
    expect(names(await list({ category: 'electronics', sort: 'name_asc' }))).toEqual([
      'Budget Phone',
      'Laptop Pro',
    ]);
    expect(names(await list({ category: 'unknown' }))).toEqual([]);
  });

  it('filters by price range (inclusive)', async () => {
    expect(names(await list({ minPrice: '35.50', maxPrice: '199.99', sort: 'price_asc' }))).toEqual(
      ['TypeScript Handbook', 'Budget Phone'],
    );
    expect(names(await list({ minPrice: '1000' }))).toEqual(['Laptop Pro']);
  });

  it.each([
    ['price_asc', ['100% Cotton Bag', 'TypeScript Handbook', 'Budget Phone', 'Laptop Pro']],
    ['price_desc', ['Laptop Pro', 'Budget Phone', 'TypeScript Handbook', '100% Cotton Bag']],
    ['oldest', ['Laptop Pro', 'Budget Phone', 'TypeScript Handbook', '100% Cotton Bag']],
    ['name_desc', ['TypeScript Handbook', 'Laptop Pro', 'Budget Phone', '100% Cotton Bag']],
  ])('sorts by %s', async (sort, expected) => {
    expect(names(await list({ sort }))).toEqual(expected);
  });

  it.each([
    ['page below 1', { page: '0' }],
    ['limit above 100', { limit: '101' }],
    ['non-numeric page', { page: 'abc' }],
    ['unknown sort', { sort: 'price; DROP TABLE products' }],
    ['negative price', { minPrice: '-1' }],
    ['inverted price range', { minPrice: '50', maxPrice: '10' }],
    ['invalid category slug', { category: "x' OR '1'='1" }],
    ['overlong search', { search: 'a'.repeat(101) }],
    ['repeated parameter (HPP)', { page: ['1', '2'] }],
  ])('rejects %s', async (_case, query) => {
    const res = await list(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('ignores nested query objects (operator injection)', async () => {
    const res = await request(app).get('/api/v1/products?price[gt]=0&isPublished=false');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(4);
  });
});
