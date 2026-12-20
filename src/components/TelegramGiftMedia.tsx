import React, { useEffect, useRef, useState } from 'react';
import lottie, { type AnimationItem } from 'lottie-web';

interface TelegramGiftMediaProps {
  animationUrl?: string | null;
  animationFormat?: 'tgs' | 'webm' | 'image';
  thumbUrl?: string | null;
  emoji?: string;
  alt?: string;
  className?: string;
}

const tgsJsonCache = new Map<string, object>();

async function loadTgsAnimationData(url: string): Promise<object | null> {
  const cached = tgsJsonCache.get(url);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);

  let jsonText: string;
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (isGzip) {
    if (typeof DecompressionStream === 'undefined') {
      return null;
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    jsonText = await new Response(stream).text();
  } else {
    jsonText = new TextDecoder().decode(bytes);
  }

  const parsed = JSON.parse(jsonText) as object;
  if (!parsed || typeof parsed !== 'object') return null;

  if (tgsJsonCache.size > 60) {
    const firstKey = tgsJsonCache.keys().next().value;
    if (firstKey) tgsJsonCache.delete(firstKey);
  }
  tgsJsonCache.set(url, parsed);
  return parsed;
}

/**
 * Renders real Telegram Gift artwork at full crisp vector/video motion:
 *  - `.tgs` (gzipped Lottie vector stickers) via lottie-web
 *  - `.webm` (VP9 animated video stickers) via <video>
 *  - `.webp` / `.png` / `.jpg` fallback via <img>
 *  - emoji fallback if no media loads
 */
export const TelegramGiftMedia: React.FC<TelegramGiftMediaProps> = ({
  animationUrl,
  animationFormat,
  thumbUrl,
  emoji = '🎁',
  alt = 'Telegram Gift',
  className = 'h-full w-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'tgs' | 'webm' | 'image' | 'emoji'>(() => {
    if (animationUrl && animationFormat === 'tgs') return 'tgs';
    if (animationUrl && animationFormat === 'webm') return 'webm';
    if (animationUrl && animationFormat === 'image') return 'image';
    if (thumbUrl) return 'image';
    return 'emoji';
  });
  const [tgsReady, setTgsReady] = useState(false);

  useEffect(() => {
    setTgsReady(false);
    if (animationUrl && animationFormat === 'tgs') {
      setMode('tgs');
    } else if (animationUrl && animationFormat === 'webm') {
      setMode('webm');
    } else if (animationUrl && animationFormat === 'image') {
      setMode('image');
    } else if (thumbUrl) {
      setMode('image');
    } else {
      setMode('emoji');
    }
  }, [animationUrl, animationFormat, thumbUrl]);

  useEffect(() => {
    if (mode !== 'tgs' || !animationUrl) return;
    let cancelled = false;
    let anim: AnimationItem | null = null;

    void (async () => {
      try {
        const data = await loadTgsAnimationData(animationUrl);
        if (cancelled || !containerRef.current || !data) {
          if (!cancelled) setMode(thumbUrl ? 'image' : 'emoji');
          return;
        }
        containerRef.current.innerHTML = '';
        anim = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: structuredClone(data),
        });
        if (!cancelled) setTgsReady(true);
      } catch {
        if (!cancelled) setMode(thumbUrl ? 'image' : 'emoji');
      }
    })();

    return () => {
      cancelled = true;
      anim?.destroy();
    };
  }, [mode, animationUrl, thumbUrl]);

  if (mode === 'tgs' && animationUrl) {
    return (
      <div className={`relative flex items-center justify-center ${className}`}>
        <div
          ref={containerRef}
          aria-label={alt}
          className={`h-full w-full transition-opacity duration-300 ${
            tgsReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {!tgsReady && thumbUrl && (
          <img
            src={thumbUrl}
            alt={alt}
            className="absolute inset-0 h-full w-full object-contain"
          />
        )}
      </div>
    );
  }

  if (mode === 'webm' && animationUrl) {
    return (
      <video
        src={animationUrl}
        poster={thumbUrl ?? undefined}
        autoPlay
        loop
        muted
        playsInline
        onError={() => setMode(thumbUrl ? 'image' : 'emoji')}
        className={`${className} object-contain`}
      />
    );
  }

  const imageSrc =
    mode === 'image' ? (thumbUrl || (animationFormat === 'image' ? animationUrl : null)) : null;

  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        alt={alt}
        loading="lazy"
        onError={() => setMode('emoji')}
        className={`${className} object-contain`}
      />
    );
  }

  return (
    <span role="img" aria-label={alt} className="select-none text-5xl">
      {emoji}
    </span>
  );
};

interface TelegramGiftBackdropProps {
  centerColor?: string | null;
  edgeColor?: string | null;
  patternColor?: string | null;
  patternUrl?: string | null;
  className?: string;
  children: React.ReactNode;
}

const PATTERN_SPOTS: ReadonlyArray<{
  left: string;
  top: string;
  size: number;
  opacity: number;
}> = [
  { left: '14%', top: '12%', size: 22, opacity: 0.24 },
  { left: '78%', top: '10%', size: 22, opacity: 0.24 },
  { left: '8%', top: '44%', size: 24, opacity: 0.22 },
  { left: '82%', top: '42%', size: 24, opacity: 0.22 },
  { left: '16%', top: '76%', size: 20, opacity: 0.22 },
  { left: '76%', top: '74%', size: 20, opacity: 0.22 },
  { left: '47%', top: '6%', size: 17, opacity: 0.16 },
  { left: '48%', top: '84%', size: 17, opacity: 0.16 },
  { left: '28%', top: '22%', size: 16, opacity: 0.26 },
  { left: '66%', top: '22%', size: 16, opacity: 0.26 },
  { left: '27%', top: '64%', size: 15, opacity: 0.17 },
  { left: '67%', top: '64%', size: 15, opacity: 0.17 },
];

/**
 * Renders an authentic Telegram Collectible NFT Gift backdrop:
 *  - Official radial gradient (centerColor → edgeColor)
 *  - Official scattered symbol pattern tinted with patternColor via CSS alpha mask
 */
export const TelegramGiftBackdrop: React.FC<TelegramGiftBackdropProps> = ({
  centerColor,
  edgeColor,
  patternColor,
  patternUrl,
  className = '',
  children,
}) => {
  const hasBackdrop = Boolean(centerColor && edgeColor);
  const safeTint = patternColor || 'rgba(0,0,0,0.28)';

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${
        hasBackdrop
          ? ''
          : 'bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-[#FFF4F8]'
      } ${className}`}
      style={
        hasBackdrop
          ? {
              background: `radial-gradient(circle at 50% 48%, ${centerColor} 0%, ${edgeColor} 100%)`,
            }
          : undefined
      }
    >
      {hasBackdrop && patternUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {PATTERN_SPOTS.map((spot, idx) => (
            <div
              key={idx}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: spot.left,
                top: spot.top,
                width: `${spot.size}px`,
                height: `${spot.size}px`,
                opacity: spot.opacity,
                backgroundColor: safeTint,
                WebkitMaskImage: `url("${patternUrl}")`,
                maskImage: `url("${patternUrl}")`,
                WebkitMaskSize: 'contain',
                maskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                maskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
                maskPosition: 'center',
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle soft glow behind the gift artwork so bright flames/gems pop like Telegram */}
      {hasBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 62%)',
          }}
        />
      )}

      <div className="relative z-10 flex h-full w-full items-center justify-center">
        {children}
      </div>
    </div>
  );
};
