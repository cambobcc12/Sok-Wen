import React, { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { formatCountdown, getFlashSaleEndTimestamp } from '../utils/storeLogic';

interface FlashSaleCountdownProps {
  isKm: boolean;
  variant?: 'compact' | 'badge';
  className?: string;
}

export const FlashSaleCountdown: React.FC<FlashSaleCountdownProps> = ({
  isKm,
  variant = 'compact',
  className = '',
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const endMs = getFlashSaleEndTimestamp(nowMs);
  const { hours, minutes, seconds } = formatCountdown(endMs - nowMs);

  if (variant === 'badge') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-extrabold tabular-nums ${className}`}
        aria-label={isKm ? 'ម៉ោងរាប់ថយក្រោយ Flash Sale' : 'Flash Sale countdown'}
      >
        <Flame className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
        <span className="flash-countdown-tile rounded-md px-1.5 py-0.5 text-[11px]">{hours}</span>
        <span className="text-[#B91C1C]">:</span>
        <span className="flash-countdown-tile rounded-md px-1.5 py-0.5 text-[11px]">{minutes}</span>
        <span className="text-[#B91C1C]">:</span>
        <span className="flash-countdown-tile rounded-md px-1.5 py-0.5 text-[11px]">{seconds}</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#EED2DF] bg-[#FFF5F8] px-2.5 py-1.5 sm:flex-nowrap sm:gap-2 sm:px-3 ${className}`}
      aria-label={isKm ? 'ម៉ោងរាប់ថយក្រោយ Flash Sale' : 'Flash Sale countdown'}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7D1844] whitespace-nowrap">
        <Flame className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
        <span>{isKm ? 'Flash Sale បញ្ចប់ក្នុង' : 'Ends in'}</span>
      </span>
      <div className="flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums">
        <span className="flash-countdown-tile min-w-[24px] rounded-md px-1.5 py-0.5 text-center">
          {hours}
        </span>
        <span className="text-[#9B134C]">:</span>
        <span className="flash-countdown-tile min-w-[24px] rounded-md px-1.5 py-0.5 text-center">
          {minutes}
        </span>
        <span className="text-[#9B134C]">:</span>
        <span className="flash-countdown-tile min-w-[24px] rounded-md px-1.5 py-0.5 text-center">
          {seconds}
        </span>
      </div>
    </div>
  );
};
