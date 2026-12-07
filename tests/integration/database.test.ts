import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';

const userData = { email: 'db@example.com', name: 'DB Test', passwordHash: 'hash' };

describe('database schema', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('enforces unique user emails', async () => {
    await prisma.user.create({ data: userData });
    await expect(prisma.user.create({ data: userData })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('enforces unique product slugs', async () => {
    const product = { name: 'A', slug: 'a', price: '1.00' };
    await prisma.product.create({ data: product });
    await expect(prisma.product.create({ data: product })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('deletes sessions and tokens with their user', async () => {
    const user = await prisma.user.create({ data: userData });
    await prisma.session.create({
      data: { userId: user.id, refreshTokenHash: 'a'.repeat(64), expiresAt: new Date() },
    });
    await prisma.userToken.create({
      data: {
        userId: user.id,
        type: 'EMAIL_VERIFICATION',
        tokenHash: 'b'.repeat(64),
        expiresAt: new Date(),
      },
    });

    await prisma.user.delete({ where: { id: user.id } });

    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.userToken.count()).toBe(0);
  });
});
