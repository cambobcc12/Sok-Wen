import React from 'react';
import type { Translations } from '../lib/i18n';
import { formatUsd, getStartingPrice, type ProductItem } from '../utils/storeLogic';
import { ProductArtwork } from './ProductArtwork';

interface SeamlessMarqueeProps {
  products: ProductItem[];
  t: Translations;
  onSelectProduct: (product: ProductItem) => void;
}

/**
 * Seamless, continuous horizontal scrolling strip of products.
 * Two identical groups sit side-by-side inside a track animated from 0% to -50%
 * so there is ZERO gap or break between loops.
 */
export const SeamlessMarquee: React.FC<SeamlessMarqueeProps> = ({
  products,
  t,
  onSelectProduct,
}) => {
  const renderItems = (prefix: string, ariaHidden?: boolean) => (
    <div
      className="flex shrink-0 items-stretch gap-2 pr-2 sm:gap-2.5 sm:pr-2.5"
      aria-hidden={ariaHidden}
    >
      {products.map((product) => {
        const minPrice = getStartingPrice(product);
        const isOut = product.stockStatus === 'out_of_stock';
        return (
          <button
            key={`${prefix}-${product.id}`}
            type="button"
            tabIndex={ariaHidden ? -1 : 0}
            onClick={() => onSelectProduct(product)}
            className="group flex w-[166px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-[#F3C8DB] bg-white p-1.5 text-left shadow-[0_4px_12px_-10px_rgba(179,18,83,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E589B3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] sm:w-[192px] sm:p-2"
          >
            <div className="h-9 w-10 shrink-0 overflow-hidden rounded-lg border border-[#F8DCE8] sm:h-10 sm:w-11">
              <ProductArtwork product={product} compact muted={isOut} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-semibold text-[#2A1121] sm:text-xs">
                {product.title}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#7B4D66]">
                <span className="font-display font-bold tabular-nums text-[#C9145C]">
                  {formatUsd(minPrice)}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`truncate ${isOut ? 'text-[#8C4A5E]' : 'text-[#0E7250]'}`}>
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
      className="relative overflow-hidden border-y border-[#F3C8DB] bg-gradient-to-r from-[#FFF0F6] via-[#FFF8FB] to-[#FFF0F6] py-2"
    >
      <div className="marquee-viewport relative overflow-hidden">
        {/* Soft fade edges so products glide gracefully without hard clipping */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#FFF0F6] to-transparent sm:w-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#FFF0F6] to-transparent sm:w-20"
        />

        <div className="marquee-track" data-testid="marquee-track">
          {renderItems('loop-a', false)}
          {renderItems('loop-b', true)}
        </div>
      </div>
    </section>
  );
};
