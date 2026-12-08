export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

interface ActionEmail {
  subject: string;
  name: string;
  intro: string;
  actionLabel: string;
  url: string;
  footer: string;
}

/** Shared layout for emails that ask the user to click a single link. */
function actionEmail({
  subject,
  name,
  intro,
  actionLabel,
  url,
  footer,
}: ActionEmail): EmailContent {
  const safeUrl = escapeHtml(url);
  const html = `<!doctype html>
<html>
  <body style="font-family: Arial, sans-serif; color: #222; line-height: 1.5;">
    <p>Hi ${escapeHtml(name)},</p>
    <p>${escapeHtml(intro)}</p>
    <p><a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:4px;">${escapeHtml(actionLabel)}</a></p>
    <p>Or copy this link into your browser:<br>${safeUrl}</p>
    <p style="color:#666;font-size:13px;">${escapeHtml(footer)}</p>
  </body>
</html>`;
  const text = `Hi ${name},\n\n${intro}\n\n${actionLabel}: ${url}\n\n${footer}`;
  return { subject, html, text };
}

export const verificationEmail = (name: string, url: string, ttlHours: number) =>
  actionEmail({
    subject: 'Verify your email address',
    name,
    intro: 'Thanks for signing up. Please confirm your email address to activate your account.',
    actionLabel: 'Verify email',
    url,
    footer: `This link expires in ${ttlHours} hours. If you did not create an account, you can ignore this email.`,
  });

export const passwordResetEmail = (name: string, url: string, ttlMinutes: number) =>
  actionEmail({
    subject: 'Reset your password',
    name,
    intro: 'We received a request to reset your password.',
    actionLabel: 'Reset password',
    url,
    footer: `This link expires in ${ttlMinutes} minutes and can be used once. If you did not request a reset, you can ignore this email; your password will not change.`,
  });
