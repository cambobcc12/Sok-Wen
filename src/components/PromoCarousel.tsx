import React, { useEffect, useState } from 'react';
import type { Translations } from '../lib/i18n';
import { resolveBannerImageUrl } from '../utils/assetUrls';
import type { PromoBanner } from '../utils/storeLogic';

interface PromoCarouselProps {
  banners: PromoBanner[];
  t?: Translations;
  onClaimPromo?: (banner: PromoBanner) => void;
}

const AUTO_SLIDE_INTERVAL_MS = 4000;

export const PromoCarousel: React.FC<PromoCarouselProps> = ({ banners }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const count = banners.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;

  useEffect(() => {
    if (count <= 1) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count]);

  if (count === 0) return null;

  return (
    <section
      id="promos"
      aria-label="ផ្ទាំងរូបភាពប្រូម៉ូសិន"
      className="mx-auto max-w-[1360px] px-3 pt-3 pb-3 sm:px-6 sm:pt-4 sm:pb-4"
    >
      <div className="relative aspect-[16/7] w-full overflow-hidden rounded-2xl border border-[#E5E7F0] bg-[#F5F2FB] shadow-[0_12px_32px_-18px_rgba(99,60,160,0.22)] sm:aspect-[16/5.4] sm:rounded-[26px] lg:h-[300px] lg:aspect-auto dark:border-[#2C2B3F] dark:bg-[#171625] dark:shadow-[0_14px_36px_-18px_rgba(0,0,0,0.6)]">
        {banners.map((banner, idx) => {
          const isActive = idx === safeIndex;
          const isPrev =
            count > 1 && idx === (safeIndex - 1 + count) % count;
          const resolvedSrc = resolveBannerImageUrl(banner.id, banner.imageUrl);
          const isBroken = Boolean(imgErrors[banner.id]);

          const motionClass = isActive
            ? 'z-10 translate-x-0 opacity-100 scale-100'
            : isPrev
              ? 'z-0 -translate-x-8 opacity-0 scale-[1.02] pointer-events-none'
              : 'z-0 translate-x-8 opacity-0 scale-[1.02] pointer-events-none';

          return (
            <div
              key={`${banner.id}-${idx}`}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-all duration-700 ease-in-out ${motionClass}`}
            >
              {!isBroken ? (
                <img
                  src={resolvedSrc}
                  alt={banner.headline || `Banner ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onError={() =>
                    setImgErrors((prev) => ({
                      ...prev,
                      [banner.id]: true,
                    }))
                  }
                  className="h-full w-full object-cover object-center select-none"
                  draggable={false}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#FCE7F3] via-[#EDE9FE] to-[#DBEAFE] dark:from-[#261830] dark:via-[#1C1B33] dark:to-[#132238]" />
              )}
            </div>
          );
        })}

        {count > 1 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-2.5 z-20 flex items-center justify-center gap-1.5 sm:bottom-3.5"
          >
            {banners.map((banner, idx) => (
              <span
                key={`dot-${banner.id}-${idx}`}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  idx === safeIndex
                    ? 'w-6 bg-white shadow-[0_1px_6px_rgba(0,0,0,0.35)]'
                    : 'w-1.5 bg-white/55 shadow-[0_1px_4px_rgba(0,0,0,0.25)]'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
