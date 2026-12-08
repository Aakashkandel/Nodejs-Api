import nodemailer from 'nodemailer';
import { env, isProduction } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { EmailContent } from './templates.js';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  // Never send credentials or mail over plaintext in production.
  requireTLS: isProduction,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});

/**
 * Sends an email and never throws: a provider outage must not break the request or
 * reveal anything to the client. Only the recipient domain and error are logged
 * (never the body, which contains single-use tokens).
 */
export async function sendEmail(to: string, content: EmailContent): Promise<boolean> {
  try {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, ...content });
    return true;
  } catch (err) {
    logger.error(
      { err, recipientDomain: to.split('@')[1], subject: content.subject },
      'Failed to send email',
    );
    return false;
  }
}
