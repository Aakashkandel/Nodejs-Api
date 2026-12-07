import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError, notFound, unauthorized } from '../../lib/errors.js';
import { signAccessToken } from '../../lib/jwt.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from '../../lib/password.js';
import type { LoginInput, SignupInput } from './auth.schemas.js';
import { createSession } from './session.service.js';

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

/**
 * Registers a user. The outcome is reported the same way whether or not the
 * email is already taken, so the endpoint cannot be used to discover accounts.
 * Returns the new user, or null when the email was already registered.
 */
export async function signup(input: SignupInput): Promise<PublicUser | null> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: publicUserSelect,
    });
  } catch (error) {
    // The unique constraint also covers two concurrent signups with the same email.
    if (isUniqueViolation(error)) return null;
    throw error;
  }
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
    user: { id, name, email, role, emailVerifiedAt, createdAt } satisfies PublicUser,
  };
}

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user) throw notFound('User not found');
  return user;
}
