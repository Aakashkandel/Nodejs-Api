import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { sendEmail } from '../../email/mailer.js';
import { passwordResetEmail, verificationEmail } from '../../email/templates.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError, badRequest, notFound, unauthorized } from '../../lib/errors.js';
import { signAccessToken } from '../../lib/jwt.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from '../../lib/password.js';
import type { LoginInput, SignupInput } from './auth.schemas.js';
import { createSession, endSession, rotateSession } from './session.service.js';
import { consumeUserToken, issueUserToken } from './user-token.service.js';

/** The only user fields ever returned by the API. */
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

const invalidCredentials = () => unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const invalidEmailToken = () => badRequest('Invalid or expired token', 'INVALID_TOKEN');

async function sendVerificationEmail(user: { id: string; name: string; email: string }) {
  const ttlHours = env.EMAIL_VERIFICATION_TTL_HOURS;
  const token = await issueUserToken(user.id, 'EMAIL_VERIFICATION', ttlHours * 3_600_000);
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  // Not awaited: response time must not depend on the mail provider (or reveal anything).
  void sendEmail(user.email, verificationEmail(user.name, url, ttlHours));
}

/**
 * Registers a user and sends a verification email. The outcome is reported the same
 * way whether or not the email is already taken, so accounts cannot be discovered.
 */
export async function signup(input: SignupInput) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: { id: true, name: true, email: true },
    });
    await sendVerificationEmail(user);
  } catch (error) {
    // The unique constraint also covers two concurrent signups with the same email.
    if (isUniqueViolation(error)) return;
    throw error;
  }
}

export async function verifyEmail(token: string) {
  const userId = await consumeUserToken(token, 'EMAIL_VERIFICATION', (tx, id) =>
    tx.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } }),
  );
  if (!userId) throw invalidEmailToken();
}

/** Sends a new link only to registered, unverified users; callers always get the same answer. */
export async function resendVerification(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, emailVerifiedAt: true },
  });
  if (user && !user.emailVerifiedAt) await sendVerificationEmail(user);
}

async function recordFailedLogin(userId: string) {
  const { failedLoginAttempts } = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: { increment: 1 } },
    select: { failedLoginAttempts: true },
  });
  if (failedLoginAttempts >= env.MAX_FAILED_LOGINS) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: new Date(Date.now() + env.LOCKOUT_MINUTES * 60_000),
      },
    });
  }
}

/** Emails a reset link if the account exists; callers always get the same answer. */
export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true },
  });
  if (!user) return;

  const ttlMinutes = env.PASSWORD_RESET_TTL_MINUTES;
  const token = await issueUserToken(user.id, 'PASSWORD_RESET', ttlMinutes * 60_000);
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  void sendEmail(user.email, passwordResetEmail(user.name, url, ttlMinutes));
}

/**
 * Sets a new password with a single-use token. In the same transaction it signs out
 * every session, clears any lockout and, since the user proved they own the mailbox,
 * marks the email as verified.
 */
export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  const userId = await consumeUserToken(token, 'PASSWORD_RESET', async (tx, id) => {
    const user = await tx.user.update({
      where: { id },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      select: { emailVerifiedAt: true },
    });
    if (!user.emailVerifiedAt) {
      await tx.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
    }
    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  if (!userId) throw invalidEmailToken();
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    await verifyDummyPassword(input.password);
    throw invalidCredentials();
  }

  // Always verify (even when locked) so response time does not reveal the lock.
  const passwordMatches = await verifyPassword(user.passwordHash, input.password);
  const isLocked = user.lockedUntil !== null && user.lockedUntil > new Date();
  if (isLocked) throw invalidCredentials();

  if (!passwordMatches) {
    await recordFailedLogin(user.id);
    throw invalidCredentials();
  }

  // Checked only after the password, so it does not reveal whether an email is registered.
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
  const accessToken = signAccessToken({ sub: user.id, sid: session.sessionId, role: user.role });
  const { id, name, email, role, emailVerifiedAt, createdAt } = user;

  return {
    accessToken,
    refreshToken: session.refreshToken,
    refreshTokenExpiresAt: session.expiresAt,
    user: { id, name, email, role, emailVerifiedAt, createdAt } satisfies PublicUser,
  };
}

/** Rotates the refresh token and issues a new access token. */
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

export const logout = (refreshToken: unknown) => endSession(refreshToken);

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user) throw notFound('User not found');
  return user;
}
