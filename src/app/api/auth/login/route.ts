import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword, signToken, limiterSecret, AUTH_COOKIE, TOKEN_MAX_AGE } from "@/lib/auth";
import { allowLoginTry, clearLoginTries, connectionOf, loginKeys } from "@/lib/loginLimit";
import { toAuthUser } from "@/lib/user";
import { promoteAdminIfMatches } from "@/lib/adminBootstrap";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      identifier?: string;
      password?: string;
    };

    const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Please enter your email/phone and password." },
        { status: 400 }
      );
    }

    const isEmail = identifier.includes("@");
    const normalized = isEmail ? identifier.toLowerCase() : identifier.replace(/\D/g, "");

    // Before anything else, so guessing which accounts exist is limited too.
    const tries = loginKeys(normalized, connectionOf(request.headers), limiterSecret());
    if (!(await allowLoginTry(pool, tries))) {
      return NextResponse.json(
        { error: "Too many sign-in tries. Please wait 15 minutes, then try again." },
        { status: 429, headers: { "Retry-After": "900" } }
      );
    }

    const rows = await db
      .select()
      .from(users)
      .where(isEmail ? eq(users.email, normalized) : eq(users.phone, normalized))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No account found with that email or phone number." },
        { status: 401 }
      );
    }

    const account = rows[0];
    const valid = await verifyPassword(password, account.passwordHash);
    if (!valid) {
      // Accounts created with Google have a random password nobody knows, so a
      // password can never work for them — point them to Google instead.
      if (account.provider === "google") {
        return NextResponse.json(
          {
            error: "This account was created with Google, so it has no password. Tap “Continue with Google” to sign in.",
            googleOnly: true,
          },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: "Incorrect password. Please try again." }, { status: 401 });
    }

    await clearLoginTries(pool, tries);

    // Never downgrade an existing admin: the DB is the source of truth for
    // role, and ADMIN_EMAIL is only used to *promote* (not demote).
    const role =
      account.role === "admin"
        ? "admin"
        : await promoteAdminIfMatches(account.id, account.email);

    const token = await signToken({ sub: account.id });
    const user = { ...toAuthUser(account), role };

    const cookieStore = await cookies();
    cookieStore.set(AUTH_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: TOKEN_MAX_AGE,
    });

    return NextResponse.json({ user, token });
  } catch (err) {
    console.error("login error", err);
    return NextResponse.json(
      { error: "Unable to sign in. Please try again." },
      { status: 500 }
    );
  }
}
