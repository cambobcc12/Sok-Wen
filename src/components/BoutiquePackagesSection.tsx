import React, { useRef, useState } from 'react';
import { Crown, Lock, ShoppingBag, Snowflake, Sparkles, Tag } from 'lucide-react';
import {
  DEFAULT_BOUTIQUE_PACKAGES,
  type BoutiquePackageItem,
} from '../data/boutiquePackages';

interface BoutiquePackagesSectionProps {
  packages?: BoutiquePackageItem[];
  onSelectPackage?: (pkg: BoutiquePackageItem) => void;
}

interface BlueShard {
  id: number;
  left: string;
  top: string;
  w: number;
  h: number;
  tx: string;
  ty: string;
  rot: string;
  clip: string;
  delay: string;
  grad: string;
}

const BLUE_ICE_SHARDS: BlueShard[] = [
  { id: 0, left: '8%', top: '12%', w: 34, h: 30, tx: '-88px', ty: '-72px', rot: '-210deg', clip: 'polygon(10% 0%, 100% 34%, 44% 100%)', delay: '0ms', grad: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 1, left: '28%', top: '6%', w: 40, h: 30, tx: '-36px', ty: '-92px', rot: '165deg', clip: 'polygon(50% 0%, 100% 70%, 0% 88%)', delay: '16ms', grad: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]' },
  { id: 2, left: '54%', top: '8%', w: 36, h: 28, tx: '30px', ty: '-88px', rot: '225deg', clip: 'polygon(0% 15%, 94% 0%, 66% 100%)', delay: '8ms', grad: 'from-white via-[#38BDF8] to-[#0284C7]' },
  { id: 3, left: '76%', top: '14%', w: 34, h: 32, tx: '88px', ty: '-66px', rot: '190deg', clip: 'polygon(22% 0%, 100% 42%, 48% 100%, 0% 60%)', delay: '20ms', grad: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]' },
  { id: 4, left: '6%', top: '38%', w: 32, h: 34, tx: '-98px', ty: '-6px', rot: '-195deg', clip: 'polygon(0% 44%, 86% 0%, 100% 94%)', delay: '12ms', grad: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 5, left: '26%', top: '36%', w: 42, h: 34, tx: '-54px', ty: '22px', rot: '-160deg', clip: 'polygon(18% 0%, 100% 24%, 72% 100%, 0% 76%)', delay: '0ms', grad: 'from-[#F0F9FF] via-[#38BDF8] to-[#0369A1]' },
  { id: 6, left: '48%', top: '38%', w: 36, h: 30, tx: '6px', ty: '64px', rot: '185deg', clip: 'polygon(48% 0%, 100% 48%, 35% 100%, 0% 42%)', delay: '24ms', grad: 'from-white via-[#7DD3FC] to-[#0284C7]' },
  { id: 7, left: '70%', top: '40%', w: 38, h: 28, tx: '72px', ty: '20px', rot: '250deg', clip: 'polygon(0% 10%, 100% 35%, 58% 100%)', delay: '14ms', grad: 'from-[#E0F2FE] via-[#38BDF8] to-[#0369A1]' },
  { id: 8, left: '84%', top: '48%', w: 28, h: 34, tx: '98px', ty: '-12px', rot: '160deg', clip: 'polygon(30% 0%, 100% 55%, 20% 100%)', delay: '6ms', grad: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 9, left: '14%', top: '66%', w: 36, h: 26, tx: '-74px', ty: '78px', rot: '-235deg', clip: 'polygon(0% 0%, 95% 28%, 42% 100%)', delay: '18ms', grad: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]' },
  { id: 10, left: '36%', top: '68%', w: 32, h: 30, tx: '-20px', ty: '90px', rot: '190deg', clip: 'polygon(52% 0%, 100% 85%, 0% 72%)', delay: '12ms', grad: 'from-white via-[#38BDF8] to-[#0284C7]' },
  { id: 11, left: '58%', top: '70%', w: 36, h: 28, tx: '38px', ty: '84px', rot: '-175deg', clip: 'polygon(12% 15%, 100% 0%, 72% 100%)', delay: '26ms', grad: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]' },
  { id: 12, left: '78%', top: '72%', w: 28, h: 28, tx: '82px', ty: '74px', rot: '260deg', clip: 'polygon(0% 35%, 88% 8%, 100% 100%)', delay: '4ms', grad: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 13, left: '44%', top: '22%', w: 24, h: 22, tx: '-14px', ty: '-64px', rot: '310deg', clip: 'polygon(50% 0%, 100% 100%, 0% 90%)', delay: '6ms', grad: 'from-white via-[#E0F2FE] to-[#38BDF8]' },
  { id: 14, left: '18%', top: '52%', w: 20, h: 20, tx: '-76px', ty: '42px', rot: '-290deg', clip: 'polygon(0% 25%, 100% 0%, 60% 100%)', delay: '10ms', grad: 'from-white via-[#7DD3FC] to-[#0284C7]' },
  { id: 15, left: '66%', top: '26%', w: 22, h: 20, tx: '64px', ty: '-36px', rot: '280deg', clip: 'polygon(40% 0%, 100% 72%, 0% 100%)', delay: '15ms', grad: 'from-white via-[#BAE6FD] to-[#0EA5E9]' },
];

