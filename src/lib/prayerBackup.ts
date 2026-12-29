import type { IntercessoryPrayer, PrayerPoint } from '@/app/types';
import type { JournalEntry } from './prayerJournal';

/**
 * The rules of the optional prayer backup: prayer points, My Family Prayers, prayers for others and the Prayer Journal. Pure logic, no browser or database code, so
 * the phone and the server share it and it is easy to test.
 *
 * The phone's own lists stay exactly as they were and work offline. Beside them the phone keeps a small "shadow": for each
 * prayer, a short code of its content and when it last changed. Comparing the lists with the shadow tells what was added,
 * edited or deleted since the last backup. When two copies differ, the newest change wins. A deleted prayer leaves only
 * its id and the time behind, never its words.
 */
export type BackupRecord<T> = { u: number; del?: true; v?: T };
/** One entry of "My Family Prayers" (the app keeps these inside a tree of categories; here they are a flat list). */
export type FamilyPrayer = { id: string; cat: string; sub: string; name: string; details: string; isAnswered: boolean };
export type Lists = { prayers: PrayerPoint[]; family: FamilyPrayer[]; others: IntercessoryPrayer[]; journal: JournalEntry[] };
type Kind = keyof Lists;
export type BackupDoc = { v: 1 } & { [K in Kind]: Record<string, BackupRecord<Lists[K][number]>> };
type ShadowRecord = { u: number; h: string; del?: true };
export type Shadow = Record<Kind, Record<string, ShadowRecord>>;

export const emptyBackup = (): BackupDoc => ({ v: 1, prayers: {}, family: {}, others: {}, journal: {} });
export const emptyShadow = (): Shadow => ({ prayers: {}, family: {}, others: {}, journal: {} });

/** Bigger than anyone will write; the server refuses more instead of quietly cutting somebody's prayers. */
export const MAX_BACKUP_BYTES = 3 * 1024 * 1024;
const MAX_RECORDS = 20000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const goodId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80 && id !== '__proto__';
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function cleanPrayer(id: string, raw: unknown): PrayerPoint | null {
  if (!isObj(raw)) return null;
  return {
    id,
    title: text(raw.title),
    notes: text(raw.notes),
    category: text(raw.category),
    urgency: text(raw.urgency) as PrayerPoint['urgency'],
    scripture: text(raw.scripture),
    isPrivate: raw.isPrivate === true,
    isAnswered: raw.isAnswered === true,
    createdAt: text(raw.createdAt),
    ...(isDate(raw.answeredAt) ? { answeredAt: raw.answeredAt } : {}),
  };
}

function cleanFamily(id: string, raw: unknown): FamilyPrayer | null {
  // A row just added and still empty is not a prayer yet.
  if (!isObj(raw) || (!text(raw.name) && !text(raw.details))) return null;
  return { id, cat: text(raw.cat), sub: text(raw.sub), name: text(raw.name), details: text(raw.details), isAnswered: raw.isAnswered === true };
}

function cleanOther(id: string, raw: unknown): IntercessoryPrayer | null {
  if (!isObj(raw)) return null;
  return { id, category: text(raw.category), title: text(raw.title), details: text(raw.details), isAnswered: raw.isAnswered === true, createdAt: text(raw.createdAt) };
}

function cleanEntry(id: string, raw: unknown): JournalEntry | null {
  if (!isObj(raw) || !text(raw.text) || !isDate(raw.createdAt)) return null;
  return {
    id,
    text: text(raw.text),
    createdAt: raw.createdAt,
    ...(isDate(raw.answeredAt) ? { answeredAt: raw.answeredAt } : {}),
    ...(text(raw.answerNote) ? { answerNote: text(raw.answerNote) } : {}),
  };
}

const CLEAN = { prayers: cleanPrayer, family: cleanFamily, others: cleanOther, journal: cleanEntry } as const;
const KINDS: Kind[] = ['prayers', 'family', 'others', 'journal'];

/** When it was written. Family prayers have no date, but their id is the time they were added. */
const written = (x: { id: string; createdAt?: string }): number => Date.parse(x.createdAt ?? '') || Number(x.id) || 0;

