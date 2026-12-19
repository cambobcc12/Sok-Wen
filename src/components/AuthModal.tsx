import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, SearchCheck, X } from 'lucide-react';
import type { Translations } from '../lib/i18n';
import { GoogleLogoSvg, SakuraLogoMark, TelegramLogoSvg } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  t: Translations;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onTelegramLogin: (displayName: string, handle: string) => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  t,
  onClose,
  onGoogleLogin,
  onTelegramLogin,
}) => {
  const [mode, setMode] = useState<'choose' | 'telegram'>('choose');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifyingTg, setVerifyingTg] = useState(false);
  const [tgVerified, setTgVerified] = useState<{
    ok: boolean;
    nickname?: string;
    avatarUrl?: string;
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isKm = t.nav.home === 'ទំព័រដើម';

  useEffect(() => {
    if (!open) return;
    setMode('choose');
    setErrorMsg(null);
    setTgVerified(null);
    setLoading(false);
    setVerifyingTg(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleClick = async () => {
    setErrorMsg(null);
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

  const handleVerifyTelegram = async () => {
    const raw = handle.trim();
    if (!raw) {
      setTgVerified({
        ok: false,
        message: isKm
          ? 'សូមបញ្ចូល Telegram Username ជាមុនសិន (ឧ. @durov)។'
          : 'Enter a Telegram username first (e.g. @durov).',
      });
      return;
    }
    setVerifyingTg(true);
    setTgVerified(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/verify-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: 'telegram', playerId: raw }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        nickname?: string;
        avatarUrl?: string;
        messageKm?: string;
        messageEn?: string;
      };
      if (data.ok && data.nickname) {
        setDisplayName(data.nickname);
        setTgVerified({
          ok: true,
          nickname: data.nickname,
          avatarUrl: data.avatarUrl,
          message: (isKm ? data.messageKm : data.messageEn) ?? '',
        });
      } else {
        setTgVerified({
          ok: false,
          message: (isKm ? data.messageKm : data.messageEn) ?? '',
        });
      }
    } catch {
      setTgVerified({
        ok: false,
        message: isKm
          ? 'មិនអាចភ្ជាប់ទៅ Telegram បានទេនៅពេលនេះ។'
          : 'Could not reach Telegram right now.',
      });
    } finally {
      setVerifyingTg(false);
    }
  };

  const handleTelegramSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHandle = handle.trim().replace(/^@+/, '');
    const cleanName = displayName.trim();
    if (!cleanName || cleanHandle.length < 3) {
      setErrorMsg(t.auth.telegramHandlePlaceholder);
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      await onTelegramLogin(cleanName, `@${cleanHandle}`);
      onClose();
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
      <div className="w-full max-w-[420px] overflow-hidden rounded-[28px] border border-[#F3C4D8] bg-[#FFF9FB] shadow-[0_28px_72px_-20px_rgba(42,17,33,0.42)]">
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
                  setErrorMsg(null);
                  setTgVerified(null);
                  setMode('telegram');
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[#8BD1F0] bg-gradient-to-b from-[#EFF9FE] to-[#DFF3FC] px-5 text-sm font-bold text-[#0F5C83] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#229ED9] disabled:opacity-60"
              >
                <TelegramLogoSvg className="h-5 w-5" />
                <span>{t.auth.telegramBtn}</span>
              </button>

              {errorMsg && (
                <p className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-center text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleTelegramSubmit} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setTgVerified(null);
                  setMode('choose');
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#8C1D4E] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.auth.backToProviders}</span>
              </button>

              <div className="flex items-center gap-2.5 rounded-2xl border border-[#CBE9F7] bg-[#F2FAFE] p-3 text-xs leading-relaxed text-[#255C78]">
                <TelegramLogoSvg className="h-6 w-6 shrink-0" />
                <span>
                  {isKm
                    ? 'វាយ Telegram @username រួចចុច «ទាញឈ្មោះពិត» ដើម្បីផ្ទៀងផ្ទាត់ឈ្មោះផ្ទាល់ពី Telegram។'
                    : 'Enter a Telegram @username and tap Verify to fetch the real display name live.'}
                </span>
              </div>

              <div>
                <label
                  htmlFor="tg-handle"
                  className="mb-1 block text-xs font-semibold text-[#5C3147]"
                >
                  {t.auth.telegramHandleLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    id="tg-handle"
                    type="text"
                    value={handle}
                    onChange={(e) => {
                      setHandle(e.target.value);
                      setTgVerified(null);
                    }}
                    placeholder={t.auth.telegramHandlePlaceholder}
                    className="min-h-[44px] min-w-0 flex-1 rounded-2xl border border-[#EAC0D4] bg-white px-4 font-mono text-sm text-[#2A1121] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                  />
                  <button
                    type="button"
                    data-testid="verify-telegram-btn"
                    disabled={verifyingTg}
                    onClick={() => {
                      void handleVerifyTelegram();
                    }}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border border-[#8BD1F0] bg-[#EFF9FE] px-3 text-xs font-bold text-[#0F5C83] whitespace-nowrap hover:bg-[#DFF3FC] disabled:opacity-60"
                  >
                    {verifyingTg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <SearchCheck className="h-3.5 w-3.5" />
                    )}
                    <span>{isKm ? 'ទាញឈ្មោះពិត' : 'Verify'}</span>
                  </button>
                </div>
              </div>

              {tgVerified && (
                <div
                  data-testid="verify-telegram-result"
                  className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs ${
                    tgVerified.ok
                      ? 'border-[#BCE7D5] bg-[#F1FBF6] text-[#0E7250]'
                      : 'border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C]'
                  }`}
                >
                  {tgVerified.avatarUrl && (
                    <img
                      src={tgVerified.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-full object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    {tgVerified.ok && (
                      <div className="flex items-center gap-1 font-bold">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{tgVerified.nickname}</span>
                      </div>
                    )}
                    <div className="text-[11px] leading-snug opacity-90">{tgVerified.message}</div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="tg-name"
                  className="mb-1 block text-xs font-semibold text-[#5C3147]"
                >
                  {t.auth.telegramNameLabel}
                </label>
                <input
                  id="tg-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.auth.telegramNamePlaceholder}
                  className="min-h-[44px] w-full rounded-2xl border border-[#EAC0D4] bg-white px-4 text-sm text-[#2A1121] focus:border-[#229ED9] focus:outline-none focus:ring-2 focus:ring-[#229ED9]/20"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-[#B91C1C]">{errorMsg}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#229ED9] px-5 text-sm font-bold text-white shadow-[0_8px_18px_-8px_rgba(34,158,217,0.65)] transition-all hover:brightness-105 disabled:opacity-60"
              >
                <TelegramLogoSvg className="h-5 w-5" />
                <span>{t.auth.telegramSubmit}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
