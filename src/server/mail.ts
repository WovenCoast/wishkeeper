import { createTransport } from "nodemailer";

interface Mail {
  to: string;
  subject: string;
  /** One or two sentences above the button. */
  intro: string;
  button: string;
  url: string;
  /** What to do if they didn't ask for this. */
  ignore: string;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Sends an email with one button. Without SMTP settings in development, prints the link instead.
 * It doesn't wait for delivery, because a slower reply would reveal which addresses have accounts.
 */
export function sendMail({ to, subject, intro, button, url, ignore }: Mail): void {
  const { SMTP_URL, EMAIL_FROM } = process.env;
  if (!SMTP_URL || !EMAIL_FROM) {
    if (process.env.NODE_ENV !== "production") console.log(`\n[email to ${to}] ${subject}\n${url}\n`);
    return;
  }
  createTransport(SMTP_URL)
    .sendMail({
      from: EMAIL_FROM,
      to,
      subject,
      text: `${intro}\n\n${button}: ${url}\n\n${ignore}\n`,
      html: `<div style="max-width:480px;margin:0 auto;padding:24px;font:16px/1.5 system-ui,sans-serif;color:#262c3b">
<p style="font-size:20px;font-weight:700">Wishkeeper</p>
<p>${escape(intro)}</p>
<p style="margin:28px 0"><a href="${escape(url)}" style="padding:12px 20px;border-radius:4px;background:#7d5c1a;color:#fffdf8;font-weight:600;text-decoration:none">${escape(button)}</a></p>
<p style="font-size:14px;color:#596075">${escape(ignore)}</p>
</div>`,
    })
    .catch((error) => console.error("Email couldn't be sent:", error));
}
