'use client';

import { useState } from 'react';
import {
  X,
  Flame,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Check,
  Loader2,
  User as UserIcon,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { COUNTRY_CODES, DEFAULT_COUNTRY } from '@/lib/countryCodes';
import ForgotPassword from './ForgotPassword';
import { apiRegister, apiLogin, getLastLogin, getPendingReset, AuthError, type AuthUser } from '@/lib/authClient';
import { startGoogleSignIn } from '@/lib/googleSignIn';
import { TERMS_SECTIONS, PRIVACY_SECTIONS } from '@/app/data/legal';
import LegalModal from './LegalModal';
import { useI18n } from '@/app/i18n';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  initialMode?: 'login' | 'register';
  /** Shown as the sign-in wall: no close button, no "continue as guest". */
  gated?: boolean;
  /** Optional note shown above the form (e.g. "signed out for inactivity"). */
  notice?: string | null;
}

type Mode = 'login' | 'register' | 'forgot';

function GoogleButton() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => { void startGoogleSignIn(); }}
      className="w-full flex items-center justify-center gap-2 py-2.5 bg-card border border-edge-strong text-ink rounded-xl text-sm font-bold hover:bg-card-2 transition-colors"
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
      {t('authModal.continueWithGoogle')}
    </button>
  );
}

