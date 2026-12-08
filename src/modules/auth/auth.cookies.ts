import type { CookieOptions, Response } from 'express';
import { isProduction } from '../../config/env.js';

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

/** The cookie expires together with the session (sessions have a fixed lifetime). */
export function setRefreshCookie(res: Response, refreshToken: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: expiresAt });
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}
