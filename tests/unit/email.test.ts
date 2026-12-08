import { describe, expect, it, vi } from 'vitest';
import type * as Mailer from '../../src/email/mailer.js';
import { verificationEmail } from '../../src/email/templates.js';

describe('email templates', () => {
  it('escapes user-provided values in HTML', () => {
    const email = verificationEmail('<img src=x onerror=alert(1)>', 'https://app/v?token=abc', 24);
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&lt;img');
    expect(email.text).toContain('https://app/v?token=abc');
    expect(email.text).toContain('24 hours');
  });
});

describe('sendEmail', () => {
  it('returns false instead of throwing when the provider is unreachable', async () => {
    const { sendEmail } = await vi.importActual<typeof Mailer>('../../src/email/mailer.js');
    // Test env points at localhost:587 where no SMTP server is listening.
    const sent = await sendEmail('user@example.com', verificationEmail('A', 'https://x', 1));
    expect(sent).toBe(false);
  });
});