export default function AuthModal({ isOpen, onClose, onSuccess, initialMode = 'login', gated = false, notice = null }: Props) {
  const { t, tr } = useI18n();
  const [mode, setMode] = useState<Mode>(() => (getPendingReset() ? 'forgot' : initialMode)); // a code is waiting: go straight to it
  // Who last signed in on this device: their email/phone is filled in for them.
  const [remembered] = useState(() => getLastLogin());
  const [otherAccount, setOtherAccount] = useState(false);
  const [googleOnly, setGoogleOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login fields
  const [identifier, setIdentifier] = useState(() => (getLastLogin()?.method === 'password' ? getLastLogin()!.id : ''));
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isHuman, setIsHuman] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  if (!isOpen) return null;

  // Password strength: 0 = empty, 1 = weak, 2 = fair, 3 = strong, 4 = very strong.
  const strength = (() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 10) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return Math.min(4, score);
  })();

  const strengthLabel = ['', 'Weak', 'Fair', 'Strong', 'Very Strong'][strength];
  const strengthColor = [
    '',
    'bg-danger',
    'bg-acc',
    'bg-acc',
    'bg-acc',
  ][strength];
  const strengthTextColor = [
    '',
    'text-danger',
    'text-acc-strong',
    'text-acc-strong',
    'text-acc-strong',
  ][strength];

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setGoogleOnly(false);
  };

  // Google is for creating an account. On Sign In it only appears for someone
  // who signed up with Google (no password exists), either remembered from this
  // device or after the server says so.
  const rememberedGoogle = remembered?.method === 'google' && !otherAccount;
  const showGoogleButton = mode === 'register' || googleOnly;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !loginPassword) {
      setError(t('ui.pleaseEnterYourEmailPhone'));
      return;
    }
    setLoading(true);
    setError(null);
    setGoogleOnly(false);
    try {
      const { user } = await apiLogin(identifier, loginPassword);
      onSuccess(user);
    } catch (err) {
      setGoogleOnly(err instanceof AuthError && err.googleOnly);
      setError(err instanceof Error ? err.message : t('ui.signInFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError(t('ui.passwordMustBeAtLeast'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('ui.passwordsDoNotMatch'));
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError(t('ui.pleaseProvideAnEmailAddress'));
      return;
    }
    if (!isHuman) {
      setError(t('ui.pleaseConfirmYouAreHuman'));
      return;
    }
    if (!agreedTerms) {
      setError(t('ui.pleaseAgreeToTheTerms'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { user } = await apiRegister({
        name,
        email,
        phone,
        countryCode: country.dial,
        password,
      });
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ui.registrationFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-md overflow-y-auto">
      {/* Centered card that never grows taller than the screen: the header and
          tabs stay put and only the form scrolls, so the app stays visible
          (blurred) around it instead of a full-height sheet hiding it. */}
      <div className="min-h-full flex items-center justify-center p-4">
        <div className="bg-card rounded-3xl w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col border border-edge shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="p-5 border-b border-edge flex items-start justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-danger-soft ring-1 ring-danger-edge flex items-center justify-center overflow-hidden">
                <img src="/logo-sm.png" width={192} height={192} decoding="async" alt={t('app.name')} className="w-full h-full object-cover" />
              </div>
              <div>
                <h2 className="font-serif-heading text-lg font-bold text-ink">
                  {mode === 'register' ? t('ui.joinPrayerFire') : t('authModal.welcomeBack')}
                </h2>
                <p className="text-ink-muted text-xs">
                  {mode === 'register' ? t('ui.createYourPrayerFireAccount') : t('ui.signInToContinueYour')}
                </p>
              </div>
            </div>
            {!gated && (
              <button onClick={onClose} className="p-2 hover:bg-card-3 rounded-full text-ink-muted" aria-label={t('authModal.close')}>
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {mode === 'forgot' ? (
            <ForgotPassword identifier={identifier} onBack={() => switchMode('login')} onSuccess={onSuccess} googleButton={<GoogleButton />} />
          ) : (<>
          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-edge shrink-0">
            <button
              onClick={() => switchMode('login')}
              className={cn(
                'py-3 text-sm font-bold transition-all border-b-2',
                mode === 'login'
                  ? 'text-acc-strong border-acc'
                  : 'text-ink-faint border-transparent hover:text-ink-muted'
              )}
            >{t('authModal.signIn')}</button>
            <button
              onClick={() => switchMode('register')}
              className={cn(
                'py-3 text-sm font-bold transition-all border-b-2',
                mode === 'register'
                  ? 'text-acc-strong border-acc'
                  : 'text-ink-faint border-transparent hover:text-ink-muted'
              )}
            >{t('authModal.createAccount')}</button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto min-h-0">
            {notice && (
              <div className="bg-card-2 border border-edge rounded-xl p-3 text-xs text-ink-muted">{tr(notice)}</div>
            )}

            {/* Returning Google user: one tap, no password exists for this account */}
            {mode === 'login' && rememberedGoogle && (
              <div className="space-y-3 text-center">
                <p className="text-xs text-ink-muted">{t('authModal.youSignedInWithGoogle')}</p>
                <p className="font-bold text-ink text-sm break-all">{remembered?.id}</p>
                <GoogleButton />
                <button
                  type="button"
                  onClick={() => setOtherAccount(true)}
                  className="text-acc-strong text-xs font-semibold hover:underline"
                >{t('authModal.useADifferentAccount')}</button>
              </div>
            )}

            {/* Google sign-in (real OAuth) — sign-up, or a Google account that has no password */}
            {showGoogleButton && (
              <>
                <GoogleButton />
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-card-3" />
                  <span className="text-ink-faint text-xs">{t('authModal.or')}</span>
                  <div className="h-px flex-1 bg-card-3" />
                </div>
              </>
            )}

            {error && (
              <div className="bg-danger-soft border border-danger-edge rounded-xl p-3 text-danger text-xs">
                {tr(error)}
              </div>
            )}

            {mode === 'login' && rememberedGoogle ? null : mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-3">
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type="text"
                    placeholder={t('authModal.emailOrPhoneNumber')}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    placeholder={t('authModal.password')}
                    autoFocus={!!identifier}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-11 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-muted"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="text-right">
                  <button type="button" onClick={() => switchMode('forgot')} className="text-acc-strong text-sm font-semibold hover:underline">{t('forgot.link')}</button>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-acc text-on-acc rounded-xl font-bold hover:bg-acc-hover transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('authModal.signIn')}
                </button>
                <p className="text-center text-ink-muted text-xs">
                  {t('authModal.noAccount')}{' '}
                  <button type="button" onClick={() => switchMode('register')} className="text-acc-strong font-semibold hover:text-acc-strong">{t('authModal.createOne')}</button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type="text"
                    placeholder={t('authModal.fullNameOptional')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                </div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type="email"
                    placeholder={t('authModal.emailAddress')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-shrink-0">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint pointer-events-none" />
                    <select
                      value={country.code}
                      onChange={(e) => {
                        const c = COUNTRY_CODES.find((cc) => cc.code === e.target.value);
                        if (c) setCountry(c);
                      }}
                      className="bg-card border border-edge-strong rounded-xl pl-10 pr-2 py-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover appearance-none cursor-pointer"
                      title={country.name}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.dial}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="tel"
                    placeholder={t('authModal.phoneNumberOptional')}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="flex-1 min-w-0 bg-card border border-edge-strong rounded-xl px-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('authModal.passwordMin6Characters')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-11 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-muted"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password strength meter */}
                {password && (
                  <div>
                    <div className="flex gap-1 mb-1">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={cn(
                            'h-1.5 flex-1 rounded-full transition-colors',
                            strength >= seg ? strengthColor : 'bg-card-3'
                          )}
                        />
                      ))}
                    </div>
                    <p className={cn('text-[0.6875rem] font-semibold', strengthTextColor)}>
                      Password strength: {strengthLabel}
                    </p>
                  </div>
                )}

                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('authModal.confirmPassword')}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-card border border-edge-strong rounded-xl pl-10 pr-4 py-3 text-sm text-ink placeholder-ink-faint focus:outline-none focus:ring-2 focus:ring-acc-hover/40 focus:border-acc-hover"
                  />
                </div>

                {/* Human confirmation */}
                <label className="flex items-start gap-2 cursor-pointer select-none">
                  <button
                    type="button"
                    onClick={() => setIsHuman(!isHuman)}
                    className={cn(
                      'mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-all',
                      isHuman ? 'bg-acc border-acc' : 'border-edge-strong bg-card'
                    )}
                  >
                    {isHuman && <Check className="w-3.5 h-3.5 text-on-acc" />}
                  </button>
                  <span className="text-ink-muted text-xs leading-relaxed">{t('authModal.iConfirmIAmHuman')}</span>
                </label>

                {/* Terms & Privacy */}
                <label className="flex items-start gap-2 cursor-pointer select-none">
                  <button
                    type="button"
                    onClick={() => setAgreedTerms(!agreedTerms)}
                    className={cn(
                      'mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-all',
                      agreedTerms ? 'bg-acc border-acc' : 'border-edge-strong bg-card'
                    )}
                  >
                    {agreedTerms && <Check className="w-3.5 h-3.5 text-on-acc" />}
                  </button>
                  <span className="text-ink-muted text-xs leading-relaxed">
                    {t('authModal.agreePrefix')}{' '}
                    <button type="button" onClick={() => setLegalDoc('terms')} className="text-acc-strong font-semibold hover:underline">{t('legal.terms')}</button>{' '}
                    {t('authModal.agreeAnd')}{' '}
                    <button type="button" onClick={() => setLegalDoc('privacy')} className="text-acc-strong font-semibold hover:underline">{t('legal.privacy')}</button>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-acc text-on-acc rounded-xl font-bold hover:bg-acc-hover transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('authModal.createAccount')}
                </button>
              </form>
            )}

            {/* Guest option (not on the sign-in wall — sign-in is required there) */}
            {!gated && (
              <button
                onClick={onClose}
                className="w-full text-center text-ink-faint text-xs hover:text-ink-muted transition-colors py-1"
              >{t('authModal.continueAsGuest')}</button>
            )}
          </div>
          </>)}
        </div>
      </div>

      {/* Terms / Privacy modals */}
      <LegalModal
        isOpen={legalDoc === 'terms'}
        title={t('legal.terms')}
        sections={TERMS_SECTIONS}
        onClose={() => setLegalDoc(null)}
      />
      <LegalModal
        isOpen={legalDoc === 'privacy'}
        title={t('legal.privacy')}
        sections={PRIVACY_SECTIONS}
        onClose={() => setLegalDoc(null)}
      />
    </div>
  );
}
