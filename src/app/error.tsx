'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Home } from 'lucide-react';
import { useI18n } from './i18n';
import { reloadOnceForNewVersion, willReloadForNewVersion } from '@/lib/recoverableError';

/**
 * Shown instead of a blank white screen when a screen crashes. Without this file Next.js shows
 * "Application error: a client-side exception has occurred" and the person has to close the app.
 * The top bar, menu and everything outside the broken screen keep working.
 */
export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();

  // Decided once, before the effect below records the reload.
  const [reloading] = useState(() => willReloadForNewVersion(error));

  useEffect(() => {
    console.error('Screen error:', error);
    reloadOnceForNewVersion(error);
  }, [error]);

  // A new version went live while the app was open: the page reloads itself (see recoverableError.ts).
  if (reloading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6 text-ink-soft text-sm" role="status">
        {t('error.updating')}
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-6 py-10" role="alert" data-testid="error-screen">
      <div className="w-full max-w-sm rounded-3xl bg-card border border-edge p-6 text-center shadow-sm">
        <div className="text-4xl mb-3" aria-hidden>🔥</div>
        <h1 className="text-lg font-bold text-ink mb-2">{t('error.title')}</h1>
        <p className="text-sm text-ink-soft mb-5">{t('error.body')}</p>
        <button
          onClick={() => reset()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-acc text-white font-bold mb-2"
        >
          <RefreshCw className="w-4 h-4" /> {t('error.retry')}
        </button>
        <button
          onClick={() => window.location.assign('/')}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-edge-strong text-ink-soft font-semibold"
        >
          <Home className="w-4 h-4" /> {t('error.home')}
        </button>
      </div>
    </div>
  );
}
