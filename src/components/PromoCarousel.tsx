import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Tag } from 'lucide-react';
import type { Translations } from '../lib/i18n';
import { resolveAssetUrl } from '../utils/assetUrls';
import type { PromoBanner } from '../utils/storeLogic';

interface PromoCarouselProps {
  banners: PromoBanner[];
  t: Translations;
  onClaimPromo: (banner: PromoBanner) => void;
}

export const PromoCarousel: React.FC<PromoCarouselProps> = ({ banners, t, onClaimPromo }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const current = banners[activeIndex];
  const isImageBroken = Boolean(imgErrors[current.id]);

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <section
      id="promos"
      aria-label="ផ្ទាំងប្រូម៉ូសិនចុះតម្លៃ"
      className="mx-auto max-w-[1200px] px-3 pt-3 pb-3 sm:px-6 sm:pt-4 sm:pb-4"
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#EDD3DF] bg-gradient-to-br from-[#FFF8FB] via-[#FCECF2] to-[#F7DAE7] shadow-[0_18px_42px_-24px_rgba(42,17,33,0.3)] sm:rounded-[26px]">
        {/* Background HD promotional artwork */}
        {!isImageBroken && (
          <img
            src={resolveAssetUrl(current.imageUrl) ?? current.imageUrl}
            alt={current.headline}
            referrerPolicy="no-referrer"
            onError={() =>
              setImgErrors((prev) => ({
                ...prev,
                [current.id]: true,
              }))
            }
            className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
          />
        )}

        {/* Silky rose-pearl scrim for crisp AA Khmer legibility while keeping photography rich */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#FFF9FB]/97 via-[#FFF5F8]/92 to-[#FFF5F8]/72 sm:via-[#FFF5F8]/80 sm:to-[#2A1121]/8"
        />

        <div className="relative z-10 flex min-h-[152px] flex-col justify-between p-3.5 sm:min-h-[192px] sm:p-6 lg:min-h-[218px] lg:p-8">
          <div className="max-w-lg min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-semibold text-[#8C1D4E] sm:mb-2 sm:text-xs">
              <Tag className="h-3 w-3 shrink-0" />
              <span className="min-w-0 break-words">{current.kicker}</span>
              <span aria-hidden="true">·</span>
              <span className="font-display font-bold tabular-nums text-[#C9145C]">
                {t.promo.discountPrefix} {current.discountText}
              </span>
            </div>

            <h1
              className="font-display text-[clamp(0.98rem,2.4vw,1.85rem)] font-bold leading-[1.34] tracking-tight text-[#2A1121] break-words"
              style={{ textWrap: 'balance' }}
            >
              {current.headline}
            </h1>

            <p className="mt-1.5 line-clamp-2 max-w-md text-[11px] leading-[1.55] text-[#4a2438] sm:mt-2 sm:text-xs">
              {current.description}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-2.5">
              <button
                type="button"
                onClick={() => onClaimPromo(current)}
                className="btn-sunset-coral inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-extrabold text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] sm:min-h-[40px] sm:px-4 sm:text-xs"
              >
                <span>{current.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleCopyCode(current.promoCode)}
                className="btn-sakura-jelly inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[11px] font-bold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] sm:min-h-[40px] sm:px-3.5"
              >
                <span className="font-mono text-[10px] font-extrabold tracking-wider sm:text-[11px]">
                  {current.promoCode}
                </span>
                {copiedCode === current.promoCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#047857]" />
                    <span className="text-[10px] text-[#047857]">{t.promo.copied}</span>
                  </>
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#be185d]" />
                )}
              </button>
            </div>
          </div>

          {/* Slide controls */}
          <div className="mt-3 flex items-center justify-between gap-3 sm:mt-4">
            <div className="flex items-center gap-1.5">
              {banners.map((banner, idx) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={t.promo.slideAria(idx + 1)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] ${
                    idx === activeIndex
                      ? 'w-6 bg-[#D81B68]'
                      : 'w-1.5 bg-[#E7A9C3] hover:bg-[#D47DA4]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length)
                }
                aria-label={t.promo.prev}
                className="btn-glass-top flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#7D1844] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] sm:h-8 sm:w-8"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % banners.length)}
                aria-label={t.promo.next}
                className="btn-glass-top flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#7D1844] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] sm:h-8 sm:w-8"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
