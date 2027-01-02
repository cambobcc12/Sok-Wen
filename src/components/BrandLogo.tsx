import React from 'react';
import type { PaymentMethodId } from '../utils/storeLogic';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const SITE_LOGO_URL = '/assets/aistudio/sakura_logo_transparent.png';

/**
 * Website brand logo using the user's character cutout with transparent background and no box frame.
 */
export const SakuraLogoMark: React.FC<BrandLogoProps> = ({ size = 38, className = '' }) => (
  <img
    src={SITE_LOGO_URL}
    alt="SakuraTopup logo"
    width={size}
    height={size}
    loading="eager"
    decoding="async"
    className={`shrink-0 object-contain object-bottom select-none ${className}`}
  />
);

/**
 * Brand wordmark matching the crisp white, slate & electric blue reference style:
 * `Sakura` in electric blue (#0066FF on light, #60A5FA on dark)
 * + `Topup` in crisp charcoal ink (#0F172A on light, #F8FAFC on dark).
 */
export const SakuraWordmark: React.FC<{
  className?: string;
  onDark?: boolean;
}> = ({ className = '', onDark = false }) => (
  <span
    className={`inline-flex items-baseline font-display font-black tracking-[-0.03em] whitespace-nowrap select-none ${className}`}
  >
    <span className={onDark ? 'text-[#60A5FA]' : 'text-[#0066FF] dark:text-[#60A5FA]'}>
      Sakura
    </span>
    <span className={onDark ? 'text-[#F8FAFC]' : 'text-[#0F172A] dark:text-[#F8FAFC]'}>
      Topup
    </span>
  </span>
);

const SAKURA_PART = ['S', 'a', 'k', 'u', 'r', 'a'] as const;
const TOPUP_PART = ['T', 'o', 'p', 'u', 'p'] as const;

/**
 * Animated header brand lockup:
 * Logo slides right as an electric cyan/blue energy streak hits it with a crisp flash,
 * then glides back left while the letters of `SakuraTopup` pop cleanly into place.
 */
export const SakuraAnimatedBrandLockup: React.FC<{
  logoSize?: number;
  wordmarkClassName?: string;
}> = ({ logoSize = 36, wordmarkClassName = 'text-[18px] sm:text-[21px]' }) => (
  <span
    data-testid="sakura-animated-lockup"
    className="relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2"
  >
    <span className="sakura-anim-logo-track">
      <span aria-hidden="true" className="sakura-anim-beam" />
      <span aria-hidden="true" className="sakura-anim-flash" />
      <SakuraLogoMark
        size={logoSize}
        className="brand-logo-glow relative z-10 h-[30px] w-[30px] shrink-0 sm:h-9 sm:w-9"
      />
    </span>
    <span
      className={`inline-flex items-baseline font-display font-black tracking-[-0.03em] whitespace-nowrap select-none ${wordmarkClassName}`}
      aria-label="SakuraTopup"
    >
      {SAKURA_PART.map((ch, idx) => (
        <span
          key={`s-${idx}`}
          style={{ ['--i' as string]: idx }}
          className="sakura-anim-letter text-[#0066FF] dark:text-[#60A5FA]"
        >
          {ch}
        </span>
      ))}
      {TOPUP_PART.map((ch, idx) => (
        <span
          key={`t-${idx}`}
          style={{ ['--i' as string]: SAKURA_PART.length + idx }}
          className="sakura-anim-letter text-[#0F172A] dark:text-[#F8FAFC]"
        >
          {ch}
        </span>
      ))}
    </span>
  </span>
);

/**
 * Dynamic Client Store Brand Lockup:
 * Renders the client's uploaded logo (or clean blank monogram icon if none uploaded yet)
 * paired with their Store Name animated via white_shimmer, beam_flash, neon_pulse, or static.
 */
