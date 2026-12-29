'use client';

import { useState } from 'react';
import { ChevronLeft, Eye, EyeOff, KeyRound, Loader2, Lock, User as UserIcon } from 'lucide-react';
import { CONTACT_EMAIL } from '@/app/data/legal';
import { useI18n } from '@/app/i18n';
import { apiForgotPassword, apiResetPassword, AuthError, clearPendingReset, getPendingReset, type AuthUser } from '@/lib/authClient';

const FIELD = 'w-full bg-card border border-edge-strong rounded-xl pl-10 pr-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover';
const ICON = 'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint';
const BUTTON = 'w-full py-3 bg-acc text-on-acc rounded-xl font-bold hover:bg-acc-hover transition-all disabled:opacity-60 flex items-center justify-center gap-2';

interface Props {
  identifier: string;
  onBack: () => void;
  onSuccess: (user: AuthUser) => void;
  googleButton: React.ReactNode;
}

/**
 * "Forgot password": first the email or phone, then the 6-digit code from the email with a new password. The code step is
 * remembered on the phone, because people leave the app to read the email and Android may close it meanwhile.
 */
export default function ForgotPassword({ identifier, onBack, onSuccess, googleButton }: Props) {
  const { t, tr, lang } = useI18n();
  const [who, setWho] = useState(() => getPendingReset()?.identifier ?? identifier);
  const [sentTo, setSentTo] = useState(() => getPendingReset()?.sentTo ?? null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState(false);
  const [google, setGoogle] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNote(false);
    setGoogle(false);
    try {
      await work();
    } catch (err) {
      setGoogle(err instanceof AuthError && err.googleOnly);
      // Without internet the browser's own words ("Failed to fetch") help nobody.
      setError(err instanceof AuthError ? err.message : t('ui.noInternetConnectionCheckYour'));
    } finally {
      setBusy(false);
    }
  };

  const send = (again: boolean) => run(async () => {
    if (!who.trim()) throw new AuthError('Please enter your email address or phone number.');
    setSentTo(await apiForgotPassword(who, lang));
    setCode('');
    setNote(again);
  });

  const finish = () => run(async () => {
    if (code.length !== 6) throw new AuthError('That code is not right. Check the email and try again.');
    if (password.length < 6) throw new AuthError('Password must be at least 6 characters.');
    onSuccess((await apiResetPassword(who, code, password)).user);
  });

  const back = () => {
    clearPendingReset();
    onBack();
  };

  return (
    <div className="p-5 space-y-4 overflow-y-auto min-h-0">
      <button type="button" onClick={back} className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-acc-strong">
        <ChevronLeft className="w-4 h-4" /> {t('forgot.back')}
      </button>
      <div>
        <h3 className="font-serif-heading text-lg font-bold text-ink">{t(sentTo ? 'forgot.codeTitle' : 'forgot.title')}</h3>
        <p className="text-ink-muted text-sm leading-relaxed mt-1">{sentTo ? t('forgot.codeSent', { email: sentTo }) : t('forgot.intro')}</p>
        {sentTo && (
          <div className="mt-3 flex items-start gap-3 bg-acc-soft border border-acc-edge rounded-xl p-3">
            <span aria-hidden className="text-2xl leading-none">📩</span>
            <div>
              <p className="text-acc-strong text-base font-bold">{t('forgot.spamTitle')}</p>
              <p className="text-ink-soft text-sm leading-relaxed mt-0.5">{t('forgot.checkSpam')}</p>
            </div>
          </div>
        )}
      </div>

      {error && <div role="alert" className="bg-danger-soft border border-danger-edge rounded-xl p-3 text-danger text-xs">{tr(error)}</div>}
      {note && <div role="status" className="bg-acc-soft border border-acc-edge rounded-xl p-3 text-acc-strong text-xs">{t('forgot.sentAgain')}</div>}
      {google && googleButton}

      {!sentTo ? (
        <form onSubmit={(e) => { e.preventDefault(); void send(false); }} className="space-y-3">
          <div className="relative">
            <UserIcon className={ICON} />
            <input type="text" autoComplete="username" autoCapitalize="none" aria-label={t('authModal.emailOrPhoneNumber')} placeholder={t('authModal.emailOrPhoneNumber')} value={who} onChange={(e) => setWho(e.target.value)} className={FIELD} />
          </div>
          <button type="submit" disabled={busy} className={BUTTON}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{t('forgot.send')}</button>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void finish(); }} className="space-y-3">
          <div className="relative">
            <KeyRound className={ICON} />
            <input type="text" inputMode="numeric" autoComplete="one-time-code" aria-label={t('forgot.code')} placeholder={t('forgot.code')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className={`${FIELD} tracking-[0.2em]`} />
          </div>
          <div className="relative">
            <Lock className={ICON} />
            <input type={show ? 'text' : 'password'} autoComplete="new-password" aria-label={t('forgot.newPassword')} placeholder={t('forgot.newPassword')} value={password} onChange={(e) => setPassword(e.target.value)} className={`${FIELD} pr-11`} />
            <button type="button" onClick={() => setShow(!show)} aria-label={t('forgot.showPassword')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-muted">
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button type="submit" disabled={busy} className={BUTTON}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{t('forgot.save')}</button>
          <p className="text-ink-faint text-xs text-center">{t('forgot.signsOut')}</p>
          <button type="button" disabled={busy} onClick={() => void send(true)} className="w-full text-acc-strong text-sm font-semibold hover:underline disabled:opacity-60">{t('forgot.again')}</button>
        </form>
      )}
      <p className="text-ink-muted text-xs text-center">
        {t('forgot.help')}{' '}
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-acc-strong font-semibold underline break-all">{CONTACT_EMAIL}</a>
      </p>
    </div>
  );
}
