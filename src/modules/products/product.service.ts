import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { notFound } from '../../lib/errors.js';
import type { ListProductsQuery } from './product.schemas.js';

/** Public product fields. Internal fields (isPublished, updatedAt, categoryId) are never selected. */
const publicProductSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  imageUrl: true,
  createdAt: true,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.ProductSelect;

type ProductRecord = Prisma.ProductGetPayload<{ select: typeof publicProductSelect }>;

/** Prices are returned as strings ("19.99") so no precision is lost in JSON. */
const toPublicProduct = (product: ProductRecord) => ({
  ...product,
  price: product.price.toFixed(2),
});

const ORDER_BY: Record<ListProductsQuery['sort'], Prisma.ProductOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
  name_asc: { name: 'asc' },
  name_desc: { name: 'desc' },
};

/** Escapes LIKE wildcards so `%` and `_` in a search are matched literally. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

export async function listProducts(query: ListProductsQuery) {
  const { page, limit, search, category, minPrice, maxPrice, sort } = query;

  const where: Prisma.ProductWhereInput = {
    isPublished: true,
    ...(search && { name: { contains: escapeLike(search), mode: 'insensitive' } }),
    ...(category && { category: { slug: category } }),
    ...((minPrice !== undefined || maxPrice !== undefined) && {
      price: { gte: minPrice, lte: maxPrice },
    }),
  };

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      select: publicProductSelect,
      // `id` as a tie-breaker keeps pagination stable when sort values are equal.
      orderBy: [ORDER_BY[sort], { id: 'asc' }],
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Finds a published product by id or slug; unpublished products are reported as not found. */
export async function getProduct(idOrSlug: string) {
  const product = await prisma.product.findFirst({
    where: {
      isPublished: true,
      ...(UUID_PATTERN.test(idOrSlug) ? { id: idOrSlug } : { slug: idOrSlug }),
    },
    select: publicProductSelect,
  });
  if (!product) throw notFound('Product not found', 'PRODUCT_NOT_FOUND');
  return toPublicProduct(product);
}
