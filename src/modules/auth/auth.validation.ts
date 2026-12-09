import { z } from 'zod';
import { isValidTokenFormat } from '../../utils/crypto.js';

/*
 * Request body rules for the auth routes.
 * `.strict()` rejects unknown fields, so a client cannot sneak in `role: "ADMIN"` (mass assignment).
 */

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Invalid email address' }));

// The max length keeps password hashing fast enough (a huge password could slow the server).
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

// No control characters and no `<` or `>`, so a name can never carry HTML.
const name = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100)
  .regex(/^[^\p{Cc}<>]+$/u, 'Name contains invalid characters');

const token = z.string().refine(isValidTokenFormat, 'Invalid token');

export const signupSchema = z.object({ name, email, password }).strict();

// Login does not check password rules, only that something was sent.
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) }).strict();

export const emailSchema = z.object({ email }).strict();

export const tokenSchema = z.object({ token }).strict();

export const resetPasswordSchema = z.object({ token, password }).strict();

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
