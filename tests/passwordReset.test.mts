// "Forgot password". The rules always run; the database part needs:
//   RESET_TEST_DATABASE_URL=postgres://postgres@localhost/pftest node --experimental-strip-types tests/passwordReset.test.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { codeHash, maskEmail, newCode, redeemCode, RESET_TRIES, saveCode, signedInBeforeChange } from "../src/lib/passwordReset.ts";

let n = 0;
const ok = (c: unknown, m: string) => { assert.ok(c, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

ok(Array.from({ length: 500 }, newCode).every((c) => /^\d{6}$/.test(c)), "always 6 digits");
ok(codeHash("u1", "123456", "s") !== codeHash("u2", "123456", "s"), "a code belongs to one account");
ok(!codeHash("u1", "123456", "s").includes("123456"), "the digits are not stored");
eq(maskEmail("mary@gmail.com"), "m***@gmail.com", "the address is hidden");
eq(maskEmail("bad"), "***", "odd address");
const at = new Date("2026-12-29T10:00:00.700Z");
const sec = Math.floor(at.getTime() / 1000);
ok(signedInBeforeChange(sec - 1, at), "an older sign-in ends");
ok(!signedInBeforeChange(sec, at), "the sign-in made with the reset stays");
ok(!signedInBeforeChange(5, null), "nobody is signed out when the password never changed");
ok(signedInBeforeChange(undefined, at), "a sign-in with no date ends");

const forgot = read("src/app/api/auth/forgot-password/route.ts");
ok(forgot.indexOf("allowTries(") < forgot.indexOf("findAccount(who)"), "counted before looking for the account");
ok((forgot.match(/allowTries\(/g) ?? []).length === 3 && forgot.includes("reset-all-day"), "limits per connection, per account and per day");
ok(!/console\.\w+\([^)]*code/.test(forgot), "the code is never written to the logs");
const auth = read("src/lib/auth.ts");
ok(auth.includes("signedInBeforeChange(issuedAt") && auth.includes("return true; // a database hiccup"), "every session check looks at the password change, and a hiccup signs nobody out");

const url = process.env.RESET_TEST_DATABASE_URL;
if (!url) {
  console.log(`passwordReset: ${n} checks passed (database part skipped: set RESET_TEST_DATABASE_URL)`);
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url });
await pool.query("do $$ begin if not exists (select from pg_roles where rolname='anon') then create role anon; create role authenticated; end if; end $$");
const sql = read("supabase/password-reset.sql");
await pool.query("drop table if exists password_resets");
await pool.query(sql);
await pool.query(sql);
const id = `reset-test-${Date.now()}`;
await pool.query("insert into users (id, password_hash) values ($1, 'old')", [id]);
const user = async () => (await pool.query("select password_hash h, password_changed_at c from users where id = $1", [id])).rows[0];
const redeem = (code: string) => redeemCode(pool, id, codeHash(id, code, "s"), "new", new Date());

eq(await redeem("111111"), "expired", "no code was asked for");
await saveCode(pool, id, codeHash(id, "111111", "s"));
eq(await redeem("222222"), "wrong", "a wrong code");
eq((await user()).h, "old", "changes nothing");
await saveCode(pool, id, codeHash(id, "333333", "s"));
eq(await redeem("111111"), "wrong", "only the newest code works");
const both = await Promise.all([redeem("333333"), redeem("333333")]);
eq(both.sort(), ["expired", "ok"], "a code works once, even at the same instant");
ok((await user()).h === "new" && (await user()).c !== null, "the password and its date are changed");
await saveCode(pool, id, codeHash(id, "444444", "s"));
for (let i = 0; i < RESET_TRIES; i++) await redeem("000000");
eq(await redeem("444444"), "expired", "after 5 wrong tries even the right code is dead");
await saveCode(pool, id, codeHash(id, "555555", "s"));
await pool.query("update password_resets set expires_at = now() - interval '1 second' where user_id = $1", [id]);
eq(await redeem("555555"), "expired", "an old code is dead");
const { rows } = await pool.query("select relrowsecurity r, has_table_privilege('anon','password_resets','select') a from pg_class where relname='password_resets'");
ok(rows[0].r === true && rows[0].a === false, "nobody but the server can read the table");
await pool.query("delete from users where id = $1", [id]);
eq((await pool.query("select 1 from password_resets where user_id = $1", [id])).rows.length, 0, "the code goes with the account");
await pool.end();
console.log(`passwordReset: ${n} checks passed`);
