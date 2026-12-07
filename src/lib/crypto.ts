import { createHash, randomBytes } from 'node:crypto';

/** Cryptographically secure random token (256 bits, URL-safe). */
export const generateToken = () => randomBytes(32).toString('base64url');

/**
 * SHA-256 hex digest. Tokens are high-entropy random values, so a fast hash is
 * enough to make a leaked database useless without exposing the raw tokens.
 */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
