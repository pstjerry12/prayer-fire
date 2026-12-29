import { NextResponse } from "next/server";
import { pool } from "@/db";
import { limiterSecret } from "@/lib/auth";
import { findAccount, normalizeIdentifier } from "@/lib/accounts";
import { allowTries, connectionOf, limitKey } from "@/lib/loginLimit";
import { mailReady, sendMail } from "@/lib/mail";
import { codeHash, maskEmail, newCode, saveCode } from "@/lib/passwordReset";
import { resetEmail } from "@/lib/resetEmail";
import { DEFAULT_LANG, isLang } from "@/lib/i18n/languages";

const DAY = 24 * 60;
const say = (error: string, status: number, more: object = {}) => NextResponse.json({ error, ...more }, { status });

// Step 1 of "Forgot password": emails a 6-digit code. It says plainly when there is no such account, as sign-in does, so
// people notice a wrong address; the limits below keep strangers from testing many.
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { identifier?: unknown; lang?: unknown };
    const who = normalizeIdentifier(typeof body.identifier === "string" ? body.identifier : "");
    if (!who) return say("Please enter your email address or phone number.", 400);
    if (!mailReady()) return say("Password reset is not available right now. Please contact us.", 503);

    const secret = limiterSecret();
    const tooMany = () => say("Too many requests. Please wait 15 minutes, then try again.", 429);
    if (!(await allowTries(pool, [{ key: limitKey("reset-connection", connectionOf(request.headers), secret), max: 20 }]))) return tooMany();

    const account = await findAccount(who);
    if (!account) return say("No account found with that email or phone number.", 404);
    if (account.provider === "google") {
      return say("This account was created with Google, so it has no password. Tap “Continue with Google” to sign in.", 409, { googleOnly: true });
    }
    if (!account.email) return say("This account has no email address, so we cannot send a code. Please contact us.", 409);

    if (!(await allowTries(pool, [{ key: limitKey("reset-account", account.id, secret), max: 4 }]))) return tooMany();
    // The Gmail account can send only so many emails a day; nobody may use them all up.
    const today = [{ key: limitKey("reset-account-day", account.id, secret), max: 10 }, { key: limitKey("reset-all-day", "all", secret), max: 300 }];
    if (!(await allowTries(pool, today, DAY))) return say("Too many requests today. Please try again tomorrow, or contact us.", 429);

    const code = newCode();
    await saveCode(pool, account.id, codeHash(account.id, code, secret));
    const mail = resetEmail(isLang(body.lang) ? body.lang : DEFAULT_LANG, code);
    try {
      await sendMail(account.email, mail.subject, mail.text, mail.html);
    } catch (err) {
      console.error("reset email not sent", err instanceof Error ? err.message : "unknown");
      return say("We could not send the email. Please try again in a few minutes.", 502);
    }
    return NextResponse.json({ sentTo: maskEmail(account.email) });
  } catch (err) {
    console.error("forgot password error", err);
    return say("Something went wrong. Please try again.", 500);
  }
}
