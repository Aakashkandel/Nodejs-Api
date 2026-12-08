import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Invalid email address' }));

// Length cap keeps hashing cost bounded (prevents DoS via huge passwords).
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100)
  // No control characters or HTML-significant characters.
  .regex(/^[^\p{Cc}<>]+$/u, 'Name contains invalid characters');

// `.strict()` rejects unknown fields (prevents mass assignment such as `role: "ADMIN"`).
export const signupSchema = z
  .object({ name: nameSchema, email: emailSchema, password: passwordSchema })
  .strict();

export const loginSchema = z
  .object({ email: emailSchema, password: z.string().min(1).max(128) })
  .strict();

// Tokens are 43-character base64url strings; anything else is rejected early.
export const tokenSchema = z
  .object({ token: z.string().regex(/^[\w-]{43}$/, 'Invalid token') })
  .strict();

export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema }).strict();

export const emailOnlySchema = z.object({ email: emailSchema }).strict();

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
