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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1121]/45 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[430px] overflow-hidden rounded-[28px] border border-[#F3C4D8] bg-[#FFF9FB] shadow-[0_28px_72px_-20px_rgba(42,17,33,0.42)]">
        <div className="flex items-center justify-between border-b border-[#F4D0E0] bg-gradient-to-r from-[#FFF0F6] via-[#FFE5EF] to-[#FFF0F6] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <SakuraLogoMark size={34} />
            <h2 id="auth-modal-title" className="font-display text-lg font-bold text-[#2A1121]">
              {t.auth.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-glass-top flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {mode === 'choose' ? (
            <div className="space-y-4">
              <p className="text-center text-sm leading-relaxed text-[#6E455C]">
                {t.auth.subtitle}
              </p>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleClick}
                className="btn-hd-secondary flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl px-5 text-sm font-bold text-[#2A1121] disabled:opacity-60"
              >
                <GoogleLogoSvg className="h-5 w-5" />
                <span>{loading ? t.auth.signingIn : t.auth.googleBtn}</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  resetTelegramState();
                  setMode('telegram');
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[#8BD1F0] bg-gradient-to-b from-[#EFF9FE] to-[#DFF3FC] px-5 text-sm font-bold text-[#0F5C83] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#229ED9] disabled:opacity-60"
              >
                <TelegramLogoSvg className="h-5 w-5" />
                <span>{t.auth.telegramBtn}</span>
              </button>

              <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-medium text-[#7D576C]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0E7250]" />
                <span>
                  {isKm
                    ? 'គណនី Telegram ការពារដោយលេខសម្ងាត់ + កូដ OTP 6 ខ្ទង់'
                    : 'Telegram login is protected by Password + 6-digit OTP'}
                </span>
              </p>

              {errorMsg && (
                <p className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-center text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </p>
              )}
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
                    } else if (tgStep === 'password') {
                      setTgStep('username');
                    } else {
                      setMode('choose');
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#8C1D4E] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>
                    {tgStep === 'username'
                      ? t.auth.backToProviders
                      : isKm
                        ? 'ត្រឡប់ក្រោយ'
                        : 'Back'}
                  </span>
                </button>
                <span className="text-[11px] font-semibold text-[#0F5C83]">
                  {tgStep === 'username'
                    ? isKm
                      ? 'ជំហាន 1/3'
                      : 'Step 1/3'
                    : tgStep === 'password'
                      ? isKm
                        ? 'ជំហាន 2/3'
                        : 'Step 2/3'
                      : isKm
                        ? 'ជំហាន 3/3'
                        : 'Step 3/3'}
                </span>
              </div>

              {tgStep === 'username' && (
                <form onSubmit={handleCheckUsername} className="space-y-4">
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#CBE9F7] bg-[#F2FAFE] p-3 text-xs leading-relaxed text-[#255C78]">
                    <TelegramLogoSvg className="h-6 w-6 shrink-0" />
                    <span>
                      {isKm
                        ? 'បញ្ចូល Telegram @username របស់អ្នក ដើម្បីចូលគណនី ឬបង្កើតលេខសម្ងាត់ថ្មី (ការពារដោយកូដ OTP ផ្ញើចូល Telegram)។'
                        : 'Enter your Telegram @username to log in or create a password (protected by a Telegram OTP code).'}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="tg-handle"
                      className="mb-1 block text-xs font-semibold text-[#5C3147]"
                    >
                      {t.auth.telegramHandleLabel}
                    </label>
                    <input
                      id="tg-handle"
                      type="text"
                      autoFocus
                      value={handle}
                      onChange={(e) => {
                        setHandle(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder={t.auth.telegramHandlePlaceholder}
                      className="min-h-[46px] w-full rounded-2xl border border-[#EAC0D4] bg-white px-4 font-mono text-sm text-[#2A1121] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                    />
                  </div>

                  {errorMsg && (
                    <p className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#229ED9] px-5 text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgba(34,158,217,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{isKm ? 'បន្ត' : 'Continue'}</span>
                  </button>
                </form>
              )}

              {tgStep === 'password' && checkedAccount && (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="flex items-center gap-3 rounded-2xl border border-[#CBE9F7] bg-[#F2FAFE] p-3">
                    <SafeAvatar
                      src={checkedAccount.avatarUrl}
                      telegramHandle={checkedAccount.username}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white"
                      fallback={<TelegramLogoSvg className="h-9 w-9 shrink-0" />}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#143D52]">
                        <span className="truncate">{checkedAccount.displayName}</span>
                        {checkedAccount.verifiedPublic && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0E7250]" />
                        )}
                      </div>
                      <div className="font-mono text-xs text-[#2E6A88]">
                        {checkedAccount.username} ·{' '}
                        {isRegister
                          ? isKm
                            ? 'គណនីថ្មី — បង្កើតលេខសម្ងាត់'
                            : 'New account — set password'
                          : isKm
                            ? 'គណនីចាស់ — បញ្ចូលលេខសម្ងាត់'
                            : 'Existing account — enter password'}
                      </div>
                    </div>
                  </div>

                  {!checkedAccount.botConfigured && (
                    <div className="rounded-2xl border border-[#F3D19E] bg-[#FFF8EB] px-3 py-2.5 text-xs leading-relaxed text-[#854D0E]">
                      {isKm
                        ? 'សម្គាល់៖ Server មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN ទេ ដូច្នេះមិនទាន់អាចផ្ញើកូដ OTP ទៅ Telegram បាននៅឡើយ។'
                        : 'Note: TELEGRAM_BOT_TOKEN is not configured on the server yet, so OTP codes cannot be sent right now.'}
                    </div>
                  )}

                  {checkedAccount.botLinked && !needsBotStart && infoMsg && (
                    <div className="flex items-center gap-2 rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] px-3 py-2.5 text-xs font-semibold text-[#166534]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  {needsBotStart && (
                    <div className="space-y-2 rounded-2xl border border-[#8BD1F0] bg-[#EFF9FE] p-3 text-xs text-[#0F5C83]">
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
                          className="inline-flex min-h-[38px] w-full select-none items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-3 text-xs font-bold text-white hover:brightness-105"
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
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 text-[11px] font-semibold text-[#0F5C83] hover:underline disabled:opacity-60"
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
                      <p className="text-center text-[10px] text-[#3B7998]">
                        {isKm
                          ? 'ប្រព័ន្ធកំពុងពិនិត្យស្វ័យប្រវត្តិរៀងរាល់ 2.5 វិនាទី (មិនបាត់លេខសម្ងាត់ទេ)។'
                          : 'Auto-checking every 2.5s — your password stays intact.'}
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="tg-password"
                      className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#5C3147]"
                    >
                      <Lock className="h-3.5 w-3.5 text-[#8C1D4E]" />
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
                        placeholder={isKm ? 'បញ្ចូលលេខសម្ងាត់...' : 'Enter password...'}
                        className="min-h-[46px] w-full rounded-2xl border border-[#EAC0D4] bg-white pl-4 pr-11 text-sm text-[#2A1121] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#8E6A7D] hover:text-[#2A1121]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {isRegister && (
                    <div>
                      <label
                        htmlFor="tg-password-confirm"
                        className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#5C3147]"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#8C1D4E]" />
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
                        placeholder={isKm ? 'វាយលេខសម្ងាត់ដដែលម្តងទៀត...' : 'Re-enter password...'}
                        className="min-h-[46px] w-full rounded-2xl border border-[#EAC0D4] bg-white px-4 text-sm text-[#2A1121] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <p className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full cursor-pointer select-none items-center justify-center gap-2 rounded-2xl bg-[#229ED9] px-5 text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgba(34,158,217,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    <span>
                      {isKm ? 'ផ្ញើកូដផ្ទៀងផ្ទាត់ទៅ Telegram' : 'Send verification code to Telegram'}
                    </span>
                  </button>
                </form>
              )}

              {tgStep === 'otp' && checkedAccount && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-2xl border border-[#BCE7D5] bg-[#F1FBF6] p-3 text-xs leading-relaxed text-[#0E7250]">
                    {infoMsg ??
                      (isKm
                        ? `យើងបានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram ${checkedAccount.username}។ សូមយកកូដមកបញ្ចូលខាងក្រោម (មានសុពលភាព 5 នាទី)។`
                        : `We sent a 6-digit code to Telegram ${checkedAccount.username}. Enter it below (valid for 5 minutes).`)}
                  </div>

                  <div>
                    <label
                      htmlFor="tg-otp"
                      className="mb-1 block text-xs font-semibold text-[#5C3147]"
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
                      className="min-h-[54px] w-full rounded-2xl border border-[#8BD1F0] bg-white px-4 text-center font-mono text-2xl font-bold tracking-[0.45em] text-[#0F5C83] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                    />
                  </div>

                  {errorMsg && (
                    <p className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#229ED9] px-5 text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgba(34,158,217,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>
                      {isKm ? 'ផ្ទៀងផ្ទាត់ & ចូលគណនី' : 'Verify & Sign In'}
                    </span>
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={() => {
                        void handleSendOtp();
                      }}
                      className="cursor-pointer text-xs font-semibold text-[#0F5C83] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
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
