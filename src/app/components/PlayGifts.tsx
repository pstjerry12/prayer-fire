'use client';

import { useState } from 'react';
import { HandHeart, Heart, ChevronDown, Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';
import { useI18n } from '@/app/i18n';
import { loadGiftOptions, purchaseGift, type GiftOption } from '@/lib/playBilling';

/**
 * "Partner With Us" giving inside the Android app: fixed gifts sold through Google Play Billing
 * (RevenueCat offering `partner_gifts`). Prices come from Google Play. A gift unlocks nothing.
 * Never shows Flutterwave or any other way to pay (Google Play payments policy).
 */
export default function PlayGifts() {
  const { t, tr } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<GiftOption[] | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [buying, setBuying] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const load = async () => {
    setLoading(true);
    setNotice('');
    const result = await loadGiftOptions();
    if (result.ok) {
      setOptions(result.options);
    } else {
      setOptions(null);
      setNotice(result.reason === 'signed-out' ? t('donationCard.signInToGive') : t('donationCard.givingUnavailable'));
    }
    setLoading(false);
  };

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    setError('');
    if (next && !options) void load();
  };

  const give = async (option: GiftOption) => {
    setError('');
    setBuying(option.id);
    const result = await purchaseGift(option);
    setBuying(null);
    if (result.status === 'purchased') setDone(true);
    else if (result.status === 'pending' || result.status === 'error') setError(result.message);
  };

  if (done) {
    return (
      <div className="bg-card rounded-2xl p-6 text-center border border-acc-edge shadow-sm">
        <div className="text-5xl mb-3">🎉</div>
        <h2 className="font-serif-heading text-xl font-bold text-ink mb-2">{t('donationCard.thankYou')}</h2>
        <p className="text-ink-muted text-sm leading-relaxed mb-2">{t('donationCard.yourGenerousGiftKeepsThe')}</p>
        <button
          onClick={() => { setDone(false); setExpanded(false); }}
          className="w-full py-3 bg-card-3 text-ink-soft rounded-xl font-bold text-sm hover:bg-card-2 transition-all"
        >{t('donationCard.makeAnotherDonation')}</button>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-edge shadow-sm overflow-hidden">
      <div className="p-4">
        <div className="flex items-center gap-2 mb-1">
          <HandHeart className="w-4 h-4 text-acc-strong" />
          <h3 className="font-serif-heading text-base font-bold text-ink">{t('donationCard.partnerWithUs')}</h3>
        </div>
        <p className="text-ink-muted text-xs mt-0.5 mb-4">{t('donationCard.keptFreeByPeopleLike')}</p>

        <button
          onClick={toggle}
          aria-expanded={expanded}
          className="w-full py-2.5 rounded-xl font-bold text-sm text-acc-strong bg-transparent border border-acc/40 hover:bg-acc-soft transition-colors flex items-center justify-center gap-2"
        >
          {t('donationCard.support')}
          <ChevronDown className={cn('w-4 h-4 transition-transform duration-300', expanded && 'rotate-180')} />
        </button>
      </div>

      {expanded && (
        <div className="border-t border-edge px-4 pt-4 pb-4">
          <p className="text-ink-muted text-xs leading-relaxed mb-4">{t('donationCard.chooseAGift')}</p>

          {loading && (
            <div className="flex justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-acc-strong" />
            </div>
          )}

          {!loading && notice && (
            <div className="text-center">
              <p className="text-ink-muted text-sm mb-3">{notice}</p>
              <button
                onClick={() => void load()}
                className="py-2 px-4 rounded-lg text-xs font-bold text-acc-strong border border-acc/40 hover:bg-acc-soft"
              >{t('donationCard.tryAgain')}</button>
            </div>
          )}

          {!loading && options && (
            <div className="grid grid-cols-2 gap-2">
              {options.map((option) => (
                <button
                  key={option.id}
                  onClick={() => void give(option)}
                  disabled={buying !== null}
                  className="py-3 rounded-xl font-bold text-sm text-on-acc bg-acc hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all"
                >
                  {buying === option.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Heart className="w-4 h-4" />}
                  {option.priceString}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="bg-danger-soft text-danger border border-danger-edge rounded-lg px-3 py-2.5 text-xs mt-3">
              {tr(error)}
            </div>
          )}

          <p className="text-center text-ink-faint text-[0.625rem] mt-3">{t('donationCard.giftsViaGooglePlay')}</p>
        </div>
      )}
    </div>
  );
}
