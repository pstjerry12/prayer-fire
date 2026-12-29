import type { IntercessoryCategory, IntercessoryPrayer, PrayerPoint } from '@/app/types';
import { DEFAULT_INTERCESSORY_CATEGORIES } from '@/app/data/bibleVerses';
import { getStoredToken, getStoredUser } from './authClient';
import { JOURNAL_KEY, parseJournal, serializeJournal } from './prayerJournal';
import { applyRemote, collect, countLists, emptyShadow, flattenFamily, plantFamily, sanitizeBackup, type Lists, type Shadow } from './prayerBackup';

/**
 * The phone side of the optional prayer backup. OFF unless the person said yes on this phone; until then no prayer leaves
 * it. Everything here is kept per account, so two people sharing a phone each make their own choice.
 */
export const PRAYERS_KEY = 'upp_prayer_points';
export const OTHERS_KEY = 'upp_intercessory_prayers';
export const FAMILY_KEY = 'upp_intercessory_categories'; // "My Family Prayers", inside a tree of categories
export const PRAYERS_CHANGED_EVENT = 'pfm-prayers-changed';
export const PRAYERS_RESTORED_EVENT = 'pfm-prayers-restored';
export const JOURNAL_CHANGED_EVENT = 'pfm-journal-changed';
export const JOURNAL_RESTORED_EVENT = 'pfm-journal-restored';
/** The choice or the last backup time changed. */
export const BACKUP_EVENT = 'pfm-prayer-backup';

const CHOICE = 'pfm_prayer_backup:';
const SHADOW = 'pfm_prayer_backup_state:';

/** `answered`: the person has seen the question on this phone. `created`: the online copy exists. `lastOk`: last good backup. */
export type BackupChoice = { answered: boolean; on: boolean; created: boolean; lastOk: number | null };
const NO_CHOICE: BackupChoice = { answered: false, on: false, created: false, lastOk: null };

/**
 * True when a saved list is there and readable. When it is not, it was lost (cleared storage, damage), which must never look
 * like "the person deleted all their prayers": the shadow for it is forgotten, so the backup brings the prayers back.
 */
function listIsThere(key: string, kind: keyof Shadow): boolean {
  try {
    if (Array.isArray(JSON.parse(localStorage.getItem(key) ?? 'null'))) return true;
  } catch {
    // damaged
  }
  for (const k of Object.keys(localStorage).filter((x) => x.startsWith(SHADOW))) {
    localStorage.setItem(k, JSON.stringify({ ...readShadow(k.slice(SHADOW.length)), [kind]: {} }));
  }
  return false;
}

function readList<T>(key: string, kind: keyof Shadow, empty: T[]): T[] {
  try {
    return listIsThere(key, kind) ? (JSON.parse(localStorage.getItem(key)!) as T[]) : empty;
  } catch {
    return empty;
  }
}
export const readPrayerPoints = () => readList<PrayerPoint>(PRAYERS_KEY, 'prayers', []);
export const readPrayersForOthers = () => readList<IntercessoryPrayer>(OTHERS_KEY, 'others', []);
export const readFamilyTree = () => readList<IntercessoryCategory>(FAMILY_KEY, 'family', DEFAULT_INTERCESSORY_CATEGORIES);

export function getBackupChoice(userId: string | null | undefined): BackupChoice {
  if (!userId || typeof window === 'undefined') return NO_CHOICE;
  try {
    const c = JSON.parse(localStorage.getItem(CHOICE + userId) ?? 'null') as Partial<BackupChoice> | null;
    return c ? { answered: true, on: c.on === true, created: c.created === true, lastOk: typeof c.lastOk === 'number' ? c.lastOk : null } : NO_CHOICE;
  } catch {
    return NO_CHOICE;
  }
}

function setChoice(userId: string, choice: Omit<BackupChoice, 'answered'>): void {
  try {
    localStorage.setItem(CHOICE + userId, JSON.stringify(choice));
    if (!choice.on) localStorage.removeItem(SHADOW + userId);
  } catch {
    // storage blocked: the question comes again next time, and nothing is backed up
  }
  window.dispatchEvent(new Event(BACKUP_EVENT));
}

function readShadow(userId: string): Shadow {
  try {
    return { ...emptyShadow(), ...(JSON.parse(localStorage.getItem(SHADOW + userId) ?? 'null') as Shadow | null) };
  } catch {
    return emptyShadow();
  }
}

/** Prayers that somebody else on this phone backed up to their own account. */
function backedUpByOthers(userId: string): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(SHADOW) || key === SHADOW + userId) continue;
    for (const kind of Object.values(readShadow(key.slice(SHADOW.length)))) for (const id of Object.keys(kind)) ids.add(id);
  }
  return ids;
}