/** A short code of the content (cyrb53), to see whether something changed. Not a secret. */
export function contentCode(value: unknown): string {
  const s = JSON.stringify(value);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Turns anything received into a well-formed backup. `now` stops a phone with a wrong clock from winning for ever. */
export function sanitizeBackup(input: unknown, now = Infinity): BackupDoc {
  const out = emptyBackup();
  if (!isObj(input)) return out;
  for (const kind of KINDS) {
    const src = input[kind];
    if (!isObj(src)) continue;
    const dst = out[kind] as Record<string, BackupRecord<unknown>>;
    for (const [id, raw] of Object.entries(src).slice(0, MAX_RECORDS)) {
      if (!goodId(id) || !isObj(raw) || typeof raw.u !== 'number' || !Number.isFinite(raw.u)) continue;
      const u = Math.min(raw.u, now);
      if (raw.del === true) dst[id] = { u, del: true };
      else {
        const v = CLEAN[kind](id, raw.v);
        if (v) dst[id] = { u, v };
      }
    }
  }
  return out;
}

/** Two copies into one: for each prayer the newest change wins; on a tie the first copy (the server's) stays. */
export function mergeBackups(a: BackupDoc, b: BackupDoc): BackupDoc {
  const out = emptyBackup();
  for (const kind of KINDS) {
    const dst = out[kind] as Record<string, BackupRecord<unknown>>;
    Object.assign(dst, a[kind]);
    for (const [id, rec] of Object.entries(b[kind])) if (!dst[id] || rec.u > dst[id].u) dst[id] = rec;
  }
  return out;
}

/** How many prayers are really written (empty rows not counted). */
export function countLists(lists: Lists): number {
  return KINDS.reduce((n, kind) => n + lists[kind].filter((x) => goodId(x?.id) && CLEAN[kind](x.id, x)).length, 0);
}

export function countBackup(doc: BackupDoc): number {
  return KINDS.reduce((n, kind) => n + Object.values(doc[kind]).filter((r) => !r.del).length, 0);
}

/**
 * Compares the phone's lists with the shadow. `notMine` holds ids that another account on this phone backed up: they are
 * left out, so one person's prayers never land in somebody else's backup on a shared phone.
 */
export function collect(lists: Lists, shadow: Shadow, now: number, notMine: ReadonlySet<string> = new Set()): { shadow: Shadow; doc: BackupDoc; changed: boolean } {
  const next = emptyShadow();
  const doc = emptyBackup();
  let changed = false;
  for (const kind of KINDS) {
    const old = shadow[kind];
    const recs = doc[kind] as Record<string, BackupRecord<unknown>>;
    const seen = new Set<string>();
    for (const item of lists[kind]) {
      const id = item?.id;
      if (!goodId(id) || (notMine.has(id) && !old[id])) continue;
      seen.add(id);
      const v = CLEAN[kind](id, item);
      if (!v) { if (old[id]) next[kind][id] = old[id]; continue; }
      const h = contentCode(v);
      const prev = old[id];
      const same = prev && !prev.del && prev.h === h;
      const u = same ? prev.u : Math.max(now, (prev?.u ?? 0) + 1);
      if (!same) changed = true;
      next[kind][id] = { u, h };
      recs[id] = { u, v };
    }
    for (const [id, prev] of Object.entries(old)) {
      if (seen.has(id)) continue;
      const u = prev.del ? prev.u : Math.max(now, prev.u + 1);
      if (!prev.del) changed = true;
      next[kind][id] = { u, h: '', del: true };
      recs[id] = { u, del: true };
    }
  }
  return { shadow: next, doc, changed };
}

/**
 * Puts the server's answer onto the phone. `sent` is the shadow as it was when the request left; anything the person
 * changed while it was travelling (`current` differs from `sent`) is kept and goes up next time.
 */
export function applyRemote(lists: Lists, current: Shadow, sent: Shadow, remote: BackupDoc): { lists: Lists; shadow: Shadow; changed: boolean } {
  const shadow = emptyShadow();
  const out = {} as Lists;
  let changed = false;
  for (const kind of KINDS) {
    const byId = new Map<string, { id: string; createdAt?: string }>(lists[kind].map((item) => [item.id, item]));
    const s = (shadow[kind] = { ...current[kind] });
    let added = false;
    for (const [id, rec] of Object.entries(remote[kind])) {
      const mine = current[kind][id];
      if (mine && mine.u !== sent[kind][id]?.u) {
        s[id] = { ...mine, u: Math.max(mine.u, rec.u + 1) };
        continue;
      }
      if (rec.del || !rec.v) {
        if (byId.delete(id)) changed = true;
        s[id] = { u: rec.u, h: '', del: true };
        continue;
      }
      const h = contentCode(rec.v);
      if (!(mine && !mine.del && mine.h === h && byId.has(id))) {
        if (!byId.has(id)) added = true;
        byId.set(id, rec.v);
        changed = true;
      }
      s[id] = { u: rec.u, h };
    }
    const list = [...byId.values()];
    // Lists are kept oldest first, the journal newest first. Only re-ordered when something was brought back.
    if (added) list.sort((x, y) => written(x) - written(y));
    if (added && kind === 'journal') list.reverse();
    (out as Record<Kind, unknown>)[kind] = list;
  }
  return { lists: out, shadow, changed };
}

// ── My Family Prayers: tree of categories ⇄ flat list ──
type Tree = { id: string; subCategories: { id: string; entries: { id: string; name: string; details: string; isAnswered: boolean }[] }[] }[];

export function flattenFamily(tree: Tree): FamilyPrayer[] {
  return tree.flatMap((c) => c.subCategories.flatMap((s) => s.entries.map((e) => ({ id: e.id, cat: c.id, sub: s.id, name: e.name, details: e.details, isAnswered: e.isAnswered }))));
}

/** Puts the prayers back in their places. One whose place no longer exists goes to the first place, never lost. */
export function plantFamily<T extends Tree>(tree: T, family: FamilyPrayer[]): T {
  const home = (f: FamilyPrayer) => {
    const c = tree.find((x) => x.id === f.cat && x.subCategories.length) ?? tree.find((x) => x.subCategories.length);
    return c?.subCategories.find((x) => x.id === f.sub) ?? c?.subCategories[0];
  };
  const placed = family.map((f) => ({ f, to: home(f) }));
  return tree.map((c) => ({
    ...c,
    subCategories: c.subCategories.map((s) => ({
      ...s,
      entries: placed.filter((p) => p.to === s).map(({ f }) => ({ id: f.id, name: f.name, details: f.details, isAnswered: f.isAnswered })),
    })),
  })) as T;
}
