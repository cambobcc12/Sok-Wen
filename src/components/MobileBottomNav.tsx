import React from 'react';
import { Megaphone } from 'lucide-react';
import {
  IconBagCute,
  IconHomeCute,
  IconTrackParcel,
  IconUserCute,
} from './DuolingoIcons';

interface MobileBottomNavProps {
  activeView: string;
  orderCount: number;
  isSignedIn: boolean;
  isKm: boolean;
  onHome: () => void;
  onOpenAnnouncements: () => void;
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
  onOpenAnnouncements,
  onOpenTracker,
  onOpenHistory,
  onOpenProfileOrLogin,
}) => {
  return (
    <nav
      aria-label={isKm ? 'ម៉ឺនុយទូរសព្ទ' : 'Mobile Navigation'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E5E5] bg-white px-1.5 pt-1.5 pb-[calc(env(safe-area-inset-bottom,0px)+6px)] sm:hidden dark:border-[#262634] dark:bg-[#14141C]"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
        <button
          type="button"
          onClick={onHome}
          className={`flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border px-0.5 text-[9.5px] font-extrabold transition-[transform,background-color,color] duration-150 active:scale-95 ${
            activeView === 'store'
              ? 'border-[#FF85B8] bg-[#FFF0F6] text-[#D81B68] dark:border-[#FF4D94] dark:bg-[#2A1522] dark:text-[#FF85B8]'
              : 'border-transparent text-[#6B6B6B] dark:text-zinc-400'
          }`}
        >
          <IconHomeCute className="h-[20px] w-[20px]" />
          <span className="max-w-full truncate leading-tight">{isKm ? 'ដើម' : 'Home'}</span>
        </button>

        <button
          type="button"
          data-testid="mobile-nav-announcements"
          onClick={onOpenAnnouncements}
          className={`flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border px-0.5 text-[9.5px] font-extrabold transition-[transform,background-color,color] duration-150 active:scale-95 ${
            activeView === 'announcements'
              ? 'border-[#FF85B8] bg-[#FFF0F6] text-[#D81B68] dark:border-[#FF4D94] dark:bg-[#2A1522] dark:text-[#FF85B8]'
              : 'border-transparent text-[#6B6B6B] dark:text-zinc-400'
          }`}
        >
          <Megaphone className="h-[19px] w-[19px] text-[#D81B68] dark:text-[#FF85B8]" />
          <span className="max-w-full truncate leading-tight">{isKm ? 'ព័ត៌មាន' : 'News'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTracker}
          className="flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border border-transparent px-0.5 text-[9.5px] font-extrabold text-[#6B6B6B] transition-[transform,background-color,color] duration-150 active:scale-95 dark:text-zinc-400"
        >
          <IconTrackParcel className="h-[20px] w-[20px]" />
          <span className="max-w-full truncate leading-tight">{isKm ? 'តាមដាន' : 'Track'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="relative flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border border-transparent px-0.5 text-[9.5px] font-extrabold text-[#6B6B6B] transition-[transform,background-color,color] duration-150 active:scale-95 dark:text-zinc-400"
        >
          <IconBagCute className="h-[20px] w-[20px]" />
          {orderCount > 0 && (
            <span className="absolute top-1 right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4B4B] px-1 font-display text-[9px] font-extrabold leading-none text-white">
              {orderCount > 99 ? '99+' : orderCount}
            </span>
          )}
          <span className="max-w-full truncate leading-tight">{isKm ? 'ប្រវត្តិ' : 'Orders'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenProfileOrLogin}
          className={`flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border px-0.5 text-[9.5px] font-extrabold transition-[transform,background-color,color] duration-150 active:scale-95 ${
            activeView === 'profile' || activeView === 'admin'
              ? 'border-[#84D8FF] bg-[#F0F9FF] text-[#1899D6] dark:border-[#38BDF8] dark:bg-[#132433] dark:text-[#7DD3FC]'
              : 'border-transparent text-[#6B6B6B] dark:text-zinc-400'
          }`}
        >
          <IconUserCute className="h-[20px] w-[20px]" />
          <span className="max-w-full truncate leading-tight">
            {isSignedIn ? (isKm ? 'គណនី' : 'Profile') : isKm ? 'ចូល' : 'Login'}
          </span>
        </button>
      </div>
    </nav>
  );
};
