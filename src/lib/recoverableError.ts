/**
 * Helpers for the app's "Something went wrong" screens (src/app/error.tsx and src/app/global-error.tsx).
 *
 * The most common crash in a web app that stays open for days is a "chunk load error": a new version of the website
 * went live while the app was open, and the old screen asks for a piece of code that no longer exists. The cure is
 * simply to load the newest version, so those errors reload the page by themselves (at most once a minute, so a
 * real problem can never cause an endless reload loop).
 */
const RELOAD_KEY = 'pfm_error_reload_at';

export function isChunkLoadError(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  const text = `${e?.name ?? ''} ${e?.message ?? ''}`;
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|error loading dynamically/i.test(
    text
  );
}

function reloadedRecently(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) < 60_000;
  } catch {
    return false;
  }
}

/** True when this error will be fixed by loading the newest version (and no such reload happened in the last minute). */
export function willReloadForNewVersion(error: unknown): boolean {
  return typeof window !== 'undefined' && isChunkLoadError(error) && !reloadedRecently();
}

/** Reloads the page once for a chunk error. Returns true if a reload was started. */
export function reloadOnceForNewVersion(error: unknown): boolean {
  if (!willReloadForNewVersion(error)) return false;
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // storage unavailable: still reload once (this page load cannot loop because the reload replaces it)
  }
  window.location.reload();
  return true;
}