export const TenantBrandLockup: React.FC<{
  name: string;
  logoUrl?: string;
  accentColor: string;
  secondaryColor?: string;
  animation: 'white_shimmer' | 'beam_flash' | 'neon_pulse' | 'none';
  onDark?: boolean;
}> = ({
  name,
  logoUrl,
  accentColor,
  animation,
  onDark = false,
}) => {
  const displayName = name.trim() || 'MY STORE';
  const chars = Array.from(displayName);
  const initial = displayName.charAt(0).toUpperCase() || 'S';

  return (
    <span
      data-testid="tenant-brand-lockup"
      style={{ ['--store-accent' as string]: accentColor }}
      className="relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
    >
      <span
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm ${
          animation === 'beam_flash' ? 'sakura-anim-logo-track' : ''
        }`}
        style={{ backgroundColor: logoUrl ? 'transparent' : accentColor }}
      >
        {animation === 'beam_flash' && (
          <>
            <span aria-hidden="true" className="sakura-anim-beam" />
            <span aria-hidden="true" className="sakura-anim-flash" />
          </>
        )}
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={displayName}
            className="relative z-10 h-full w-full object-contain"
          />
        ) : (
          <span className="relative z-10 font-display text-base font-black text-white">
            {initial}
          </span>
        )}
      </span>

      {animation === 'beam_flash' ? (
        <span
          className="inline-flex items-baseline py-1 pr-0.5 font-display text-[17px] font-black tracking-[-0.025em] whitespace-nowrap select-none sm:text-[20px]"
          aria-label={displayName}
        >
          {chars.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              style={{
                ['--i' as string]: idx,
                color: ch === ' ' ? undefined : idx < Math.ceil(chars.length / 2) ? accentColor : onDark ? '#F8FAFC' : '#0F172A',
              }}
              className={`sakura-anim-letter ${ch === ' ' ? 'w-1.5' : ''}`}
            >
              {ch}
            </span>
          ))}
        </span>
      ) : (
        <span
          className={`inline-block py-1 pr-0.5 font-display text-[17px] font-black tracking-[-0.025em] whitespace-nowrap select-none sm:text-[20px] ${
            animation === 'white_shimmer'
              ? 'store-wordmark-shimmer'
              : animation === 'neon_pulse'
                ? 'store-wordmark-neon'
                : onDark
                  ? 'text-white'
                  : 'text-[#0F172A] dark:text-white'
          }`}
          style={animation === 'none' ? { color: accentColor } : undefined}
        >
          {displayName}
        </span>
      )}
    </span>
  );
};

/**
 * Real crisp SVG vector flag of Cambodia — zero emojis.
 */
export const FlagCambodia: React.FC<{ className?: string }> = ({ className = 'h-4 w-6' }) => (
  <svg
    viewBox="0 0 36 24"
    className={`shrink-0 rounded-[4px] border border-black/10 shadow-[0_1px_2px_rgba(0,0,0,0.1)] ${className}`}
    role="img"
    aria-label="Cambodia flag"
  >
    <rect width="36" height="24" fill="#032EA1" />
    <rect y="6" width="36" height="12" fill="#E00025" />
    <g fill="#FFFFFF">
      <rect x="9" y="15.4" width="18" height="1.2" />
      <rect x="10.5" y="13.8" width="15" height="1.6" />
      <rect x="12" y="11.2" width="12" height="2.6" />
      <polygon points="18,7.2 16.4,11.2 19.6,11.2" />
      <rect x="16.9" y="10" width="2.2" height="1.6" />
      <polygon points="13.4,8.7 12.1,11.6 14.7,11.6" />
      <polygon points="22.6,8.7 21.3,11.6 23.9,11.6" />
      <rect x="17.3" y="12.8" width="1.4" height="2.6" fill="#E00025" />
      <rect x="13.4" y="13.4" width="1" height="2" fill="#E00025" />
      <rect x="21.6" y="13.4" width="1" height="2" fill="#E00025" />
    </g>
  </svg>
);

/**
 * Real crisp SVG vector flag of United Kingdom (English) — zero emojis.
 */
export const FlagUK: React.FC<{ className?: string }> = ({ className = 'h-4 w-6' }) => (
  <svg
    viewBox="0 0 36 24"
    className={`shrink-0 rounded-[4px] border border-black/10 shadow-[0_1px_2px_rgba(0,0,0,0.1)] ${className}`}
    role="img"
    aria-label="English flag"
  >
    <rect width="36" height="24" fill="#012169" />
    <path d="M0 0L36 24M36 0L0 24" stroke="#FFFFFF" strokeWidth="4.6" />
    <path d="M0 0L36 24M36 0L0 24" stroke="#C8102E" strokeWidth="2.4" />
    <path d="M18 0V24M0 12H36" stroke="#FFFFFF" strokeWidth="6.4" />
    <path d="M18 0V24M0 12H36" stroke="#C8102E" strokeWidth="3.6" />
  </svg>
);

/**
 * Real crisp Google (Gmail) logo SVG — zero emojis.
 */
export const GoogleLogoSvg: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5.04c1.66 0 3.15.57 4.33 1.7l3.25-3.25C17.61 1.66 15.05.6 12 .6 7.41.6 3.44 3.23 1.52 7.06l3.82 2.97C6.24 7.12 8.88 5.04 12 5.04z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.88c2.16-1.99 3.72-4.92 3.72-8.7z"
    />
    <path
      fill="#FBBC05"
      d="M5.34 14.03A6.97 6.97 0 0 1 4.97 12c0-.71.13-1.39.37-2.03L1.52 7.06A11.35 11.35 0 0 0 .3 12c0 1.84.44 3.58 1.22 5.13l3.82-3.1z"
    />
    <path
      fill="#34A853"
      d="M12 23.4c3.05 0 5.61-1.01 7.48-2.74l-3.7-2.88c-1.02.68-2.32 1.09-3.78 1.09-3.12 0-5.76-2.08-6.66-4.84l-3.82 3.1C3.44 20.97 7.41 23.4 12 23.4z"
    />
  </svg>
);

/**
 * Real crisp Telegram logo SVG — zero emojis.
 */
export const TelegramLogoSvg: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#229ED9" />
    <path
      fill="#FFFFFF"
      d="M17.36 7.42l-2.02 9.53c-.15.67-.55.83-1.12.52l-3.1-2.28-1.5 1.44c-.16.16-.3.3-.62.3l.22-3.16 5.75-5.2c.25-.22-.05-.34-.39-.12L7.48 12.9l-3.05-.95c-.66-.2-.67-.66.14-.98l11.93-4.6c.55-.2 1.03.13.86 1.05z"
    />
  </svg>
);

export const ABA_LOGO_URL = '/assets/aistudio/unnamed_ebcaaf69.png';
export const KHQR_LOGO_URL = '/assets/aistudio/scan-cambodia_713f4391.png';
export const WALLET_ICON_URL = '/assets/aistudio/sakura_real_wallet.png';

/**
 * Real ABA Bank logo image (user-provided official navy badge with white ABA and red accent).
 */
export const AbaRealLogo: React.FC<{ className?: string }> = ({ className = 'h-9' }) => (
  <span
    className={`relative inline-flex aspect-[2.3/1] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#144B6E] shadow-sm ring-1 ring-black/10 dark:ring-white/15 ${className}`}
    role="img"
    aria-label="ABA Bank"
  >
    <img
      src={ABA_LOGO_URL}
      alt="ABA Bank"
      loading="eager"
      decoding="async"
      className="h-full w-full object-cover object-center"
    />
  </span>
);

/**
 * Real Bakong KHQR logo image (user-provided official red KHQR badge).
 */
export const KhqrRealLogo: React.FC<{ className?: string }> = ({ className = 'h-9' }) => (
  <span
    className={`relative inline-flex aspect-[2.44/1] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#E52629] shadow-sm ring-1 ring-black/10 dark:ring-white/15 ${className}`}
    role="img"
    aria-label="KHQR Bakong"
  >
    <img
      src={KHQR_LOGO_URL}
      alt="KHQR Bakong"
      loading="eager"
      decoding="async"
      className="h-full w-full object-cover object-center"
    />
  </span>
);

/**
 * Stacked square ABA KHQR combined logo matching the user's checkout reference.
 * Top: real ABA Bank navy mark. Bottom: real KHQR red mark.
 */
export const AbaKhqrCombinedLogo: React.FC<{ className?: string }> = ({
  className = 'h-11 w-11',
}) => (
  <span
    className={`relative inline-flex shrink-0 flex-col overflow-hidden rounded-xl shadow-[0_3px_10px_-3px_rgba(20,75,110,0.45)] ring-1 ring-black/10 dark:ring-white/15 ${className}`}
    role="img"
    aria-label="ABA KHQR"
  >
    <span className="flex h-[62%] w-full items-center justify-center overflow-hidden bg-[#144B6E]">
      <img
        src={ABA_LOGO_URL}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="h-full w-full scale-[1.22] object-cover object-center"
      />
    </span>
    <span className="flex h-[38%] w-full items-center justify-center overflow-hidden bg-[#E52629] px-1">
      <img
        src={KHQR_LOGO_URL}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="h-full w-full object-contain object-center"
      />
    </span>
  </span>
);

/**
 * Authentic scalloped Verified checkmark SVG — zero emojis.
 * Uses React.useId() so multiple badges never collide on gradient IDs.
 */
export const VerifiedBadge: React.FC<{
  className?: string;
  tone?: 'blue' | 'gold';
  title?: string;
}> = ({ className = 'h-4 w-4', tone = 'blue', title = 'Verified' }) => {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          {tone === 'gold' ? (
            <>
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#1D9BF0" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </>
          )}
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradId})`}
        d="M12 1.6l2.2 1.85 2.86-.24 1.07 2.67 2.58 1.24-.35 2.85 1.64 2.35-1.64 2.35.35 2.85-2.58 1.24-1.07 2.67-2.86-.24L12 22.4l-2.2-1.85-2.86.24-1.07-2.67-2.58-1.24.35-2.85L2 12l1.64-2.35-.35-2.85 2.58-1.24L6.94 2.89l2.86.24L12 1.6z"
      />
      <path
        d="M8.3 12.2l2.45 2.55 5.15-5.3"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * Distinct SakuraTopup Crown Badge for Owner-verified Admin accounts.
 * Faceted 8-point cushion-diamond crest in Sapphire -> Royal Violet -> Sakura Magenta
 * with a beveled inner rim and a crisp white 3-point royal crown & floating diamond gem.
 * Deliberately distinct from Telegram's flat sky-blue scalloped badge.
 */
export const AdminCrownBadge: React.FC<{
  className?: string;
  title?: string;
}> = ({ className = 'h-4 w-4', title = 'Verified Admin' }) => {
  const gradId = React.useId();
  const shineId = React.useId();
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 drop-shadow-[0_1px_3px_rgba(124,58,237,0.35)] ${className}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={gradId} x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="48%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
        <linearGradient id={shineId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      {/* Faceted royal cushion-octagon crest (NOT a round scallop) */}
      <path
        fill={`url(#${gradId})`}
        d="M12 1.2L15.4 3.4L19.6 4.4L20.6 8.6L22.8 12L20.6 15.4L19.6 19.6L15.4 20.6L12 22.8L8.6 20.6L4.4 19.6L3.4 15.4L1.2 12L3.4 8.6L4.4 4.4L8.6 3.4Z"
      />
      {/* Crisp subtle beveled inner border */}
      <path
        fill="none"
        stroke={`url(#${shineId})`}
        strokeWidth="1.05"
        strokeLinejoin="round"
        d="M12 2.9L14.7 4.65L18.15 5.85L19.35 9.3L21.1 12L19.35 14.7L18.15 18.15L14.7 19.35L12 21.1L9.3 19.35L5.85 18.15L4.65 14.7L2.9 12L4.65 9.3L5.85 5.85L9.3 4.65Z"
      />
      {/* Tiny floating royal diamond spark above center crown tip */}
      <path
        fill="#FFFFFF"
        d="M12 5.45L13.1 6.85L12 8.25L10.9 6.85Z"
      />
      {/* Sharp stylized 3-point white crown silhouette */}
      <path
        fill="#FFFFFF"
        d="M6.45 15.85L5.95 9.45L9.35 12.1L12 8.95L14.65 12.1L18.05 9.45L17.55 15.85Z"
      />
      {/* Clean detached crown base bar */}
      <rect x="6.95" y="16.4" width="10.1" height="1.55" rx="0.78" fill="#FFFFFF" />
    </svg>
  );
};

