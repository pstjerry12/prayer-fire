/**
 * Keeps the app's main screens on the phone so they open with no internet.
 *
 * Tapping from screen to screen never loads the screens' own web pages, so before this only the page the app started on
 * (Home) was saved. With no internet every other screen then opened as Home, or reloaded without end. Now each screen's
 * page and the code it needs are saved in the background, once per website version, in a box named after that version.
 * The old box is deleted only when the new one is complete, so there is always one full set.
 *
 * public/sw.js reads these boxes and uses the same names; change both together.
 */
export const PAGES_CACHE_PREFIX = 'pfm-pages-';
/** Written last: a box without it was cut short and is not used. */
export const PAGES_DONE_URL = '/__pfm-pages-complete';

export const OFFLINE_PAGES = [
  '/', '/bible', '/workshop', '/startup', '/prayer-verses', '/study', '/schedule', '/scripture', '/fasting', '/journal',
  '/features', '/worship', '/network', '/groups', '/partner', '/alerts', '/podcast', '/how-to', '/manual', '/about',
];

/** The code, style and font files a page's HTML asks for. */
export function assetsIn(html: string): string[] {
  return [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>()]+/g) ?? [])];
}

let running: Promise<boolean> | null = null;

/** Saves every main screen for this website version. True when the set is complete. Safe to call often. Never throws. */
export function savePagesOffline(build: string): Promise<boolean> {
  if (running) return running;
  running = save(build).catch(() => false).finally(() => { running = null; });
  return running;
}

async function save(build: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  const name = PAGES_CACHE_PREFIX + (build || 'local');
  const box = await caches.open(name);
  if (await box.match(PAGES_DONE_URL)) return true;

  const have = new Set<string>();
  const keepAsset = async (url: string) => {
    if (have.has(url)) return;
    // Files keep the same name until they change, so most are already on the phone from the last version.
    const res = (await caches.match(url)) ?? (await fetch(url));
    if (!res.ok) throw new Error(`could not save ${url}`);
    await box.put(url, res);
    have.add(url);
  };

  for (const page of OFFLINE_PAGES) {
    // 'omit': the plain page as anyone would get it, with nothing personal in it.
    const res = await fetch(page, { credentials: 'omit', cache: 'no-cache' });
    if (!res.ok || res.redirected) throw new Error(`could not save ${page}`);
    const copy = res.clone();
    const assets = assetsIn(await res.text());
    for (let i = 0; i < assets.length; i += 4) await Promise.all(assets.slice(i, i + 4).map(keepAsset));
    await box.put(page, copy);
  }
  await box.put(PAGES_DONE_URL, new Response('ok'));

  const old = (await caches.keys()).filter((k) => k.startsWith(PAGES_CACHE_PREFIX) && k !== name);
  await Promise.all(old.map((k) => caches.delete(k)));
  return true;
}
