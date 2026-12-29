'use client';

import { useEffect } from 'react';
import { useApp } from '../context';
import { JOURNAL_CHANGED_EVENT, PRAYERS_CHANGED_EVENT, syncPrayers } from '@/lib/prayerBackupClient';

const SETTLE_MS = 2500; // wait for a burst of edits to end
const AGAIN_AFTER_MS = 60_000; // when the app comes back to the front

/** Keeps the optional prayer backup up to date for people who turned it on. Does nothing for everybody else. */
export default function PrayerBackupSync() {
  const { user } = useApp();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let timer: number | undefined;
    let last = 0;
    const full = () => { last = Date.now(); void syncPrayers(userId); };
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void syncPrayers(userId, true), SETTLE_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > AGAIN_AFTER_MS) full();
    };
    full();
    window.addEventListener(PRAYERS_CHANGED_EVENT, onChange);
    window.addEventListener(JOURNAL_CHANGED_EVENT, onChange);
    window.addEventListener('online', full);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(PRAYERS_CHANGED_EVENT, onChange);
      window.removeEventListener(JOURNAL_CHANGED_EVENT, onChange);
      window.removeEventListener('online', full);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  return null;
}
