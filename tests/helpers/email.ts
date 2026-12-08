import { vi } from 'vitest';
import { sendEmail } from '../../src/email/mailer.js';
import type { EmailContent } from '../../src/email/templates.js';

export const sentEmails = () =>
  vi.mocked(sendEmail).mock.calls.map(([to, content]) => ({ to, ...content }));

/** Returns the token from the link in the most recent email sent to `to`. */
export function lastTokenSentTo(to: string) {
  const email = sentEmails()
    .filter((e) => e.to === to)
    .at(-1);
  const token = email && extractToken(email);
  if (!token) throw new Error(`No token email found for ${to}`);
  return token;
}

export const extractToken = (email: EmailContent) => /token=([\w-]{43})/.exec(email.text)?.[1];
