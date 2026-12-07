'use client';

import { useEffect } from 'react';
import { getSelectedTranslation, TRANSLATION_EVENT } from '@/lib/bible/translations';
import { saveTranslationOffline } from '@/lib/bible/offline';
import { isLowData } from '@/lib/lowData';

/**
 * Saves the chosen Bible translation on the phone in the background (about 5 MB, once), so the whole Bible reads
 * with no internet. Runs a little after the app opens, again when the person picks another translation, and when the
 * phone comes back online after a download was cut short. Skipped in low-data mode (the Bible page then offers a
 * "Save for offline" button instead). Renders nothing.
 */
export default function BibleOfflineSync() {
  useEffect(() => {
    let timer: number | undefined;
    const run = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (isLowData()) return;
      saveTranslationOffline(getSelectedTranslation()).catch(() => {});
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 6000);
    };
    later();
    window.addEventListener(TRANSLATION_EVENT, later);
    window.addEventListener('online', later);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(TRANSLATION_EVENT, later);
      window.removeEventListener('online', later);
    };
  }, []);
  return null;
}
