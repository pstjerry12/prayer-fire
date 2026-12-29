import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * "Forgot password": a 6-digit code goes to the account's email, and typing it in the app lets the person choose a new
 * password. The code works once, for 30 minutes (emails can be slow), and dies after 5 wrong tries.
 */
export const RESET_MINUTES = 30;
export const RESET_TRIES = 5;

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
type Pool = Queryable & { connect: () => Promise<Queryable & { release: () => void }> };

export const newCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Tied to the account, so a code can never open another one. */
export const codeHash = (userId: string, code: string, secret: string): string =>
  createHmac("sha256", secret).update(`reset:${userId}:${code}`).digest("hex");

/** "mary@gmail.com" → "m***@gmail.com": enough to know which inbox to open, without giving the address away. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return at < 1 ? "***" : `${email[0]}***${email.slice(at)}`;
}

/** Saves a new code; an older one stops working. */
export async function saveCode(db: Queryable, userId: string, hash: string): Promise<void> {
  await db.query(
    `insert into password_resets (user_id, code_hash, tries, expires_at) values ($1, $2, 0, now() + make_interval(mins => $3))
     on conflict (user_id) do update set code_hash = excluded.code_hash, tries = 0, expires_at = excluded.expires_at`,
    [userId, hash, RESET_MINUTES]
  );
}

export type ResetResult = "ok" | "wrong" | "expired";

/** Checks the code and, when it is right, sets the new password. All in one step, so a code cannot be used twice. */
export async function redeemCode(pool: Pool, userId: string, hash: string, newPasswordHash: string, now: Date): Promise<ResetResult> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    const { rows } = await db.query("select code_hash, tries, expires_at > now() as fresh from password_resets where user_id = $1 for update", [userId]);
    const row = rows[0];
    let result: ResetResult = "expired";
    if (row && row.fresh === true && Number(row.tries) < RESET_TRIES) {
      const right = timingSafeEqual(Buffer.from(String(row.code_hash), "hex"), Buffer.from(hash, "hex"));
      if (right) {
        await db.query("update users set password_hash = $2, password_changed_at = $3 where id = $1", [userId, newPasswordHash, now]);
        await db.query("delete from password_resets where user_id = $1", [userId]);
        result = "ok";
      } else {
        await db.query("update password_resets set tries = tries + 1 where user_id = $1", [userId]);
        result = "wrong";
      }
    }
    await db.query("commit");
    return result;
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}

/** Was this sign-in made before the password was changed? (Sign-in times are kept in whole seconds.) */
export function signedInBeforeChange(issuedAt: unknown, changedAt: unknown): boolean {
  if (!changedAt) return false;
  const changed = Math.floor(new Date(changedAt as string | Date).getTime() / 1000);
  return typeof issuedAt !== "number" || issuedAt < changed;
}
