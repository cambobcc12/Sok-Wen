import React, { useMemo, useRef, useState } from 'react';
import { Check, Flame, Snowflake, Sparkles } from 'lucide-react';
import {
  formatUsd,
  getEffectiveDiscountPercent,
  type TopUpPackage,
} from '../utils/storeLogic';

interface RedIceShatterCardProps {
  pkg: TopUpPackage;
  productDiscountPercent?: number;
  active: boolean;
  shattered: boolean;
  isKm: boolean;
  tone?: 'blue' | 'red';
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
  redHue: string;
  blueHue: string;
}

const CRYSTAL_SHARDS: ShardSpec[] = [
  { id: 0, left: '10%', top: '14%', w: 28, h: 24, tx: '-76px', ty: '-60px', rot: '-185deg', clip: 'polygon(12% 0%, 100% 30%, 40% 100%)', delay: '0ms', redHue: 'from-[#FFE4EC] via-[#F43F5E] to-[#9F1239]', blueHue: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 1, left: '32%', top: '6%', w: 34, h: 26, tx: '-26px', ty: '-82px', rot: '145deg', clip: 'polygon(50% 0%, 100% 72%, 0% 88%)', delay: '16ms', redHue: 'from-[#FFF1F2] via-[#E11D48] to-[#881337]', blueHue: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]' },
  { id: 2, left: '56%', top: '10%', w: 30, h: 22, tx: '28px', ty: '-76px', rot: '220deg', clip: 'polygon(0% 18%, 92% 0%, 66% 100%)', delay: '10ms', redHue: 'from-[#FFE4E6] via-[#FB7185] to-[#9F1239]', blueHue: 'from-white via-[#38BDF8] to-[#0284C7]' },
  { id: 3, left: '78%', top: '16%', w: 28, h: 28, tx: '80px', ty: '-54px', rot: '195deg', clip: 'polygon(22% 0%, 100% 42%, 48% 100%, 0% 62%)', delay: '22ms', redHue: 'from-[#FFF5F7] via-[#E11D48] to-[#881337]', blueHue: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]' },
  { id: 4, left: '6%', top: '42%', w: 26, h: 30, tx: '-88px', ty: '-6px', rot: '-210deg', clip: 'polygon(0% 45%, 85% 0%, 100% 95%)', delay: '12ms', redHue: 'from-[#FECDD3] via-[#E11D48] to-[#9F1239]', blueHue: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 5, left: '28%', top: '38%', w: 36, h: 28, tx: '-48px', ty: '18px', rot: '-160deg', clip: 'polygon(18% 0%, 100% 22%, 72% 100%, 0% 75%)', delay: '0ms', redHue: 'from-[#FFF1F2] via-[#F43F5E] to-[#9F1239]', blueHue: 'from-[#F0F9FF] via-[#38BDF8] to-[#0369A1]' },
  { id: 6, left: '48%', top: '40%', w: 30, h: 26, tx: '4px', ty: '54px', rot: '175deg', clip: 'polygon(48% 0%, 100% 48%, 35% 100%, 0% 42%)', delay: '24ms', redHue: 'from-[#FFE4E6] via-[#E11D48] to-[#881337]', blueHue: 'from-white via-[#7DD3FC] to-[#0284C7]' },
  { id: 7, left: '70%', top: '42%', w: 32, h: 24, tx: '66px', ty: '16px', rot: '245deg', clip: 'polygon(0% 10%, 100% 35%, 58% 100%)', delay: '14ms', redHue: 'from-[#FFF5F7] via-[#FB7185] to-[#9F1239]', blueHue: 'from-[#E0F2FE] via-[#38BDF8] to-[#0369A1]' },
  { id: 8, left: '84%', top: '48%', w: 24, h: 28, tx: '90px', ty: '-10px', rot: '160deg', clip: 'polygon(30% 0%, 100% 55%, 20% 100%)', delay: '8ms', redHue: 'from-[#FECDD3] via-[#E11D48] to-[#881337]', blueHue: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 9, left: '14%', top: '68%', w: 30, h: 22, tx: '-64px', ty: '66px', rot: '-235deg', clip: 'polygon(0% 0%, 95% 28%, 42% 100%)', delay: '18ms', redHue: 'from-[#FFE4E6] via-[#F43F5E] to-[#9F1239]', blueHue: 'from-[#F0F9FF] via-[#7DD3FC] to-[#0369A1]' },
  { id: 10, left: '38%', top: '70%', w: 26, h: 24, tx: '-18px', ty: '80px', rot: '190deg', clip: 'polygon(52% 0%, 100% 85%, 0% 72%)', delay: '12ms', redHue: 'from-[#FFF1F2] via-[#E11D48] to-[#881337]', blueHue: 'from-white via-[#38BDF8] to-[#0284C7]' },
  { id: 11, left: '62%', top: '72%', w: 30, h: 22, tx: '34px', ty: '74px', rot: '-170deg', clip: 'polygon(12% 15%, 100% 0%, 72% 100%)', delay: '26ms', redHue: 'from-[#FECDD3] via-[#F43F5E] to-[#9F1239]', blueHue: 'from-[#E0F2FE] via-[#7DD3FC] to-[#0369A1]' },
  { id: 12, left: '80%', top: '72%', w: 24, h: 22, tx: '72px', ty: '64px', rot: '260deg', clip: 'polygon(0% 35%, 88% 8%, 100% 100%)', delay: '6ms', redHue: 'from-[#FFF5F7] via-[#E11D48] to-[#881337]', blueHue: 'from-white via-[#BAE6FD] to-[#0284C7]' },
  { id: 13, left: '44%', top: '24%', w: 18, h: 16, tx: '-12px', ty: '-56px', rot: '310deg', clip: 'polygon(50% 0%, 100% 100%, 0% 90%)', delay: '4ms', redHue: 'from-white via-[#FDA4AF] to-[#E11D48]', blueHue: 'from-white via-[#E0F2FE] to-[#38BDF8]' },
  { id: 14, left: '20%', top: '54%', w: 18, h: 18, tx: '-68px', ty: '36px', rot: '-290deg', clip: 'polygon(0% 25%, 100% 0%, 60% 100%)', delay: '10ms', redHue: 'from-white via-[#FB7185] to-[#BE123C]', blueHue: 'from-white via-[#7DD3FC] to-[#0284C7]' },
  { id: 15, left: '66%', top: '26%', w: 20, h: 18, tx: '58px', ty: '-34px', rot: '280deg', clip: 'polygon(40% 0%, 100% 72%, 0% 100%)', delay: '14ms', redHue: 'from-white via-[#FDA4AF] to-[#E11D48]', blueHue: 'from-white via-[#BAE6FD] to-[#0EA5E9]' },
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

    const bufferSize = Math.floor(ctx.sampleRate * 0.15);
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
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    [2720, 3680, 4880, 5620].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.024);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.74, now + 0.2 + idx * 0.02);
      og.gain.setValueAtTime(0.042, now + idx * 0.024);
      og.gain.exponentialRampToValueAtTime(0.0008, now + 0.22 + idx * 0.02);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + idx * 0.024);
      osc.stop(now + 0.25 + idx * 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 480);
  } catch {
    // Silent fallback if browser blocks autoplay audio
  }
}

