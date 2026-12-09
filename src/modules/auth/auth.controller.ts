import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../utils/http.js';
import { getAuthUser } from '../../middlewares/authenticate.js';
import { clearRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from './auth.cookies.js';
import {
  emailSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  tokenSchema,
} from './auth.validation.js';
import * as authService from './auth.service.js';

const accessTokenResponse = (accessToken: string) => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
});

export async function signup(req: Request, res: Response) {
  await authService.signup(signupSchema.parse(req.body));
  // Same response whether or not the email already existed (no account enumeration).
  sendSuccess(res, 201, {
    message: 'Registration received. Please check your email to verify your account.',
  });
}

export async function verifyEmail(req: Request, res: Response) {
  await authService.verifyEmail(tokenSchema.parse(req.body).token);
  sendSuccess(res, 200, { message: 'Email verified successfully. You can now log in.' });
}

export async function resendVerification(req: Request, res: Response) {
  await authService.resendVerification(emailSchema.parse(req.body).email);
  sendSuccess(res, 202, {
    message:
      'If the account exists and is not yet verified, a new verification email has been sent.',
  });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.forgotPassword(emailSchema.parse(req.body).email);
  sendSuccess(res, 202, {
    message: 'If an account exists for this email, a password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response) {
  const { token, password } = resetPasswordSchema.parse(req.body);
  await authService.resetPassword(token, password);
  sendSuccess(res, 200, { message: 'Password has been reset. Please log in again.' });
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(loginSchema.parse(req.body));
  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
  sendSuccess(res, 200, { ...accessTokenResponse(result.accessToken), user: result.user });
}

export async function refresh(req: Request, res: Response) {
  try {
    const result = await authService.refresh(req.cookies[REFRESH_COOKIE]);
    setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
    sendSuccess(res, 200, accessTokenResponse(result.accessToken));
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  sendSuccess(res, 200, await authService.getProfile(getAuthUser(req).userId));
}
