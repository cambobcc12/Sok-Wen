import React from 'react';
import { ABA_LOGO_URL, KHQR_LOGO_URL } from './BrandLogo';
import { DEFAULT_BANK_LOGOS, type BankLogoItem } from '../utils/storeLogic';

interface BankBadgeProps {
  bankLogos?: BankLogoItem[];
  className?: string;
}

const badgeBase =
  'inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-2.5 select-none shadow-[0_2px_8px_rgba(0,0,0,0.22)] transition-transform duration-150 hover:-translate-y-0.5';

function isSafeBankImageUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)
  );
}

function renderBuiltInBadge(id: string, name: string): React.ReactNode {
  switch (id) {
    case 'aba':
      return (
        <span className="inline-flex h-8 aspect-[2.3/1] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#144B6E] shadow-[0_2px_8px_rgba(0,0,0,0.28)] ring-1 ring-white/15 transition-transform duration-150 hover:-translate-y-0.5">
          <img
            src={ABA_LOGO_URL}
            alt="ABA Bank"
            className="h-full w-full object-cover object-center"
            loading="lazy"
          />
        </span>
      );
    case 'acleda':
      return (
        <span className={`${badgeBase} gap-1.5 bg-[#002F6C] ring-1 ring-[#C9A227]/60`}>
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-[#FCD34D] to-[#B8860B] text-[9px] font-black text-[#002F6C]">
            A
          </span>
          <span className="font-display text-[12px] font-extrabold tracking-wide text-white">
            ACLEDA
          </span>
        </span>
      );
    case 'khqr':
      return (
        <span className="inline-flex h-8 aspect-[2.44/1] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#E52629] shadow-[0_2px_8px_rgba(0,0,0,0.28)] ring-1 ring-white/15 transition-transform duration-150 hover:-translate-y-0.5">
          <img
            src={KHQR_LOGO_URL}
            alt="KHQR Bakong"
            className="h-full w-full object-cover object-center"
            loading="lazy"
          />
        </span>
      );
    case 'bakong':
      return (
        <span className={`${badgeBase} gap-1.5 bg-white text-[#D71920]`}>
          <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
            <path d="M10 2 L16 6 L16 14 L10 18 L4 14 L4 6 Z" fill="#D71920" />
            <circle cx="10" cy="10" r="3" fill="#fff" />
          </svg>
          <span className="font-display text-[12px] font-black tracking-tight">Bakong</span>
        </span>
      );
    case 'amk':
      return (
        <span className={`${badgeBase} gap-1 bg-[#7C226A]`}>
          <span className="h-2 w-2 rounded-full bg-[#FDE047]" />
          <span className="font-display text-[12px] font-black tracking-wider text-white">AMK</span>
        </span>
      );
    case 'wing':
      return (
        <span className={`${badgeBase} bg-[#8BC53F]`}>
          <span className="font-display text-[12px] font-black tracking-tight text-[#143D0A]">
            Wing
          </span>
        </span>
      );
    case 'canadia':
      return (
        <span className={`${badgeBase} gap-1 bg-[#B91C1C]`}>
          <span className="font-display text-[12px] font-extrabold tracking-tight text-[#FDE047]">
            Canadia
          </span>
        </span>
      );
    case 'sathapana':
      return (
        <span className={`${badgeBase} gap-1 bg-[#0057A8]`}>
          <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-[#38BDF8]" />
          <span className="font-display text-[11px] font-extrabold tracking-wide text-white">
            Sathapana
          </span>
        </span>
      );
    case 'truemoney':
      return (
        <span className={`${badgeBase} gap-1 bg-[#F57C00]`}>
          <span className="font-display text-[11px] font-black tracking-tight text-white">
            TrueMoney
          </span>
        </span>
      );
    case 'chipmong':
      return (
        <span className={`${badgeBase} gap-1 bg-[#007A53]`}>
          <span className="font-display text-[11px] font-extrabold tracking-tight text-white">
            Chip Mong
          </span>
        </span>
      );
    case 'pipay':
      return (
        <span className={`${badgeBase} bg-[#EC008C]`}>
          <span className="font-display text-[12px] font-black tracking-wide text-white">
            Pi Pay
          </span>
        </span>
      );
    case 'prince':
      return (
        <span className={`${badgeBase} gap-1 bg-[#1B365D] ring-1 ring-[#D4AF37]/60`}>
          <span className="font-display text-[11px] font-extrabold tracking-wide text-[#FDE68A]">
            PRINCE
          </span>
        </span>
      );
    default:
      return (
        <span className={`${badgeBase} bg-zinc-800 ring-1 ring-white/15`}>
          <span className="font-display text-[11px] font-extrabold tracking-wide text-white">
            {name || 'BANK'}
          </span>
        </span>
      );
  }
}

export const BankLogoBadge: React.FC<{ bank: BankLogoItem }> = ({ bank }) => {
  if (isSafeBankImageUrl(bank.imageUrl)) {
    return (
      <span
        className="inline-flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-lg shadow-[0_2px_8px_rgba(0,0,0,0.28)] ring-1 ring-white/15 transition-transform duration-150 hover:-translate-y-0.5"
        title={bank.name}
      >
        <img
          src={bank.imageUrl}
          alt={bank.name}
          className="block h-full w-auto max-w-[128px] object-contain"
          loading="lazy"
        />
      </span>
    );
  }

  return <span title={bank.name}>{renderBuiltInBadge(bank.id, bank.name)}</span>;
};

export const CambodiaBankStrip: React.FC<BankBadgeProps> = ({
  bankLogos,
  className = '',
}) => {
  const sourceList =
    Array.isArray(bankLogos) && bankLogos.length > 0 ? bankLogos : DEFAULT_BANK_LOGOS;
  const visibleBanks = sourceList.filter((b) => b.active !== false);

  if (visibleBanks.length === 0) {
    return null;
  }

  const repeatCount = Math.max(1, Math.ceil(18 / visibleBanks.length));
  const halfBanks = Array.from({ length: repeatCount }, () => visibleBanks).flat();

  const renderRow = (prefix: string, ariaHidden?: boolean) => (
    <div
      className="flex shrink-0 items-center gap-2.5 pr-2.5 sm:gap-3.5 sm:pr-3.5"
      aria-hidden={ariaHidden}
    >
      {halfBanks.map((bank, idx) => (
        <div key={`${prefix}-${bank.id}-${idx}`} className="shrink-0">
          <BankLogoBadge bank={bank} />
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={`group relative overflow-hidden py-2 ${className}`}
      aria-label="Cambodia supported payment banks"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#141418] to-transparent sm:w-14" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#141418] to-transparent sm:w-14" />
      <div className="flex w-max animate-[marqueeScroll_32s_linear_infinite] group-hover:[animation-play-state:paused]">
        {renderRow('a', false)}
        {renderRow('b', true)}
      </div>
    </div>
  );
};
