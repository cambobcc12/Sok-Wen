import React, { useEffect, useState } from 'react';
import { Crown, Disc3, Flame, Gamepad2, Gem, Gift, Send, Shield, Sparkles } from 'lucide-react';
import type { ProductItem } from '../utils/storeLogic';
import { resolveAssetUrl } from '../utils/assetUrls';

interface ProductArtworkProps {
  product: ProductItem;
  compact?: boolean;
  muted?: boolean;
  square?: boolean;
}

const VARIANT_META: Record<
  ProductItem['artworkVariant'],
  {
    bg: string;
    glow: string;
    facetA: string;
    facetB: string;
    petal: string;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  moba: {
    bg: 'from-[#FFE4EE] via-[#F9C6DC] to-[#D977A6]',
    glow: '#FFFFFF',
    facetA: '#FF6AA9',
    facetB: '#C9145C',
    petal: '#FFE6F0',
    label: 'ARENA',
    Icon: Shield,
  },
  royale: {
    bg: 'from-[#FFF1F6] via-[#FCD5E5] to-[#E289AF]',
    glow: '#FFFFFF',
    facetA: '#FF85BA',
    facetB: '#B31253',
    petal: '#FFF0F6',
    label: 'ROYALE',
    Icon: Crown,
  },
  rpg: {
    bg: 'from-[#FCE7F3] via-[#E9D5FF] to-[#F472B6]',
    glow: '#FFFFFF',
    facetA: '#D946EF',
    facetB: '#9D174D',
    petal: '#FCE7F3',
    label: 'FANTASY',
    Icon: Gem,
  },
  giftcard: {
    bg: 'from-[#FFF5F8] via-[#FDE2EB] to-[#F2B6CD]',
    glow: '#FFFFFF',
    facetA: '#F472B6',
    facetB: '#BE185D',
    petal: '#FFF1F6',
    label: 'VOUCHER',
    Icon: Gift,
  },
  valorant: {
    bg: 'from-[#FFE0EC] via-[#F9A8C8] to-[#D83B7A]',
    glow: '#FFF5F9',
    facetA: '#FF5C9E',
    facetB: '#9B134C',
    petal: '#FFEBF3',
    label: 'BATTLE PASS',
    Icon: Flame,
  },
  roblox: {
    bg: 'from-[#F7E4EE] via-[#EBC5D9] to-[#C884A6]',
    glow: '#FFF8FB',
    facetA: '#D98CB2',
    facetB: '#7A2048',
    petal: '#FCEFF5',
    label: 'SANDBOX',
    Icon: Gamepad2,
  },
  steam: {
    bg: 'from-[#FDE5F1] via-[#E9C2DC] to-[#C46DA3]',
    glow: '#FFF6FB',
    facetA: '#EC68A8',
    facetB: '#7E1A5C',
    petal: '#FFEBF6',
    label: 'RIOT POINTS',
    Icon: Gem,
  },
  starlight: {
    bg: 'from-[#FFF0F6] via-[#FFC8DF] to-[#E6498E]',
    glow: '#FFFFFF',
    facetA: '#FF70AE',
    facetB: '#AD1457',
    petal: '#FFF3F8',
    label: 'VIP MEMBER',
    Icon: Sparkles,
  },
  music: {
    bg: 'from-[#F6E4EE] via-[#E4C2D5] to-[#BC88A7]',
    glow: '#FFF7FB',
    facetA: '#CE82AC',
    facetB: '#6E2B52',
    petal: '#FBEFF5',
    label: 'DIGITAL MEDIA',
    Icon: Disc3,
  },
  pro_apps: {
    bg: 'from-[#FFF1F7] via-[#F9CEE2] to-[#DE6FA4]',
    glow: '#FFFFFF',
    facetA: '#EC4899',
    facetB: '#9D174D',
    petal: '#FFE8F2',
    label: 'PRO APPS',
    Icon: Sparkles,
  },
  boost: {
    bg: 'from-[#FFF0F6] via-[#F5C6EC] to-[#D946EF]',
    glow: '#FFFFFF',
    facetA: '#E879F9',
    facetB: '#86198F',
    petal: '#FCE7F3',
    label: 'BOOST',
    Icon: Flame,
  },
  telegram: {
    bg: 'from-[#E0F5FF] via-[#BAE6FD] to-[#38BDF8]',
    glow: '#FFFFFF',
    facetA: '#229ED9',
    facetB: '#0369A1',
    petal: '#E0F2FE',
    label: 'TELEGRAM',
    Icon: Send,
  },
};

