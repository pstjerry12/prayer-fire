'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { useI18n } from '@/app/i18n';

export interface ReaderItem {
  id: string;
  title: string;
  category?: string;
  subCategory?: string;
  details?: string;
  scripture?: string;
}

interface Props {
  items: ReaderItem[];
  initialIndex: number;
  onClose: () => void;
}

/**
 * Smallest text size, as a share of the normal large print. A prayer point is shrunk step by step until the whole
 * of it fits in the popup with no scrolling; only a prayer so long that it would not fit even at this size (about
 * 12px text) can still be scrolled, so it is never cut off.
 */
export const MIN_FIT = 0.5;
const FIT_STEP = 0.05;

/**
 * One prayer point at a time, in large print, in a popup that leaves the app visible around it. The text is sized
 * to fit the popup (owner request, Dec 2026: no scrolling), and every prayer point starts at the top.
 */
export default function PrayerReader({ items, initialIndex, onClose }: Props) {
  const { t } = useI18n();
  const [index, setIndex] = useState(initialIndex);
  const bodyRef = useRef<HTMLDivElement>(null);

  const current = items[index];

  // Before the prayer point is painted: back to the top, then shrink the text until nothing needs scrolling.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const fit = () => {
      body.scrollTop = 0;
      let scale = 1;
      body.style.setProperty('--fit', '1');
      while (scale > MIN_FIT && body.scrollHeight > body.clientHeight + 1) {
        scale = Math.max(MIN_FIT, Math.round((scale - FIT_STEP) * 100) / 100);
        body.style.setProperty('--fit', String(scale));
      }
      body.scrollTop = 0;
    };
    fit();
    // The app's fonts can finish loading after the popup opens and change the text size: fit again then.
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) fit(); }).catch(() => {});
    window.addEventListener('resize', fit);
    return () => {
      alive = false;
      window.removeEventListener('resize', fit);
    };
  }, [index, current]);

  if (!current) return null;

  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-5"
      data-testid="prayer-reader"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('prayerReader.prayerPoint')}
        className="bg-page rounded-3xl w-full max-w-md max-h-[72dvh] border border-edge-strong shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-edge flex items-center justify-between flex-shrink-0">
          <div>
            <p className="text-[0.625rem] font-bold uppercase tracking-wider text-acc-strong">{t('prayerReader.prayerPoint')}</p>
            <p className="text-ink-muted text-xs tabular-nums">{t('prayerReader.counter', { n: index + 1, total: items.length })}</p>
          </div>
          <button onClick={onClose} aria-label={t('prayerReader.close')} className="p-2 hover:bg-card-3 rounded-full text-ink-muted">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Prayer content: large print, sized to fit (see the effect above) */}
        <div
          ref={bodyRef}
          key={current.id}
          data-testid="prayer-reader-body"
          className="px-5 py-4 overflow-y-auto min-h-0 flex-1 text-center"
          style={{ ['--fit' as string]: 1 }}
        >
          {(current.category || current.subCategory) && (
            <p className="text-ink-muted text-xs font-semibold uppercase tracking-wider mb-3">
              {current.category && current.category}
              {current.subCategory && <span> · {current.subCategory}</span>}
            </p>
          )}

          <h2
            className="font-serif-heading font-bold text-ink leading-tight mb-3 break-words"
            style={{ fontSize: 'calc(1.875rem * var(--fit))' }}
          >
            {current.title}
          </h2>

          {current.details && (
            <p
              className="text-ink-soft leading-normal italic whitespace-pre-line break-words"
              style={{ fontSize: 'calc(1.5rem * var(--fit))' }}
            >
              &ldquo;{current.details}&rdquo;
            </p>
          )}

          {current.scripture && (
            <p className="text-acc-strong mt-3 font-semibold" style={{ fontSize: 'calc(1rem * max(var(--fit), 0.8))' }}>
              📖 {current.scripture}
            </p>
          )}
        </div>

        {/* Navigation */}
        <div className="px-5 py-3 border-t border-edge flex-shrink-0">
          <div className="flex gap-2">
            <button
              onClick={() => setIndex(index - 1)}
              disabled={!hasPrev}
              className="flex-1 py-3 bg-card-2 text-ink-soft rounded-xl font-bold text-sm hover:bg-card-3 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> {t('prayerReader.previous')}
            </button>

            {hasNext ? (
              <button
                onClick={() => setIndex(index + 1)}
                className="flex-1 py-3 bg-acc text-on-acc rounded-xl font-bold text-sm hover:bg-acc-hover flex items-center justify-center gap-1"
              >
                {t('prayerReader.next')} <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="flex-1 py-3 bg-acc text-on-acc rounded-xl font-bold text-sm hover:bg-acc-hover flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" /> {t('prayerReader.amen')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
