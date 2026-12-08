import { z } from 'zod';

// Prices are accepted as plain decimal strings (max 2 decimals) to avoid float surprises.
const price = z
  .string()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Must be a non-negative amount with up to 2 decimals')
  .transform(Number);

export const SORT_OPTIONS = [
  'newest',
  'oldest',
  'price_asc',
  'price_desc',
  'name_asc',
  'name_desc',
] as const;

/**
 * Query values are plain strings (repeated params arrive as arrays and fail validation,
 * which blocks HTTP parameter pollution). Unknown params are ignored.
 */
export const listProductsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    category: z
      .string()
      .regex(/^[a-z0-9-]{1,120}$/, 'Invalid category slug')
      .optional(),
    minPrice: price.optional(),
    maxPrice: price.optional(),
    sort: z.enum(SORT_OPTIONS).default('newest'),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    error: 'minPrice must be less than or equal to maxPrice',
    path: ['minPrice'],
  });

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

/** Accepts either a product UUID or a slug. */
export const productParamsSchema = z.object({
  idOrSlug: z.union([
    z.uuid(),
    z.string().regex(/^[a-z0-9-]{1,220}$/, 'Invalid product id or slug'),
  ]),
});
