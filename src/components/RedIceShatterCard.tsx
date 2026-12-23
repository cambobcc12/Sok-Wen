import React, { useMemo, useRef, useState } from 'react';
import { Check, Flame, Snowflake, Sparkles } from 'lucide-react';
import {
  formatUsd,
  getEffectiveDiscountPercent,
  type TopUpPackage,
} from '../utils/storeLogic';
import { InsideSnowfall, SnowCapSvg } from './SnowIceButton';
import { classifyPackageKind, isVipCardKind } from '../utils/platformAnalytics';
import { DiamondGemArtIcon, VipCardArtIcon, VipCardPillBadge } from './PackageBadgeIcons';


export type IceTone = 'white' | 'red' | 'blue';

interface RedIceShatterCardProps {
  pkg: TopUpPackage;
  productDiscountPercent?: number;
  active: boolean;
  shattered: boolean;
  isKm: boolean;
  tone?: IceTone;
  snowEnabled?: boolean;
  requireShatter?: boolean;
  onShatterAndSelect: (pkgId: string) => void;
}

interface ShardSpec {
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
  hues: Record<IceTone, string>;
}

const CRYSTAL_SHARDS: ShardSpec[] = [
  { id: 0, left: '10%', top: '14%', w: 26, h: 22, tx: '-74px', ty: '-58px', rot: '-185deg', clip: 'polygon(12% 0%, 100% 30%, 40% 100%)', delay: '0ms', hues: { red: 'from-[#FFE4EC] via-[#F43F5E] to-[#9F1239]', blue: 'from-white via-[#BAE6FD] to-[#0284C7]', white: 'from-white via-[#E2E8F0] to-[#94A3B8]' } },
  { id: 1, left: '32%', top: '6%', w: 32, h: 24, tx: '-26px', ty: '-80px', rot: '145deg', clip: 'polygon(50% 0%, 100% 72%, 0% 88%)', delay: '16ms', hues: { red: 'from-[#FFF1F2] via-[#E11D48] to-[#881337]', blue: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]', white: 'from-white via-[#F1F5F9] to-[#BAE6FD]' } },
  { id: 2, left: '56%', top: '10%', w: 28, h: 20, tx: '28px', ty: '-74px', rot: '220deg', clip: 'polygon(0% 18%, 92% 0%, 66% 100%)', delay: '10ms', hues: { red: 'from-[#FFE4E6] via-[#FB7185] to-[#9F1239]', blue: 'from-white via-[#38BDF8] to-[#0284C7]', white: 'from-white via-[#E0F2FE] to-[#CBD5E1]' } },
  { id: 3, left: '78%', top: '16%', w: 26, h: 26, tx: '78px', ty: '-52px', rot: '195deg', clip: 'polygon(22% 0%, 100% 42%, 48% 100%, 0% 62%)', delay: '22ms', hues: { red: 'from-[#FFF5F7] via-[#E11D48] to-[#881337]', blue: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]', white: 'from-white via-[#F8FAFC] to-[#94A3B8]' } },
  { id: 4, left: '6%', top: '42%', w: 24, h: 28, tx: '-86px', ty: '-6px', rot: '-210deg', clip: 'polygon(0% 45%, 85% 0%, 100% 95%)', delay: '12ms', hues: { red: 'from-[#FECDD3] via-[#E11D48] to-[#9F1239]', blue: 'from-white via-[#BAE6FD] to-[#0284C7]', white: 'from-white via-[#E2E8F0] to-[#BAE6FD]' } },
  { id: 5, left: '28%', top: '38%', w: 34, h: 26, tx: '-46px', ty: '18px', rot: '-160deg', clip: 'polygon(18% 0%, 100% 22%, 72% 100%, 0% 75%)', delay: '0ms', hues: { red: 'from-[#FFF1F2] via-[#F43F5E] to-[#9F1239]', blue: 'from-[#F0F9FF] via-[#38BDF8] to-[#0369A1]', white: 'from-white via-[#F1F5F9] to-[#7DD3FC]' } },
  { id: 6, left: '48%', top: '40%', w: 28, h: 24, tx: '4px', ty: '52px', rot: '175deg', clip: 'polygon(48% 0%, 100% 48%, 35% 100%, 0% 42%)', delay: '24ms', hues: { red: 'from-[#FFE4E6] via-[#E11D48] to-[#881337]', blue: 'from-white via-[#7DD3FC] to-[#0284C7]', white: 'from-white via-[#E0F2FE] to-[#94A3B8]' } },
  { id: 7, left: '70%', top: '42%', w: 30, h: 22, tx: '64px', ty: '16px', rot: '245deg', clip: 'polygon(0% 10%, 100% 35%, 58% 100%)', delay: '14ms', hues: { red: 'from-[#FFF5F7] via-[#FB7185] to-[#9F1239]', blue: 'from-[#E0F2FE] via-[#38BDF8] to-[#0369A1]', white: 'from-white via-[#E2E8F0] to-[#CBD5E1]' } },
  { id: 8, left: '84%', top: '48%', w: 22, h: 26, tx: '88px', ty: '-10px', rot: '160deg', clip: 'polygon(30% 0%, 100% 55%, 20% 100%)', delay: '8ms', hues: { red: 'from-[#FECDD3] via-[#E11D48] to-[#881337]', blue: 'from-white via-[#BAE6FD] to-[#0284C7]', white: 'from-white via-[#F1F5F9] to-[#BAE6FD]' } },
  { id: 9, left: '14%', top: '68%', w: 28, h: 20, tx: '-62px', ty: '64px', rot: '-235deg', clip: 'polygon(0% 0%, 95% 28%, 42% 100%)', delay: '18ms', hues: { red: 'from-[#FFE4E6] via-[#F43F5E] to-[#9F1239]', blue: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]', white: 'from-white via-[#E0F2FE] to-[#94A3B8]' } },
  { id: 10, left: '38%', top: '70%', w: 24, h: 22, tx: '-18px', ty: '78px', rot: '190deg', clip: 'polygon(52% 0%, 100% 85%, 0% 72%)', delay: '12ms', hues: { red: 'from-[#FFF1F2] via-[#E11D48] to-[#881337]', blue: 'from-white via-[#38BDF8] to-[#0284C7]', white: 'from-white via-[#F8FAFC] to-[#CBD5E1]' } },
  { id: 11, left: '62%', top: '72%', w: 28, h: 20, tx: '34px', ty: '72px', rot: '-170deg', clip: 'polygon(12% 15%, 100% 0%, 72% 100%)', delay: '26ms', hues: { red: 'from-[#FECDD3] via-[#F43F5E] to-[#9F1239]', blue: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]', white: 'from-white via-[#E2E8F0] to-[#7DD3FC]' } },
];

const ICE_GLOW_PARTICLES = [
  { left: '18%', top: '22%', tx: '-40px', ty: '-48px', size: 6, delay: '18ms' },
  { left: '44%', top: '18%', tx: '12px', ty: '-66px', size: 5, delay: '36ms' },
  { left: '72%', top: '28%', tx: '52px', ty: '-40px', size: 7, delay: '0ms' },
  { left: '24%', top: '62%', tx: '-50px', ty: '42px', size: 5, delay: '28ms' },
  { left: '54%', top: '64%', tx: '20px', ty: '60px', size: 6, delay: '44ms' },
  { left: '78%', top: '60%', tx: '58px', ty: '38px', size: 5, delay: '12ms' },
];

/** Plays a crisp synthesized crystal ice crack sound using Web Audio API. */
function playGlassCrackSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.17));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'highpass';
    bandpass.frequency.setValueAtTime(2550, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    [2720, 3680, 4880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.024);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.74, now + 0.19 + idx * 0.02);
      og.gain.setValueAtTime(0.04, now + idx * 0.024);
      og.gain.exponentialRampToValueAtTime(0.0008, now + 0.21 + idx * 0.02);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + idx * 0.024);
      osc.stop(now + 0.24 + idx * 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Silent fallback
  }
}

export const RedIceShatterCard: React.FC<RedIceShatterCardProps> = ({
  pkg,
  productDiscountPercent,
  active,
  shattered,
  isKm,
  tone = 'blue',
  snowEnabled = true,
  requireShatter = true,
  onShatterAndSelect,
}) => {
  const [bursting, setBursting] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isRevealed = !requireShatter || shattered;

  const pkgKind = useMemo(() => classifyPackageKind(pkg.label, pkg.bonus), [pkg.label, pkg.bonus]);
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


  const handleClick = () => {
    if (!shattered && requireShatter) {
      playGlassCrackSound();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
      setBursting(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setBursting(false);
      }, 760);
    }
    onShatterAndSelect(pkg.id);
  };

  const cardSurfaceClass =
    tone === 'red' ? 'ice-card-red' : tone === 'blue' ? 'ice-card-blue' : 'ice-card-white';

  const ringClass = active
    ? tone === 'red'
      ? 'ring-2 ring-[#e11d48]'
      : tone === 'blue'
        ? 'ring-2 ring-[#0284c7]'
        : 'ring-2 ring-[#38bdf8]'
    : '';

  const labelColor =
    tone === 'red'
      ? 'text-[#4c0519]'
      : tone === 'blue'
        ? 'text-[#0c4a6e]'
        : 'text-[#182722]';

  const priceColor =
    tone === 'red'
      ? 'text-[#be123c]'
      : tone === 'blue'
        ? 'text-[#0369a1]'
        : 'text-[#0f172a]';

  const badgeBg =
    tone === 'red'
      ? 'bg-gradient-to-r from-[#e11d48] to-[#9f1239]'
      : tone === 'blue'
        ? 'bg-gradient-to-r from-[#0284c7] to-[#0369a1]'
        : 'bg-gradient-to-r from-[#0f172a] to-[#334155]';

  const checkBg =
    tone === 'red' ? 'bg-[#e11d48]' : tone === 'blue' ? 'bg-[#0284c7]' : 'bg-[#0ea5e9]';

  const vipGoldRing = isVipCard && !active ? 'ring-2 ring-[#F59E0B]/70' : '';

  return (
    <div className="relative pt-2">
      <button
        type="button"
        onClick={handleClick}
        data-testid={`special-ice-card-${pkg.id}`}
        data-package-kind={pkgKind}
        className={`relative flex min-h-[128px] w-full cursor-pointer flex-col items-start justify-between rounded-[18px] px-2.5 pt-5 pb-3 text-left sm:min-h-[136px] sm:rounded-[20px] sm:px-3.5 sm:pb-3.5 ${cardSurfaceClass} ${ringClass || vipGoldRing} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]`}
      >
        {/* Fluffy white snow cap with pale sky-blue dripping icicles hanging over top edge */}
        <SnowCapSvg />

        {/* Falling snowflakes INSIDE this ice button (toggled from Admin Panel!) */}
        {snowEnabled && <InsideSnowfall tone={tone} dense />}

        {/* Top VIP Card / Diamond visual identifier + discount / check badge */}
        <div className="relative z-20 flex w-full flex-col gap-1.5">
          <div className="flex w-full items-start justify-between gap-2">
            {isVipCard ? (
              <VipCardArtIcon kind={pkgKind} className="h-9 w-[50px] sm:h-10 sm:w-14" />
            ) : pkgKind === 'diamond' ? (
              <DiamondGemArtIcon className="h-7 w-7 sm:h-8 sm:w-8" />
            ) : (
              <span className="h-1" aria-hidden="true" />
            )}
            {isRevealed && active ? (
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-xs ${checkBg}`}>
                <Check className="h-3 w-3" />
              </span>
            ) : (
              <span
                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white shadow-xs ${badgeBg}`}
              >
                {tone === 'red' ? (
                  <Flame className="h-2.5 w-2.5" />
                ) : (
                  <Snowflake className="h-2.5 w-2.5" />
                )}
                <span>{pct > 0 ? `-${pct}%` : 'VIP'}</span>
              </span>
            )}
          </div>
          <div className="min-w-0 w-full">
            {isVipCard && (
              <div className="mb-1">
                <VipCardPillBadge kind={pkgKind} isKm={isKm} />
              </div>
            )}
            <span className={`block min-w-0 line-clamp-2 font-display text-xs font-extrabold leading-snug break-words sm:text-[13px] ${labelColor}`}>
              {pkg.label}
            </span>
          </div>
        </div>


        {/* Underlying price area (blurred before shatter on special deals, crisp after shatter) */}
        <div
          className={`relative z-20 mt-2 w-full transition-all duration-300 ${
            isRevealed
              ? 'animate-price-reveal blur-0 opacity-100'
              : 'select-none blur-[5px] opacity-45'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            {pkg.bonus ? (
              <span className={`truncate text-[10.5px] font-bold sm:text-[11px] ${priceColor}`}>
                {pkg.bonus}
              </span>
            ) : (
              <span className={`inline-flex items-center gap-0.5 truncate text-[10px] font-bold ${priceColor}`}>
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{isKm ? 'តម្លៃពិសេស' : 'Special Price'}</span>
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1">
            <span className={`font-display text-base font-extrabold tabular-nums sm:text-lg ${priceColor}`}>
              {formatUsd(pkg.priceUsd)}
            </span>
            {pkg.originalPriceUsd && (
              <span className="font-display text-[10.5px] tabular-nums text-[#64748b] line-through sm:text-[11px]">
                {formatUsd(pkg.originalPriceUsd)}
              </span>
            )}
          </div>
        </div>

        {/* Light frosted crystal shatter prompt over special deals until tapped */}
        {!isRevealed && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-end overflow-hidden rounded-[20px] p-2.5"
          >
            {/* Delicate hairline crystal cracks */}
            <svg
              viewBox="0 0 180 120"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
            >
              <g
                stroke={
                  tone === 'red'
                    ? 'rgba(190,18,60,0.4)'
                    : tone === 'blue'
                      ? 'rgba(2,132,199,0.42)'
                      : 'rgba(100,116,139,0.38)'
                }
                strokeWidth="1.2"
                fill="none"
              >
                <path d="M90 62 L64 32 L44 16" />
                <path d="M90 62 L126 38 L158 18" />
                <path d="M90 62 L108 94 L132 112" />
                <path d="M90 62 L52 80 L22 98" />
              </g>
            </svg>
            <div
              className={`relative z-10 inline-flex items-center gap-1 rounded-xl border border-white/90 px-2.5 py-1 text-[10.5px] font-extrabold text-white shadow-sm backdrop-blur-xs ${badgeBg}`}
            >
              <Snowflake className="h-3 w-3 animate-spin" style={{ animationDuration: '9s' }} />
              <span>{isKm ? 'ចុចបំបែកទឹកកក!' : 'Tap to shatter!'}</span>
            </div>
          </div>
        )}
      </button>

      {/* REALISTIC SHATTERED CRYSTAL SHARDS + IMPACT FLASH */}
      {bursting && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-visible"
        >
          <div
            className={`animate-ice-flash absolute inset-2 rounded-2xl border-2 border-white ${
              tone === 'red'
                ? 'bg-[radial-gradient(circle,rgba(255,255,255,0.88)_0%,rgba(244,63,94,0.45)_55%,transparent_100%)]'
                : tone === 'blue'
                  ? 'bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(56,189,248,0.5)_52%,transparent_100%)]'
                  : 'bg-[radial-gradient(circle,rgba(255,255,255,0.95)_0%,rgba(186,230,253,0.48)_55%,transparent_100%)]'
            }`}
          />
          {CRYSTAL_SHARDS.map((shard) => (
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
              className={`animate-ice-shard absolute bg-gradient-to-br ${shard.hues[tone]} opacity-95 shadow-[0_2px_10px_rgba(14,165,233,0.5)]`}
            />
          ))}
          {ICE_GLOW_PARTICLES.map((p, idx) => (
            <span
              key={`glow-${idx}`}
              style={
                {
                  left: p.left,
                  top: p.top,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animationDelay: p.delay,
                  '--tx': p.tx,
                  '--ty': p.ty,
                  '--rot': '180deg',
                } as React.CSSProperties
              }
              className="animate-ice-shard absolute rounded-full bg-white shadow-[0_0_10px_rgba(186,230,253,0.95)]"
            />
          ))}
        </div>
      )}
    </div>
  );
};
