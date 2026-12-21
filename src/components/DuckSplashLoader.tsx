import React from 'react';

interface DuckSplashLoaderProps {
  visible: boolean;
  isKm: boolean;
}

/**
 * Clean full-screen splash loader showing only the HD transparent running duck GIF
 * without any surrounding circle/ring box, plus subtle brand title and loading label.
 */
export const DuckSplashLoader: React.FC<DuckSplashLoaderProps> = ({ visible, isKm }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      data-testid="duck-splash-loader"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#F4FAFF] via-[#FFF4F8] to-[#EEF7FF] transition-opacity duration-500 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Pure running business duck GIF with no circular border or box */}
      <div className="relative flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56">
        <img
          src="/assets/aistudio/Animated_Business_Duck_Money_Run_ebbaa5f3.gif"
          alt="Loading"
          className="h-full w-full object-contain drop-shadow-[0_14px_24px_rgba(14,116,144,0.18)]"
        />
      </div>

      {/* Clean brand title + plain Khmer loading text */}
      <div className="relative z-10 mt-3 flex flex-col items-center text-center">
        <div className="hd-wordmark font-display text-2xl font-bold tracking-tight sm:text-[26px]">
          Sakura TopUp
        </div>
        <p className="mt-1.5 text-sm font-bold text-[#0C4A6E]">
          {isKm ? 'កំពុងដំណើរការ...' : 'Loading...'}
        </p>
      </div>
    </div>
  );
};