const readLists = (): Lists => ({
  prayers: readPrayerPoints(),
  family: flattenFamily(readFamilyTree()),
  others: readPrayersForOthers(),
  journal: listIsThere(JOURNAL_KEY, 'journal') ? parseJournal(localStorage.getItem(JOURNAL_KEY)) : [],
});

/** How many prayers are written on this phone. */
export const countPrayersHere = () => countLists(readLists());

function call(userId: string, method: string, body?: unknown): Promise<Response> {
  const token = getStoredToken();
  return fetch('/api/prayer-backup', {
    method,
    cache: 'no-store',
    headers: {
      'x-pf-user': userId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** Does this account already have a backup (from another phone)? Null when we could not ask. */
export async function findBackup(userId: string): Promise<{ on: boolean; count: number } | null> {
  try {
    const res = await call(userId, 'GET');
    return res.ok ? ((await res.json()) as { on: boolean; count: number }) : null;
  } catch {
    return null;
  }
}

let running: Promise<boolean> | null = null;

/** Sends what changed and brings back what is new. True when the backup is up to date. Does nothing unless it is on. */
export async function syncPrayers(userId: string, onlyIfChanged = false): Promise<boolean> {
  while (running) await running;
  running = run(userId, onlyIfChanged).catch(() => false);
  try {
    return await running;
  } finally {
    running = null;
  }
}

async function run(userId: string, onlyIfChanged: boolean): Promise<boolean> {
  const choice = getBackupChoice(userId);
  if (!choice.on || getStoredUser()?.id !== userId) return false;
  const others = backedUpByOthers(userId);
  const mine = readLists(); // before the shadow: a lost list resets it
  const sent = collect(mine, readShadow(userId), Date.now(), others);
  if (onlyIfChanged && !sent.changed && choice.lastOk) return true;
  localStorage.setItem(SHADOW + userId, JSON.stringify(sent.shadow));

  const res = await call(userId, 'PUT', { doc: sent.doc, start: !choice.created });
  if (!res.ok) return false;
  const data = (await res.json()) as { on: boolean; doc?: unknown };
  // Signed out, or turned off, while the answer was travelling: leave the phone as it is.
  if (!getBackupChoice(userId).on || getStoredUser()?.id !== userId) return false;
  if (!data.on) {
    // Turned off (and deleted) on another phone. Respect that here too; the prayers on this phone stay.
    setChoice(userId, { on: false, created: false, lastOk: null });
    return false;
  }

  const lists = readLists(); // read again: the person may have written something meanwhile
  const now = collect(lists, sent.shadow, Date.now(), others);
  const done = applyRemote(lists, now.shadow, sent.shadow, sanitizeBackup(data.doc));
  if (done.changed) {
    localStorage.setItem(PRAYERS_KEY, JSON.stringify(done.lists.prayers));
    localStorage.setItem(FAMILY_KEY, JSON.stringify(plantFamily(readFamilyTree(), done.lists.family)));
    localStorage.setItem(OTHERS_KEY, JSON.stringify(done.lists.others));
    localStorage.setItem(JOURNAL_KEY, serializeJournal(done.lists.journal));
  }
  localStorage.setItem(SHADOW + userId, JSON.stringify(done.shadow)); // after the lists: if storage is full, nothing looks deleted
  if (done.changed) {
    window.dispatchEvent(new Event(PRAYERS_RESTORED_EVENT));
    window.dispatchEvent(new Event(JOURNAL_RESTORED_EVENT));
  }
  setChoice(userId, { on: true, created: true, lastOk: Date.now() });
  return true;
}

/** "Yes, back up my prayers." True when the first backup is already done, false when it will follow with internet. */
export function turnBackupOn(userId: string): Promise<boolean> {
  setChoice(userId, { on: true, created: false, lastOk: null });
  return syncPrayers(userId);
}

/** "No, keep them only on this phone." An online copy made on another phone is not touched. */
export function keepOnPhoneOnly(userId: string): void {
  setChoice(userId, { on: false, created: false, lastOk: null });
}

/** Turns the backup off and deletes the online copy. False (and still on) when the server could not be reached. */
export async function turnBackupOff(userId: string): Promise<boolean> {
  while (running) await running; // a backup on its way must not arrive after the deletion and bring it back
  try {
    const res = await call(userId, 'DELETE');
    if (!res.ok) return false;
  } catch {
    return false;
  }
  keepOnPhoneOnly(userId);
  return true;
}