const ICE_PARTICLES = [
  { left: '18%', top: '20%', tx: '-46px', ty: '-54px', size: 7, delay: '20ms' },
  { left: '42%', top: '18%', tx: '12px', ty: '-72px', size: 6, delay: '40ms' },
  { left: '72%', top: '26%', tx: '58px', ty: '-44px', size: 8, delay: '0ms' },
  { left: '22%', top: '62%', tx: '-58px', ty: '46px', size: 6, delay: '30ms' },
  { left: '54%', top: '64%', tx: '22px', ty: '68px', size: 7, delay: '50ms' },
  { left: '80%', top: '60%', tx: '64px', ty: '42px', size: 6, delay: '15ms' },
];

/** Plays a crisp synthesized crystal ice shatter sound using Web Audio API. */
function playBlueIceBreakSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const len = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.16));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2600, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    [2640, 3520, 4698, 5600].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 0.22 + idx * 0.02);
      og.gain.setValueAtTime(0.04, now + idx * 0.025);
      og.gain.exponentialRampToValueAtTime(0.0008, now + 0.24 + idx * 0.02);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + idx * 0.025);
      osc.stop(now + 0.28 + idx * 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 520);
  } catch {
    // Silent fallback
  }
}

/** Crisp 3D-styled glossy gift box SVG matching the attached boutique reference aesthetic. */
const BoutiqueGiftBoxSvg: React.FC<{ palette: BoutiquePackageItem['palette'] }> = ({ palette }) => {
  const colors = {
    arctic: { body: '#F8FAFC', side: '#CBD5E1', lid: '#FFFFFF', ribbon: '#2563EB', bow: '#3B82F6' },
    ocean: { body: '#38BDF8', side: '#0284C7', lid: '#7DD3FC', ribbon: '#FFFFFF', bow: '#E0F2FE' },
    purple: { body: '#A855F7', side: '#7E22CE', lid: '#C084FC', ribbon: '#FACC15', bow: '#FDE047' },
    gold: { body: '#FBBF24', side: '#D97706', lid: '#FDE047', ribbon: '#EF4444', bow: '#F87171' },
  }[palette];

  return (
    <svg viewBox="0 0 96 86" className="mx-auto h-20 w-24 drop-shadow-[0_10px_14px_rgba(14,116,144,0.22)]">
      {/* Ribbon loops */}
      <ellipse cx="36" cy="20" rx="13" ry="8" transform="rotate(-18 36 20)" fill={colors.bow} />
      <ellipse cx="60" cy="20" rx="13" ry="8" transform="rotate(18 60 20)" fill={colors.bow} />
      <circle cx="48" cy="22" r="5.5" fill={colors.ribbon} />
      {/* Box body */}
      <rect x="18" y="34" width="60" height="44" rx="7" fill={colors.body} />
      <rect x="48" y="34" width="30" height="44" rx="7" fill={colors.side} opacity="0.28" />
      {/* Vertical ribbon */}
      <rect x="42" y="34" width="12" height="44" fill={colors.ribbon} />
      {/* Box lid */}
      <rect x="14" y="23" width="68" height="15" rx="6" fill={colors.lid} />
      <rect x="42" y="23" width="12" height="15" fill={colors.ribbon} />
      {/* Specular glossy highlight */}
      <rect x="20" y="26" width="18" height="3.5" rx="2" fill="#FFFFFF" opacity="0.72" />
      <rect x="23" y="42" width="10" height="24" rx="4" fill="#FFFFFF" opacity="0.32" />
    </svg>
  );
};

