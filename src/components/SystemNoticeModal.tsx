import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  sanitizeNoticeImageUrl,
  sanitizeTelegramLink,
  type SystemNotice,
} from '../utils/storeLogic';

interface SystemNoticeModalProps {
  open: boolean;
  notice: SystemNotice;
  isKm: boolean;
  adminTelegramUrl: string;
  adminTelegramHandle: string;
  isPreview?: boolean;
  onClose: () => void;
  onUpdateApp: () => Promise<void> | void;
}

export const SystemNoticeModal: React.FC<SystemNoticeModalProps> = ({
  open,
  notice,
  isKm,
  adminTelegramUrl,
  adminTelegramHandle,
  isPreview = false,
  onClose,
  onUpdateApp,
}) => {
  const [updating, setUpdating] = useState(false);

  if (!open) return null;

  const title =
    (isKm ? notice.titleKm : notice.titleEn).trim() ||
    (isKm ? notice.titleEn : notice.titleKm).trim() ||
    (isKm ? 'សេចក្តីជូនដំណឹងប្រព័ន្ធ' : 'System Announcement');

  const message =
    (isKm ? notice.messageKm : notice.messageEn).trim() ||
    (isKm ? notice.messageEn : notice.messageKm).trim();

  const safeBannerUrl = sanitizeNoticeImageUrl(notice.imageUrl ?? '');
  const safeChannelUrl =
    sanitizeTelegramLink(notice.channelUrl) || sanitizeTelegramLink(adminTelegramUrl);
  const safeAdminUrl = sanitizeTelegramLink(adminTelegramUrl);

  const meta = (() => {
    switch (notice.type) {
      case 'fixed':
        return {
          badge: isKm ? 'ជួសជុលរួចរាល់ · ដំណើរការធម្មតា' : 'Fixed · Back Online',
          accentBg: 'bg-emerald-50 dark:bg-emerald-950/40',
          accentBorder: 'border-emerald-200 dark:border-emerald-500/35',
          accentText: 'text-emerald-700 dark:text-emerald-300',
          iconBg: 'bg-emerald-600 text-white',
          Icon: CheckCircle2,
        };
      case 'maintenance':
        return {
          badge: isKm ? 'កំពុងកែសម្រួល / មានបញ្ហាបន្តិចបន្តួច' : 'Maintenance / Issue',
          accentBg: 'bg-amber-50 dark:bg-amber-950/40',
          accentBorder: 'border-amber-200 dark:border-amber-500/35',
          accentText: 'text-amber-700 dark:text-amber-300',
          iconBg: 'bg-amber-500 text-white',
          Icon: Wrench,
        };
      case 'warning':
        return {
          badge: isKm ? 'ការជូនដំណឹងសំខាន់' : 'Important Notice',
          accentBg: 'bg-rose-50 dark:bg-rose-950/40',
          accentBorder: 'border-rose-200 dark:border-rose-500/35',
          accentText: 'text-rose-700 dark:text-rose-300',
          iconBg: 'bg-rose-500 text-white',
          Icon: AlertTriangle,
        };
      case 'update':
        return {
          badge: isKm
            ? `អាប់ដេតកំណែថ្មី ${notice.appVersion || ''}`.trim()
            : `New Update ${notice.appVersion || ''}`.trim(),
          accentBg: 'bg-[#EFF6FF] dark:bg-[#111C2D]',
          accentBorder: 'border-[#BFDBFE] dark:border-[#1E3A8A]',
          accentText: 'text-[#0052CC] dark:text-[#60A5FA]',
          iconBg: 'bg-[#0066FF] text-white',
          Icon: Sparkles,
        };
      default:
        return {
          badge: isKm ? 'ប្រកាសពីប្រព័ន្ធ' : 'Announcement',
          accentBg: 'bg-[#EFF6FF] dark:bg-[#111C2D]',
          accentBorder: 'border-[#BFDBFE] dark:border-[#1E3A8A]',
          accentText: 'text-[#0052CC] dark:text-[#60A5FA]',
          iconBg: 'bg-[#0066FF] text-white',
          Icon: Megaphone,
        };
    }
  })();

  const Icon = meta.Icon;

  const handleUpdateClick = async () => {
    if (isPreview) {
      onClose();
      return;
    }
    setUpdating(true);
    try {
      await onUpdateApp();
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-notice-title"
      data-testid="system-notice-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[500px] overflow-y-auto overflow-x-hidden rounded-[18px] border border-[#E5E7EB] bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.38)] dark:border-[#1E293B] dark:bg-[#0F141F]"
        onClick={(e) => e.stopPropagation()}
      >
        {safeBannerUrl ? (
          <div className="relative w-full overflow-hidden bg-[#F1F5F9] dark:bg-[#131926]">
            <img
              src={safeBannerUrl}
              alt={title}
              data-testid="system-notice-banner-img"
              className="block max-h-[245px] w-full object-cover object-center"
            />
            <button
              type="button"
              data-testid="system-notice-close-x"
              aria-label={isKm ? 'បិទ' : 'Close'}
              onClick={onClose}
              className="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-950/55 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/75"
            >
              <X className="h-4 w-4" />
            </button>
            {isPreview && (
              <span className="absolute top-2.5 left-2.5 rounded-[6px] bg-slate-950/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                {isKm ? 'មើលជាមុន' : 'Preview'}
              </span>
            )}
          </div>
        ) : (
          <div
            className={`flex items-center justify-between gap-2 border-b px-4 py-3 ${meta.accentBg} ${meta.accentBorder}`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${meta.iconBg}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className={`truncate text-xs font-extrabold ${meta.accentText}`}>
                {meta.badge}
                {isPreview ? (isKm ? ' (មើលជាមុន)' : ' (Preview)') : ''}
              </span>
            </div>
            <button
              type="button"
              data-testid="system-notice-close-x"
              aria-label={isKm ? 'បិទ' : 'Close'}
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-300 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Body matching clean SHIRYU reference layout */}
        <div className="px-5 pt-4 pb-5 sm:px-6 sm:pt-5 sm:pb-6">
          {safeBannerUrl && notice.type !== 'info' && (
            <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <Icon className={`h-3.5 w-3.5 ${meta.accentText}`} />
              <span className={meta.accentText}>{meta.badge}</span>
            </div>
          )}

          <h2
            id="system-notice-title"
            className="font-display text-[17px] font-extrabold leading-[1.35] text-[#0F172A] sm:text-[19px] dark:text-white"
          >
            {title}
          </h2>

          {message && (
            <div className="mt-2.5 whitespace-pre-line text-[13.5px] leading-[1.68] text-[#475569] dark:text-zinc-300">
              {message}
            </div>
          )}

          {/* Optional Update App CTA */}
          {notice.showUpdateBtn && (
            <button
              type="button"
              data-testid="system-notice-update-btn"
              disabled={updating}
              onClick={() => {
                void handleUpdateClick();
              }}
              className="btn-hd-primary mt-4 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-extrabold text-white disabled:opacity-70"
            >
              {updating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>
                {updating
                  ? isKm
                    ? 'កំពុងដំឡើង Update...'
                    : 'Updating app...'
                  : isKm
                    ? `ដំឡើង Update ឥឡូវនេះ${notice.appVersion ? ` (${notice.appVersion})` : ''}`
                    : `Update Now${notice.appVersion ? ` (${notice.appVersion})` : ''}`}
              </span>
            </button>
          )}

          {/* Crisp bottom-right action row matching reference popup */}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              data-testid="system-notice-dismiss-btn"
              onClick={onClose}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[10px] bg-[#F1F5F9] px-4 text-[13px] font-bold text-[#334155] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] dark:bg-[#1E293B] dark:text-zinc-200 dark:hover:bg-[#2A374C] dark:hover:text-white"
            >
              {isPreview
                ? isKm
                  ? 'បិទមើល'
                  : 'Close'
                : isKm
                  ? 'បិទ'
                  : 'Close'}
            </button>

            {notice.showAdminBtn && safeAdminUrl && (
              <a
                href={safeAdminUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="system-notice-admin-btn"
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-bold text-[#0F172A] whitespace-nowrap transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-100 dark:hover:border-[#60A5FA]"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#0066FF] dark:text-[#60A5FA]" />
                <span>
                  {isKm
                    ? 'ទាក់ទង Admin'
                    : adminTelegramHandle
                      ? `Admin (${adminTelegramHandle})`
                      : 'Contact Admin'}
                </span>
              </a>
            )}

            {notice.showChannelBtn && safeChannelUrl && (
              <a
                href={safeChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="system-notice-channel-btn"
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#0066FF] px-4 text-[13px] font-extrabold text-white whitespace-nowrap shadow-[0_6px_16px_-6px_rgba(0,102,255,0.6)] transition-colors hover:bg-[#0052CC]"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>{isKm ? 'Join Telegram' : 'Join Telegram'}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
