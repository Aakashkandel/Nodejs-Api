import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { sendEmail } from '../../email/mailer.js';
import { passwordResetEmail, verificationEmail } from '../../email/templates.js';
import { Prisma, type User } from '../../generated/prisma/client.js';
import { AppError, badRequest, notFound, unauthorized } from '../../utils/errors.js';
import { signAccessToken } from '../../utils/jwt.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from '../../utils/password.js';
import type { LoginInput, SignupInput } from './auth.validation.js';
import { createSession, endSession, rotateSession } from './session.service.js';
import { consumeUserToken, issueUserToken } from './user-token.service.js';

/*
 * Anti-enumeration rule used throughout this file: signup, resend-verification and
 * forgot-password give the same answer whether or not the email exists, and login
 * gives the same error for "no such user" and "wrong password".
 */

/** Only these user fields are ever sent to clients (never the password hash). */
const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const toPublicUser = ({ id, name, email, role, emailVerifiedAt, createdAt }: User) => ({
  id,
  name,
  email,
  role,
  emailVerifiedAt,
  createdAt,
});

const invalidCredentials = () => unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
const invalidEmailToken = () => badRequest('Invalid or expired token', 'INVALID_TOKEN');

// ---------- Signup and email verification ----------

export async function signup(input: SignupInput) {
  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
    });
    await sendVerificationEmail(user);
  } catch (error) {
    // Email already registered (the unique index also stops two signups at the same time).
    // We return quietly so the response does not reveal that the account exists.
    const isDuplicateEmail =
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
    if (!isDuplicateEmail) throw error;
  }
}

export async function verifyEmail(token: string) {
  const userId = await consumeUserToken(token, 'EMAIL_VERIFICATION', (tx, id) =>
    tx.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } }),
  );
  if (!userId) throw invalidEmailToken();
}

export async function resendVerification(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && !user.emailVerifiedAt) await sendVerificationEmail(user);
}

async function sendVerificationEmail(user: User) {
  const hours = env.EMAIL_VERIFICATION_TTL_HOURS;
  const token = await issueUserToken(user.id, 'EMAIL_VERIFICATION', hours * 60 * 60 * 1000);
  const link = `${env.APP_URL}/verify-email?token=${token}`;

  // Not awaited: the response time must not depend on (or reveal) the email provider.
  void sendEmail(user.email, verificationEmail(user.name, link, hours));
}

// ---------- Password reset ----------

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;

  const minutes = env.PASSWORD_RESET_TTL_MINUTES;
  const token = await issueUserToken(user.id, 'PASSWORD_RESET', minutes * 60 * 1000);
  const link = `${env.APP_URL}/reset-password?token=${token}`;

  void sendEmail(user.email, passwordResetEmail(user.name, link, minutes));
}

/**
 * Sets a new password using a single-use token. In the same transaction it also:
 * - logs out every session (an attacker who had access is kicked out)
 * - clears any login lockout
 * - marks the email as verified (the user just proved they own the inbox)
 */
export async function resetPassword(token: string, newPassword: string) {
  const passwordHash = await hashPassword(newPassword);

  const userId = await consumeUserToken(token, 'PASSWORD_RESET', async (tx, id) => {
    await tx.user.update({
      where: { id },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    });
    await tx.user.updateMany({
      where: { id, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  if (!userId) throw invalidEmailToken();
}

// ---------- Login, refresh, logout ----------

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  if (!user) {
    // Hash anyway, so "unknown email" takes as long as "wrong password".
    await verifyDummyPassword(input.password);
    throw invalidCredentials();
  }

  // Check the password even when locked, so timing does not reveal the lock.
  const passwordIsCorrect = await verifyPassword(user.passwordHash, input.password);
  const isLocked = user.lockedUntil !== null && user.lockedUntil > new Date();
  if (isLocked) throw invalidCredentials();

  if (!passwordIsCorrect) {
    await recordFailedLogin(user.id);
    throw invalidCredentials();
  }

  // Checked only after the password, so it does not reveal which emails are registered.
  if (!user.emailVerifiedAt) {
    throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email before logging in');
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  const session = await createSession(user.id);

  return {
    accessToken: signAccessToken({ sub: user.id, sid: session.sessionId, role: user.role }),
    refreshToken: session.refreshToken,
    refreshTokenExpiresAt: session.expiresAt,
    user: toPublicUser(user),
  };
}

/** Counts a wrong password. After too many, the account is locked for a while. */
async function recordFailedLogin(userId: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: { increment: 1 } },
  });

  if (user.failedLoginAttempts >= env.MAX_FAILED_LOGINS) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: new Date(Date.now() + env.LOCKOUT_MINUTES * 60 * 1000),
      },
    });
  }
}

export async function refresh(refreshToken: unknown) {
  const session = await rotateSession(refreshToken);
  if (!session) throw unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');

  return {
    accessToken: signAccessToken({
      sub: session.userId,
      sid: session.sessionId,
      role: session.role,
    }),
    refreshToken: session.refreshToken,
    refreshTokenExpiresAt: session.expiresAt,
  };
}

export async function logout(refreshToken: unknown) {
  await endSession(refreshToken);
}

// ---------- Profile ----------

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserFields });
  if (!user) throw notFound('User not found');
  return user;
}
