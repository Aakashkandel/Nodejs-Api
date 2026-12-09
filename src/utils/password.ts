import argon2 from 'argon2';

// OWASP-recommended Argon2id parameters (19 MiB memory, 2 iterations, 1 lane).
const options = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => argon2.hash(password, options);

export async function verifyPassword(hash: string, password: string) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Hash used when the user does not exist, so failed logins take the same time
 * whether or not the email is registered (prevents account enumeration by timing).
 */
const dummyHash = hashPassword('dummy-password-for-timing');

export async function verifyDummyPassword(password: string) {
  await verifyPassword(await dummyHash, password);
  return false;
}
