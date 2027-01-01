import React, { useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { sanitizeTelegramLink, type SystemNotice } from '../utils/storeLogic';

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

  const safeChannelUrl = sanitizeTelegramLink(notice.channelUrl) || sanitizeTelegramLink(adminTelegramUrl);
  const safeAdminUrl = sanitizeTelegramLink(adminTelegramUrl);

  const meta = (() => {
    switch (notice.type) {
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
        className="relative w-full max-w-md overflow-hidden rounded-[14px] border border-[#E5E7EB] bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F141F]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top crisp accent bar */}
        <div className={`flex items-center justify-between gap-2 border-b px-4 py-3 ${meta.accentBg} ${meta.accentBorder}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${meta.iconBg}`}>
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

        {/* Body */}
        <div className="p-5">
          <h2
            id="system-notice-title"
            className="font-display text-lg font-extrabold leading-[1.35] text-[#0F172A] dark:text-white"
          >
            {title}
          </h2>

          {message && (
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[#475569] dark:text-zinc-300">
              {message}
            </p>
          )}

          {/* Action Buttons */}
          <div className="mt-5 flex flex-col gap-2.5">
            {notice.showUpdateBtn && (
              <button
                type="button"
                data-testid="system-notice-update-btn"
                disabled={updating}
                onClick={() => {
                  void handleUpdateClick();
                }}
                className="btn-hd-primary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-extrabold text-white disabled:opacity-70"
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

            <div className="flex flex-wrap gap-2">
              {notice.showChannelBtn && safeChannelUrl && (
                <a
                  href={safeChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="system-notice-channel-btn"
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#229ED9] px-3.5 text-xs font-extrabold text-white whitespace-nowrap transition-colors hover:brightness-105"
                >
                  <Send className="h-3.5 w-3.5 shrink-0" />
                  <span>{isKm ? 'ចូល Channel' : 'Join Channel'}</span>
                </a>
              )}

              {notice.showAdminBtn && safeAdminUrl && (
                <a
                  href={safeAdminUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="system-notice-admin-btn"
                  className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 text-xs font-extrabold text-[#0F172A] whitespace-nowrap transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-100 dark:hover:border-[#60A5FA]"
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
            </div>

            <button
              type="button"
              data-testid="system-notice-dismiss-btn"
              onClick={onClose}
              className="mt-1 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] text-xs font-bold text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#131926] dark:text-zinc-400 dark:hover:text-white"
            >
              {isPreview
                ? isKm
                  ? 'បិទផ្ទាំងមើលជាមុន'
                  : 'Close Preview'
                : isKm
                  ? 'យល់ព្រម / បិទ'
                  : 'Got it / Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
