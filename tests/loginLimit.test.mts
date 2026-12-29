// Password-guess limit. The rules that need no database always run; to run the rest:
//   LOGIN_TEST_DATABASE_URL=postgres://postgres@localhost/pftest node --experimental-strip-types tests/loginLimit.test.mts
import { readFileSync } from "node:fs";
import pg from "pg";
import { allowLoginTry, allowTries, clearLoginTries, connectionOf, limitKey, loginKeys, LOGIN_LIMITS } from "../src/lib/loginLimit.ts";

let n = 0;
function ok(cond: unknown, label: string) {
  if (!cond) { console.error(`✗ ${label}`); process.exit(1); }
  n++;
}
const h = (o: Record<string, string>) => new Headers(o);

ok(connectionOf(h({ "x-real-ip": "41.58.1.2", "x-forwarded-for": "9.9.9.9" })) === "41.58.1.2", "Vercel's own address wins");
ok(connectionOf(h({ "x-forwarded-for": "41.58.1.2, 10.0.0.1" })) === "41.58.1.2", "first forwarded address");
ok(connectionOf(h({ "x-real-ip": "2001:db8:1:2:aaaa::1" })) === connectionOf(h({ "x-real-ip": "2001:db8:1:2:bbbb:0:0:9" })), "one IPv6 block is one connection");
ok(connectionOf(h({ "x-real-ip": "2001:db8::1" })) !== connectionOf(h({ "x-real-ip": "2001:db9::1" })), "different IPv6 blocks differ");
ok(connectionOf(h({})) === "unknown", "no address");

const keys = loginKeys("mary@example.com", "41.58.1.2", "s");
ok(!JSON.stringify(keys).includes("mary") && !JSON.stringify(keys).includes("41.58"), "nothing personal is stored");
ok(new Set(Object.values(keys)).size === 3, "three separate counts");
ok(keys.account !== loginKeys("mary@example.com", "41.58.1.2", "other").account, "codes depend on the secret");

const realError = console.error;
console.error = () => {};
const broken = { query: async () => { throw new Error("relation does not exist"); } };
ok(await allowLoginTry(broken, keys), "a missing table never locks people out");
await clearLoginTries(broken, keys);
console.error = realError;

const route = readFileSync(new URL("../src/app/api/auth/login/route.ts", import.meta.url), "utf8");
ok(route.indexOf("allowLoginTry(pool") > 0 && route.indexOf("allowLoginTry(pool") < route.indexOf("verifyPassword(password"), "tries are counted before the password is checked");
ok(route.indexOf("clearLoginTries(pool") > route.indexOf("Incorrect password"), "cleared only after a right password");

const url = process.env.LOGIN_TEST_DATABASE_URL;
if (!url) {
  console.log(`loginLimit: ${n} checks passed (database part skipped: set LOGIN_TEST_DATABASE_URL)`);
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url });
await pool.query("do $$ begin if not exists (select from pg_roles where rolname='anon') then create role anon; create role authenticated; end if; end $$");
const sql = readFileSync(new URL("../supabase/login-attempts.sql", import.meta.url), "utf8");
await pool.query("drop table if exists login_attempts");
await pool.query(sql);
await pool.query(sql); // safe to re-run
const L = LOGIN_LIMITS;
const k = (a: string, c: string) => loginKeys(a, c, "s");
const many = async (count: number, a: string, c: (i: number) => string) => {
  const out: boolean[] = [];
  for (let i = 0; i < count; i++) out.push(await allowLoginTry(pool, k(a, c(i))));
  return out.filter(Boolean).length;
};

ok((await many(12, "a@x", () => "1.1.1.1")) === L.accountAndConnection, "8 tries, then stopped");
ok(await allowLoginTry(pool, k("a@x", "2.2.2.2")), "the real owner can still sign in from their own phone");
ok(await allowLoginTry(pool, k("b@x", "1.1.1.1")), "another person on the same network is not affected");
await pool.query("update login_attempts set window_start = now() - interval '16 minutes'");
ok(await allowLoginTry(pool, k("a@x", "1.1.1.1")), "allowed again after 15 minutes");

ok((await many(60, "c@x", (i) => `3.3.3.${i}`)) === L.account, "many machines on one account are stopped at 40");
ok((await Promise.all(Array.from({ length: 30 }, () => allowLoginTry(pool, k("d@x", "4.4.4.4"))))).filter(Boolean).length === L.accountAndConnection, "30 tries at the same instant still count one by one");

for (let i = 0; i < 7; i++) await allowLoginTry(pool, k("e@x", "5.5.5.5"));
await allowLoginTry(pool, k("e@x", "5.5.5.5"));
await clearLoginTries(pool, k("e@x", "5.5.5.5"));
ok((await many(8, "e@x", () => "5.5.5.5")) === 8, "a right password gives all the tries back");

let people = 0;
for (let i = 0; i < 300; i++) { const p = k(`p${i}@x`, "6.6.6.6"); if (await allowLoginTry(pool, p)) { people++; await clearLoginTries(pool, p); } }
ok(people === 300, "300 honest people behind one mobile address all get in");
let spray = 0;
for (let i = 0; i < 150; i++) if (await allowLoginTry(pool, k(`v${i}@x`, "7.7.7.7"))) spray++;
ok(spray === L.connection, "one machine trying many accounts is stopped at 100");

const dayRule = [{ key: limitKey("reset-all-day", "all", "s"), max: 3 }];
for (let i = 0; i < 3; i++) await allowTries(pool, dayRule, 1440);
await pool.query("update login_attempts set window_start = now() - interval '3 hours'");
ok(!(await allowTries(pool, dayRule, 1440)), "a daily limit still counts after 3 hours");

const { rows } = await pool.query("select relrowsecurity r, (select count(*)::int from pg_policies where tablename='login_attempts') p, has_table_privilege('anon','login_attempts','select') a from pg_class where relname='login_attempts'");
ok(rows[0].r === true && rows[0].p === 0 && rows[0].a === false, "nobody but the server can read the table");
await pool.query("drop table login_attempts");
await pool.end();
console.log(`loginLimit: ${n} checks passed`);
