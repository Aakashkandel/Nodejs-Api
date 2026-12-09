import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Creates a limiter: at most `limit` requests per IP in each time window.
 * Each call makes a new counter, so every route gets its own.
 * Note: counters live in memory. With more than one server, use a shared store such as Redis.
 */
function createRateLimiter(limit: number) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
    },
  });
}

/** General limit for every API route. */
export const createApiRateLimiter = () => createRateLimiter(env.RATE_LIMIT_MAX);

/** Strict limit for login, signup, password reset and other email-sending routes. */
export const createAuthRateLimiter = () => createRateLimiter(env.AUTH_RATE_LIMIT_MAX);
