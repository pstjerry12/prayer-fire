import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { pool } from "@/db";
import { signedInBeforeChange } from "@/lib/passwordReset";

const secretText = process.env.JWT_SECRET || "pfm-dev-jwt-secret-8f3a1c9e2b4d7f6a5c3e1b9d0a";
const secret = new TextEncoder().encode(secretText);

/** For the one-way codes of the password-guess limit (lib/loginLimit.ts). */
export const limiterSecret = () => secretText;

export const AUTH_COOKIE = "pfm_token";
export const TOKEN_MAX_AGE = 60 * 60 * 24 * 365; // 1 year — people stay signed in until they sign out

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signToken(payload: Record<string, unknown>): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(secret);
}

export async function verifyToken(token: string): Promise<Record<string, unknown> | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return typeof payload.sub === "string" && !(await stillSignedIn(payload.sub, payload.iat)) ? null : (payload as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** False when the account is gone, or its password was changed after this sign-in (that signs out every other phone). */
async function stillSignedIn(userId: string, issuedAt: unknown): Promise<boolean> {
  try {
    const { rows } = await pool.query("select password_changed_at from users where id = $1", [userId]);
    return rows.length > 0 && !signedInBeforeChange(issuedAt, rows[0].password_changed_at);
  } catch (err) {
    console.error("session check skipped", err instanceof Error ? err.message : "unknown");
    return true; // a database hiccup never signs anyone out
  }
}

// Reads the auth token from the httpOnly cookie (or an Authorization: Bearer
// header fallback, for contexts where the cookie doesn't ride along — e.g.
// the Capacitor WebView) and returns the verified user id, or null.
// Shared by any route that needs to scope data to "the current user".
export async function getUserIdFromRequest(request: Request): Promise<string | null> {
  const cookieStore = await cookies();
  let token = cookieStore.get(AUTH_COOKIE)?.value ?? null;

  if (!token) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7);
    }
  }

  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload || typeof payload.sub !== "string") return null;
  return payload.sub;
}
