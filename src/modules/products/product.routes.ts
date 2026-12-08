import { Router } from 'express';
import * as products from './product.controller.js';

export function createProductRouter() {
  const router = Router();

  router.get('/', products.listProducts);

  return router;
}
