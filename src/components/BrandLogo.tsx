import React from 'react';
import type { PaymentMethodId } from '../utils/storeLogic';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom vector Sakura Lotus-Diamond crest — crisp HD at any DPI, zero emojis.
 */
export const SakuraLogoMark: React.FC<BrandLogoProps> = ({ size = 38, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sakuraBg" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FF5CA1" />
        <stop offset="52%" stopColor="#DF1C6B" />
        <stop offset="100%" stopColor="#9C0E49" />
      </linearGradient>
      <linearGradient id="petalLight" x1="20" y1="12" x2="46" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FFD6E7" />
      </linearGradient>
      <linearGradient id="gemFacet" x1="24" y1="22" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF5F9" />
        <stop offset="55%" stopColor="#FF9EC6" />
        <stop offset="100%" stopColor="#D81B68" />
      </linearGradient>
      <linearGradient id="gloss" x1="12" y1="6" x2="50" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
    </defs>

    <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#sakuraBg)" />
    <rect
      x="2.75"
      y="2.75"
      width="58.5"
      height="58.5"
      rx="17.25"
      stroke="#FFFFFF"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    <path
      d="M20 4H44C52.8366 4 60 11.1634 60 20V23C48 29 16 29 4 23V20C4 11.1634 11.1634 4 20 4Z"
      fill="url(#gloss)"
    />
    <g transform="translate(32 32)">
      {[0, 72, 144, 216, 288].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          d="M0 -4C-5.5 -8.5 -8.5 -16 -3.6 -21.2C-2.1 -22.7 -0.8 -20.5 0 -18.5C0.8 -20.5 2.1 -22.7 3.6 -21.2C8.5 -16 5.5 -8.5 0 -4Z"
          fill="url(#petalLight)"
          fillOpacity="0.96"
        />
      ))}
      <polygon
        points="0,-9.5 8.5,-1.5 0,9.5 -8.5,-1.5"
        fill="url(#gemFacet)"
        stroke="#FFFFFF"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <polygon points="0,-9.5 4.2,-1.5 0,3.2 -4.2,-1.5" fill="#FFFFFF" fillOpacity="0.72" />
    </g>
  </svg>
);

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

/**
 * Authentic-style ABA Bank logo emblem (Deep navy #004E71 with red apostrophe mark).
 */
export const AbaRealLogo: React.FC<{ className?: string }> = ({ className = 'h-9 w-auto' }) => (
  <svg
    viewBox="0 0 92 38"
    className={`shrink-0 rounded-xl shadow-sm ${className}`}
    role="img"
    aria-label="ABA Bank"
  >
    <rect width="92" height="38" rx="10" fill="#004D71" />
    <rect x="0.75" y="0.75" width="90.5" height="36.5" rx="9.25" stroke="#1E7AA3" strokeWidth="1.2" fill="none" />
    <text
      x="40"
      y="25.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="Fredoka, system-ui, sans-serif"
      fontWeight="700"
      fontSize="20"
      letterSpacing="1.2"
    >
      ABA
    </text>
    {/* Signature crisp red accent mark */}
    <path d="M68 11.5L74 11.5L70.5 22H65.5L68 11.5Z" fill="#E31837" />
    <circle cx="67.8" cy="26" r="2.1" fill="#00A8E8" />
  </svg>
);

/**
 * Authentic-style Bakong KHQR emblem (Crimson #E1232E rounded badge with white crisp monogram).
 */
export const KhqrRealLogo: React.FC<{ className?: string }> = ({ className = 'h-9 w-auto' }) => (
  <svg
    viewBox="0 0 96 38"
    className={`shrink-0 rounded-xl shadow-sm ${className}`}
    role="img"
    aria-label="KHQR Bakong"
  >
    <rect width="96" height="38" rx="10" fill="#E1232E" />
    {/* Classic crisp white QR corner brackets */}
    <path d="M11 10H18V12.5H13.5V17H11V10Z" fill="#FFFFFF" />
    <path d="M85 28H78V25.5H82.5V21H85V28Z" fill="#FFFFFF" />
    {/* Minimal QR finder glyph on left */}
    <rect x="16" y="14" width="11" height="11" rx="2" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
    <rect x="19.8" y="17.8" width="3.4" height="3.4" rx="0.6" fill="#FFFFFF" />
    <text
      x="57"
      y="24.8"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="Fredoka, system-ui, sans-serif"
      fontWeight="700"
      fontSize="16.5"
      letterSpacing="1.1"
    >
      KHQR
    </text>
  </svg>
);

/**
 * Payment badges restricted strictly to ABA, KHQR, and Sakura Wallet.
 */
export const PaymentLogo: React.FC<{ method: PaymentMethodId; className?: string }> = ({
  method,
  className = '',
}) => {
  if (method === 'wallet') {
    return (
      <span
        className={`inline-flex h-8 min-w-[68px] items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#EF2D7D] to-[#C9145C] px-2.5 font-display text-[10px] font-bold tracking-wide text-white shadow-sm ${className}`}
      >
        <SakuraLogoMark size={16} />
        <span>PAY</span>
      </span>
    );
  }
  if (method === 'aba') {
    return <AbaRealLogo className={`h-8 w-[76px] ${className}`} />;
  }
  return <KhqrRealLogo className={`h-8 w-[80px] ${className}`} />;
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
    <div className="mx-auto w-[224px] overflow-hidden rounded-[22px] border border-[#F2C3D7] bg-white shadow-[0_14px_32px_-14px_rgba(201,20,92,0.3)] dark:border-white/15 dark:bg-[#1e1e28]">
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
        <div className="text-[11px] font-medium text-[#7B4D66] dark:text-zinc-400">{merchant}</div>
        <div className="font-display text-2xl font-bold tabular-nums text-[#2A1121] dark:text-zinc-100">
          {amountText}
        </div>
      </div>
      <div className="border-t border-dashed border-[#F2C3D7] px-4 py-3 dark:border-white/10">
        <div className="relative mx-auto flex h-[156px] w-[156px] items-center justify-center rounded-2xl bg-[#FFF7FA] p-2">
          <svg
            viewBox={`0 0 ${grid} ${grid}`}
            className="h-full w-full"
            shapeRendering="crispEdges"
            role="img"
            aria-label="QR Code"
          >
            <rect width={grid} height={grid} fill="#FFF7FA" />
            {[
              [0, 0],
              [grid - 4, 0],
              [0, grid - 4],
            ].map(([fx, fy]) => (
              <g key={`${fx}-${fy}`}>
                <rect x={fx} y={fy} width={4} height={4} rx={0.6} fill="#2A1121" />
                <rect x={fx + 0.7} y={fy + 0.7} width={2.6} height={2.6} rx={0.3} fill="#FFF7FA" />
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
                fill="#2A1121"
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
