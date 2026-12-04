'use client';

import { useEffect } from 'react';
import { translate, savedLang } from '@/lib/i18n/messages';
import { reloadOnceForNewVersion } from '@/lib/recoverableError';

/**
 * Last line of defence: shown when the app's outer frame itself crashes (so error.tsx cannot help). It replaces
 * the whole page, so it carries its own <html> and plain inline styles, and reads the language straight from storage.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('App error:', error);
    reloadOnceForNewVersion(error);
  }, [error]);

  const lang = savedLang();
  const dark = typeof window !== 'undefined' && document.documentElement.classList.contains('dark');
  const bg = dark ? '#0E1628' : '#F0E9DA';
  const fg = dark ? '#F4EFE6' : '#1F2A24';

  return (
    <html lang={lang}>
      <body style={{ margin: 0, background: bg, color: fg, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ maxWidth: 360, textAlign: 'center' }} role="alert">
            <div style={{ fontSize: 40, marginBottom: 12 }} aria-hidden>🔥</div>
            <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>{translate(lang, 'error.title')}</h1>
            <p style={{ fontSize: 14, opacity: 0.8, margin: '0 0 20px' }}>{translate(lang, 'error.body')}</p>
            <button
              onClick={() => reset()}
              style={{ width: '100%', padding: 14, borderRadius: 16, border: 0, background: '#059669', color: '#fff', fontWeight: 700, fontSize: 15, marginBottom: 8 }}
            >
              {translate(lang, 'error.retry')}
            </button>
            <button
              onClick={() => window.location.assign('/')}
              style={{ width: '100%', padding: 14, borderRadius: 16, border: `1px solid ${fg}33`, background: 'transparent', color: fg, fontWeight: 600, fontSize: 15 }}
            >
              {translate(lang, 'error.home')}
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
