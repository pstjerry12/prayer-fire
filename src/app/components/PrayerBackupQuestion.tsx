'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Lock, CloudDownload } from 'lucide-react';
import { useApp } from '../context';
import { useI18n } from '@/app/i18n';
import { pushBackHandler } from '@/lib/backHandlerStack';
import { countPrayersHere, findBackup, getBackupChoice, keepOnPhoneOnly, turnBackupOn } from '@/lib/prayerBackupClient';

const SCREENS = ['/', '/workshop', '/journal']; // where prayers are written; never in the middle of a prayer session

/**
 * Asks once whether the person wants their prayers backed up. Until they say yes, nothing leaves the phone. It comes only
 * when there is something to back up, or when their account already has a backup from another phone. The back button
 * closes it without an answer (it comes again the next time the app is opened). `blocked`: another popup is open.
 */
export default function PrayerBackupQuestion({ blocked }: { blocked: boolean }) {
  const { user, prayers, intercessoryPrayers, categories } = useApp();
  const { t } = useI18n();
  const pathname = usePathname() ?? '';
  const userId = user?.id;
  const [ask, setAsk] = useState<{ found: number | null } | null>(null);
  const [step, setStep] = useState<'question' | 'saving' | 'done' | 'later'>('question');
  const [later, setLater] = useState(false);
  const wanted = !!userId && !blocked && !later && !ask && SCREENS.includes(pathname);

  useEffect(() => {
    if (!wanted || !userId) return;
    let stop = false;
    let timer: number | undefined;
    const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
    const look = async () => {
      if (stop || getBackupChoice(userId).answered) return;
      let welcomed = true;
      try { welcomed = localStorage.getItem('pfm_welcome_seen') === '1'; } catch { /* ignore */ }
      if (!welcomed || typing()) { timer = window.setTimeout(look, 4000); return; }
      const found = await findBackup(userId);
      // No answer from the server (no internet): not the moment to offer an online backup.
      if (stop || !found || getBackupChoice(userId).answered) return;
      if (typing()) { timer = window.setTimeout(look, 4000); return; }
      if (found.on || countPrayersHere() > 0) setAsk({ found: found.on ? found.count : null });
    };
    timer = window.setTimeout(look, 2000);
    return () => { stop = true; window.clearTimeout(timer); };
  }, [wanted, userId, prayers, intercessoryPrayers, categories]);

  useEffect(() => {
    if (!ask) return;
    return pushBackHandler(() => { setAsk(null); setLater(true); return true; });
  }, [ask]);

  if (!ask || !userId || blocked) return null;
  const restoring = ask.found !== null;
  const close = () => { setAsk(null); setLater(true); };
  const yes = async () => {
    setStep('saving');
    setStep((await turnBackupOn(userId)) ? 'done' : 'later');
  };
  const no = () => { keepOnPhoneOnly(userId); close(); };
  const Icon = restoring ? CloudDownload : Lock;

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="prayer-backup-title">
      <div className="min-h-full flex items-center justify-center p-4">
        <div className="bg-card rounded-3xl w-full max-w-sm border border-edge shadow-2xl p-6 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-acc-soft flex items-center justify-center">
            <Icon className="w-7 h-7 text-acc-strong" />
          </div>
          {step === 'question' ? (
            <>
              <h2 id="prayer-backup-title" className="font-serif-heading text-lg font-bold text-ink">{t(restoring ? 'prayerBackup.foundTitle' : 'prayerBackup.askTitle')}</h2>
              <p className="text-ink-soft text-sm leading-relaxed mt-2">{restoring ? t('prayerBackup.foundBody', { n: ask.found ?? 0 }) : t('prayerBackup.askBody')}</p>
              <p className="text-ink-muted text-xs leading-relaxed mt-3">{t(restoring ? 'prayerBackup.foundNote' : 'prayerBackup.askNote')}</p>
              <button onClick={yes} className="w-full mt-5 py-3 bg-acc text-on-acc rounded-xl font-bold hover:bg-acc-hover">{t(restoring ? 'prayerBackup.foundYes' : 'prayerBackup.yes')}</button>
              <button onClick={no} className="w-full mt-2 py-3 bg-card-2 text-ink-soft border border-edge-strong rounded-xl font-bold hover:bg-card-3">{t(restoring ? 'prayerBackup.foundNo' : 'prayerBackup.no')}</button>
            </>
          ) : (
            <>
              <h2 id="prayer-backup-title" role="status" className="font-serif-heading text-lg font-bold text-ink">{t(`prayerBackup.${step}`)}</h2>
              {step !== 'saving' && <button onClick={close} className="w-full mt-5 py-3 bg-acc text-on-acc rounded-xl font-bold hover:bg-acc-hover">{t('prayerBackup.ok')}</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
