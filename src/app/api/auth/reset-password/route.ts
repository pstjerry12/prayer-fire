import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { pool } from "@/db";
import { AUTH_COOKIE, TOKEN_MAX_AGE, hashPassword, limiterSecret, signToken } from "@/lib/auth";
import { findAccount, normalizeIdentifier } from "@/lib/accounts";
import { allowTries, clearLoginTries, connectionOf, limitKey, loginKeys } from "@/lib/loginLimit";
import { codeHash, redeemCode } from "@/lib/passwordReset";
import { toAuthUser } from "@/lib/user";

const say = (error: string, status: number) => NextResponse.json({ error }, { status });

// Step 2 of "Forgot password": the code from the email and a new password. Signs this phone in and every other one out.
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { identifier?: unknown; code?: unknown; password?: unknown };
    const who = normalizeIdentifier(typeof body.identifier === "string" ? body.identifier : "");
    const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 6) return say("Password must be at least 6 characters.", 400);
    if (!who || code.length !== 6) return say("That code is not right. Check the email and try again.", 400);

    const secret = limiterSecret();
    const connection = connectionOf(request.headers);
    if (!(await allowTries(pool, [{ key: limitKey("reset-code", connection, secret), max: 30 }]))) {
      return say("Too many requests. Please wait 15 minutes, then try again.", 429);
    }
    const account = await findAccount(who);
    const now = new Date();
    const result = account ? await redeemCode(pool, account.id, codeHash(account.id, code, secret), await hashPassword(password), now) : "expired";
    if (!account || result === "expired") return say("This code no longer works. Please ask for a new one.", 410);
    if (result === "wrong") return say("That code is not right. Check the email and try again.", 401);

    // Wrong passwords tried before the reset must not keep the owner out.
    await clearLoginTries(pool, loginKeys(who, connection, secret));
    const token = await signToken({ sub: account.id });
    (await cookies()).set(AUTH_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: TOKEN_MAX_AGE,
    });
    return NextResponse.json({ user: toAuthUser(account), token });
  } catch (err) {
    console.error("reset password error", err);
    return say("Something went wrong. Please try again.", 500);
  }
}