/**
 * Distinct pill tag pairing the unique SakuraTopup AdminCrownBadge with an ADMIN label.
 */
export const AdminCrownTag: React.FC<{ className?: string; label?: string }> = ({
  className = '',
  label = 'ADMIN',
}) => (
  <span
    data-testid="verified-admin-crown-badge"
    className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#0369A1] via-[#6D28D9] to-[#DB2777] px-2 py-0.5 font-display text-[10px] font-black tracking-wider text-white shadow-[0_3px_10px_-3px_rgba(109,40,217,0.52)] ring-1 ring-white/40 ${className}`}
  >
    <AdminCrownBadge className="h-3.5 w-3.5" title="Verified Admin" />
    <span>{label}</span>
  </span>
);

/**
 * Official Owner badge pairing the crisp BLUE scalloped Verified checkmark with a royal blue OWNER tag.
 */
export const OwnerBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    data-testid="owner-badge"
    className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#0284C7] via-[#1D63ED] to-[#1E40AF] px-2 py-0.5 font-display text-[10px] font-black tracking-wider text-white shadow-[0_3px_10px_-3px_rgba(29,99,237,0.55)] ring-1 ring-white/45 ${className}`}
  >
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      role="img"
      aria-label="Verified Owner"
    >
      <path
        fill="#FFFFFF"
        d="M12 1.6l2.2 1.85 2.86-.24 1.07 2.67 2.58 1.24-.35 2.85 1.64 2.35-1.64 2.35.35 2.85-2.58 1.24-1.07 2.67-2.86-.24L12 22.4l-2.2-1.85-2.86.24-1.07-2.67-2.58-1.24.35-2.85L2 12l1.64-2.35-.35-2.85 2.58-1.24L6.94 2.89l2.86.24L12 1.6z"
      />
      <path
        d="M8.3 12.2l2.45 2.55 5.15-5.3"
        fill="none"
        stroke="#1D63ED"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
    <span>OWNER</span>
  </span>
);


