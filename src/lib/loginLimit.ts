import { createHmac } from "node:crypto";

/**
 * Stops strangers guessing passwords. Every password sign-in is counted before the password is checked:
 *  - the same account from the same connection: 8 tries in 15 minutes (a person who forgot has plenty);
 *  - the same account from anywhere: 40 (many machines guessing one person's password);
 *  - the same connection for any account: 100. High on purpose: mobile networks put many honest people behind one address.
 * A correct password clears the count. Google sign-in is not affected. If the table is missing (supabase/login-attempts.sql)
 * or the count fails, people can still sign in: this must never lock everybody out.
 */
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_LIMITS = { accountAndConnection: 8, account: 40, connection: 100 } as const;

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
export type LoginKeys = { accountAndConnection: string; account: string; connection: string };

/** The visitor's internet address, as reported by Vercel. An IPv6 home or phone owns a whole /64 block, so use the block. */
export function connectionOf(headers: Headers): string {
  const ip = (headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",")[0] || "").trim().toLowerCase();
  if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip.replace("::ffff:", "") || "unknown";
  const [head, tail] = ip.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const full = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return full.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}

/** One-way codes, so the table never holds an email, phone number or address. */
export function loginKeys(account: string, connection: string, secret: string): LoginKeys {
  const code = (kind: string, value: string) => createHmac("sha256", secret).update(`login:${kind}:${value}`).digest("hex");
  return {
    accountAndConnection: code("both", `${account}|${connection}`),
    account: code("account", account),
    connection: code("connection", connection),
  };
}

/** A one-way code for any other thing that is counted here. */
export const limitKey = (kind: string, value: string, secret: string): string =>
  createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");

/** Counts one try against each rule. False when any of them has had too many in its window. (A window is at most one day.) */
export async function allowTries(db: Queryable, rules: { key: string; max: number }[], minutes = LOGIN_WINDOW_MINUTES): Promise<boolean> {
  try {
    const { rows } = await db.query(
      `insert into login_attempts as a (key, count, window_start)
       select k, 1, now() from unnest($1::text[]) k order by k
       on conflict (key) do update set
         count = case when a.window_start < now() - make_interval(mins => $2) then 1 else a.count + 1 end,
         window_start = case when a.window_start < now() - make_interval(mins => $2) then now() else a.window_start end
       returning key, count`,
      [rules.map((r) => r.key), minutes]
    );
    if (Math.random() < 0.02) {
      await db.query("delete from login_attempts where window_start < now() - interval '1 day'");
    }
    return rules.every((rule) => Number(rows.find((r) => r.key === rule.key)?.count ?? 0) <= rule.max);
  } catch (err) {
    console.error("login limit skipped", err);
    return true;
  }
}

/** Counts this password try. False when there have been too many. */
export function allowLoginTry(db: Queryable, keys: LoginKeys): Promise<boolean> {
  return allowTries(db, [
    { key: keys.accountAndConnection, max: LOGIN_LIMITS.accountAndConnection },
    { key: keys.account, max: LOGIN_LIMITS.account },
    { key: keys.connection, max: LOGIN_LIMITS.connection },
  ]);
}

/** The password was right: forget this person's wrong tries, and take this one back from the shared counts. */
export async function clearLoginTries(db: Queryable, keys: LoginKeys): Promise<void> {
  try {
    await db.query(
      `with gone as (delete from login_attempts where key = $1)
       update login_attempts set count = greatest(count - 1, 0) where key = any($2::text[])`,
      [keys.accountAndConnection, [keys.account, keys.connection]]
    );
  } catch (err) {
    console.error("login limit not cleared", err);
  }
}