export const BoutiquePackagesSection: React.FC<BoutiquePackagesSectionProps> = ({
  packages = DEFAULT_BOUTIQUE_PACKAGES,
  onSelectPackage,
}) => {
  const [iceBroken, setIceBroken] = useState(false);
  const [bursting, setBursting] = useState(false);
  const burstTimerRef = useRef<number | null>(null);

  const handleBreakIce = () => {
    if (iceBroken) return;
    playBlueIceBreakSound();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([25, 20, 35]);
      } catch {
        // ignore
      }
    }
    setBursting(true);
    setIceBroken(true);
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => {
      setBursting(false);
    }, 860);
  };

  const paletteStyles: Record<
    BoutiquePackageItem['palette'],
    {
      frame: string;
      btn: string;
      badge: string;
      accentText: string;
    }
  > = {
    arctic: {
      frame:
        'border-[#93C5FD] bg-gradient-to-b from-[#F0F9FF] via-[#E0F2FE] to-[#DBEAFE] shadow-[0_18px_40px_-20px_rgba(37,99,235,0.4)]',
      btn: 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_10px_22px_-8px_rgba(37,99,235,0.55)]',
      badge: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#93C5FD]',
      accentText: 'text-[#1E3A8A]',
    },
    ocean: {
      frame:
        'border-[#38BDF8] bg-gradient-to-b from-[#E0F2FE] via-[#BAE6FD] to-[#E0F2FE] shadow-[0_22px_46px_-18px_rgba(2,132,199,0.52)] ring-2 ring-[#7DD3FC]/70',
      btn: 'bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white shadow-[0_10px_22px_-8px_rgba(2,132,199,0.6)]',
      badge: 'bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-[#451A03] border-[#FCD34D]',
      accentText: 'text-[#0C4A6E]',
    },
    purple: {
      frame:
        'border-[#A78BFA] bg-gradient-to-b from-[#F5F3FF] via-[#EDE9FE] to-[#E0E7FF] shadow-[0_22px_46px_-18px_rgba(124,58,237,0.48)]',
      btn: 'bg-gradient-to-r from-[#7C3AED] to-[#4F46E5] text-white shadow-[0_10px_22px_-8px_rgba(124,58,237,0.55)]',
      badge: 'bg-gradient-to-r from-[#38BDF8] to-[#0284C7] text-white border-[#BAE6FD]',
      accentText: 'text-[#4C1D95]',
    },
    gold: {
      frame:
        'border-[#FBBF24] bg-gradient-to-b from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/70 shadow-[0_22px_46px_-18px_rgba(217,119,6,0.48)]',
      btn: 'bg-gradient-to-r from-[#EA580C] to-[#D97706] text-white shadow-[0_10px_22px_-8px_rgba(217,119,6,0.58)]',
      badge: 'bg-gradient-to-r from-[#FDE047] to-[#F97316] text-[#431407] border-[#FBBF24]',
      accentText: 'text-[#78350F]',
    },
  };

  return (
    <section
      aria-label="Khmer Boutique Service Packages"
      className="mx-auto max-w-[1200px] px-3 pt-6 pb-4 sm:px-6 sm:pt-8"
    >
      <div className="relative overflow-hidden rounded-[32px] border-2 border-[#BAE6FD] bg-gradient-to-b from-[#E0F2FE] via-[#F0F9FF] to-[#DBEAFE] px-4 pt-6 pb-8 shadow-[0_26px_64px_-28px_rgba(14,116,144,0.45)] sm:px-7 sm:pt-8 sm:pb-10">
        {/* Ambient frosty light glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[540px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(125,211,252,0.35)_50%,transparent_75%)] blur-xl"
        />

        {/* Header with running duck mascot peeking */}
        <div className="relative z-10 mb-7 flex flex-col items-center justify-center text-center">
          <div className="relative mb-2 inline-flex items-center gap-2 rounded-full border-2 border-white bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#2563EB] px-6 py-2 text-white shadow-[0_12px_30px_-10px_rgba(2,132,199,0.65)]">
            <Crown className="h-5 w-5 fill-[#FDE047] text-[#FDE047]" />
            <h2 className="font-display text-lg font-extrabold tracking-tight sm:text-2xl">
              Premium Packages
            </h2>
            <Sparkles className="h-4 w-4 text-[#FEF08A]" />
          </div>
          <p className="mt-1 max-w-xl text-xs font-medium text-[#0C4A6E] sm:text-sm">
            Choose your Khmer Boutique service package below — tap the{' '}
            <strong className="text-[#0369A1]">frozen blue ice box</strong> to shatter the ice and reveal the exclusive deal!
          </p>
        </div>

        {/* Exactly 4 Service Package Cards */}
        <div className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {packages.slice(0, 4).map((pkg) => {
            const style = paletteStyles[pkg.palette];
            const isFrozen = Boolean(pkg.frozenSpecial) && !iceBroken;

            return (
              <div key={pkg.id} className="relative pt-3">
                {/* Floating top badge (Most Popular / Best Value / Frozen Exclusive) */}
                {pkg.badgeText && (
                  <div
                    className={`absolute top-0 right-3 z-30 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[10px] font-extrabold shadow-md ${style.badge}`}
                  >
                    {pkg.frozenSpecial ? (
                      <Snowflake className="h-3 w-3" />
                    ) : (
                      <Crown className="h-3 w-3 fill-current" />
                    )}
                    <span>{pkg.badgeText}</span>
                  </div>
                )}

                <div
                  className={`relative flex h-full min-h-[300px] flex-col justify-between overflow-hidden rounded-[26px] border-2 p-5 text-center transition-all duration-300 ${style.frame} ${
                    !isFrozen ? 'hover:-translate-y-1.5' : ''
                  }`}
                >
                  {/* Realistic snow cap along the top edge of every card */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-[radial-gradient(ellipse_26%_95%_at_16%_10%,rgba(255,255,255,0.96)_0%,transparent_72%),radial-gradient(ellipse_32%_100%_at_52%_0%,rgba(255,255,255,0.98)_0%,transparent_72%),radial-gradient(ellipse_28%_90%_at_84%_10%,rgba(255,255,255,0.95)_0%,transparent_72%)]"
                  />

                  {/* Subtle frost ice bank along bottom edge */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-[linear-gradient(180deg,transparent_0%,rgba(255,255,255,0.72)_100%)]"
                  />

                  {/* Card inner content */}
                  <div
                    className={`relative z-10 flex h-full flex-col justify-between transition-all duration-500 ${
                      isFrozen
                        ? 'select-none blur-[6px] opacity-40 scale-[0.96]'
                        : pkg.frozenSpecial
                          ? 'animate-price-reveal opacity-100 scale-100'
                          : ''
                    }`}
                  >
                    <div>
                      <div className="mt-1">
                        <BoutiqueGiftBoxSvg palette={pkg.palette} />
                      </div>
                      <h3 className={`mt-2 font-display text-lg font-extrabold ${style.accentText}`}>
                        {pkg.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                        {pkg.description}
                      </p>
                      <ul className="mt-3 space-y-1 text-left text-[11px] font-medium text-[#475569]">
                        {pkg.features.map((feat) => (
                          <li key={feat} className="flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0EA5E9]" />
                            <span className="truncate">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className={`inline-flex items-center gap-1.5 rounded-full bg-white/85 px-4 py-1 font-display text-sm font-black shadow-xs ${style.accentText}`}>
                        <Tag className="h-3.5 w-3.5 text-[#0284C7]" />
                        <span>{pkg.priceLabel}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectPackage?.(pkg)}
                        className={`inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition-all hover:brightness-105 active:scale-[0.98] ${style.btn}`}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{pkg.ctaLabel}</span>
                      </button>
                    </div>
                  </div>

                  {/* TRANSPARENT FROZEN BLUE ICE OVERLAY (exclusively on the Special Ice card!) */}
                  {isFrozen && (
                    <button
                      type="button"
                      data-testid="boutique-blue-ice-btn"
                      onClick={handleBreakIce}
                      aria-label="Break blue ice to reveal special exclusive package"
                      className="ice-pane-blue group absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center rounded-[24px] p-4 text-center focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
                    >
                      {/* Glossy crystal bevel reflections */}
                      <div className="pointer-events-none absolute -top-8 -left-8 h-32 w-24 rotate-25 bg-white/45 blur-md transition-transform duration-500 group-hover:translate-x-4" />
                      <div className="pointer-events-none absolute -right-4 bottom-4 h-24 w-16 -rotate-20 bg-[#E0F2FE]/45 blur-md" />

                      {/* Jagged frozen blue crystal crack lines */}
                      <svg
                        viewBox="0 0 220 300"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
                      >
                        <g stroke="rgba(255,255,255,0.9)" strokeWidth="1.6" fill="none">
                          <path d="M110 148 L72 96 L46 42 L18 14" />
                          <path d="M72 96 L108 58 L122 12" />
                          <path d="M110 148 L156 106 L194 56" />
                          <path d="M156 106 L186 154 L214 176" />
                          <path d="M110 148 L138 214 L172 268" />
                          <path d="M110 148 L64 202 L26 254" />
                          <path d="M64 202 L38 146 L8 122" />
                        </g>
                        <g stroke="rgba(3,105,161,0.45)" strokeWidth="1" fill="none">
                          <path d="M112 150 L74 98 L48 44" />
                          <path d="M112 150 L158 108 L196 58" />
                          <path d="M112 150 L66 204 L28 256" />
                        </g>
                      </svg>

                      {/* Floating icy crystal badge */}
                      <div className="relative z-10 flex flex-col items-center gap-2 rounded-[22px] border border-white/85 bg-[#0369A1]/70 px-5 py-4 text-white shadow-[0_14px_34px_-8px_rgba(12,74,110,0.75)] backdrop-blur-sm transition-transform duration-300 group-hover:scale-105">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-white/35 to-[#7DD3FC]/35 ring-1 ring-white/65">
                          <Lock className="h-6 w-6 text-white drop-shadow" />
                        </div>
                        <div className="inline-flex items-center gap-1 text-[10px] font-extrabold tracking-[0.14em] text-[#E0F2FE] uppercase">
                          <Snowflake
                            className="h-3.5 w-3.5 animate-spin"
                            style={{ animationDuration: '8s' }}
                          />
                          <span>Frozen Exclusive</span>
                        </div>
                        <div className="font-display text-sm font-extrabold">
                          Click to Break Ice!
                        </div>
                        <div className="text-[11px] font-medium text-[#BAE6FD]">
                          Reveal mystery special price
                        </div>
                      </div>
                    </button>
                  )}
                </div>

                {/* REALISTIC BLUE ICE SHATTER BURST + GLOWING PARTICLES */}
                {pkg.frozenSpecial && bursting && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-40 overflow-visible"
                  >
                    <div className="animate-ice-flash absolute inset-2 rounded-[26px] border-2 border-white bg-[radial-gradient(circle,rgba(255,255,255,0.9)_0%,rgba(56,189,248,0.55)_48%,transparent_100%)]" />
                    {BLUE_ICE_SHARDS.map((shard) => (
                      <span
                        key={shard.id}
                        style={
                          {
                            left: shard.left,
                            top: shard.top,
                            width: `${shard.w}px`,
                            height: `${shard.h}px`,
                            clipPath: shard.clip,
                            animationDelay: shard.delay,
                            '--tx': shard.tx,
                            '--ty': shard.ty,
                            '--rot': shard.rot,
                          } as React.CSSProperties
                        }
                        className={`animate-ice-shard absolute bg-gradient-to-br ${shard.grad} opacity-95 shadow-[0_0_14px_rgba(56,189,248,0.85)]`}
                      />
                    ))}
                    {ICE_PARTICLES.map((pt, idx) => (
                      <span
                        key={`p-${idx}`}
                        style={
                          {
                            left: pt.left,
                            top: pt.top,
                            width: `${pt.size}px`,
                            height: `${pt.size}px`,
                            animationDelay: pt.delay,
                            '--tx': pt.tx,
                            '--ty': pt.ty,
                            '--rot': '180deg',
                          } as React.CSSProperties
                        }
                        className="animate-ice-shard absolute rounded-full bg-white shadow-[0_0_16px_rgba(125,211,252,1)]"
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
