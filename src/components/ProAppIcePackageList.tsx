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
 * Sculpted translucent ice & frost crest draped softly over the top edge of
 * Pro App cards and selected duration rows.
 */
export const FrostCapSvg: React.FC<FrostCapSvgProps> = ({
  variant = 'panel',
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `frost-grad-${uid}`;
  const glazeId = `frost-glaze-${uid}`;

  if (variant === 'row') {
    return (
      <svg
        viewBox="0 0 420 26"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none select-none ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="52%" stopColor="#E0F2FE" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.58" />
          </linearGradient>
          <linearGradient id={glazeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        {/* Main sculpted snow/ice drift lip */}
        <path
          d="M0,10 Q28,0 58,7 Q84,13 114,5 Q150,-1 186,8 Q216,15 248,6 Q284,-1 322,7 Q352,14 382,5 Q404,0 420,9 L420,16 Q408,19 402,14 Q395,24 388,14 Q376,18 364,13 Q348,22 338,14 Q316,19 294,13 Q272,25 262,14 Q236,18 214,13 Q192,23 182,13 Q156,19 130,13 Q106,24 96,13 Q70,18 46,13 Q28,22 20,14 Q8,17 0,14 Z"
          fill={`url(#${gradId})`}
        />
        {/* Glossy specular top highlight */}
        <path
          d="M12,6 Q46,1 80,6 Q116,10 152,4 Q190,0 232,7 Q274,11 312,4 Q354,1 404,6"
          fill="none"
          stroke={`url(#${glazeId})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Delicate ice droplets */}
        <ellipse cx="96" cy="21" rx="2.2" ry="3.2" fill="#E0F2FE" opacity="0.82" />
        <ellipse cx="262" cy="21.5" rx="2.4" ry="3.5" fill="#E0F2FE" opacity="0.78" />
        <ellipse cx="388" cy="20.5" rx="2" ry="2.8" fill="#E0F2FE" opacity="0.76" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 600 34"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="48%" stopColor="#E0F2FE" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.46" />
        </linearGradient>
        <linearGradient id={glazeId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
          <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="70%" stopColor="#E0F2FE" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      {/* Thick glacier snow crest */}
      <path
        d="M0,14 Q36,0 74,8 Q106,16 146,6 Q188,-2 232,9 Q268,18 310,7 Q354,-1 398,10 Q436,18 478,7 Q518,0 560,9 Q582,13 600,10 L600,19 Q584,22 574,17 Q562,28 552,17 Q532,22 512,17 Q492,31 482,17 Q454,23 426,16 Q400,29 390,17 Q360,22 332,16 Q304,33 292,17 Q260,23 228,16 Q198,28 186,17 Q152,23 122,16 Q94,30 82,17 Q52,23 26,17 Q10,21 0,18 Z"
        fill={`url(#${gradId})`}
      />
      {/* Crystalline highlight curve */}
      <path
        d="M14,8 Q62,1 112,7 Q166,13 218,5 Q272,0 326,8 Q382,14 436,5 Q494,0 552,7 Q574,9 590,7"
        fill="none"
        stroke={`url(#${glazeId})`}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Subtle hanging icicle pearls */}
      <ellipse cx="82" cy="27" rx="2.6" ry="4" fill="#E0F2FE" opacity="0.86" />
      <ellipse cx="186" cy="25" rx="2.4" ry="3.6" fill="#E0F2FE" opacity="0.8" />
      <ellipse cx="292" cy="29" rx="2.8" ry="4.4" fill="#E0F2FE" opacity="0.88" />
      <ellipse cx="390" cy="26" rx="2.3" ry="3.4" fill="#E0F2FE" opacity="0.8" />
      <ellipse cx="482" cy="28" rx="2.6" ry="4.1" fill="#E0F2FE" opacity="0.84" />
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
 * Distinct Sakura Frosted Ice horizontal duration selector exclusively for Pro Apps.
 * - Compact horizontal selection cards with floating top-edge discount (-XX% OFF) and real reward coins (+X coins) chips
 * - Sculpted frosted ice crest draped over the top rim of the deck and active row
 * - Never renders default diamond icons inside Pro App buttons
 */
export const ProAppIcePackageList: React.FC<ProAppIcePackageListProps> = ({
  packages,
  selectedPackageId,
  productDiscountPercent,
  inStock,
  isKm,
  onSelect,
}) => {
  return (
    <div
      data-testid="pro-app-ice-selector"
      className="pro-frost-panel mt-3 overflow-visible rounded-[22px] p-3 pt-5.5 sm:p-4 sm:pt-6.5"
    >
      {/* Draped sculpted ice crest resting cleanly across the top rounded rim */}
      <FrostCapSvg
        variant="panel"
        className="absolute -top-[12px] left-5 right-5 z-20 h-[22px] w-[calc(100%-40px)] drop-shadow-[0_4px_6px_rgba(56,189,248,0.3)] sm:-top-[14px] sm:h-[26px]"
      />

      <div className="mb-3.5 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0B3B8C] dark:text-sky-200">
          <Snowflake className="pro-crystal-float h-3.5 w-3.5 shrink-0 text-[#1D63ED] dark:text-sky-300" aria-hidden="true" />
          <span>
            {isKm ? 'ជ្រើសរើសរយៈពេល Pro :' : 'Select Duration:'}
          </span>
        </div>
        <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[#527A94] tabular-nums dark:text-sky-300/80">
          {isKm ? `${packages.length} ជម្រើស` : `${packages.length} plans`}
        </span>
      </div>

      <div className="space-y-4" role="radiogroup" aria-label={isKm ? 'ជម្រើសរយៈពេល Pro' : 'Pro Duration Plans'}>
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
              className={`group relative flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 pt-3.5 pb-2.5 text-left transition-all duration-150 sm:min-h-[68px] sm:rounded-2xl sm:px-4.5 sm:pt-4 sm:pb-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D63ED] ${
                active
                  ? 'border-2 border-[#1D63ED] bg-gradient-to-r from-[#F0F7FF] via-white to-[#FFF4F8] shadow-[0_10px_24px_-12px_rgba(29,99,237,0.45)] dark:border-[#38BDF8] dark:from-[#122238] dark:via-[#161926] dark:to-[#241624]'
                  : 'border border-[#CFE5F5] bg-white/95 shadow-[0_3px_10px_-6px_rgba(12,74,110,0.16)] hover:border-[#60A5FA] hover:bg-[#F8FCFF] dark:border-sky-400/20 dark:bg-[#161822]/90 dark:hover:border-sky-400/45'
              }`}
            >
              {/* Floating top-edge pills straddling the card border (discount + honest reward coins) */}
              {(pct > 0 || coinsEarned > 0 || pkg.popular) && (
                <div className="pointer-events-none absolute -top-2.5 left-3 z-30 flex items-center gap-1.5 sm:left-3.5">
                  {pct > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#DC2626] px-2 py-0.5 text-[9.5px] font-black tracking-wide text-white shadow-[0_2px_6px_-1px_rgba(220,38,38,0.5)] tabular-nums sm:text-[10px]">
                      -{pct}% OFF
                    </span>
                  )}
                  {coinsEarned > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#1D4ED8] px-2 py-0.5 text-[9.5px] font-extrabold text-white shadow-[0_2px_6px_-1px_rgba(29,78,216,0.45)] tabular-nums sm:text-[10px]">
                      +{coinsEarned} {isKm ? 'កាក់' : 'coins'}
                    </span>
                  )}
                  {pkg.popular && pct <= 0 && (
                    <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#FF4D94] to-[#D81B68] px-2 py-0.5 text-[9.5px] font-extrabold text-white shadow-[0_2px_6px_-1px_rgba(216,27,104,0.45)] sm:text-[10px]">
                      {isKm ? 'ពេញនិយម' : 'Popular'}
                    </span>
                  )}
                </div>
              )}

              {/* Delicate sculpted frost accent on the right half of the active card rim */}
              {active && (
                <>
                  <FrostCapSvg
                    variant="row"
                    className="absolute -top-[9px] right-4 z-20 h-[16px] w-[112px] drop-shadow-[0_2px_5px_rgba(56,189,248,0.34)] sm:w-[148px]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px] sm:rounded-[14px]"
                  >
                    <span className="pro-frost-sheen absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/65 to-transparent dark:via-sky-200/18" />
                  </span>
                </>
              )}

              {/* Left: Optional custom uploaded icon + Bold Plan Title + Green In Stock */}
              <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
                {customIcon && (
                  <img
                    src={customIcon}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded-lg object-contain sm:h-9 sm:w-9"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span
                      className={`font-cute text-[13.5px] font-extrabold leading-snug break-words sm:text-[15px] ${
                        active
                          ? 'text-[#0B2E7A] dark:text-white'
                          : 'text-[#0E3F99] group-hover:text-[#0B2E7A] dark:text-sky-100 dark:group-hover:text-white'
                      }`}
                    >
                      {pkg.label}
                    </span>
                    {pkg.popular && pct > 0 && (
                      <span className="text-[10px] font-bold text-[#C9145C] dark:text-[#ff70ab]">
                        · {isKm ? 'ពេញនិយម' : 'Popular'}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold leading-snug sm:text-[11.5px]">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        inStock
                          ? 'text-[#0D8A57] dark:text-emerald-400'
                          : 'text-[#B91C1C] dark:text-red-400'
                      }`}
                    >
                      {inStock && <Check className="h-3 w-3 shrink-0 stroke-[3]" aria-hidden="true" />}
                      <span>
                        {inStock
                          ? isKm ? 'មានស្តុក' : 'In Stock'
                          : isKm ? 'អស់ស្តុក' : 'Out of Stock'}
                      </span>
                    </span>
                    {pkg.bonus && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-zinc-600">·</span>
                        <span className="truncate font-medium text-[#527A94] dark:text-zinc-400">{pkg.bonus}</span>
                      </>
                    )}
                    {pkg.months && pkg.months > 0 && !pkg.bonus && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-zinc-600">·</span>
                        <span className="font-medium text-[#527A94] dark:text-zinc-400">
                          {isKm ? `${pkg.months} ខែ` : `${pkg.months} ${pkg.months === 1 ? 'mo' : 'mos'}`}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Horizontal inline bold crimson sale price + gray strikethrough original price */}
              <div className="relative z-10 flex shrink-0 items-baseline gap-1.5 sm:gap-2">
                <span className="font-display text-[17px] font-black leading-none text-[#DC2626] tabular-nums sm:text-[19px] dark:text-[#fb7185]">
                  {formatUsd(pkg.priceUsd)}
                </span>
                {pkg.originalPriceUsd && pkg.originalPriceUsd > pkg.priceUsd && (
                  <span className="font-display text-[11.5px] font-semibold leading-none text-[#94A3B8] line-through tabular-nums sm:text-[12.5px] dark:text-zinc-500">
                    {formatUsd(pkg.originalPriceUsd)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
