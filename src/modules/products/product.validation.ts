import { z } from 'zod';

/*
 * Query strings are parsed with Express's "simple" parser, so every value is a plain string.
 * A repeated param (`?page=1&page=2`) arrives as an array and fails validation,
 * which blocks HTTP parameter pollution. Unknown params are ignored.
 */

// Prices are read as decimal strings with at most 2 decimals, to avoid float surprises.
const price = z
  .string()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Must be a non-negative amount with up to 2 decimals')
  .transform(Number);

const slug = (maxLength: number) =>
  z.string().regex(new RegExp(`^[a-z0-9-]{1,${maxLength}}$`), 'Invalid slug');

export const listProductsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    category: slug(120).optional(),
    minPrice: price.optional(),
    maxPrice: price.optional(),
    sort: z
      .enum(['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'name_desc'])
      .default('newest'),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    error: 'minPrice must be less than or equal to maxPrice',
    path: ['minPrice'],
  });

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

/** The product URL accepts either its UUID or its slug. */
export const productParamsSchema = z.object({
  idOrSlug: z.union([z.uuid(), slug(220)], { error: 'Invalid product id or slug' }),
});
