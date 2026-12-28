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

export const SnowCapSvg: React.FC<{ className?: string }> = () => null;

export const InsideSnowfall: React.FC<{ tone?: 'white' | 'red' | 'blue'; dense?: boolean }> = () => null;

export const SnowIceButton: React.FC<SnowIceButtonProps> = ({
  children,
  className = '',
  size = 'md',
  tone = 'white',
  snowEnabled: _snowEnabled = false,
  ...rest
}) => {
  void _snowEnabled;
  const sizeClass =
    size === 'sm'
      ? 'min-h-[38px] px-3.5 py-2 text-xs rounded-xl'
      : size === 'lg'
        ? 'min-h-[48px] px-6 py-2.5 text-sm rounded-2xl'
        : 'min-h-[42px] px-4 py-2 text-xs sm:text-[13px] rounded-xl';

  const toneClass =
    tone === 'red'
      ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white border border-[#BE123C]/20 shadow-sm hover:brightness-105'
      : tone === 'blue'
        ? 'bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white border border-[#0369A1]/20 shadow-sm hover:brightness-105'
        : 'bg-white text-[#7D1844] border border-[#EAC0D4] shadow-xs hover:bg-[#FFF5F9] hover:border-[#D81B68] dark:bg-[#191922] dark:text-zinc-100 dark:border-white/15 dark:hover:border-pink-400/50 dark:hover:bg-[#232330]';

  const sharedClass = `relative inline-flex cursor-pointer items-center justify-center gap-1.5 font-display font-bold whitespace-nowrap select-none transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 ${toneClass} ${sizeClass} ${className}`;

  if ('href' in rest && typeof rest.href === 'string') {
    const { href, ...anchorProps } = rest;
    return (
      <a href={href} className={sharedClass} {...anchorProps}>
        <span className="inline-flex items-center gap-1.5">{children}</span>
      </a>
    );
  }

  const buttonProps = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={buttonProps.type ?? 'button'} className={sharedClass} {...buttonProps}>
      <span className="inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
};
