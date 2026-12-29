import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';
import { GoogleLogoSvg, SakuraLogoMark, TelegramLogoSvg } from './BrandLogo';
import { SafeAvatar } from './SafeAvatar';

interface AuthModalProps {
  open: boolean;
  t: Translations;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onTelegramLogin: (
    displayName: string,
    handle: string,
    photoUrl?: string,
    sessionToken?: string,
    restored?: {
      walletBalanceUsd?: number;
      transactions?: Array<{
        id: string;
        type: 'deposit' | 'purchase';
        method: 'khqr' | 'aba' | 'wallet';
        amountUsd: number;
        description: string;
        createdAt: string;
      }>;
      orders?: Array<Record<string, unknown>>;
    },
  ) => Promise<void>;
}

interface CheckAccountResult {
  username: string;
  displayName: string;
  avatarUrl: string;
  verifiedPublic: boolean;
  exists: boolean;
  botConfigured: boolean;
  botLinked: boolean;
  botUsername: string;
}

type TelegramStep = 'username' | 'password' | 'otp';

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  t,
  onClose,
  onGoogleLogin,
  onTelegramLogin,
}) => {
  const [mode, setMode] = useState<'choose' | 'telegram'>('choose');
  const [tgStep, setTgStep] = useState<TelegramStep>('username');
  const [handle, setHandle] = useState('');
  const [checkedAccount, setCheckedAccount] = useState<CheckAccountResult | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [needsBotStart, setNeedsBotStart] = useState(false);
  const [botUsernameOverride, setBotUsernameOverride] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isKm = t.nav.home === 'ទំព័រដើម';

  useEffect(() => {
    if (!open) return;
    setMode('choose');
    setTgStep('username');
    setCheckedAccount(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setOtpCode('');
    setResendCooldown(0);
    setNeedsBotStart(false);
    setBotUsernameOverride('');
    setInfoMsg(null);
    setErrorMsg(null);
    setLoading(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const [checkingBot, setCheckingBot] = useState(false);

  const recheckBotLink = async (silent = false) => {
    if (!checkedAccount) return;
    if (!silent) {
      setCheckingBot(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch('/api/auth/telegram/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: checkedAccount.username }),
      });
      const data = (await res.json()) as Partial<CheckAccountResult> & { ok?: boolean };
      if (!res.ok || !data.ok) return;
      if (data.botUsername) setBotUsernameOverride(data.botUsername);
      const linked = Boolean(data.botLinked);
      setCheckedAccount((prev) =>
        prev
          ? {
              ...prev,
              botLinked: linked,
              botUsername: data.botUsername || prev.botUsername,
              exists: typeof data.exists === 'boolean' ? data.exists : prev.exists,
            }
          : prev,
      );
      if (linked) {
        setNeedsBotStart(false);
        setErrorMsg(null);
        setInfoMsg(
          isKm
            ? '✅ បានភ្ជាប់ Bot រួចរាល់! សូមចុចប៊ូតុងខាងក្រោមដើម្បីទទួលកូដ 6 ខ្ទង់។'
            : '✅ Bot linked! Tap the button below to receive your 6-digit code.',
        );
      } else if (!silent) {
        setErrorMsg(
          isKm
            ? 'មិនទាន់ឃើញការចុច Start នៅលើ Bot ទេ។ សូមចុចបើក Bot ហើយចុច Start (ឬផ្ញើ /start) ម្តងទៀត។'
            : 'We have not received /start from Telegram yet. Please open the Bot and tap Start.',
        );
      }
    } catch {
      // ignore transient network check error
    } finally {
      if (!silent) setCheckingBot(false);
    }
  };

  // Automatically detect /start as soon as the user taps Start in Telegram and returns
  useEffect(() => {
    if (!open || tgStep !== 'password' || !checkedAccount || !needsBotStart) return;
    const poll = () => {
      void recheckBotLink(true);
    };
    const timer = window.setInterval(poll, 2500);
    window.addEventListener('focus', poll);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
    };
  }, [open, tgStep, checkedAccount?.username, needsBotStart]);

  if (!open) return null;

  const activeBotUsername = botUsernameOverride || checkedAccount?.botUsername || '';
  const botStartUrl = activeBotUsername
    ? `https://t.me/${encodeURIComponent(activeBotUsername)}?start=verify`
    : '';
  const isRegister = checkedAccount ? !checkedAccount.exists : true;

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await onGoogleLogin();
      onClose();
    } catch {
      setErrorMsg(t.auth.errorPopup);
    } finally {
      setLoading(false);
    }
  };

  const resetTelegramState = () => {
    setTgStep('username');
    setCheckedAccount(null);
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setNeedsBotStart(false);
    setBotUsernameOverride('');
    setInfoMsg(null);
    setErrorMsg(null);
  };

  const handleCheckUsername = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = handle.trim();
    if (!raw || raw.replace(/^@+/, '').length < 3) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូល Telegram @username ឱ្យបានត្រឹមត្រូវ (យ៉ាងតិច 3 តួ)។'
          : 'Enter a valid Telegram @username (at least 3 characters).',
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsBotStart(false);

    try {
      const res = await fetch('/api/auth/telegram/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: raw }),
      });
      const data = (await res.json()) as Partial<CheckAccountResult> & {
        ok?: boolean;
        messageKm?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.username) {
        setErrorMsg(
          (isKm ? data.messageKm : data.messageEn) ??
            (isKm ? 'មិនអាចពិនិត្យគណនីបានទេ។' : 'Could not check account.'),
        );
        return;
      }
      const next: CheckAccountResult = {
        username: data.username,
        displayName: data.displayName || data.username,
        avatarUrl: data.avatarUrl || '',
        verifiedPublic: Boolean(data.verifiedPublic),
        exists: Boolean(data.exists),
        botConfigured: Boolean(data.botConfigured),
        botLinked: Boolean(data.botLinked),
        botUsername: data.botUsername || '',
      };
      setHandle(next.username);
      setCheckedAccount(next);
      setNeedsBotStart(next.botConfigured && !next.botLinked);
      setBotUsernameOverride(next.botUsername);
      setPassword('');
      setConfirmPassword('');
      setTgStep('password');
    } catch {
      setErrorMsg(
        isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!checkedAccount) return;

    if (password.length < 6) {
      setErrorMsg(
        isKm
          ? 'លេខសម្ងាត់ត្រូវមានយ៉ាងតិច 6 តួអក្សរ។'
          : 'Password must be at least 6 characters.',
      );
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setErrorMsg(
        isKm
          ? 'លេខសម្ងាត់ និងការបញ្ជាក់លេខសម្ងាត់មិនដូចគ្នាទេ។'
          : 'Password and confirm password do not match.',
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await fetch('/api/auth/telegram/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: checkedAccount.username,
          mode: isRegister ? 'register' : 'login',
          password,
          confirmPassword: isRegister ? confirmPassword : undefined,
          displayName: checkedAccount.displayName,
          photoUrl: checkedAccount.avatarUrl,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        needsBotStart?: boolean;
        botUsername?: string;
        cooldownSec?: number;
        retryAfterSec?: number;
        messageKm?: string;
        messageEn?: string;
      };

      if (data.botUsername) {
        setBotUsernameOverride(data.botUsername);
      }
      if (data.needsBotStart) {
        setNeedsBotStart(true);
      }
      if (data.retryAfterSec) {
        setResendCooldown(data.retryAfterSec);
      }

      if (!res.ok || !data.ok) {
        setErrorMsg(
          (isKm ? data.messageKm : data.messageEn) ??
            (isKm ? 'ផ្ញើកូដផ្ទៀងផ្ទាត់មិនបានសម្រេច។' : 'Could not send verification code.'),
        );
        return;
      }

      setNeedsBotStart(false);
      setResendCooldown(data.cooldownSec ?? 45);
      setOtpCode('');
      setInfoMsg(
        (isKm ? data.messageKm : data.messageEn) ??
          (isKm ? 'បានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram រួចហើយ!' : 'Sent 6-digit code to Telegram!'),
      );
      setTgStep('otp');
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkedAccount) return;
    const digits = otpCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      setErrorMsg(
        isKm
          ? 'សូមបញ្ចូលកូដផ្ទៀងផ្ទាត់ 6 ខ្ទង់ពី Telegram។'
          : 'Enter the 6-digit code sent to your Telegram.',
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await fetch('/api/auth/telegram/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: checkedAccount.username,
          code: digits,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: {
          uid: string;
          displayName: string;
          handle: string;
          photoUrl?: string;
          walletBalanceUsd?: number;
        };
        transactions?: Array<{
          id: string;
          type: 'deposit' | 'purchase';
          method: 'khqr' | 'aba' | 'wallet';
          amountUsd: number;
          description: string;
          createdAt: string;
        }>;
        orders?: Array<Record<string, unknown>>;
        messageKm?: string;
        messageEn?: string;
      };

      if (!res.ok || !data.ok || !data.user) {
        setErrorMsg(
          (isKm ? data.messageKm : data.messageEn) ??
            (isKm ? 'កូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវទេ។' : 'Invalid verification code.'),
        );
        return;
      }

      await onTelegramLogin(
        data.user.displayName,
        data.user.handle,
        data.user.photoUrl,
        data.token,
        {
          walletBalanceUsd: data.user.walletBalanceUsd,
          transactions: data.transactions,
          orders: data.orders,
        },
      );
      onClose();
    } catch {
      setErrorMsg(isKm ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[4px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="auth-modal-card"
        className="relative w-full max-w-[420px] rounded-[24px] border border-slate-200/90 bg-white px-6 py-8 shadow-[0_24px_64px_-20px_rgba(15,23,42,0.28)] sm:px-8 sm:py-9 dark:border-[#2C2C3C] dark:bg-[#16161F] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.72)]"
      >
        {/* Minimal floating close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4D94] dark:text-zinc-500 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Centered clean brand & heading */}
        <div className="text-center">
          <SakuraLogoMark size={44} className="brand-logo-glow mx-auto mb-3.5" />
          <h2
            id="auth-modal-title"
            className="font-display text-2xl font-extrabold tracking-tight text-[#D81B68] dark:text-[#FF7EB6]"
          >
            {tgStep === 'username'
              ? isKm
                ? 'សូមស្វាគមន៍មកវិញ'
                : 'Welcome Back'
              : tgStep === 'password'
                ? isRegister
                  ? isKm
                    ? 'បង្កើតគណនីថ្មី'
                    : 'Create Account'
                  : isKm
                    ? 'បញ្ចូលលេខសម្ងាត់'
                    : 'Enter Password'
                : isKm
                  ? 'ផ្ទៀងផ្ទាត់ OTP'
                  : 'Verify Code'}
          </h2>
          <p className="mt-1 text-[13px] font-medium text-slate-500 dark:text-zinc-400">
            {tgStep === 'username'
              ? isKm
                ? 'ចូលប្រើគណនី Sakura TopUp របស់អ្នក'
                : 'Login to your Sakura TopUp account'
              : tgStep === 'password'
                ? checkedAccount?.username
                : isKm
                  ? 'បញ្ចូលកូដ 6 ខ្ទង់ពី Telegram របស់អ្នក'
                  : 'Enter the 6-digit code sent to Telegram'}
          </p>
        </div>

        <div className="mt-6">
          {tgStep === 'username' ? (
            <div className="space-y-4">
              {/* Primary outlined Google button (exact clean reference style) */}
              <button
                type="button"
                disabled={loading}
                data-testid="auth-google-btn"
                onClick={handleGoogleClick}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4D94] disabled:opacity-60 dark:border-[#343448] dark:bg-[#1E1E2A] dark:text-zinc-100 dark:hover:border-[#4A4A66] dark:hover:bg-[#252536]"
              >
                <GoogleLogoSvg className="h-4.5 w-4.5 shrink-0" />
                <span>
                  {loading && mode === 'choose'
                    ? t.auth.signingIn
                    : isKm
                      ? 'បន្តជាមួយ Google'
                      : 'Continue with Google'}
                </span>
              </button>

              {/* Hairline divider */}
              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-200 dark:border-[#2E2E40]" />
                <span className="mx-3 text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                  {isKm ? 'ឬចូលតាម Telegram' : 'or continue with Telegram'}
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-[#2E2E40]" />
              </div>

              {/* Clean inline Telegram username form */}
              <form
                onSubmit={(e) => {
                  setMode('telegram');
                  void handleCheckUsername(e);
                }}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="tg-handle"
                    className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-300"
                  >
                    {isKm ? 'Telegram Username (@username)' : 'Telegram Username'}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
                      <TelegramLogoSvg className="h-4.5 w-4.5" />
                    </span>
                    <input
                      id="tg-handle"
                      type="text"
                      value={handle}
                      onChange={(e) => {
                        setHandle(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder="@your_username"
                      autoComplete="username"
                      className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D94]/20 dark:border-[#343448] dark:bg-[#1B1B26] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#FF7EB6] dark:focus:bg-[#1F1F2E]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  data-testid="auth-continue-btn"
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E91E73] to-[#C2185B] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(216,27,104,0.65)] transition-all hover:brightness-105 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4D94] disabled:opacity-60"
                >
                  {loading && mode === 'telegram' && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isKm ? 'ចូលគណនី' : 'Login'}</span>
                </button>
              </form>

              <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {isKm
                    ? 'ការពារដោយលេខសម្ងាត់ + កូដ OTP Telegram 6 ខ្ទង់'
                    : 'Protected by Password + 6-digit Telegram OTP'}
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    if (tgStep === 'otp') {
                      setTgStep('password');
                    } else {
                      resetTelegramState();
                      setMode('choose');
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#D81B68] hover:underline dark:text-[#FF7EB6]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}</span>
                </button>
                <span className="text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
                  {tgStep === 'password'
                    ? isKm
                      ? 'ជំហាន 2/3'
                      : 'Step 2/3'
                    : isKm
                      ? 'ជំហាន 3/3'
                      : 'Step 3/3'}
                </span>
              </div>

              {tgStep === 'password' && checkedAccount && (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 dark:border-sky-500/30 dark:bg-sky-500/10">
                    <SafeAvatar
                      src={checkedAccount.avatarUrl}
                      telegramHandle={checkedAccount.username}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-[#1E1E2A]"
                      fallback={<TelegramLogoSvg className="h-9 w-9 shrink-0" />}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                        <span className="truncate">{checkedAccount.displayName}</span>
                        {checkedAccount.verifiedPublic && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </div>
                      <div className="font-mono text-xs text-sky-700 dark:text-sky-300">
                        {checkedAccount.username} ·{' '}
                        {isRegister
                          ? isKm
                            ? 'គណនីថ្មី — បង្កើតលេខសម្ងាត់'
                            : 'New account'
                          : isKm
                            ? 'គណនីចាស់ — បញ្ចូលលេខសម្ងាត់'
                            : 'Existing account'}
                      </div>
                    </div>
                  </div>

                  {!checkedAccount.botConfigured && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      {isKm
                        ? 'សម្គាល់៖ Server មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN ទេ ដូច្នេះមិនទាន់អាចផ្ញើកូដ OTP ទៅ Telegram បាននៅឡើយ។'
                        : 'Note: TELEGRAM_BOT_TOKEN is not configured on the server yet, so OTP codes cannot be sent right now.'}
                    </div>
                  )}

                  {checkedAccount.botLinked && !needsBotStart && infoMsg && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  {needsBotStart && (
                    <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                      <div className="font-bold">
                        {isKm
                          ? 'ជំហានចាំបាច់៖ បើក Bot ហើយចុច Start ដើម្បីទទួលកូដ OTP'
                          : 'Required: Open the Bot and tap Start to receive OTP codes'}
                      </div>
                      {botStartUrl && (
                        <a
                          href={botStartUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] w-full select-none items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-3 text-xs font-bold text-white hover:brightness-105"
                        >
                          <TelegramLogoSvg className="h-4 w-4" />
                          <span>
                            {isKm
                              ? `បើក Bot @${activeBotUsername} & ចុច Start`
                              : `Open @${activeBotUsername} & tap Start`}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={checkingBot}
                        onClick={() => {
                          void recheckBotLink(false);
                        }}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 text-[11px] font-semibold text-sky-700 hover:underline disabled:opacity-60 dark:text-sky-300"
                      >
                        <RefreshCw className={`h-3 w-3 ${checkingBot ? 'animate-spin' : ''}`} />
                        <span>
                          {checkingBot
                            ? isKm
                              ? 'កំពុងពិនិត្យ...'
                              : 'Checking...'
                            : isKm
                              ? 'ខ្ញុំបានចុច Start រួចហើយ — ពិនិត្យម្តងទៀត'
                              : 'I tapped Start — check again'}
                        </span>
                      </button>
                      <p className="text-center text-[10px] text-sky-700/80 dark:text-sky-300/80">
                        {isKm
                          ? 'ប្រព័ន្ធកំពុងពិនិត្យស្វ័យប្រវត្តិរៀងរាល់ 2.5 វិនាទី។'
                          : 'Auto-checking every 2.5s — your password stays intact.'}
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="tg-password"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300"
                    >
                      <Lock className="h-3.5 w-3.5 text-[#D81B68] dark:text-[#FF7EB6]" />
                      <span>
                        {isRegister
                          ? isKm
                            ? 'បង្កើតលេខសម្ងាត់ (យ៉ាងតិច 6 តួ) *'
                            : 'Create password (min 6 chars) *'
                          : isKm
                            ? 'លេខសម្ងាត់ *'
                            : 'Password *'}
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        id="tg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoFocus
                        autoComplete={isRegister ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setErrorMsg(null);
                        }}
                        placeholder={isKm ? 'បញ្ចូលលេខសម្ងាត់...' : 'Enter your password'}
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-4 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D94]/20 dark:border-[#343448] dark:bg-[#1B1B26] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#FF7EB6]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {isRegister && (
                    <div>
                      <label
                        htmlFor="tg-password-confirm"
                        className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#D81B68] dark:text-[#FF7EB6]" />
                        <span>
                          {isKm ? 'បញ្ជាក់លេខសម្ងាត់ម្តងទៀត *' : 'Confirm password *'}
                        </span>
                      </label>
                      <input
                        id="tg-password-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setErrorMsg(null);
                        }}
                        placeholder={isKm ? 'វាយលេខសម្ងាត់ដដែលម្តងទៀត...' : 'Re-enter password'}
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D94]/20 dark:border-[#343448] dark:bg-[#1B1B26] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#FF7EB6]"
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full cursor-pointer select-none items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E91E73] to-[#C2185B] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(216,27,104,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    <span>
                      {isKm ? 'ផ្ញើកូដផ្ទៀងផ្ទាត់ទៅ Telegram' : 'Send verification code'}
                    </span>
                  </button>
                </form>
              )}

              {tgStep === 'otp' && checkedAccount && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                    {infoMsg ??
                      (isKm
                        ? `យើងបានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram ${checkedAccount.username}។ សូមយកកូដមកបញ្ចូលខាងក្រោម (មានសុពលភាព 5 នាទី)។`
                        : `We sent a 6-digit code to Telegram ${checkedAccount.username}. Enter it below (valid for 5 minutes).`)}
                  </div>

                  <div>
                    <label
                      htmlFor="tg-otp"
                      className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-zinc-300"
                    >
                      {isKm ? 'កូដផ្ទៀងផ្ទាត់ 6 ខ្ទង់ *' : '6-digit verification code *'}
                    </label>
                    <input
                      id="tg-otp"
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setErrorMsg(null);
                      }}
                      placeholder="••••••"
                      className="min-h-[54px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D94]/20 dark:border-[#343448] dark:bg-[#1B1B26] dark:text-white dark:focus:border-[#FF7EB6]"
                    />
                  </div>

                  {errorMsg && (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E91E73] to-[#C2185B] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(216,27,104,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>{isKm ? 'ផ្ទៀងផ្ទាត់ & ចូលគណនី' : 'Verify & Sign In'}</span>
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={() => {
                        void handleSendOtp();
                      }}
                      className="cursor-pointer text-xs font-bold text-[#D81B68] hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#FF7EB6]"
                    >
                      {resendCooldown > 0
                        ? isKm
                          ? `ផ្ញើកូដម្តងទៀត (${resendCooldown} វិនាទី)`
                          : `Resend code (${resendCooldown}s)`
                        : isKm
                          ? 'ផ្ញើកូដ OTP ម្តងទៀត'
                          : 'Resend OTP code'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
