import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { createAuthRateLimiter } from '../../middlewares/rate-limit.js';
import { noStore, requireTrustedOrigin } from '../../middlewares/security.js';
import * as auth from './auth.controller.js';

export function createAuthRouter() {
  const router = Router();
  router.use(noStore);

  router.post('/signup', createAuthRateLimiter(), auth.signup);
  router.post('/verify-email', createAuthRateLimiter(), auth.verifyEmail);
  router.post('/resend-verification', createAuthRateLimiter(), auth.resendVerification);
  router.post('/login', createAuthRateLimiter(), auth.login);
  router.post('/refresh', requireTrustedOrigin, auth.refresh);
  router.post('/logout', requireTrustedOrigin, auth.logout);
  router.post('/forgot-password', createAuthRateLimiter(), auth.forgotPassword);
  router.post('/reset-password', createAuthRateLimiter(), auth.resetPassword);
  router.get('/me', authenticate, auth.me);

  return router;
}
