import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/http.js';
import { listProductsQuerySchema } from './product.schemas.js';
import * as productService from './product.service.js';

export async function listProducts(req: Request, res: Response) {
  const { products, meta } = await productService.listProducts(
    listProductsQuerySchema.parse(req.query),
  );
  sendSuccess(res, 200, products, meta);
}
