/** Development seed data: a few categories and products. Safe to re-run (upserts by slug). */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const categories = [
  { name: 'Electronics', slug: 'electronics' },
  { name: 'Books', slug: 'books' },
  { name: 'Home & Kitchen', slug: 'home-kitchen' },
];

const products = [
  {
    name: 'Wireless Headphones',
    slug: 'wireless-headphones',
    price: '129.99',
    category: 'electronics',
  },
  {
    name: 'Mechanical Keyboard',
    slug: 'mechanical-keyboard',
    price: '89.50',
    category: 'electronics',
  },
  { name: 'USB-C Charger 65W', slug: 'usb-c-charger-65w', price: '39.00', category: 'electronics' },
  { name: 'Clean Code', slug: 'clean-code', price: '32.99', category: 'books' },
  {
    name: 'The Pragmatic Programmer',
    slug: 'the-pragmatic-programmer',
    price: '41.25',
    category: 'books',
  },
  { name: 'Chef Knife 8"', slug: 'chef-knife-8', price: '59.95', category: 'home-kitchen' },
  { name: 'French Press', slug: 'french-press', price: '24.00', category: 'home-kitchen' },
  {
    name: 'Prototype Gadget (draft)',
    slug: 'prototype-gadget',
    price: '999.00',
    category: 'electronics',
    draft: true,
  },
];

async function main() {
  const categoryIds = new Map<string, string>();
  for (const category of categories) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name },
      create: category,
    });
    categoryIds.set(category.slug, saved.id);
  }

  for (const { category, draft, ...product } of products) {
    const data = {
      ...product,
      description: `${product.name} - sample product description.`,
      isPublished: !draft,
      categoryId: categoryIds.get(category) ?? null,
    };
    await prisma.product.upsert({ where: { slug: product.slug }, update: data, create: data });
  }

  console.log(`Seeded ${categories.length} categories and ${products.length} products`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
