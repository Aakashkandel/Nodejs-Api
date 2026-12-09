import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/http.js';
import { listProductsQuerySchema, productParamsSchema } from './product.validation.js';
import * as productService from './product.service.js';

export async function listProducts(req: Request, res: Response) {
  const { products, meta } = await productService.listProducts(
    listProductsQuerySchema.parse(req.query),
  );
  sendSuccess(res, 200, products, meta);
}

export async function getProduct(req: Request, res: Response) {
  const { idOrSlug } = productParamsSchema.parse(req.params);
  sendSuccess(res, 200, await productService.getProduct(idOrSlug));
}
