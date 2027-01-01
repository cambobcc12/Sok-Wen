import React, { useId } from 'react';
import { Check, Snowflake } from 'lucide-react';
import {
  formatUsd,
  getEffectiveDiscountPercent,
  type TopUpPackage,
} from '../utils/storeLogic';
import { resolveAssetUrl } from '../utils/assetUrls';
import { computeProPlanCoins } from '../utils/authHelpers';

interface FrostCapSvgProps {
  variant?: 'panel' | 'row';
  className?: string;
}

/**
 * Lightweight translucent ice & frost crest draped softly over the top edge of
 * Pro App cards (pure vector fill, zero GPU drop-shadow filters for smooth 60fps scroll).
 */
export const FrostCapSvg: React.FC<FrostCapSvgProps> = ({
  variant = 'panel',
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `frost-grad-${uid}`;

  if (variant === 'row') {
    return (
      <svg
        viewBox="0 0 420 20"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none select-none ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="60%" stopColor="#E0F2FE" stopOpacity="0.86" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.48" />
          </linearGradient>
        </defs>
        <path
          d="M0,9 Q30,1 62,7 Q96,13 132,5 Q172,-1 212,7 Q250,13 288,6 Q326,0 366,7 Q396,12 420,8 L420,14 Q404,17 394,13 Q382,19 370,13 Q346,16 322,12 Q296,19 282,12 Q250,16 218,12 Q188,18 176,12 Q142,16 108,12 Q80,18 68,12 Q40,16 18,12 L0,13 Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 600 26"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="55%" stopColor="#E0F2FE" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.38" />
        </linearGradient>
      </defs>
      <path
        d="M0,11 Q42,1 86,7 Q128,13 172,5 Q220,-1 268,8 Q314,15 360,6 Q410,0 458,8 Q502,14 548,6 Q576,2 600,9 L600,15 Q580,18 566,14 Q546,22 532,14 Q504,18 476,13 Q446,23 434,13 Q400,18 366,13 Q334,24 320,13 Q284,18 248,13 Q214,22 200,13 Q162,18 124,13 Q92,22 78,13 Q44,18 18,13 L0,15 Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};

interface ProAppIcePackageListProps {
  packages: TopUpPackage[];
  selectedPackageId: string;
  productDiscountPercent?: number;
  inStock: boolean;
  isKm: boolean;
  onSelect: (pkgId: string) => void;
}

/**
 * Crisp, compact, sharp-cornered Pro Apps duration grid.
 * Shows 2 compact cards per row on mobile/tablet and up to 3 on wide desktop
 * so shoppers see every duration at a glance with minimal scrolling and zero lag.
 * Never renders default diamond icons inside Pro App buttons.
 */
export const ProAppIcePackageList: React.FC<ProAppIcePackageListProps> = ({
  packages,
  selectedPackageId,
  productDiscountPercent,
  inStock,
  isKm,
  onSelect,
}) => {
  const useSingleColumn = packages.length === 1;

  return (
    <div
      data-testid="pro-app-ice-selector"
      className="pro-frost-panel mt-2 rounded-[10px] p-2 pt-3.5 sm:mt-2.5 sm:p-3 sm:pt-4"
    >
      {/* Subtle sculpted frost lip along the top rim */}
      <FrostCapSvg
        variant="panel"
        className="absolute -top-[7px] left-3 right-3 z-10 h-[14px] w-[calc(100%-24px)]"
      />

      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#0B3B8C] sm:text-[13px] dark:text-sky-200">
          <Snowflake className="h-3.5 w-3.5 shrink-0 text-[#1D63ED] dark:text-sky-300" aria-hidden="true" />
          <span>{isKm ? 'ជ្រើសរើសរយៈពេល Pro' : 'Select Duration'}</span>
        </div>
        <span className="shrink-0 whitespace-nowrap text-[10.5px] font-semibold text-[#527A94] tabular-nums dark:text-sky-300/80">
          {isKm ? `${packages.length} ជម្រើស` : `${packages.length} plans`}
        </span>
      </div>

      <div
        className={
          useSingleColumn
            ? 'grid grid-cols-1 gap-2'
            : 'grid grid-cols-2 gap-1.5 sm:gap-2'
        }
        role="radiogroup"
        aria-label={isKm ? 'ជម្រើសរយៈពេល Pro' : 'Pro Duration Plans'}
      >
        {packages.map((pkg) => {
          const active = pkg.id === selectedPackageId;
          const pct = getEffectiveDiscountPercent(
            pkg.priceUsd,
            pkg.originalPriceUsd,
            pkg.discountPercent ?? productDiscountPercent,
          );
          const coinsEarned = computeProPlanCoins(pkg.priceUsd);
          const customIcon =
            pkg.iconUrl && pkg.iconUrl.trim().length > 0
              ? resolveAssetUrl(pkg.iconUrl.trim()) ?? pkg.iconUrl.trim()
              : null;

          return (
            <button
              key={pkg.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`pro-ice-row-${pkg.id}`}
              onClick={() => onSelect(pkg.id)}
              className={`group relative flex h-full min-h-[76px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-[8px] px-2.5 py-2 text-left transition-[transform,border-color,background-color] duration-150 ease-out active:scale-[0.985] sm:min-h-[82px] sm:px-3 sm:py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D63ED] ${
                active
                  ? 'border-2 border-[#1D63ED] bg-[#F0F7FF] dark:border-[#38BDF8] dark:bg-[#12243B]'
                  : 'border border-[#CFE0EE] bg-white hover:border-[#60A5FA] hover:bg-[#F8FCFF] dark:border-sky-400/20 dark:bg-[#161923] dark:hover:border-sky-400/45'
              }`}
            >
              {/* Top corner active check */}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-0 flex h-[18px] w-[18px] items-center justify-center rounded-bl-[6px] bg-[#1D63ED] text-white dark:bg-[#38BDF8] dark:text-[#082032]"
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              )}

              {/* Compact sharp corner micro-tags (inline — never eats vertical gap space) */}
              <div className="w-full space-y-1">
                {(pct > 0 || coinsEarned > 0 || pkg.popular) && (
                  <div className="flex flex-wrap items-center gap-1 pr-4">
                    {pct > 0 && (
                      <span className="inline-flex items-center rounded-[4px] bg-[#DC2626] px-1.5 py-[2px] text-[9px] font-black leading-none text-white tabular-nums sm:text-[9.5px]">
                        -{pct}%
                      </span>
                    )}
                    {coinsEarned > 0 && (
                      <span className="inline-flex items-center rounded-[4px] bg-[#1D4ED8] px-1.5 py-[2px] text-[9px] font-bold leading-none text-white tabular-nums sm:text-[9.5px]">
                        +{coinsEarned} {isKm ? 'កាក់' : 'pts'}
                      </span>
                    )}
                    {pkg.popular && (
                      <span className="inline-flex items-center rounded-[4px] bg-[#D81B68] px-1.5 py-[2px] text-[9px] font-bold leading-none text-white sm:text-[9.5px]">
                        {isKm ? 'ពេញនិយម' : 'HOT'}
                      </span>
                    )}
                  </div>
                )}

                {/* Title + optional custom icon */}
                <div className="flex items-start gap-1.5 pr-3">
                  {customIcon && (
                    <img
                      src={customIcon}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="mt-0.5 h-5 w-5 shrink-0 rounded-[4px] object-contain sm:h-6 sm:w-6"
                    />
                  )}
                  <span
                    className={`line-clamp-2 font-cute text-[12px] font-extrabold leading-[1.25] break-words sm:text-[13px] ${
                      active
                        ? 'text-[#0B2E7A] dark:text-white'
                        : 'text-[#0F357A] group-hover:text-[#0B2E7A] dark:text-sky-100 dark:group-hover:text-white'
                    }`}
                  >
                    {pkg.label}
                  </span>
                </div>
              </div>

              {/* Bottom row: inline bold crimson sale price + strikethrough + stock */}
              <div className="mt-1.5 flex w-full flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5 border-t border-[#E6EEF6] pt-1.5 dark:border-white/8">
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-[14.5px] font-black leading-none text-[#DC2626] tabular-nums sm:text-[16px] dark:text-[#fb7185]">
                    {formatUsd(pkg.priceUsd)}
                  </span>
                  {pkg.originalPriceUsd && pkg.originalPriceUsd > pkg.priceUsd && (
                    <span className="font-display text-[10.5px] font-semibold leading-none text-[#94A3B8] line-through tabular-nums sm:text-[11px] dark:text-zinc-500">
                      {formatUsd(pkg.originalPriceUsd)}
                    </span>
                  )}
                </div>

                <span
                  className={`inline-flex items-center gap-0.5 text-[9.5px] font-bold leading-none whitespace-nowrap sm:text-[10px] ${
                    inStock
                      ? 'text-[#0D8A57] dark:text-emerald-400'
                      : 'text-[#B91C1C] dark:text-red-400'
                  }`}
                >
                  {inStock && <Check className="h-2.5 w-2.5 shrink-0 stroke-[3]" aria-hidden="true" />}
                  <span>
                    {inStock
                      ? isKm ? 'មានស្តុក' : 'In Stock'
                      : isKm ? 'អស់ស្តុក' : 'Out'}
                  </span>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
