'use client';

import { useEffect } from 'react';
import { savePagesOffline } from '@/lib/offlinePages';
import { isLowData } from '@/lib/lowData';

/**
 * Saves the main screens on the phone in the background, a little after the app opens and again when the phone comes
 * back online, so they open with no internet (see lib/offlinePages.ts). Skipped in low-data mode. Renders nothing.
 */
export default function PagesOfflineSync() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let timer: number | undefined;
    const run = () => {
      if (navigator.onLine === false || isLowData()) return;
      void savePagesOffline(process.env.NEXT_PUBLIC_BUILD_SHA || '');
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 4000);
    };
    later();
    window.addEventListener('online', later);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', later);
    };
  }, []);
  return null;
}
