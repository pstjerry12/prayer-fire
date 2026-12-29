// The optional prayer backup. The rules always run; the database part needs:
//   BACKUP_TEST_DATABASE_URL=postgres://postgres@localhost/pftest node --experimental-strip-types tests/prayerBackup.test.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { applyRemote, collect as collectAll, contentCode, countBackup, countLists, flattenFamily, plantFamily, emptyBackup, emptyShadow, mergeBackups, sanitizeBackup, type BackupDoc, type Lists, type Shadow } from "../src/lib/prayerBackup.ts";
import { deleteBackup, readBackup, saveBackup } from "../src/lib/prayerBackupDb.ts";

type Some = Partial<Lists>;
const full = (l: Some): Lists => ({ prayers: [], family: [], others: [], journal: [], ...l });
const collect = (l: Some, s: Shadow, now: number, not?: ReadonlySet<string>) => collectAll(full(l), s, now, not);
let n = 0;
const ok = (c: unknown, m: string) => { assert.ok(c, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString();
const prayer = (id: string, title: string, i = 0) => ({ id, title, notes: "", category: "Family", urgency: "medium", scripture: "", isPrivate: false, isAnswered: false, createdAt: day(i) }) as Lists["prayers"][number];
const entry = (id: string, text: string, i = 0) => ({ id, text, createdAt: day(i) });

// A pretend server and pretend phones that behave like prayerBackupClient.ts.
let server: BackupDoc = emptyBackup();
let clock = 1000;
const put = (doc: BackupDoc) => { server = mergeBackups(server, sanitizeBackup(JSON.parse(JSON.stringify(doc)), clock)); return JSON.parse(JSON.stringify(server)); };
class Phone {
  lists: Lists = full({});
  shadow: Shadow = emptyShadow();
  skew = 0;
  sync(during?: () => void) {
    const sent = collect(this.lists, this.shadow, clock + this.skew);
    this.shadow = sent.shadow;
    const answer = put(sent.doc);
    during?.();
    const now = collect(this.lists, sent.shadow, clock + this.skew);
    const done = applyRemote(this.lists, now.shadow, sent.shadow, sanitizeBackup(answer));
    this.lists = done.lists;
    this.shadow = done.shadow;
    clock++;
  }
}
const titles = (p: Phone) => p.lists.prayers.map((x) => x.title);

const a = new Phone();
const fam = (id: string, sub: string, name: string) => ({ id, cat: "family", sub, name, details: "", isAnswered: false });
a.lists = full({
  prayers: [prayer("1", "Mum", 1), prayer("2", "Job", 2)],
  family: [fam("1700000000002", "family-spouse", "Ada"), fam("1700000000001", "family-children", "Tobi")].reverse(),
  others: [{ id: "1700000000005", category: "The Sick", title: "Bro. James", details: "", isAnswered: false, createdAt: day(5) }],
  journal: [entry("j2", "Second", 2), entry("j1", "First", 1)],
});
a.sync();
const b = new Phone(); // the new phone after the old one was lost
b.sync();
eq(b.lists, a.lists, "a new phone gets everything back, in the same order");
a.lists.prayers[0] = { ...a.lists.prayers[0], isAnswered: true, answeredAt: day(9) }; clock++; a.sync(); b.sync();
ok(b.lists.prayers[0].isAnswered, "an answered prayer is answered on the other phone too");
b.lists.prayers = b.lists.prayers.filter((p) => p.id !== "2"); clock++; b.sync(); a.sync();
eq(titles(a), ["Mum"], "a deleted prayer goes from the other phone");
ok(!JSON.stringify(server).includes("Job"), "the words of a deleted prayer are gone from the server");
a.lists.prayers.push(prayer("3", "From A", 3)); b.lists.prayers.push(prayer("4", "From B", 4)); clock++; a.sync(); b.sync(); a.sync();
eq(titles(a), ["Mum", "From A", "From B"], "prayers written on two phones come together");
eq(titles(b), titles(a), "both phones agree");
clock++; a.lists.prayers.push(prayer("5", "Before", 5));
a.sync(() => { a.lists.prayers.push(prayer("6", "While sending", 6)); a.lists.prayers = a.lists.prayers.map((p) => (p.id === "5" ? { ...p, title: "Edited while sending" } : p)); });
ok(titles(a).includes("While sending") && titles(a).includes("Edited while sending"), "nothing written during a backup is lost");
a.sync(); b.sync();
ok(titles(b).includes("While sending") && titles(b).includes("Edited while sending"), "and it goes up with the next backup");
const wrong = new Phone(); wrong.skew = 9e12; wrong.sync();
wrong.lists.prayers = wrong.lists.prayers.map((p) => (p.id === "1" ? { ...p, title: "Future" } : p)); wrong.sync(); a.sync();
a.lists.prayers = a.lists.prayers.map((p) => (p.id === "1" ? { ...p, title: "Later edit" } : p)); clock += 5; a.sync(); wrong.sync();
eq(wrong.lists.prayers.find((p) => p.id === "1")?.title, "Later edit", "a phone with a wrong clock does not win for ever");

// What stays out, and what must never be cut.
const shared = collect({ prayers: [prayer("x", "Hers"), prayer("y", "His")], journal: [] }, emptyShadow(), 5, new Set(["x"]));
eq(Object.keys(shared.doc.prayers), ["y"], "on a shared phone, another person's backed-up prayers are left out");
const long = "Lord ".repeat(20000);
eq(sanitizeBackup(collect({ prayers: [prayer("l", long)], journal: [] }, emptyShadow(), 5).doc).prayers.l.v?.title, long, "a very long prayer is never cut");
eq(sanitizeBackup({ prayers: { a: null, b: { u: "x" }, c: { u: 1 }, ["__proto__"]: { u: 1, del: true } }, journal: [] }), emptyBackup(), "damaged data is ignored");
eq(countBackup(server), countLists(a.lists), "deleted prayers are not counted");
ok(contentCode({ a: 1 }) !== contentCode({ a: 2 }), "a change is noticed");

// My Family Prayers go through a flat list and come back to the same places.
const place = (id: string, entries: object[] = []) => ({ id, name: id, entries: entries as { id: string; name: string; details: string; isAnswered: boolean }[] });
const tree = [{ id: "family", name: "Family", subCategories: [place("spouse", [{ id: "1", name: "Ada", details: "d", isAnswered: true }]), place("children", [{ id: "2", name: "Tobi", details: "", isAnswered: false }])] }, { id: "nation", name: "Nation", subCategories: [place("leaders")] }];
eq(plantFamily(tree, flattenFamily(tree)), tree, "family prayers return to the same places");
const moved = plantFamily(tree, [{ id: "9", cat: "gone", sub: "gone", name: "Uncle", details: "", isAnswered: false }]);
eq(moved[0].subCategories[0].entries[0].name, "Uncle", "a family prayer whose place no longer exists is not lost");
eq(countLists(full({ family: [fam("1", "x", ""), fam("2", "x", "Ada")] })), 1, "an empty family row is not a prayer");
eq(Object.keys(collect({ family: [fam("1", "x", "")] }, emptyShadow(), 5).doc.family), [], "and is not sent");

// Random use on three phones: they must always end up the same, and nothing written may disappear.
let seed = 7;
const rnd = (m: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % m;
for (let round = 0; round < 60; round++) {
  server = emptyBackup();
  const phones = [new Phone(), new Phone(), new Phone()];
  const alive = new Map<string, true>();
  for (let step = 0; step < 60; step++) {
    clock += 1 + rnd(5);
    const p = phones[rnd(3)];
    const list = p.lists.prayers;
    const act = rnd(6);
    if (act <= 1) { const id = `r${round}-${step}`; list.push(prayer(id, `t${step}`, step)); alive.set(id, true); }
    else if (act === 2 && list.length) { const i = rnd(list.length); list[i] = { ...list[i], title: `e${step}` }; }
    else if (act === 3 && list.length) { const i = rnd(list.length); alive.delete(list[i].id); p.lists.prayers = list.filter((_, k) => k !== i); }
    else p.sync();
  }
  for (let k = 0; k < 3; k++) phones.forEach((p) => p.sync());
  const sorted = (p: Phone) => [...p.lists.prayers].sort((x, y) => x.id.localeCompare(y.id));
  assert.deepEqual(sorted(phones[0]), sorted(phones[1])); assert.deepEqual(sorted(phones[1]), sorted(phones[2]));
  for (const id of alive.keys()) assert.ok(phones[0].lists.prayers.some((p) => p.id === id), `lost ${id}`);
}
n++;

// Promises made to people, checked in the code.
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const client = read("src/lib/prayerBackupClient.ts");
ok(/if \(!choice\.on \|\| getStoredUser\(\)\?\.id !== userId\) return false;/.test(client), "nothing is sent unless the person said yes on this phone");
const workshop = read("src/app/components/PrayerWorkshop.tsx");
ok(!/fetch\(|createIntercessoryPrayer/.test(workshop), "writing a prayer never sends it anywhere by itself");
const context = read("src/app/context.tsx");
ok(["PRAYERS_KEY", "OTHERS_KEY", "FAMILY_KEY"].every((k) => context.includes(`localStorage.setItem(${k},`) && client.includes(`localStorage.setItem(${k},`)), "all three prayer lists and the journal are backed up and restored");
const route = read("src/app/api/prayer-backup/route.ts");
ok((route.match(/await person\(request\)/g) ?? []).length === 3 && route.includes('"x-pf-user") !== userId'), "every request is checked against the signed-in account");
const account = read("src/app/api/auth/account/route.ts");
ok(account.includes("delete from prayer_backup where user_id"), "deleting the account deletes the backup");
ok(account.indexOf("status: 401") > 0 && account.indexOf("status: 401") < account.indexOf("db.delete("), "never says deleted without knowing the account");
ok(read("src/lib/authClient.ts").split("apiDeleteAccount")[1].slice(0, 400).includes("Authorization"), "account deletion sends the sign-in token (Google sign-in on Android has no cookie)");
ok(read("src/app/context.tsx").includes("!(await apiDeleteAccount())"), "the phone is cleared only after the server deleted the account");

const url = process.env.BACKUP_TEST_DATABASE_URL;
if (!url) {
  console.log(`prayerBackup: ${n} checks passed (database part skipped: set BACKUP_TEST_DATABASE_URL)`);
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url });
await pool.query("do $$ begin if not exists (select from pg_roles where rolname='anon') then create role anon; create role authenticated; end if; end $$");
await pool.query("create table if not exists users (id text primary key)");
const sql = read("supabase/prayer-backup.sql");
await pool.query("drop table if exists prayer_backup"); await pool.query(sql); await pool.query(sql);
const uid = `backup-test-${Date.now()}`;
const cols = await pool.query("select column_name c from information_schema.columns where table_name='users' and is_nullable='NO' and column_default is null and table_schema='public'");
await pool.query(`insert into users (${cols.rows.map((r) => r.c).join(",")}) values (${cols.rows.map((r, i) => (r.c === "id" ? "$1" : `'x${i}'`)).join(",")})`, [uid]);
const one = (id: string) => (stored: unknown) => mergeBackups(sanitizeBackup(stored), collect({ prayers: [prayer(id, id)], journal: [] }, emptyShadow(), 5).doc);
eq(await saveBackup(pool, uid, one("p0"), false), null, "no backup is made without a yes");
eq(await readBackup(pool, uid), null, "and nothing is stored");
eq(await saveBackup(pool, "nobody", one("p0"), true), null, "a deleted account cannot start a backup");
await Promise.all(Array.from({ length: 12 }, (_, i) => saveBackup(pool, uid, one(`p${i}`), true)));
eq(countBackup(sanitizeBackup(await readBackup(pool, uid))), 12, "12 phones saving at the same instant: nothing is lost");
await deleteBackup(pool, uid);
eq(await saveBackup(pool, uid, one("p1"), false), null, "turned off on one phone: another phone does not bring it back");
const { rows } = await pool.query("select relrowsecurity r, has_table_privilege('anon','prayer_backup','select') a from pg_class where relname='prayer_backup'");
ok(rows[0].r === true && rows[0].a === false, "nobody but the server can read the table");
await pool.query("delete from users where id = $1", [uid]);
await pool.end();
console.log(`prayerBackup: ${n} checks passed`);
