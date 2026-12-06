'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n';
import type { TranslationId } from '@/lib/bible/translations';
import {
  OFFLINE_PROGRESS_EVENT,
  savedBookCount,
  saveTranslationOffline,
  TOTAL_BOOKS,
  type OfflineProgress,
} from '@/lib/bible/offline';

/**
 * One line under the Bible translation chips: "Saved on your phone" once all 66 books of this translation are kept
 * for offline reading, the download progress while it is saving, or a "Save for offline" button.
 */
export default function BibleOfflineStatus({ translation }: { translation: TranslationId }) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    savedBookCount(translation).then((n) => { if (alive) setSaved(n); });
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<OfflineProgress>).detail;
      if (d?.id !== translation) return;
      setSaved(d.saved);
      setBusy(d.saved < d.total);
    };
    window.addEventListener(OFFLINE_PROGRESS_EVENT, onProgress);
    return () => {
      alive = false;
      window.removeEventListener(OFFLINE_PROGRESS_EVENT, onProgress);
    };
  }, [translation]);

  if (saved === null) return null;

  if (saved >= TOTAL_BOOKS) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-acc-strong font-semibold" data-testid="bible-offline-status">
        <CheckCircle2 className="w-3.5 h-3.5" /> {t('bibleOffline.saved')}
      </p>
    );
  }

  if (busy) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-ink-muted" data-testid="bible-offline-status">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('bibleOffline.saving', { saved, total: TOTAL_BOOKS })}
      </p>
    );
  }

  const save = () => {
    setBusy(true);
    saveTranslationOffline(translation)
      .catch(() => false)
      .finally(() => {
        setBusy(false);
        savedBookCount(translation).then(setSaved);
      });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted" data-testid="bible-offline-status">
      <span>{t('bibleOffline.notSaved', { saved, total: TOTAL_BOOKS })}</span>
      <button onClick={save} className="flex items-center gap-1 rounded-full bg-acc-soft border border-acc-edge px-3 py-1.5 font-bold text-acc-strong">
        <Download className="w-3.5 h-3.5" /> {t('bibleOffline.save')}
      </button>
    </div>
  );
}
