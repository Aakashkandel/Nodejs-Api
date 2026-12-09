import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { notFound } from '../../utils/errors.js';
import type { ListProductsQuery } from './product.validation.js';

/** Only public fields. Internal ones (isPublished, updatedAt, categoryId) are never selected. */
const publicProductFields = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  imageUrl: true,
  createdAt: true,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.ProductSelect;

type Product = Prisma.ProductGetPayload<{ select: typeof publicProductFields }>;

/** Price is sent as a string ("19.99") so no precision is lost in JSON. */
const toPublicProduct = (product: Product) => ({ ...product, price: product.price.toFixed(2) });

const sortOptions: Record<ListProductsQuery['sort'], Prisma.ProductOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
  name_asc: { name: 'asc' },
  name_desc: { name: 'desc' },
};

/** Makes `%` and `_` in a search match literally instead of acting as wildcards. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export async function listProducts(query: ListProductsQuery) {
  const { page, limit, search, category, minPrice, maxPrice, sort } = query;

  const where: Prisma.ProductWhereInput = { isPublished: true };
  if (search) where.name = { contains: escapeLike(search), mode: 'insensitive' };
  if (category) where.category = { slug: category };
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = { gte: minPrice, lte: maxPrice };
  }

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      select: publicProductFields,
      // Sorting by id as well keeps the order stable when two products have equal values.
      orderBy: [sortOptions[sort], { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    products: products.map(toPublicProduct),
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}

/** Finds a published product by id or slug. Unpublished products count as "not found". */
export async function getProduct(idOrSlug: string) {
  const isId = z.uuid().safeParse(idOrSlug).success;

  const product = await prisma.product.findFirst({
    where: isId ? { id: idOrSlug, isPublished: true } : { slug: idOrSlug, isPublished: true },
    select: publicProductFields,
  });

  if (!product) throw notFound('Product not found', 'PRODUCT_NOT_FOUND');
  return toPublicProduct(product);
}
