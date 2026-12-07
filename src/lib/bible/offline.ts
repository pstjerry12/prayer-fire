import { BIBLE_BOOKS } from '@/app/data/bibleBooks';
import type { TranslationId } from './translations';

/**
 * The offline Bible. Every book of a translation is one small file (public/bible-data/v1/<id>/<OSIS>.json). They
 * are kept on the phone in their own storage box, BIBLE_CACHE, which the service worker (public/sw.js) never empties
 * or trims, so a Bible saved once stays readable with no internet, even after app updates.
 *
 * The whole chosen translation (about 5 MB, 66 files) is saved in the background the first time the app is online
 * (see BibleOfflineSync). Before that, a book still works offline once it has been opened.
 *
 * Only this file and public/sw.js know the box's name; change both together.
 */
export const BIBLE_CACHE = 'pfm-bible-v1';
export const BOOK_BASE = '/bible-data/v1';

export const bookUrl = (id: TranslationId, osis: string) => `${BOOK_BASE}/${id}/${encodeURIComponent(osis)}.json`;

/** Fired on `window` while a translation is being saved: detail = { id, saved, total }. */
export const OFFLINE_PROGRESS_EVENT = 'pfm-bible-offline';
export type OfflineProgress = { id: TranslationId; saved: number; total: number };

const hasCaches = () => typeof window !== 'undefined' && 'caches' in window;

/** A saved book file, or null. Never throws. */
export async function readSavedBook(id: TranslationId, osis: string): Promise<Response | null> {
  if (!hasCaches()) return null;
  try {
    const cache = await caches.open(BIBLE_CACHE);
    return (await cache.match(bookUrl(id, osis))) ?? null;
  } catch {
    return null;
  }
}

/** Keeps a copy of a book file just fetched from the internet. Never throws. */
export async function saveBookResponse(id: TranslationId, osis: string, res: Response): Promise<void> {
  if (!hasCaches() || !res.ok) return;
  try {
    const cache = await caches.open(BIBLE_CACHE);
    await cache.put(bookUrl(id, osis), res);
  } catch {
    // storage full or blocked: the book still shows, it just is not kept
  }
}

/** How many of the 66 books of this translation are saved on the phone. */
export async function savedBookCount(id: TranslationId): Promise<number> {
  if (!hasCaches()) return 0;
  try {
    const cache = await caches.open(BIBLE_CACHE);
    const prefix = `${BOOK_BASE}/${id}/`;
    const keys = await cache.keys();
    return keys.filter((r) => new URL(r.url).pathname.startsWith(prefix)).length;
  } catch {
    return 0;
  }
}

export const TOTAL_BOOKS = BIBLE_BOOKS.length;

const running = new Map<TranslationId, Promise<boolean>>();

/**
 * Saves every book of a translation that is not on the phone yet (4 downloads at a time). Returns true when all 66
 * are saved. Safe to call often: books already saved are skipped, and a second call while one is running waits for it.
 */
export function saveTranslationOffline(id: TranslationId): Promise<boolean> {
  const busy = running.get(id);
  if (busy) return busy;
  const job = (async () => {
    if (!hasCaches()) return false;
    let cache: Cache;
    try {
      cache = await caches.open(BIBLE_CACHE);
    } catch {
      return false;
    }
    const books = BIBLE_BOOKS.map((b) => b.osis);
    let saved = 0;
    const missing: string[] = [];
    for (const osis of books) {
      if (await cache.match(bookUrl(id, osis))) saved++;
      else missing.push(osis);
    }
    const report = () =>
      window.dispatchEvent(new CustomEvent<OfflineProgress>(OFFLINE_PROGRESS_EVENT, { detail: { id, saved, total: books.length } }));
    report();
    let failed = false;
    const worker = async () => {
      while (missing.length && !failed) {
        const osis = missing.shift()!;
        try {
          const res = await fetch(bookUrl(id, osis), { cache: 'no-cache' });
          if (!res.ok) throw new Error(String(res.status));
          await cache.put(bookUrl(id, osis), res);
          saved++;
          report();
        } catch {
          failed = true; // offline or storage full: stop now, try again next time the app is online
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return saved === books.length;
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}
