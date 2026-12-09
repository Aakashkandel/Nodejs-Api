import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { generateToken, hashToken } from '../../src/utils/crypto.js';
import { AppError } from '../../src/utils/errors.js';
import { signAccessToken, verifyAccessToken } from '../../src/utils/jwt.js';
import { hashPassword, verifyPassword } from '../../src/utils/password.js';
import { authorize } from '../../src/middlewares/authenticate.js';

const ids = {
  sub: '7d1f8a52-3c1e-4b8e-9a51-2f7c0d4e6b10',
  sid: '0b3e7c2a-9f4d-4e1a-8c6b-5d2f1a7e9c30',
};

describe('password hashing', () => {
  it('hashes with argon2id and verifies only the right password', async () => {
    const hash = await hashPassword('Secret123');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, 'Secret123')).toBe(true);
    expect(await verifyPassword(hash, 'Secret124')).toBe(false);
  });

  it('returns false for a malformed hash instead of throwing', async () => {
    expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
  });
});

describe('tokens', () => {
  it('generates unique URL-safe tokens and deterministic hashes', () => {
    const a = generateToken();
    expect(a).toMatch(/^[\w-]{43}$/);
    expect(generateToken()).not.toBe(a);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('round-trips a signed access token', () => {
    const token = signAccessToken({ ...ids, role: 'USER' });
    expect(verifyAccessToken(token)).toEqual({ ...ids, role: 'USER' });
  });

  it('rejects a tampered access token', () => {
    const [header, , signature] = signAccessToken({ ...ids, role: 'USER' }).split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ ...ids, role: 'ADMIN' })).toString(
      'base64url',
    );
    expect(() => verifyAccessToken(`${header}.${forgedPayload}.${signature}`)).toThrow(AppError);
  });
});

describe('authorize middleware', () => {
  const run = (role?: 'USER' | 'ADMIN') => {
    const req = { auth: role && { userId: ids.sub, sessionId: ids.sid, role } } as Request;
    const next = vi.fn();
    try {
      authorize('ADMIN')(req, {} as Response, next);
    } catch (error) {
      return error;
    }
    return next;
  };

  it('allows permitted roles', () => {
    expect(run('ADMIN')).toHaveBeenCalledOnce();
  });

  it('forbids other roles and anonymous requests', () => {
    expect(run('USER')).toMatchObject({ statusCode: 403 });
    expect(run()).toMatchObject({ statusCode: 403 });
  });
});
