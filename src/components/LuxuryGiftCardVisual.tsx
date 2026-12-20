import React, { useState } from 'react';
import { Gift, Heart, Sparkles } from 'lucide-react';
import { formatUsd } from '../utils/storeLogic';
import { getGiftCardThemeMeta, type GiftCardTheme } from '../utils/giftCard';
import { SakuraLogoMark } from './BrandLogo';

interface LuxuryGiftCardVisualProps {
  theme: GiftCardTheme;
  serviceTitle: string;
  packageLabel: string;
  amountUsd: number;
  senderName: string;
  recipientName: string;
  code?: string;
  isKm?: boolean;
  compact?: boolean;
}

/**
 * Boutique physical-grade Gift Card with real 3D pointer tilt, specular metallic light glare,
 * brushed-gold emblem chip, double foil hairline border, and crisp un-washed HD artwork.
 */
export const LuxuryGiftCardVisual: React.FC<LuxuryGiftCardVisualProps> = ({
  theme,
  serviceTitle,
  packageLabel,
  amountUsd,
  senderName,
  recipientName,
  code,
  isKm = true,
  compact = false,
}) => {
  const meta = getGiftCardThemeMeta(theme);
  const dark = meta.isDark;

  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 9,
      ry: (x - 0.5) * 11,
      gx: x * 100,
      gy: y * 100,
      hovering: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  };

  const primaryText = dark
    ? 'text-[#FFF9FB] drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]'
    : theme === 'champagne'
      ? 'text-[#3A2309]'
      : 'text-[#420F28]';
  const secondaryText = dark
    ? 'text-[#FBD8E6] drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
    : theme === 'champagne'
      ? 'text-[#7C4F16]'
      : 'text-[#8F194B]';
  const subtleText = dark
    ? 'text-[#F0C2D6]/90'
    : theme === 'champagne'
      ? 'text-[#8E6228]'
      : 'text-[#993660]';

  // Soft localized center vignette ONLY — keeps silk ribbons, gold dust & blossoms crystal sharp!
  const centerHalo = dark
    ? 'bg-[radial-gradient(ellipse_62%_56%_at_50%_50%,rgba(28,8,20,0.52)_0%,rgba(18,5,14,0.12)_100%)]'
    : theme === 'champagne'
      ? 'bg-[radial-gradient(ellipse_62%_54%_at_50%_50%,rgba(255,252,244,0.58)_0%,rgba(255,248,232,0)_100%)]'
      : 'bg-[radial-gradient(ellipse_60%_54%_at_50%_50%,rgba(255,248,251,0.55)_0%,rgba(255,240,247,0)_100%)]';

  const outerFrame = dark
    ? 'border-[#F7D794]/50 shadow-[0_34px_70px_-20px_rgba(12,3,10,0.72),0_0_0_1px_rgba(255,235,195,0.22)_inset]'
    : theme === 'champagne'
      ? 'border-[#C9A04F]/65 shadow-[0_32px_68px_-22px_rgba(92,62,18,0.38),0_0_0_1px_rgba(255,255,255,0.8)_inset]'
      : 'border-[#E6A6C2]/80 shadow-[0_34px_70px_-22px_rgba(155,18,76,0.4),0_0_0_1px_rgba(255,255,255,0.85)_inset]';

  const innerBorder = dark
    ? 'border-[#F7D794]/35'
    : theme === 'champagne'
      ? 'border-[#C6923A]/45'
      : 'border-[#D982AA]/45';

  const foilValueStyle: React.CSSProperties = {
    backgroundImage: `linear-gradient(125deg, ${meta.foilFrom} 0%, ${meta.foilVia} 46%, ${meta.foilTo} 100%)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    filter: dark
      ? 'drop-shadow(0 3px 10px rgba(0,0,0,0.45))'
      : 'drop-shadow(0 2px 6px rgba(255,255,255,0.65))',
  };

  return (
    <div style={{ perspective: '1200px' }} className="w-full">
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: tilt.hovering ? 'transform 90ms ease-out' : 'transform 520ms cubic-bezier(0.22,1,0.36,1)',
        }}
        className={`relative aspect-[16/9] w-full overflow-hidden rounded-[26px] border-2 ${outerFrame}`}
      >
        {/* Sharp full-bleed HD photography */}
        <img
          src={meta.imageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Subtle localized center halo so artwork edges stay 100% rich & vibrant */}
        <div aria-hidden="true" className={`absolute inset-0 ${centerHalo}`} />

        {/* Real specular foil glare following cursor / finger */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle 280px at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,${dark ? '0.26' : '0.42'}) 0%, rgba(255,228,196,0.12) 45%, transparent 72%)`,
            opacity: tilt.hovering ? 1 : 0.45,
          }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        />

        {/* Double hairline metallic foil frame */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[9px] rounded-[18px] border sm:inset-[12px] ${innerBorder}`}
        />

        {/* Card Content */}
        <div
          className={`relative z-10 flex h-full flex-col justify-between ${
            compact ? 'p-4 sm:p-6' : 'p-5 sm:p-7'
          }`}
        >
          {/* Top row: brand + luxury service plaque */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-white/90 p-0.5 shadow-sm ring-1 ring-white/80">
                <SakuraLogoMark size={compact ? 24 : 30} />
              </div>
              <div className="leading-tight">
                <div className={`text-[9px] font-bold tracking-[0.2em] uppercase sm:text-[10px] ${secondaryText}`}>
                  {isKm ? 'ប័ណ្ណកាដូពិសេស' : 'VIP Gift Card'}
                </div>
                <div className={`font-display text-xs font-extrabold tracking-tight sm:text-sm ${primaryText}`}>
                  Sakura TopUp
                </div>
              </div>
            </div>

            <div
              className={`inline-flex max-w-[54%] items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold backdrop-blur-md sm:text-[11px] ${meta.badgeClass}`}
            >
              <Gift className="h-3 w-3 shrink-0" />
              <span className="truncate">{serviceTitle || (isKm ? 'សេវាកម្ម' : 'Service')}</span>
            </div>
          </div>

          {/* Centerpiece: Recipient + Brushed Metallic Foil Value */}
          <div className="my-auto text-center">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-semibold sm:text-xs ${
                dark ? 'bg-[#1F0816]/45 text-[#FFE6F0] backdrop-blur-sm' : 'bg-white/55 text-[#7A1843] backdrop-blur-sm'
              }`}
            >
              <Heart className="h-3 w-3 fill-current text-[#E11D6D]" />
              <span>
                {isKm ? 'ជូនចំពោះ' : 'For'}{' '}
                <strong className="font-display text-xs font-extrabold sm:text-sm">
                  {recipientName.trim() || (isKm ? 'មនុស្សជាទីស្រឡាញ់' : 'My Special One')}
                </strong>
              </span>
            </div>

            <div
              style={foilValueStyle}
              className={`mt-1 font-display font-black tabular-nums tracking-tight ${
                compact ? 'text-[34px] leading-none sm:text-[46px]' : 'text-[40px] leading-none sm:text-[58px]'
              }`}
            >
              {formatUsd(amountUsd)}
            </div>

            <div
              className={`mt-1.5 inline-flex max-w-[88%] items-center justify-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-bold sm:text-xs ${
                dark ? 'bg-[#1A0612]/40 text-[#FFF4F8]' : 'bg-white/50 text-[#420F28]'
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0 text-[#E5A93D]" />
              <span className="truncate">{packageLabel || 'Gift Package'}</span>
            </div>
          </div>

          {/* Bottom row: Gold EMV-style chip + Sender + Serial Plate */}
          <div className="flex items-end justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Realistic sculpted gold foil smart chip */}
              <div
                aria-hidden="true"
                className="relative hidden h-7 w-9 shrink-0 overflow-hidden rounded-[6px] border border-[#D4AF37]/80 bg-gradient-to-br from-[#FFF3C4] via-[#E5C158] to-[#B08328] shadow-[inset_0_1px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(0,0,0,0.22)] sm:block"
              >
                <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#8B651A]/50" />
                <div className="absolute inset-y-0 left-1/3 w-[1px] bg-[#8B651A]/50" />
                <div className="absolute inset-y-0 right-1/3 w-[1px] bg-[#8B651A]/50" />
              </div>

              <div className="min-w-0 leading-tight">
                <div className={`text-[9px] font-bold tracking-[0.14em] uppercase ${subtleText}`}>
                  {isKm ? 'ផ្ញើពី' : 'From'}
                </div>
                <div className={`truncate font-display text-xs font-extrabold sm:text-sm ${primaryText}`}>
                  {senderName.trim() || (isKm ? 'អ្នកផ្ញើ' : 'With Love')}
                </div>
              </div>
            </div>

            <div
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-right leading-tight backdrop-blur-md ${
                dark
                  ? 'border-[#F7D794]/35 bg-[#190511]/60'
                  : theme === 'champagne'
                    ? 'border-[#C9A04F]/45 bg-white/70'
                    : 'border-[#E6A6C2]/65 bg-white/70'
              }`}
            >
              <div className={`text-[8px] font-bold tracking-[0.16em] uppercase ${subtleText}`}>
                {isKm ? 'លេខកូដកាត' : 'Code'}
              </div>
              <div className={`font-mono text-[10px] font-bold tracking-wider sm:text-[11px] ${primaryText}`}>
                {code ?? 'GFT-XXXX-XXXX'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