export const RedIceShatterCard: React.FC<RedIceShatterCardProps> = ({
  pkg,
  productDiscountPercent,
  active,
  shattered,
  isKm,
  tone = 'blue',
  onShatterAndSelect,
}) => {
  const [bursting, setBursting] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isBlue = tone === 'blue';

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
    if (!shattered) {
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
      }, 780);
    }
    onShatterAndSelect(pkg.id);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        data-testid={`special-ice-card-${pkg.id}`}
        className={`relative flex min-h-[128px] w-full cursor-pointer flex-col items-start justify-between overflow-hidden rounded-2xl p-3.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isBlue
            ? 'focus-visible:outline-[#0284C7]'
            : 'focus-visible:outline-[#E11D48]'
        } ${
          shattered
            ? active
              ? isBlue
                ? 'border-2 border-[#0284C7] bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE] to-[#BAE6FD]/65 ring-2 ring-[#0EA5E9] shadow-[0_14px_30px_-14px_rgba(14,165,233,0.5)]'
                : 'ice-box-red ring-2 ring-[#E11D48] bg-gradient-to-br from-[#FFF1F3] via-[#FFE2E8] to-[#FFD5DF]'
              : isBlue
                ? 'border-2 border-[#7DD3FC] bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE] shadow-[0_10px_24px_-14px_rgba(14,165,233,0.4)] hover:-translate-y-0.5'
                : 'ice-box-red hover:translate-y-[-2px]'
            : isBlue
              ? 'border-2 border-[#7DD3FC] bg-gradient-to-br from-[#F0F9FF] via-[#BAE6FD] to-[#7DD3FC] shadow-[0_14px_32px_-12px_rgba(14,165,233,0.58)] hover:scale-[1.02]'
              : 'border-2 border-[#FB7185] bg-gradient-to-br from-[#FFF1F4] via-[#FFE0E6] to-[#FECDD3] shadow-[0_12px_28px_-12px_rgba(225,29,72,0.52)] hover:scale-[1.02]'
        }`}
      >
        {/* Subtle snow cap frost edge along top of card */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 18"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 left-0 right-0 z-10 h-3.5 w-full opacity-95"
        >
          <path
            d="M0,0 L200,0 L200,7 C182,13 166,4 146,11 C124,18 106,5 84,12 C62,17 44,4 22,11 C10,14 4,8 0,7 Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
        </svg>

        {/* Top label + badge row */}
        <div className="relative z-10 mt-1 flex w-full items-start justify-between gap-1.5">
          <span
            className={`line-clamp-2 text-[13px] font-bold leading-snug ${
              isBlue ? 'text-[#0C4A6E]' : 'text-[#4C0519]'
            }`}
          >
            {pkg.label}
          </span>
          {shattered && active ? (
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-xs ${
                isBlue ? 'bg-[#0284C7]' : 'bg-[#E11D48]'
              }`}
            >
              <Check className="h-3 w-3" />
            </span>
          ) : (
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white shadow-xs ${
                isBlue
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#0369A1]'
                  : 'bg-gradient-to-r from-[#E11D48] to-[#9F1239]'
              }`}
            >
              {isBlue ? <Snowflake className="h-2.5 w-2.5" /> : <Flame className="h-2.5 w-2.5" />}
              <span>{pct > 0 ? `-${pct}%` : 'VIP'}</span>
            </span>
          )}
        </div>

        {/* Underlying special price (blurred while frozen, pops sharply once shattered!) */}
        <div
          className={`relative z-10 mt-2 w-full transition-all duration-300 ${
            shattered
              ? 'animate-price-reveal blur-0 opacity-100'
              : 'select-none blur-[6px] opacity-55'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            {pkg.bonus ? (
              <span
                className={`truncate text-[11px] font-semibold ${
                  isBlue ? 'text-[#0369A1]' : 'text-[#9F1239]'
                }`}
              >
                {pkg.bonus}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                  isBlue ? 'text-[#0284C7]' : 'text-[#BE123C]'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" />
                {isKm ? 'តម្លៃពិសេស' : 'Special Price'}
              </span>
            )}
            {pct > 0 && (
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                  isBlue ? 'bg-[#0284C7]' : 'bg-[#E11D48]'
                }`}
              >
                -{pct}%
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
            <span
              className={`font-display text-lg font-extrabold tabular-nums ${
                isBlue ? 'text-[#0369A1]' : 'text-[#BE123C]'
              }`}
            >
              {formatUsd(pkg.priceUsd)}
            </span>
            {pkg.originalPriceUsd && (
              <span className="font-display text-[11px] tabular-nums text-[#64748B] line-through">
                {formatUsd(pkg.originalPriceUsd)}
              </span>
            )}
          </div>
        </div>

        {/* TRANSLUCENT FROZEN ICE CRYSTAL COVER (visible strictly before shatter) */}
        {!shattered && (
          <div
            aria-hidden="true"
            className={`${
              isBlue ? 'ice-pane-blue' : 'ice-pane-red'
            } absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl p-2 text-center`}
          >
            {/* Glossy diagonal crystal sheen */}
            <div className="pointer-events-none absolute -top-6 -left-6 h-24 w-16 rotate-25 bg-white/45 blur-md" />
            <div className="pointer-events-none absolute right-2 bottom-2 h-14 w-10 -rotate-20 bg-white/35 blur-sm" />

            {/* Realistic hairline crystal cracks SVG */}
            <svg
              viewBox="0 0 180 120"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
            >
              <g stroke="rgba(255,255,255,0.92)" strokeWidth="1.25" fill="none">
                <path d="M90 58 L62 28 L42 12" />
                <path d="M62 28 L76 4" />
                <path d="M90 58 L128 36 L160 16" />
                <path d="M128 36 L142 64" />
                <path d="M90 58 L108 92 L134 114" />
                <path d="M90 58 L54 78 L18 98" />
                <path d="M54 78 L36 52 L8 46" />
              </g>
              <g
                stroke={isBlue ? 'rgba(3,105,161,0.45)' : 'rgba(136,19,55,0.42)'}
                strokeWidth="0.9"
                fill="none"
              >
                <path d="M91 59 L63 29 L43 13" />
                <path d="M91 59 L129 37 L161 17" />
                <path d="M91 59 L55 79 L19 99" />
              </g>
            </svg>

            {/* Crystal center call-to-shatter badge */}
            <div
              className={`relative z-10 flex flex-col items-center gap-1 rounded-xl border border-white/85 px-3 py-1.5 text-white shadow-[0_6px_16px_-4px_rgba(3,105,161,0.55)] backdrop-blur-xs ${
                isBlue ? 'bg-[#0369A1]/70' : 'bg-[#881337]/65'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-extrabold tracking-wide uppercase">
                <Snowflake
                  className="h-3 w-3 animate-spin text-[#E0F2FE]"
                  style={{ animationDuration: '9s' }}
                />
                <span>
                  {isBlue
                    ? isKm
                      ? 'ទឹកកកពិសេស'
                      : 'Frozen Special'
                    : isKm
                      ? 'កញ្ចក់ទឹកកកក្រហម'
                      : 'Red Ice Locked'}
                </span>
              </div>
              <div className="text-[11px] font-bold text-[#E0F2FE]">
                {isKm ? 'ចុចបំបែកទឹកកកមើលតម្លៃ!' : 'Tap to break ice!'}
              </div>
            </div>
          </div>
        )}
      </button>

      {/* REALISTIC SHATTERED CRYSTAL SHARDS + GLOWING PARTICLES + IMPACT FLASH */}
      {bursting && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-visible"
        >
          {/* Crisp impact flash ring */}
          <div
            className={`animate-ice-flash absolute inset-2 rounded-2xl border-2 border-white ${
              isBlue
                ? 'bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(56,189,248,0.52)_52%,transparent_100%)]'
                : 'bg-[radial-gradient(circle,rgba(255,255,255,0.82)_0%,rgba(244,63,94,0.45)_55%,transparent_100%)]'
            }`}
          />

          {/* 16 jagged polygonal flying crystal ice shards */}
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
              className={`animate-ice-shard absolute bg-gradient-to-br ${
                isBlue ? shard.blueHue : shard.redHue
              } opacity-95 ${
                isBlue
                  ? 'shadow-[0_2px_12px_rgba(14,165,233,0.65)]'
                  : 'shadow-[0_2px_10px_rgba(225,29,72,0.55)]'
              }`}
            />
          ))}

          {/* Glowing ice dust sparkles */}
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