/**
 * Clean royal-blue rounded-square wallet icon badge with crisp white vector wallet mark.
 * Matches the user's Wallet Balance reference design.
 */
export const RealWalletLogo: React.FC<{ className?: string }> = ({ className = 'h-11 w-11' }) => (
  <span
    className={`relative inline-flex aspect-square shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#0A5BFF] to-[#0044CC] shadow-[0_3px_10px_-3px_rgba(0,68,204,0.45)] ring-1 ring-black/5 dark:ring-white/15 ${className}`}
    role="img"
    aria-label="Wallet Balance"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-[58%] w-[58%]"
      aria-hidden="true"
    >
      <path
        d="M19 7V5.6A1.6 1.6 0 0 0 17.4 4H6.2A2.2 2.2 0 0 0 4 6.2v11.6A2.2 2.2 0 0 0 6.2 20h12.2A1.6 1.6 0 0 0 20 18.4v-1.6"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 6.6A1.6 1.6 0 0 0 5.6 8.2H18.4A1.6 1.6 0 0 1 20 9.8v7a1.6 1.6 0 0 1-1.6 1.6"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.8 11.4H20v3.8h-4.2a1.9 1.9 0 0 1 0-3.8Z"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16.2" cy="13.3" r="0.9" fill="#FFFFFF" />
    </svg>
  </span>
);

