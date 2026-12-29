import nodemailer from "nodemailer";

/**
 * Sends the app's emails (today only the "Forgot password" code) through the Prayer Fire Gmail account.
 * Vercel settings: SMTP_USER (the Gmail address) and SMTP_PASS (a Google "app password", not the normal password).
 * To move to an email service with your own web domain later, also set SMTP_HOST, SMTP_PORT and MAIL_FROM: no code changes.
 */
export const mailReady = (): boolean => !!process.env.SMTP_USER && !!process.env.SMTP_PASS;

export async function sendMail(to: string, subject: string, text: string, html: string): Promise<void> {
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = process.env.SMTP_USER!.trim();
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    // Google shows the app password in four groups with spaces; it works only without them.
    auth: { user, pass: process.env.SMTP_PASS!.replace(/\s+/g, "") },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({ from: { name: "Prayer Fire", address: process.env.MAIL_FROM?.trim() || user }, to, subject, text, html });
  } finally {
    transport.close();
  }
}
