import React from 'react';

interface BaseProps {
  children: React.ReactNode;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'white' | 'red' | 'blue';
  snowEnabled?: boolean;
}

type SnowIceButtonProps = BaseProps &
  (
    | (React.ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined })
    | (React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })
  );

const BUTTON_SNOWFLAKES = [
  { left: '12%', size: 4, dur: '3.8s', delay: '0s', sway: '6px' },
  { left: '28%', size: 3, dur: '4.6s', delay: '-1.4s', sway: '-5px' },
  { left: '46%', size: 5, dur: '4.1s', delay: '-0.8s', sway: '7px' },
  { left: '66%', size: 3.5, dur: '5.0s', delay: '-2.3s', sway: '-6px' },
  { left: '84%', size: 4.5, dur: '3.9s', delay: '-1.9s', sway: '5px' },
];

/**
 * Fluffy white snow cap with pale sky-blue dripping icicles hanging cleanly over top edge,
 * matching the requested tactile 3D winter ice button aesthetic.
 */
export const SnowCapSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 240 28"
    preserveAspectRatio="none"
    className={`pointer-events-none absolute -top-[7px] left-[-1px] right-[-1px] z-20 h-[22px] w-[calc(100%+2px)] overflow-visible ${className}`}
  >
    {/* Pale sky-blue ice underside with dripping icicles */}
    <path
      d="M2,11 Q12,3 24,10 Q38,2 54,10 Q70,2 86,10 Q104,2 120,10 Q138,2 154,10 Q172,2 188,10 Q204,2 220,10 Q232,4 238,11 L238,17 Q233,24 231,15 Q226,13 220,15 Q215,21 213,14 Q202,12 191,15 Q186,25 184,14 Q171,12 159,15 Q154,22 152,14 Q138,12 125,15 Q120,24 118,14 Q102,12 88,15 Q82,23 80,14 Q66,12 52,15 Q47,22 45,14 Q32,12 18,15 Q11,26 8,15 L2,15 Z"
      fill="#cfe5fb"
      stroke="#9fc5ee"
      strokeWidth="1"
    />
    {/* Fluffy pure-white snow mounds along the top */}
    <path
      d="M3,11 Q12,1 25,8 Q39,0 55,8 Q70,0 87,8 Q104,0 120,8 Q138,0 155,8 Q172,0 189,8 Q205,0 221,8 Q232,2 237,11 L235,12 Q220,10 202,12 Q180,10 158,12 Q134,10 112,12 Q88,10 66,12 Q42,10 20,12 L5,12 Z"
      fill="#ffffff"
    />
  </svg>
);

export const InsideSnowfall: React.FC<{ tone?: 'white' | 'red' | 'blue'; dense?: boolean }> = ({
  tone = 'white',
  dense = false,
}) => {
  const flakes = dense
    ? [
        ...BUTTON_SNOWFLAKES,
        { left: '20%', size: 4, dur: '4.4s', delay: '-3.1s', sway: '8px' },
        { left: '56%', size: 3.5, dur: '3.7s', delay: '-2.0s', sway: '-7px' },
        { left: '76%', size: 5, dur: '4.9s', delay: '-0.6s', sway: '6px' },
      ]
    : BUTTON_SNOWFLAKES;

  const dotColor =
    tone === 'white'
      ? 'bg-sky-200/90 shadow-[0_0_6px_rgba(125,211,252,0.95)]'
      : 'bg-white/95 shadow-[0_0_6px_rgba(255,255,255,0.95)]';

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[inherit]"
    >
      {flakes.map((f, idx) => (
        <span
          key={idx}
          style={
            {
              left: f.left,
              top: '-6px',
              width: `${f.size}px`,
              height: `${f.size}px`,
              '--snow-dur': f.dur,
              '--sway': f.sway,
              animationDelay: f.delay,
            } as React.CSSProperties
          }
          className={`animate-snow-in-card absolute rounded-full ${dotColor}`}
        />
      ))}
    </span>
  );
};

export const SnowIceButton: React.FC<SnowIceButtonProps> = ({
  children,
  className = '',
  size = 'md',
  tone = 'white',
  snowEnabled = true,
  ...rest
}) => {
  const sizeClass =
    size === 'sm'
      ? 'min-h-[38px] px-3.5 pt-2.5 pb-1.5 text-xs rounded-[14px]'
      : size === 'lg'
        ? 'min-h-[50px] px-6 pt-3 pb-2 text-sm rounded-[20px]'
        : 'min-h-[42px] px-4 pt-2.5 pb-1.5 text-xs sm:text-[13px] rounded-[16px]';

  const toneClass =
    tone === 'red'
      ? 'ice-card-red'
      : tone === 'blue'
        ? 'ice-card-blue'
        : 'btn-snow-ice';

  const sharedClass = `relative ${toneClass} inline-flex cursor-pointer items-center justify-center gap-1.5 font-display font-extrabold whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-55 ${sizeClass} ${className}`;

  if ('href' in rest && typeof rest.href === 'string') {
    const { href, ...anchorProps } = rest;
    return (
      <a href={href} className={sharedClass} {...anchorProps}>
        {snowEnabled && <InsideSnowfall tone={tone} />}
        <SnowCapSvg />
        <span className="relative z-20 inline-flex items-center gap-1.5">{children}</span>
      </a>
    );
  }

  const buttonProps = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={buttonProps.type ?? 'button'} className={sharedClass} {...buttonProps}>
      {snowEnabled && <InsideSnowfall tone={tone} />}
      <SnowCapSvg />
      <span className="relative z-20 inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
};
