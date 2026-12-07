import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { createAuthRateLimiter } from '../../middlewares/rate-limit.js';
import * as auth from './auth.controller.js';

export function createAuthRouter() {
  const router = Router();

  router.post('/signup', createAuthRateLimiter(), auth.signup);
  router.post('/login', createAuthRateLimiter(), auth.login);
  router.get('/me', authenticate, auth.me);

  return router;
}
