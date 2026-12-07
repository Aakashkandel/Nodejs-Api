import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../lib/http.js';
import { getAuth } from '../../middlewares/authenticate.js';
import { setRefreshCookie } from './auth.cookies.js';
import { loginSchema, signupSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';

export async function signup(req: Request, res: Response) {
  await authService.signup(signupSchema.parse(req.body));
  // Same response whether or not the email already existed (no account enumeration).
  sendSuccess(res, 201, {
    message: 'Registration received. Please check your email to verify your account.',
  });
}

export async function login(req: Request, res: Response) {
  const { accessToken, refreshToken, user } = await authService.login(loginSchema.parse(req.body));
  setRefreshCookie(res, refreshToken);
  sendSuccess(res, 200, {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    user,
  });
}

export async function me(req: Request, res: Response) {
  sendSuccess(res, 200, await authService.getProfile(getAuth(req).userId));
}
