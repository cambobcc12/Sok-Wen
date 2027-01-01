import React, { useMemo, useState } from 'react';
import type { Translations } from '../lib/i18n';
import { formatUsd, getStartingPrice, type ProductItem } from '../utils/storeLogic';
import { ProductArtwork } from './ProductArtwork';

interface SeamlessMarqueeProps {
  products: ProductItem[];
  t: Translations;
  onSelectProduct: (product: ProductItem) => void;
}

/**
 * Centered, seamless infinite horizontal scrolling strip of products moving RIGHT.
 * Repeats items inside each half so there is ZERO gap even with only a few products.
 * Pauses immediately on mouse hover, touch, or press, and resumes smoothly on release.
 */
export const SeamlessMarquee: React.FC<SeamlessMarqueeProps> = ({
  products,
  t,
  onSelectProduct,
}) => {
  const [isPaused, setIsPaused] = useState(false);

  const halfItems = useMemo(() => {
    if (products.length === 0) return [];
    const repeatCount = Math.max(1, Math.ceil(8 / products.length));
    const list: ProductItem[] = [];
    for (let r = 0; r < repeatCount; r++) {
      for (const item of products) {
        list.push(item);
      }
    }
    return list;
  }, [products]);

  if (halfItems.length === 0) return null;

  const renderItems = (prefix: string, ariaHidden?: boolean) => (
    <div
      className="flex shrink-0 items-stretch gap-2 pr-2 sm:gap-2.5 sm:pr-2.5"
      aria-hidden={ariaHidden}
    >
      {halfItems.map((product, idx) => {
        const minPrice = getStartingPrice(product);
        const isOut = product.stockStatus === 'out_of_stock';
        return (
          <button
            key={`${prefix}-${product.id}-${idx}`}
            type="button"
            tabIndex={ariaHidden ? -1 : 0}
            onClick={() => onSelectProduct(product)}
            className="group flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066FF] sm:gap-2.5 sm:px-3 dark:hover:bg-white/6"
          >
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border-2 border-[#E5E5E5] bg-white shadow-[0_2px_0_#E5E5E5] sm:h-10 sm:w-10 dark:border-[#2E2E3E] dark:bg-[#1C1C26] dark:shadow-[0_2px_0_#0D0D12]">
              <ProductArtwork product={product} compact muted={isOut} />
            </div>
            <div className="min-w-0">
              <div className="max-w-[120px] truncate text-xs font-extrabold text-[#2F2F2F] sm:max-w-[148px] sm:text-[13px] dark:text-zinc-100">
                {product.title}
              </div>
              <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#6B6B6B] dark:text-zinc-400">
                <span className="font-display font-extrabold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
                  {formatUsd(minPrice)}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`truncate ${isOut ? 'text-[#8C4A5E] dark:text-rose-400' : 'text-[#46A302] dark:text-[#4ADE80]'}`}>
                  {isOut ? t.catalog.outOfStock : t.catalog.inStock}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      aria-label="ទំនិញរត់បន្តបន្ទាប់"
      className="mx-auto mt-4 max-w-[1360px] px-4 sm:mt-5 sm:px-6"
    >
      <div
        className="marquee-viewport relative overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white py-2 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] transition-colors duration-200 dark:border-[#242430] dark:bg-[#14141C]"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onPointerDown={() => setIsPaused(true)}
        onPointerUp={() => setIsPaused(false)}
        onPointerCancel={() => setIsPaused(false)}
        onPointerLeave={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        onTouchCancel={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
      >
        {/* Crisp edge fade for both light & dark modes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-white to-transparent sm:w-14 dark:from-[#14141C]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-white to-transparent sm:w-14 dark:from-[#14141C]"
        />

        <div
          className={`marquee-track${isPaused ? ' marquee-paused' : ''}`}
          data-testid="marquee-track"
          data-paused={isPaused ? 'true' : 'false'}
        >
          {renderItems('loop-a', false)}
          {renderItems('loop-b', true)}
        </div>
      </div>
    </section>
  );
};
