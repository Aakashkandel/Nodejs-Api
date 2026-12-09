import { createHash, randomBytes } from 'node:crypto';

/** Every token we generate is 32 random bytes in base64url: exactly 43 URL-safe characters. */
const TOKEN_PATTERN = /^[\w-]{43}$/;

/** Creates a cryptographically secure random token. */
export const generateToken = () => randomBytes(32).toString('base64url');

/** Quick format check, so obviously fake tokens never reach the database. */
export const isValidTokenFormat = (value: string) => TOKEN_PATTERN.test(value);

/**
 * SHA-256 hash of a token. Only the hash is stored, so a leaked database
 * does not reveal usable tokens. (Tokens are long and random, so a fast hash is enough.)
 */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
