import React, { useState } from 'react';
import { Send, X } from 'lucide-react';

interface MallHighlightStripProps {
  isKm: boolean;
  telegramUrl?: string;
  onOpenAnnouncements?: () => void;
  onOpenCoupons?: () => void;
  onOpenTelegramMarket?: () => void;
}

const DISMISS_KEY = 'sakura_news_strip_dismissed_v1';

/**
 * Slim, dismissible Telegram / News join bar sitting cleanly below the hero carousel.
 * TG Gift & Fragment now lives directly inside the main services grid pinned at #1.
 */
export const MallHighlightStrip: React.FC<MallHighlightStripProps> = ({
  isKm,
  telegramUrl,
  onOpenAnnouncements,
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const safeTgUrl =
    telegramUrl && /^https:\/\/(t\.me|telegram\.me)\//i.test(telegramUrl.trim())
      ? telegramUrl.trim()
      : '';

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <section
      aria-label={isKm ? 'ទទួលព័ត៌មានថ្មីមុនគេ' : 'Latest News & Deals'}
      className="mx-auto mt-2 max-w-[1360px] px-3 sm:mt-3 sm:px-6"
    >
      <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#EFEFEF] bg-white px-3 py-2.5 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.12)] sm:gap-4 sm:px-4 sm:py-3 dark:border-[#242430] dark:bg-[#14141C] dark:shadow-[0_6px_18px_-12px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          onClick={onOpenAnnouncements}
          className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4D94]"
        >
          <div className="truncate font-display text-[12.5px] font-extrabold text-[#2A1121] sm:text-sm dark:text-zinc-100">
            {isKm ? 'ទទួលព័ត៌មានថ្មីមុនគេ' : 'Get Latest Deals First'}
          </div>
          <div className="mt-0.5 line-clamp-1 text-[10.5px] font-medium text-[#6B4E5E] sm:text-xs dark:text-zinc-400">
            {isKm
              ? 'ចូលរួមជាមួយយើង ដើម្បីដឹងពីហ្គេមថ្មី ប្រូម៉ូសិន និងការផុសពិសេសៗ។'
              : 'Join us for new games, flash promos, and latest store updates.'}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {safeTgUrl ? (
            <a
              href={safeTgUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="join-news-strip-btn"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#229ED9] px-3.5 text-[11.5px] font-extrabold text-white whitespace-nowrap shadow-[0_4px_12px_-4px_rgba(34,158,217,0.65)] transition-transform hover:brightness-105 active:scale-95 sm:min-h-[36px] sm:px-4 sm:text-xs"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span>{isKm ? 'ចូលរួម' : 'Join'}</span>
            </a>
          ) : (
            <button
              type="button"
              data-testid="join-news-strip-btn"
              onClick={onOpenAnnouncements}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-[#229ED9] px-3.5 text-[11.5px] font-extrabold text-white whitespace-nowrap shadow-[0_4px_12px_-4px_rgba(34,158,217,0.65)] transition-transform hover:brightness-105 active:scale-95 sm:min-h-[36px] sm:px-4 sm:text-xs"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span>{isKm ? 'ចូលរួម' : 'Join'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={isKm ? 'បិទ' : 'Dismiss'}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8A8A8A] transition-colors hover:bg-[#F5F5F5] hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
