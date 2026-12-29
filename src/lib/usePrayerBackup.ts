'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/app/context';
import { BACKUP_EVENT, getBackupChoice, type BackupChoice } from './prayerBackupClient';

/** The signed-in person's prayer-backup choice on this phone, kept up to date on the screen. */
export function usePrayerBackup(): BackupChoice {
  const { user } = useApp();
  const userId = user?.id;
  const [choice, setChoice] = useState<BackupChoice>(() => getBackupChoice(null));
  useEffect(() => {
    const read = () => setChoice(getBackupChoice(userId));
    read(); // the choice lives on the phone, unknown while the page is made on the server
    window.addEventListener(BACKUP_EVENT, read);
    return () => window.removeEventListener(BACKUP_EVENT, read);
  }, [userId]);
  return choice;
}