export const ProductArtwork: React.FC<ProductArtworkProps> = ({
  product,
  compact = false,
  muted = false,
  square = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = VARIANT_META[product.artworkVariant];
  const Icon = meta.Icon;

  const resolvedImageUrl = resolveAssetUrl(product.imageUrl);
  useEffect(() => {
    setImgFailed(false);
  }, [resolvedImageUrl]);
  const showImage = Boolean(resolvedImageUrl) && !imgFailed;

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-br ${meta.bg} ${
        compact ? 'h-full' : square ? 'h-full aspect-square' : 'aspect-[4/3]'
      } ${muted ? 'grayscale-[0.6] opacity-80' : ''}`}
    >
      {showImage ? (
        <img
          src={resolvedImageUrl}
          alt={product.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
          {/* Rich layered HD vector illustration */}
          <svg
            viewBox="0 0 360 270"
            className="absolute inset-0 h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={`rad-${product.id}`} cx="50%" cy="46%" r="58%">
                <stop offset="0%" stopColor={meta.glow} stopOpacity="0.92" />
                <stop offset="55%" stopColor={meta.glow} stopOpacity="0.32" />
                <stop offset="100%" stopColor={meta.facetB} stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`cardGrad-${product.id}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
                <stop offset="100%" stopColor={meta.facetA} stopOpacity="0.28" />
              </linearGradient>
              <linearGradient id={`gemGrad-${product.id}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="55%" stopColor={meta.facetA} stopOpacity="0.88" />
                <stop offset="100%" stopColor={meta.facetB} stopOpacity="0.95" />
              </linearGradient>
            </defs>

            {/* Ambient glow sphere */}
            <circle cx="180" cy="128" r="138" fill={`url(#rad-${product.id})`} />

            {/* Soft silk diagonal ribbons */}
            <path
              d="M-20 200 C80 120, 210 250, 380 130 L380 280 L-20 280 Z"
              fill={meta.glow}
              fillOpacity="0.24"
            />
            <path
              d="M-20 75 C110 150, 240 20, 390 100"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.48"
              strokeWidth="2"
            />

            {/* Floating crystal diamond shards */}
            <g transform="translate(68 68) rotate(-18)">
              <polygon
                points="0,-24 16,-4 0,24 -16,-4"
                fill={`url(#gemGrad-${product.id})`}
                stroke="#FFFFFF"
                strokeWidth="1.2"
                strokeOpacity="0.8"
              />
              <polygon points="0,-24 7,-4 0,6 -7,-4" fill="#FFFFFF" fillOpacity="0.55" />
            </g>
            <g transform="translate(296 82) rotate(22)">
              <polygon
                points="0,-18 12,-3 0,18 -12,-3"
                fill={`url(#gemGrad-${product.id})`}
                stroke="#FFFFFF"
                strokeWidth="1.1"
                strokeOpacity="0.75"
              />
              <polygon points="0,-18 5,-3 0,4 -5,-3" fill="#FFFFFF" fillOpacity="0.5" />
            </g>
            <g transform="translate(308 192) rotate(-12)">
              <polygon
                points="0,-14 10,-2 0,14 -10,-2"
                fill="#FFFFFF"
                fillOpacity="0.65"
                stroke="#FFFFFF"
                strokeOpacity="0.8"
                strokeWidth="1"
              />
            </g>

            {/* Drifting sakura petals */}
            <ellipse
              cx="56"
              cy="196"
              rx="14"
              ry="7"
              transform="rotate(-28 56 196)"
              fill={meta.petal}
              fillOpacity="0.86"
            />
            <ellipse
              cx="118"
              cy="46"
              rx="10"
              ry="5"
              transform="rotate(24 118 46)"
              fill={meta.petal}
              fillOpacity="0.78"
            />
            <ellipse
              cx="248"
              cy="222"
              rx="13"
              ry="6"
              transform="rotate(-18 248 222)"
              fill={meta.petal}
              fillOpacity="0.82"
            />

            {/* Precision crest halo behind centerpiece */}
            <circle
              cx="180"
              cy="126"
              r="76"
              fill={`url(#cardGrad-${product.id})`}
              stroke="#FFFFFF"
              strokeOpacity="0.78"
              strokeWidth="1.5"
            />
            <circle
              cx="180"
              cy="126"
              r="62"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.65"
              strokeWidth="1"
              strokeDasharray="5 5"
            />
          </svg>

          <div className="relative z-10 flex flex-col items-center gap-1 px-1.5 text-center sm:gap-1.5 sm:px-2">
            <div
              className={`flex items-center justify-center border border-white/90 bg-white/92 shadow-[0_8px_20px_-8px_rgba(140,20,70,0.38)] backdrop-blur-sm ${
                compact
                  ? 'h-7 w-7 rounded-lg'
                  : 'h-9 w-9 rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl'
              }`}
            >
              <Icon
                className={
                  compact
                    ? 'h-3.5 w-3.5 text-[#C9145C]'
                    : 'h-4 w-4 text-[#C9145C] sm:h-5 sm:w-5'
                }
              />
            </div>
            {!compact && (
              <div className="flex flex-col items-center leading-tight">
                <span className="font-display text-[7px] font-bold tracking-[0.14em] text-[#5C1232] sm:text-[9px]">
                  {meta.label}
                </span>
                <span className="font-display text-[9px] font-extrabold text-[#2A1121] sm:text-[11px]">
                  {product.currencyUnit}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
