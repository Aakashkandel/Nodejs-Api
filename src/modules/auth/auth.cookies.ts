import type { CookieOptions, Response } from 'express';
import { env, isProduction } from '../../config/env.js';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * The refresh token lives in an httpOnly cookie (unreadable by JavaScript, so XSS
 * cannot steal it), scoped to the auth routes and sent only same-site (CSRF protection).
 */
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/api/v1/auth',
};

export function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieOptions,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}
