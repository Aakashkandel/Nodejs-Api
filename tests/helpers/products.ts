import { prisma } from './db.js';

/**
 * Seeds two categories and five products (one unpublished).
 * createdAt is spread one day apart in list order, so the last item is the newest.
 */
export async function seedProducts() {
  const electronics = await prisma.category.create({
    data: { name: 'Electronics', slug: 'electronics' },
  });
  const books = await prisma.category.create({ data: { name: 'Books', slug: 'books' } });

  const items = [
    { name: 'Laptop Pro', slug: 'laptop-pro', price: '1499.00', categoryId: electronics.id },
    { name: 'Budget Phone', slug: 'budget-phone', price: '199.99', categoryId: electronics.id },
    { name: 'TypeScript Handbook', slug: 'ts-handbook', price: '35.50', categoryId: books.id },
    { name: '100% Cotton Bag', slug: 'cotton-bag', price: '12.00', categoryId: null },
    { name: 'Secret Prototype', slug: 'secret-prototype', price: '5.00', isPublished: false },
  ];

  const base = Date.UTC(2026, 0, 1);
  for (const [index, item] of items.entries()) {
    await prisma.product.create({
      data: {
        isPublished: true,
        description: `${item.name} description`,
        ...item,
        createdAt: new Date(base + index * 86_400_000),
      },
    });
  }
}
