import React, { useEffect } from 'react';
import { ChevronRight, HelpCircle, LogIn, LogOut, Megaphone, Monitor, Moon, ShieldCheck, Sun, Wallet, X } from 'lucide-react';
import { formatUsd, type UserProfileData } from '../utils/storeLogic';
import type { ThemeMode } from '../utils/platformAnalytics';
import { SakuraLogoMark } from './BrandLogo';

import {
  IconBagCute,
  IconCouponTicket,
  IconLuckyWheel,
  IconReorderBadge,
  IconReviewBubble,
  IconTelegramSpark,
  IconTrackParcel,
  IconUserCute,
  IconVipCrown,
} from './DuolingoIcons';
import { SafeAvatar } from './SafeAvatar';

interface SideMenuDrawerProps {
  open: boolean;
  isKm: boolean;
  locale: 'km' | 'en';
  user: UserProfileData | null;
  isAdmin: boolean;
  orderCount: number;
  vipRatePercent: number;
  onClose: () => void;
  onSetLocale: (next: 'km' | 'en') => void;
  themeMode: ThemeMode;
  onSetThemeMode: (next: ThemeMode) => void;
  onOpenLogin: () => void;

  onOpenProfile: (tab?: 'overview' | 'deposit') => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
  onOpenSpin: () => void;
  onOpenTracker: () => void;
  onOpenHistory: () => void;
  onQuickReorder?: () => void;
  onOpenTelegramMarket: () => void;
  onOpenAnnouncements: () => void;
  onScrollToSection: (id: string) => void;
}

