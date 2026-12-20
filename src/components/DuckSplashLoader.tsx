import React from 'react';

interface DuckSplashLoaderProps {
  visible: boolean;
  isKm: boolean;
}

/**
 * Full-screen luminous splash loader using the user's HD animated running duck GIF
 * centered inside a spinning circular light aura ring, with Khmer loading text below.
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
      {/* Ambient soft radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.22)_0%,rgba(244,114,182,0.22)_40%,transparent_72%)] blur-2xl"
      />

      {/* Luminous spinning circular ring around the running business duck GIF */}
      <div className="relative flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56">
        {/* Outer soft rotating glow */}
        <div
          aria-hidden="true"
          style={{
            background:
              'conic-gradient(from 0deg, #00c6ff 0deg, #ff3e8d 95deg, #fde047 180deg, #38bdf8 270deg, #00c6ff 360deg)',
          }}
          className="animate-aura-spin absolute -inset-1 rounded-full opacity-55 blur-lg"
        />

        {/* Crisp spinning light ring border */}
        <div
          aria-hidden="true"
          style={{
            background:
              'conic-gradient(from 0deg, #0ea5e9 0deg, #38bdf8 65deg, rgba(255,255,255,0.95) 115deg, #ec4899 200deg, #facc15 280deg, #0ea5e9 360deg)',
          }}
          className="animate-aura-spin absolute inset-0 rounded-full p-[5px] shadow-[0_18px_46px_-10px_rgba(14,165,233,0.45)]"
        >
          <div className="h-full w-full rounded-full bg-gradient-to-b from-white via-[#F5FAFF] to-[#FFF5FA]" />
        </div>

        {/* Counter-rotating subtle dashed crystal orbit */}
        <div
          aria-hidden="true"
          className="animate-aura-spin-reverse absolute inset-3 rounded-full border-2 border-dashed border-[#38BDF8]/55"
        />

        {/* User's exact HD animated transparent running duck GIF */}
        <div className="relative z-10 flex h-36 w-36 items-center justify-center sm:h-44 sm:w-44">
          <img
            src="/assets/aistudio/Animated_Business_Duck_Money_Run_ebbaa5f3.gif"
            alt="Loading"
            className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(14,116,144,0.22)]"
          />
        </div>
      </div>

      {/* Brand title + Khmer loading label */}
      <div className="relative z-10 mt-6 flex flex-col items-center text-center">
        <div className="hd-wordmark font-display text-2xl font-bold tracking-tight sm:text-[26px]">
          Sakura TopUp
        </div>
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-[#BAE6FD] bg-white/90 px-5 py-1.5 text-sm font-bold text-[#0C4A6E] shadow-[0_10px_24px_-12px_rgba(14,165,233,0.4)] backdrop-blur-md">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#0EA5E9]" />
          <span>{isKm ? 'កំពុងដំណើរការ...' : 'Loading...'}</span>
        </div>
      </div>
    </div>
  );
};
