import React, { useMemo } from 'react';
import { Check, Flame, Sparkles } from 'lucide-react';
import {
  formatUsd,
  getEffectiveDiscountPercent,
  type TopUpPackage,
} from '../utils/storeLogic';
import { isVipCardKind, resolvePackageKind } from '../utils/platformAnalytics';
import { PackageArtIcon, VipCardPillBadge } from './PackageBadgeIcons';

export type IceTone = 'white' | 'red' | 'blue';

interface RedIceShatterCardProps {
  pkg: TopUpPackage;
  productDiscountPercent?: number;
  active: boolean;
  shattered?: boolean;
  isKm: boolean;
  tone?: IceTone;
  snowEnabled?: boolean;
  showSnowCap?: boolean;
  reserveIconSlot?: boolean;
  requireShatter?: boolean;
  onShatterAndSelect: (pkgId: string) => void;
}

/**
 * Clean, modern, uniform package selection button used across both
 * Special/Promo and Regular package grids.
 */
export const RedIceShatterCard: React.FC<RedIceShatterCardProps> = ({
  pkg,
  productDiscountPercent,
  active,
  isKm,
  tone = 'white',
  showSnowCap = false,
  reserveIconSlot = false,
  onShatterAndSelect,
}) => {
  const pkgKind = useMemo(
    () => resolvePackageKind(pkg),
    [pkg.label, pkg.bonus, pkg.isVipCard],
  );
  const isVipCard = isVipCardKind(pkgKind);

  const pct = useMemo(
    () =>
      getEffectiveDiscountPercent(
        pkg.priceUsd,
        pkg.originalPriceUsd,
        pkg.discountPercent ?? productDiscountPercent,
      ),
    [pkg.priceUsd, pkg.originalPriceUsd, pkg.discountPercent, productDiscountPercent],
  );

  const isFeaturedTone = tone === 'blue' || tone === 'red' || showSnowCap;

  const surfaceClass = active
    ? 'border-[#D81B68] bg-gradient-to-b from-[#FFF2F7] to-[#FFE5F0] ring-2 ring-[#D81B68]/80 shadow-[0_10px_22px_-12px_rgba(216,27,104,0.45)] dark:border-[#ff4d94] dark:from-[#301625] dark:to-[#22121d] dark:ring-[#ff4d94]/70'
    : isVipCard
      ? 'border-[#F59E0B] bg-gradient-to-b from-[#FFFDF2] to-[#FFF6DA] ring-1 ring-[#F59E0B]/50 hover:border-[#D97706] hover:-translate-y-0.5 hover:shadow-md dark:border-amber-500/70 dark:from-[#261f11] dark:to-[#1d1810]'
      : isFeaturedTone
        ? 'border-[#F3B7D0] bg-gradient-to-b from-[#FFF7FA] to-white hover:border-[#D81B68] hover:-translate-y-0.5 hover:shadow-md dark:border-pink-500/35 dark:from-[#241621] dark:to-[#191722] dark:hover:border-[#ff4d94]'
        : 'border-[#E8D7DF] bg-white hover:border-[#D81B68]/80 hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-700/80 dark:bg-[#1b1b25] dark:hover:border-[#ff4d94]';

  const labelColor = isVipCard
    ? 'text-[#78350F] dark:text-amber-100'
    : 'text-[#2A1121] dark:text-zinc-100';

  const priceColor = isFeaturedTone
    ? 'text-[#C9145C] dark:text-[#ff70ab]'
    : 'text-[#C9145C] dark:text-[#ff70ab]';

  const subTextColor = isFeaturedTone
    ? 'text-[#9B134C] dark:text-pink-300'
    : 'text-[#8C1D4E] dark:text-zinc-400';

  const badgeBg =
    pct > 0
      ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C]'
      : isVipCard
        ? 'bg-gradient-to-r from-[#D97706] to-[#B45309]'
        : 'bg-gradient-to-r from-[#D81B68] to-[#A21CAF]';

  const hasArtIcon = isVipCard || pkgKind === 'diamond' || Boolean(pkg.iconUrl);
  const showTopBadge = pct > 0 || isVipCard || isFeaturedTone;

  return (
    <button
      type="button"
      onClick={() => onShatterAndSelect(pkg.id)}
      data-testid={`special-ice-card-${pkg.id}`}
      data-package-kind={pkgKind}
      className={`relative flex h-full min-h-[144px] w-full cursor-pointer flex-col items-start justify-between rounded-2xl border p-3 text-left transition-all duration-150 sm:min-h-[152px] sm:p-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D81B68] ${surfaceClass}`}
    >
      {/* Top icon & badge / active check row */}
      <div className="flex w-full flex-col gap-1.5">
        {(hasArtIcon || reserveIconSlot || showTopBadge || active) && (
          <div
            className={`flex w-full items-start justify-between gap-2 ${
              hasArtIcon || reserveIconSlot ? 'min-h-[44px] sm:min-h-[48px]' : 'min-h-[22px]'
            }`}
          >
            {hasArtIcon ? (
              <PackageArtIcon kind={pkgKind} customIconUrl={pkg.iconUrl} />
            ) : (
              <span className="h-5" aria-hidden="true" />
            )}
            {active ? (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D81B68] text-white shadow-xs">
                <Check className="h-3 w-3" />
              </span>
            ) : showTopBadge ? (
              <span
                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-cute text-[10.5px] font-bold text-white shadow-xs ${badgeBg}`}
              >
                {pct > 0 ? (
                  <Flame className="h-2.5 w-2.5" />
                ) : (
                  <Sparkles className="h-2.5 w-2.5" />
                )}
                <span>
                  {pct > 0
                    ? `-${pct}%`
                    : isVipCard
                      ? 'VIP'
                      : isKm
                        ? 'ពិសេស'
                        : 'HOT'}
                </span>
              </span>
            ) : (
              <span className="h-5" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="w-full min-w-0">
          {isVipCard && (
            <div className="mb-1">
              <VipCardPillBadge kind={pkgKind} isKm={isKm} />
            </div>
          )}
          <span
            className={`block min-h-[2.64em] min-w-0 line-clamp-2 font-cute text-[14.5px] font-black leading-[1.32] break-words sm:text-[15.5px] ${labelColor}`}
          >
            {pkg.label}
          </span>
        </div>
      </div>

      {/* Price area — always visible immediately, crisp & aligned */}
      <div className="mt-2 w-full">
        <div className="flex min-h-[16px] items-center justify-between gap-1">
          {pkg.bonus ? (
            <span className={`truncate font-cute text-[11.5px] font-bold ${subTextColor}`}>
              {pkg.bonus}
            </span>
          ) : isFeaturedTone ? (
            <span className={`inline-flex items-center gap-0.5 truncate font-cute text-[11px] font-bold ${subTextColor}`}>
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="truncate">{isKm ? 'តម្លៃពិសេស' : 'Special Price'}</span>
            </span>
          ) : (
            <span className="h-4" aria-hidden="true" />
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <span
            className={`font-cute text-[18px] font-black tabular-nums leading-none sm:text-[20px] ${priceColor}`}
          >
            {formatUsd(pkg.priceUsd)}
          </span>
          {pkg.originalPriceUsd && (
            <span className="font-cute text-[11.5px] font-semibold tabular-nums text-[#8E6A7D] line-through dark:text-zinc-500 sm:text-[12px]">
              {formatUsd(pkg.originalPriceUsd)}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
