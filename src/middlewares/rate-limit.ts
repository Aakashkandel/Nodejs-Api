import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const limitExceeded = {
  success: false,
  error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
};

/**
 * Limiters are created per app instance so every route gets its own counter.
 * The default in-memory store is per-process; use a shared store (e.g. Redis)
 * when running more than one instance.
 */
export const createRateLimiter = (limit: number) =>
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: limitExceeded,
  });

/** General limit for all API routes. */
export const createApiRateLimiter = () => createRateLimiter(env.RATE_LIMIT_MAX);

/** Strict limit for credential and email-sending endpoints (login, signup, password reset...). */
export const createAuthRateLimiter = () => createRateLimiter(env.AUTH_RATE_LIMIT_MAX);
