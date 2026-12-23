import React from 'react';
import { getPackageBadgeLabel, isVipCardKind, type PackageVisualKind } from '../utils/platformAnalytics';

interface IconProps {
  className?: string;
}

/** Miniature 3D Gold & Crimson VIP Membership Card artwork (Weekly / Monthly / VIP / Level Up). */
export const VipCardArtIcon: React.FC<{ kind: PackageVisualKind; className?: string }> = ({
  kind,
  className = 'h-9 w-12',
}) => {
  const palette =
    kind === 'monthly_vip'
      ? { top: '#7C3AED', bottom: '#4C1D95', rim: '#FDE047', tag: '30D', tagBg: '#F59E0B', tagText: '#451A03' }
      : kind === 'level_up'
        ? { top: '#0284C7', bottom: '#0C4A6E', rim: '#7DD3FC', tag: 'LVL', tagBg: '#38BDF8', tagText: '#082F49' }
        : kind === 'weekly_vip'
          ? { top: '#E11D48', bottom: '#881337', rim: '#FDE047', tag: '7D', tagBg: '#FACC15', tagText: '#451A03' }
          : { top: '#D97706', bottom: '#78350F', rim: '#FEF08A', tag: 'VIP', tagBg: '#FEF08A', tagText: '#451A03' };

  const uid = `vip-${kind}`;

  return (
    <svg viewBox="0 0 56 40" className={`shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)] ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="100%" stopColor={palette.bottom} />
        </linearGradient>
      </defs>
      {/* Back tilt shadow card */}
      <rect
        x="7"
        y="4"
        width="44"
        height="29"
        rx="6"
        transform="rotate(-5 29 18.5)"
        fill={palette.rim}
        opacity="0.88"
      />
      {/* Main metallic VIP card body */}
      <rect x="6" y="7" width="44" height="29" rx="6" fill={`url(#${uid})`} stroke={palette.rim} strokeWidth="1.6" />
      {/* Subtle diagonal gloss sheen */}
      <path d="M12 7 H24 L14 36 H8 C6.9 36 6 35.1 6 34 V13 Z" fill="#FFFFFF" opacity="0.16" />
      {/* Gold foil chip */}
      <rect x="10.5" y="17" width="9" height="7" rx="1.6" fill="#FDE047" stroke="#CA8A04" strokeWidth="0.9" />
      <line x1="15" y1="17" x2="15" y2="24" stroke="#B45309" strokeWidth="0.8" opacity="0.7" />
      {/* Golden crown icon */}
      <path
        d="M33 14.5 L35.2 19 L38.5 13.5 L41.8 19 L44 14.5 L43 22 H34 Z"
        fill="#FDE047"
        stroke="#B45309"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      {/* Card label lines */}
      <rect x="10.5" y="28.5" width="16" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.85" />
      {/* Duration pill tag */}
      <rect x="30" y="25.5" width="16.5" height="8" rx="3" fill={palette.tagBg} />
      <text
        x="38.25"
        y="31.3"
        textAnchor="middle"
        fontSize="5.8"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
        fill={palette.tagText}
      >
        {palette.tag}
      </text>
    </svg>
  );
};

/** Crisp sparkling blue-cyan diamond icon for plain diamond top-up packs. */
export const DiamondGemArtIcon: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 36 36" className={`shrink-0 drop-shadow-[0_1px_3px_rgba(2,132,199,0.28)] ${className}`} aria-hidden="true">
    <polygon points="10,7 26,7 32,15 18,31 4,15" fill="#0EA5E9" />
    <polygon points="10,7 18,7 14,15 4,15" fill="#7DD3FC" />
    <polygon points="18,7 26,7 32,15 22,15" fill="#38BDF8" />
    <polygon points="18,7 22,15 14,15" fill="#E0F2FE" />
    <polygon points="4,15 14,15 18,31" fill="#0284C7" />
    <polygon points="22,15 32,15 18,31" fill="#0369A1" />
    <polygon points="14,15 22,15 18,31" fill="#38BDF8" />
    <polygon points="10,7 26,7 32,15 18,31 4,15" fill="none" stroke="#E0F2FE" strokeWidth="1" strokeLinejoin="round" />
  </svg>
);

/** Compact gold/colored ribbon pill badge for VIP Membership Cards. */
export const VipCardPillBadge: React.FC<{ kind: PackageVisualKind; isKm: boolean }> = ({
  kind,
  isKm,
}) => {
  if (!isVipCardKind(kind)) return null;
  const label = getPackageBadgeLabel(kind, isKm);
  if (!label) return null;

  const style =
    kind === 'monthly_vip'
      ? 'bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] text-[#FEF08A] ring-[#FDE047]/60'
      : kind === 'level_up'
        ? 'bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white ring-[#7DD3FC]/70'
        : 'bg-gradient-to-r from-[#F59E0B] via-[#D97706] to-[#B45309] text-white ring-[#FEF08A]/70';

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none tracking-tight whitespace-nowrap ring-1 shadow-xs ${style}`}
    >
      <span aria-hidden="true">👑</span>
      <span>{label}</span>
    </span>
  );
};