/**
 * Payment badges restricted strictly to ABA KHQR and Sakura Wallet.
 */
export const PaymentLogo: React.FC<{ method: PaymentMethodId; className?: string }> = ({
  method,
  className = '',
}) => {
  if (method === 'wallet') {
    return <RealWalletLogo className={className || 'h-9 w-9'} />;
  }
  if (method === 'aba') {
    return <AbaRealLogo className={className || 'h-8'} />;
  }
  return <KhqrRealLogo className={className || 'h-8'} />;
};

/**
 * Cute crisp decorative ABA QR / KHQR preview card (deterministic matrix).
 */
export const CuteQrPreview: React.FC<{
  seed: string;
  amountText: string;
  merchant: string;
  method?: PaymentMethodId;
}> = ({ seed, amountText, merchant, method = 'khqr' }) => {
  const grid = 15;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
      const inTopLeft = x < 4 && y < 4;
      const inTopRight = x >= grid - 4 && y < 4;
      const inBottomLeft = x < 4 && y >= grid - 4;
      const inCenter = x >= 6 && x <= 8 && y >= 6 && y <= 8;
      if (inTopLeft || inTopRight || inBottomLeft || inCenter) continue;
      const bit = Math.abs(Math.imul(hash ^ (x * 37 + y * 97), 2654435761)) % 10;
      if (bit < 5) cells.push({ x, y });
    }
  }

  const isAba = method === 'aba';

  return (
    <div className="mx-auto w-[224px] overflow-hidden rounded-[22px] border border-[#E5E7EB] bg-white shadow-[0_14px_32px_-14px_rgba(201,20,92,0.3)] dark:border-white/15 dark:bg-[#1e1e28]">
      <div
        className={`flex items-center justify-between px-4 py-2.5 text-white ${
          isAba ? 'bg-[#004D71]' : 'bg-[#E1232E]'
        }`}
      >
        <span className="font-display text-xs font-bold tracking-widest">
          {isAba ? 'ABA QR' : 'KHQR'}
        </span>
        <span className="font-display text-[10px] font-medium text-white/85">INSTANT</span>
      </div>
      <div className="px-4 pt-3 pb-1.5 text-left">
        <div className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">{merchant}</div>
        <div className="font-display text-2xl font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
          {amountText}
        </div>
      </div>
      <div className="border-t border-dashed border-[#E5E7EB] px-4 py-3 dark:border-white/10">
        <div className="relative mx-auto flex h-[156px] w-[156px] items-center justify-center rounded-2xl bg-[#F8FAFC] p-2">
          <svg
            viewBox={`0 0 ${grid} ${grid}`}
            className="h-full w-full"
            shapeRendering="crispEdges"
            role="img"
            aria-label="QR Code"
          >
            <rect width={grid} height={grid} fill="#F8FAFC" />
            {[
              [0, 0],
              [grid - 4, 0],
              [0, grid - 4],
            ].map(([fx, fy]) => (
              <g key={`${fx}-${fy}`}>
                <rect x={fx} y={fy} width={4} height={4} rx={0.6} fill="#0F172A" />
                <rect x={fx + 0.7} y={fy + 0.7} width={2.6} height={2.6} rx={0.3} fill="#F8FAFC" />
                <rect
                  x={fx + 1.3}
                  y={fy + 1.3}
                  width={1.4}
                  height={1.4}
                  rx={0.2}
                  fill={isAba ? '#004D71' : '#E1232E'}
                />
              </g>
            ))}
            {cells.map((cell) => (
              <rect
                key={`${cell.x}-${cell.y}`}
                x={cell.x + 0.1}
                y={cell.y + 0.1}
                width={0.8}
                height={0.8}
                rx={0.18}
                fill="#0F172A"
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="rounded-lg border-2 border-white bg-white shadow-sm">
              <SakuraLogoMark size={26} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
