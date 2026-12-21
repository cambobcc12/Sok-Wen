import React from 'react';

interface BaseProps {
  children: React.ReactNode;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

type SnowIceButtonProps = BaseProps &
  (
    | (React.ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined })
    | (React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })
  );

/**
 * Tactile 3D rounded button topped with a fluffy white snow cap & pale sky-blue dripping icicles,
 * faithfully matching the requested winter ice button aesthetic.
 */
const SnowCapOverlay: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 240 28"
    preserveAspectRatio="none"
    className="pointer-events-none absolute -top-[7px] left-[-1px] right-[-1px] z-10 h-[22px] w-[calc(100%+2px)] overflow-visible"
  >
    {/* Pale sky-blue ice underside with smooth icicle drips */}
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

export const SnowIceButton: React.FC<SnowIceButtonProps> = ({
  children,
  className = '',
  size = 'md',
  ...rest
}) => {
  const sizeClass =
    size === 'sm'
      ? 'min-h-[38px] px-3.5 pt-2 pb-1.5 text-xs rounded-[14px]'
      : size === 'lg'
        ? 'min-h-[50px] px-6 pt-2.5 pb-2 text-sm rounded-[20px]'
        : 'min-h-[42px] px-4 pt-2 pb-1.5 text-xs sm:text-[13px] rounded-[16px]';

  const sharedClass = `btn-snow-ice inline-flex cursor-pointer items-center justify-center gap-1.5 font-display font-extrabold whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-55 ${sizeClass} ${className}`;

  if ('href' in rest && typeof rest.href === 'string') {
    const { href, ...anchorProps } = rest;
    return (
      <a href={href} className={sharedClass} {...anchorProps}>
        <SnowCapOverlay />
        <span className="relative z-20 inline-flex items-center gap-1.5">{children}</span>
      </a>
    );
  }

  const buttonProps = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={buttonProps.type ?? 'button'} className={sharedClass} {...buttonProps}>
      <SnowCapOverlay />
      <span className="relative z-20 inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
};
