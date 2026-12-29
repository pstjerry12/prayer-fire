'use client';

import { useState } from 'react';
import { useApp } from '../context';
import { useI18n } from '@/app/i18n';
import { turnBackupOff, turnBackupOn } from '@/lib/prayerBackupClient';
import { usePrayerBackup } from '@/lib/usePrayerBackup';

/** Settings → Privacy & Data: the prayer backup switch. Off = nothing online; turning it off deletes the online copy. */
export default function PrayerBackupToggle() {
  const { user } = useApp();
  const { t, lang } = useI18n();
  const { on, lastOk } = usePrayerBackup();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!user) return null;

  const change = async () => {
    if (on && !window.confirm(t('prayerBackup.confirmOff'))) return;
    setBusy(true);
    setFailed(false);
    if (on) setFailed(!(await turnBackupOff(user.id)));
    else await turnBackupOn(user.id);
    setBusy(false);
  };
  const when = lastOk ? new Date(lastOk).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <div>
      <button
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={change}
        className="w-full flex items-center gap-3 p-3 bg-card-2 rounded-xl border border-edge text-left hover:bg-card-3 disabled:opacity-60"
      >
        <span className="flex-1">
          <span className="block text-sm text-ink-soft font-semibold">{t('prayerBackup.title')}</span>
          <span className="block text-xs text-ink-muted">{t('prayerBackup.what')}</span>
          <span className="block text-xs text-ink-muted mt-0.5" role="status">
            {!on ? t('prayerBackup.off') : lastOk ? t('prayerBackup.on', { when }) : t('prayerBackup.waiting')}
          </span>
        </span>
        <span className={`w-10 h-6 rounded-full p-0.5 shrink-0 transition-colors ${on ? 'bg-acc' : 'bg-edge-strong'}`}>
          <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
        </span>
      </button>
      {failed && <p role="alert" className="text-danger text-xs mt-1.5 px-1">{t('prayerBackup.offFailed')}</p>}
    </div>
  );
}
