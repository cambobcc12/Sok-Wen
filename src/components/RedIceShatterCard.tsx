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
  suppressDiamondIcon?: boolean;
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
  suppressDiamondIcon = false,
  onShatterAndSelect,
}) => {
  const pkgKind = useMemo(
    () => resolvePackageKind(pkg, suppressDiamondIcon ? 'pro_apps' : undefined),
    [pkg.label, pkg.bonus, pkg.isVipCard, suppressDiamondIcon],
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
    ? 'border-[#0052CC] bg-gradient-to-b from-[#F1F5F9] to-[#DBEAFE] ring-2 ring-[#0052CC]/80 shadow-[0_10px_22px_-12px_rgba(0, 102, 255,0.45)] dark:border-[#0066FF] dark:from-[#132136] dark:to-[#0F172A] dark:ring-[#0066FF]/70'
    : isVipCard
      ? 'border-[#F59E0B] bg-gradient-to-b from-[#FFFDF2] to-[#FFF6DA] ring-1 ring-[#F59E0B]/50 hover:border-[#D97706] hover:-translate-y-0.5 hover:shadow-md dark:border-amber-500/70 dark:from-[#261f11] dark:to-[#1d1810]'
      : isFeaturedTone
        ? 'border-[#BFDBFE] bg-gradient-to-b from-[#F8FAFC] to-white hover:border-[#0052CC] hover:-translate-y-0.5 hover:shadow-md dark:border-blue-500/35 dark:from-[#111827] dark:to-[#191722] dark:hover:border-[#0066FF]'
        : 'border-[#E5E7EB] bg-white hover:border-[#0052CC]/80 hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-700/80 dark:bg-[#1b1b25] dark:hover:border-[#0066FF]';

  const labelColor = isVipCard
    ? 'text-[#78350F] dark:text-amber-100'
    : 'text-[#0F172A] dark:text-zinc-100';

  const priceColor = isFeaturedTone
    ? 'text-[#0052CC] dark:text-[#60A5FA]'
    : 'text-[#0052CC] dark:text-[#60A5FA]';

  const subTextColor = isFeaturedTone
    ? 'text-[#1E40AF] dark:text-blue-300'
    : 'text-[#1E40AF] dark:text-zinc-400';

  const badgeBg =
    pct > 0
      ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C]'
      : isVipCard
        ? 'bg-gradient-to-r from-[#D97706] to-[#B45309]'
        : 'bg-gradient-to-r from-[#0052CC] to-[#A21CAF]';

  const hasArtIcon = isVipCard || pkgKind === 'diamond' || Boolean(pkg.iconUrl);
  const showTopBadge = pct > 0 || isVipCard || isFeaturedTone;

  return (
    <button
      type="button"
      onClick={() => onShatterAndSelect(pkg.id)}
      data-testid={`special-ice-card-${pkg.id}`}
      data-package-kind={pkgKind}
      className={`relative flex h-full min-h-[76px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-2 text-left transition-all duration-150 sm:min-h-[84px] sm:rounded-2xl sm:p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0052CC] ${surfaceClass}`}
    >
      {/* Compact top-right corner discount / VIP / check indicator */}
      {active ? (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0052CC] text-white shadow-xs"
        >
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      ) : showTopBadge ? (
        <span
          className={`absolute top-0 right-0 inline-flex items-center gap-0.5 rounded-bl-lg px-1.5 py-0.5 font-cute text-[9px] font-bold leading-none text-white shadow-xs sm:text-[9.5px] ${badgeBg}`}
        >
          {pct > 0 ? (
            <Flame className="h-2 w-2" />
          ) : (
            <Sparkles className="h-2 w-2" />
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
      ) : null}

      {/* Top row: compact icon inline beside label */}
      <div className="flex w-full items-center gap-1.5 pr-4 sm:gap-2 sm:pr-5">
        {hasArtIcon ? (
          <PackageArtIcon
            kind={pkgKind}
            customIconUrl={pkg.iconUrl}
            className={
              isVipCard
                ? 'h-7 w-[36px] shrink-0 object-contain sm:h-8 sm:w-[42px]'
                : 'h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8'
            }
          />
        ) : reserveIconSlot ? (
          <span className="h-7 w-1 shrink-0" aria-hidden="true" />
        ) : null}
        <div className="min-w-0 flex-1">
          {isVipCard && (
            <div className="mb-0.5">
              <VipCardPillBadge kind={pkgKind} isKm={isKm} />
            </div>
          )}
          <span
            className={`block line-clamp-2 font-cute text-[11.5px] font-extrabold leading-[1.22] break-words sm:text-[12.5px] ${labelColor}`}
          >
            {pkg.label}
          </span>
        </div>
      </div>

      {/* Bottom row: crisp compact price + optional bonus */}
      <div className="mt-1.5 flex w-full items-baseline justify-between gap-1.5 border-t border-black/[0.05] pt-1.5 dark:border-white/[0.06]">
        <div className="flex min-w-0 flex-wrap items-baseline gap-1">
          <span
            className={`font-cute text-[13.5px] font-black tabular-nums leading-none sm:text-[15px] ${priceColor}`}
          >
            {formatUsd(pkg.priceUsd)}
          </span>
          {pkg.originalPriceUsd && (
            <span className="font-cute text-[10px] font-semibold tabular-nums leading-none text-[#64748B] line-through dark:text-zinc-500 sm:text-[10.5px]">
              {formatUsd(pkg.originalPriceUsd)}
            </span>
          )}
        </div>
        {pkg.bonus && (
          <span className={`max-w-[52%] truncate font-cute text-[9.5px] font-bold leading-none sm:text-[10px] ${subTextColor}`}>
            {pkg.bonus}
          </span>
        )}
      </div>
    </button>
  );
};