export const SideMenuDrawer: React.FC<SideMenuDrawerProps> = ({
  open,
  isKm,
  locale,
  user,
  isAdmin,
  orderCount,
  vipRatePercent,
  onClose,
  onSetLocale,
  themeMode,
  onSetThemeMode,
  onOpenLogin,

  onOpenProfile,
  onOpenAdmin,
  onSignOut,
  onOpenSpin,
  onOpenTracker,
  onOpenHistory,
  onQuickReorder,
  onOpenTelegramMarket,
  onOpenAnnouncements,
  onScrollToSection,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  const runAction = (fn: () => void) => {
    onClose();
    fn();
  };

  const rowClass =
    'flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left text-[13.5px] font-bold text-[#2F2F2F] transition-colors hover:bg-[#FFF4F8] active:bg-[#FFE8F1] dark:text-zinc-100 dark:hover:bg-white/8 dark:active:bg-white/12';

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      {/* Dimmed backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Right-side compact drawer panel (never full-screen) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isKm ? 'ម៉ឺនុយរហ័ស' : 'Quick Menu'}
        data-testid="side-menu-drawer"
        className={`absolute inset-y-0 right-0 flex w-[min(330px,86vw)] flex-col border-l border-[#E5E5E5] bg-white shadow-[-16px_0_48px_rgba(15,23,42,0.16)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] sm:w-[360px] dark:border-[#2A2A38] dark:bg-[#14141C] dark:shadow-[-16px_0_48px_rgba(0,0,0,0.55)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Top bar */}
        <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#EFEFEF] px-4 sm:h-[68px] sm:px-5 dark:border-[#262634]">
          <div className="flex items-center gap-2">
            <SakuraLogoMark size={28} className="brand-logo-glow" />
            <span className="brand-shimmer-text font-display text-base font-black">
              {isKm ? 'ម៉ឺនុយ Sakura' : 'Sakura Menu'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKm ? 'បិទម៉ឺនុយ' : 'Close menu'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E5E5E5] bg-white text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#171717] dark:border-[#2F2F3E] dark:bg-[#1C1C26] dark:text-zinc-300 dark:hover:bg-[#272736] dark:hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>


        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Account summary card */}
          {user ? (
            <button
              type="button"
              onClick={() => runAction(() => onOpenProfile('overview'))}
              className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#F3C4D8] bg-[#FFF6FA] p-3.5 text-left transition-colors hover:bg-[#FFEBF3]"
            >
              <SafeAvatar
                src={user.photoUrl}
                telegramHandle={user.provider === 'telegram' ? user.email : null}
                alt={user.displayName}
                className="h-11 w-11 shrink-0 rounded-xl border border-white object-cover shadow-xs"
                fallback={
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#D81B68] shadow-xs">
                    <IconUserCute className="h-6 w-6" />
                  </div>
                }
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-sm font-extrabold text-[#2A1121]">
                  {user.displayName}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs font-bold tabular-nums text-[#C9145C]">
                  <Wallet className="h-3.5 w-3.5 shrink-0" />
                  <span>{formatUsd(user.walletBalanceUsd)}</span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#B05A80]" />
            </button>
          ) : (
            <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 dark:border-[#2A2A38] dark:bg-[#1B1B24]">
              <div className="text-xs font-semibold text-[#525252] dark:text-zinc-300">
                {isKm
                  ? 'ចូលគណនី ដើម្បីរក្សាទុកប្រវត្តិទិញ សន្សំពិន្ទុ VIP និងណែនាំមិត្ត។'
                  : 'Sign in to keep orders, VIP cashback, and friend referrals.'}
              </div>

              <button
                type="button"
                onClick={() => runAction(onOpenLogin)}
                className="btn-obsidian-chrome mt-2.5 inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold"
              >
                <LogIn className="h-4 w-4 text-[#FF4D94]" />
                <span>{isKm ? 'ចូលគណនី' : 'Sign In'}</span>
              </button>
            </div>
          )}

          {/* Group 1: Quick Actions */}
          <div className="mt-5">
            <div className="px-3 pb-1.5 text-[11px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'មុខងារពិសេស' : 'Quick Actions'}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                data-testid="drawer-announcements-btn"
                onClick={() => runAction(onOpenAnnouncements)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFF0F6] text-[#D81B68] dark:bg-[#2F1625] dark:text-[#FF85B8]">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <span className="truncate">{isKm ? 'ផ្សព្វផ្សាយ & ព័ត៌មាន' : 'News & Announcements'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                data-testid="drawer-spin-btn"
                onClick={() => runAction(onOpenSpin)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconLuckyWheel className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">{isKm ? 'កង់សំណាង (Lucky Spin)' : 'Lucky Spin'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                data-testid="drawer-tracker-btn"
                onClick={() => runAction(onOpenTracker)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconTrackParcel className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">{isKm ? 'តាមដាន Order' : 'Track Order'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(onOpenHistory)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconBagCute className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">
                    {isKm ? 'ប្រវត្តិការបញ្ជាទិញ' : 'Order History'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {orderCount > 0 && (
                    <span className="rounded-md bg-[#FFF0F6] px-1.5 py-0.5 font-display text-[11px] font-extrabold tabular-nums text-[#C9145C]">
                      {orderCount}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-[#BDBDBD]" />
                </span>
              </button>

              {onQuickReorder && orderCount > 0 && (
                <button
                  type="button"
                  onClick={() => runAction(onQuickReorder)}
                  className={rowClass}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <IconReorderBadge className="h-5.5 w-5.5 shrink-0" />
                    <span className="truncate">{isKm ? 'ទិញឡើងវិញរហ័ស' : 'Quick Reorder'}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => runAction(() => onOpenProfile('overview'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconVipCrown className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">
                    {isKm
                      ? `VIP ${vipRatePercent}% & ណែនាំមិត្ត`
                      : `VIP ${vipRatePercent}% & Referrals`}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>
            </div>
          </div>

          <div className="my-4 border-t border-[#EFEFEF] dark:border-[#262634]" />


          {/* Group 2: Store Services */}
          <div>
            <div className="px-3 pb-1.5 text-[11px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'សេវាកម្មបន្ថែម' : 'More Services'}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                data-testid="drawer-tg-market-btn"
                onClick={() => runAction(onOpenTelegramMarket)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconTelegramSpark className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">TG Gift & Fragment</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('coupons'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconCouponTicket className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">{isKm ? 'មជ្ឈមណ្ឌលកូប៉ុង' : 'Coupon Center'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('reviews'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <IconReviewBubble className="h-5.5 w-5.5 shrink-0" />
                  <span className="truncate">{isKm ? 'មតិភ្ញៀវ & Top Buyers' : 'Reviews & Top Buyers'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>
              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('faq'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <HelpCircle className="h-5 w-5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                  <span className="truncate">{isKm ? 'សំណួរញឹកញាប់ (FAQ)' : 'FAQ & Buying Guide'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>
            </div>
          </div>

          <div className="my-4 border-t border-[#EFEFEF] dark:border-[#262634]" />

          {/* Group 3: Language, Theme & Admin / Sign Out */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-3">
              <span className="text-xs font-bold text-[#6B6B6B] dark:text-zinc-400">
                {isKm ? 'ភាសា' : 'Language'}
              </span>
              <div
                role="group"
                aria-label="Language switcher"
                className="inline-flex items-center rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-0.5 dark:border-[#2E2E3E] dark:bg-[#1B1B24]"
              >
                <button
                  type="button"
                  onClick={() => onSetLocale('en')}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    locale === 'en' ? 'bg-[#FF4D94] text-white' : 'text-[#6B6B6B] dark:text-zinc-300'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onSetLocale('km')}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    locale === 'km' ? 'bg-[#FF4D94] text-white' : 'text-[#6B6B6B] dark:text-zinc-300'
                  }`}
                >
                  ខ្មែរ
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-3">
              <span className="text-xs font-bold text-[#6B6B6B] dark:text-zinc-400">
                {isKm ? 'ពន្លឺ / ងងឹត' : 'Theme'}
              </span>
              <div
                role="group"
                aria-label={isKm ? 'ប្តូរពន្លឺ និងផ្ទាំងងងឹត' : 'Theme switcher'}
                className="inline-flex items-center gap-0.5 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-0.5 dark:border-[#2E2E3E] dark:bg-[#1B1B24]"
              >
                {(
                  [
                    { id: 'system', icon: Monitor, label: 'System' },
                    { id: 'light', icon: Sun, label: 'Light' },
                    { id: 'dark', icon: Moon, label: 'Dark' },
                  ] as const
                ).map(({ id, icon: Icon, label }) => {
                  const active = themeMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={label}
                      aria-pressed={active}
                      data-testid={`drawer-theme-${id}`}
                      onClick={() => onSetThemeMode(id)}
                      className={`flex h-7 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                        active
                          ? 'bg-[#FF4D94] text-white'
                          : 'text-[#6B6B6B] hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>


            {isAdmin && (
              <button
                type="button"
                onClick={() => runAction(onOpenAdmin)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-4 text-xs font-extrabold text-white transition-opacity hover:opacity-90"
              >
                <ShieldCheck className="h-4 w-4 text-[#FF85B8]" />
                <span>{isKm ? 'ផ្ទាំងគ្រប់គ្រង Admin' : 'Admin Dashboard'}</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={() => runAction(onSignOut)}
                className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
              >
                <LogOut className="h-4 w-4" />
                <span>{isKm ? 'ចាកចេញពីគណនី' : 'Sign Out'}</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
