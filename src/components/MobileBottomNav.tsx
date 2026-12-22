import React from 'react';
import {
  Home,
  PackageSearch,
  ShoppingBag,
  User,
} from 'lucide-react';

interface MobileBottomNavProps {
  activeView: string;
  orderCount: number;
  isSignedIn: boolean;
  isKm: boolean;
  onHome: () => void;
  onOpenTracker: () => void;
  onOpenHistory: () => void;
  onOpenProfileOrLogin: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  orderCount,
  isSignedIn,
  isKm,
  onHome,
  onOpenTracker,
  onOpenHistory,
  onOpenProfileOrLogin,
}) => {
  return (
    <nav
      aria-label={isKm ? 'ម៉ឺនុយទូរសព្ទ' : 'Mobile Navigation'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#f3c4d8]/90 bg-white/92 px-1.5 pt-1.5 pb-[calc(env(safe-area-inset-bottom,0px)+6px)] shadow-[0_-8px_28px_-14px_rgba(179,18,83,0.28)] backdrop-blur-xl sm:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 items-center gap-1">
        <button
          type="button"
          onClick={onHome}
          className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-all ${
            activeView === 'store'
              ? 'bg-[#fff0f6] text-[#c9145c] shadow-[inset_0_0_0_1px_rgba(216,27,104,0.22)]'
              : 'text-[#6e455c] active:scale-95'
          }`}
        >
          <Home className="h-[18px] w-[18px] shrink-0" />
          <span className="max-w-full truncate leading-tight">{isKm ? 'ដើម' : 'Home'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTracker}
          className="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold text-[#9f1239] transition-all active:scale-95"
        >
          <PackageSearch className="h-[18px] w-[18px] shrink-0 text-[#e11d48]" />
          <span className="max-w-full truncate leading-tight">{isKm ? 'តាមដាន' : 'Track'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="relative flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold text-[#6e455c] transition-all active:scale-95"
        >
          <ShoppingBag className="h-[18px] w-[18px] shrink-0 text-[#db2777]" />
          {orderCount > 0 && (
            <span className="absolute top-1 right-3.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#e11d48] px-1 font-display text-[9px] font-extrabold leading-none text-white shadow-xs">
              {orderCount > 99 ? '99+' : orderCount}
            </span>
          )}
          <span className="max-w-full truncate leading-tight">{isKm ? 'ប្រវត្តិ' : 'Orders'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenProfileOrLogin}
          className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-all ${
            activeView === 'profile' || activeView === 'admin'
              ? 'bg-[#f0f9ff] text-[#0369a1] shadow-[inset_0_0_0_1px_rgba(2,132,199,0.24)]'
              : 'text-[#6e455c] active:scale-95'
          }`}
        >
          <User className="h-[18px] w-[18px] shrink-0 text-[#0284c7]" />
          <span className="max-w-full truncate leading-tight">
            {isSignedIn ? (isKm ? 'គណនី' : 'Profile') : isKm ? 'ចូល' : 'Login'}
          </span>
        </button>
      </div>
    </nav>
  );
};
