import React from 'react';
import { Crown } from 'lucide-react';
import {
  getPackageBadgeLabel,
  isVipCardKind,
  type PackageVisualKind,
} from '../utils/platformAnalytics';
import { resolveAssetUrl } from '../utils/assetUrls';

const DEFAULT_PACKAGE_ART: Partial<Record<PackageVisualKind, string>> = {
  diamond: '/assets/pkg-icons/diamond.png',
  weekly_vip: '/assets/pkg-icons/vip-weekly.png',
  monthly_vip: '/assets/pkg-icons/vip-monthly.png',
  level_up: '/assets/pkg-icons/vip-levelup.png',
  vip_card: '/assets/pkg-icons/vip-gold.png',
};

export function getPackageArtSrc(
  kind: PackageVisualKind,
  customIconUrl?: string,
): string | null {
  if (customIconUrl && customIconUrl.trim().length > 0) {
    const trimmed = customIconUrl.trim();
    if (trimmed.startsWith('data:image/')) return trimmed;
    return resolveAssetUrl(trimmed) ?? trimmed;
  }
  return DEFAULT_PACKAGE_ART[kind] ?? null;
}

interface PackageArtIconProps {
  kind: PackageVisualKind;
  customIconUrl?: string;
  alt?: string;
  className?: string;
}

/**
 * Displays a crisp transparent-background photorealistic 3D diamond or VIP card image,
 * or the admin's custom background-removed uploaded icon.
 */
export const PackageArtIcon: React.FC<PackageArtIconProps> = ({
  kind,
  customIconUrl,
  alt = '',
  className,
}) => {
  const src = getPackageArtSrc(kind, customIconUrl);
  if (!src) return null;

  const isVip = isVipCardKind(kind);
  const defaultSize = customIconUrl
    ? 'h-11 w-11 sm:h-12 sm:w-12'
    : isVip
      ? 'h-11 w-[56px] sm:h-12 sm:w-[64px]'
      : 'h-10 w-10 sm:h-11 sm:w-11';

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`shrink-0 select-none object-contain drop-shadow-[0_4px_8px_rgba(15,23,42,0.28)] ${className ?? defaultSize}`}
    />
  );
};

/** Compact metallic ribbon pill badge for VIP Membership Cards. */
export const VipCardPillBadge: React.FC<{ kind: PackageVisualKind; isKm: boolean }> = ({
  kind,
  isKm,
}) => {
  if (!isVipCardKind(kind)) return null;
  const label = getPackageBadgeLabel(kind, isKm);
  if (!label) return null;

  const style =
    kind === 'monthly_vip'
      ? 'bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] text-[#FEF08A] ring-[#FDE047]/65'
      : kind === 'level_up'
        ? 'bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white ring-[#7DD3FC]/70'
        : kind === 'weekly_vip'
          ? 'bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] text-[#FEF08A] ring-[#FDE047]/70'
          : 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#92400E] text-[#FEF9C3] ring-[#FDE047]/75';

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none tracking-tight whitespace-nowrap ring-1 shadow-xs ${style}`}
    >
      <Crown className="h-2.5 w-2.5 shrink-0 fill-current" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
