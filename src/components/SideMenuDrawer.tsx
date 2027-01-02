import React, { useEffect } from 'react';
import {
  ChevronRight,
  Flame,
  Gamepad2,
  Gift,
  HelpCircle,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  Pin,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { formatUsd, type UserProfileData } from '../utils/storeLogic';
import type { MallCategoryFilter, ThemeMode } from '../utils/platformAnalytics';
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
  categoryCounts?: Partial<Record<MallCategoryFilter, number>>;
  telegramUrl?: string;
  onClose: () => void;
  onSetLocale: (next: 'km' | 'en') => void;
  themeMode: ThemeMode;
  onSetThemeMode: (next: ThemeMode) => void;
  onGoHome: () => void;
  onSelectCategory?: (category: MallCategoryFilter) => void;
  onOpenLogin: () => void;
  onOpenProfile: (tab?: 'overview' | 'deposit') => void;
  onOpenAdmin: () => void;
  onOpenStoreHub?: () => void;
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
  categoryCounts,
  telegramUrl,
  onClose,
  onSetLocale,
  themeMode,
  onSetThemeMode,
  onGoHome,
  onSelectCategory,
  onOpenLogin,
  onOpenProfile,
  onOpenAdmin,
  onOpenStoreHub,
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
    'flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-bold text-[#2F2F2F] transition-colors hover:bg-[#F8FAFC] active:bg-[#FFE8F1] dark:text-zinc-100 dark:hover:bg-white/8 dark:active:bg-white/12';

  const safeTgUrl =
    telegramUrl && /^https:\/\/(t\.me|telegram\.me)\//i.test(telegramUrl.trim())
      ? telegramUrl.trim()
      : '';

  const categories: Array<{
    id: MallCategoryFilter;
    labelKm: string;
    labelEn: string;
    icon: React.FC<{ className?: string }>;
    iconClass: string;
  }> = [
    { id: 'all', labelKm: 'ទំនិញទាំងអស់', labelEn: 'All Services', icon: LayoutGrid, iconClass: 'text-[#0052CC] dark:text-[#60A5FA]' },
    { id: 'deals', labelKm: 'ប្រូម៉ូសិនពិសេស', labelEn: 'Flash Deals', icon: Flame, iconClass: 'text-[#EA580C] dark:text-[#FB923C]' },
    { id: 'games', labelKm: 'បញ្ចូលពេជ្រហ្គេម', labelEn: 'Games', icon: Gamepad2, iconClass: 'text-[#7C3AED] dark:text-[#A78BFA]' },
    { id: 'pro_apps', labelKm: 'កម្មវិធី Pro', labelEn: 'Pro Apps', icon: Sparkles, iconClass: 'text-[#0284C7] dark:text-[#38BDF8]' },
    { id: 'boost', labelKm: 'សេវាកម្មបូស', labelEn: 'Social Boost', icon: TrendingUp, iconClass: 'text-[#059669] dark:text-[#34D399]' },
    { id: 'giftcards', labelKm: 'កាតកាដូ', labelEn: 'Gift Cards', icon: Gift, iconClass: 'text-[#E11D48] dark:text-[#FB7185]' },
  ];

  const visibleCategories = categories.filter((c) => {
    if (!categoryCounts) return true;
    if (c.id === 'all') return true;
    return (categoryCounts[c.id] ?? 0) > 0;
  });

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

      {/* Right-side compact drawer panel containing all store pages, categories, tools, and settings */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isKm ? 'ម៉ឺនុយរហ័ស' : 'Quick Menu'}
        data-testid="side-menu-drawer"
        className={`absolute inset-y-0 right-0 flex w-[min(336px,88vw)] flex-col border-l border-[#E5E5E5] bg-white shadow-[-16px_0_48px_rgba(15,23,42,0.16)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] sm:w-[360px] dark:border-[#2A2A38] dark:bg-[#14141C] dark:shadow-[-16px_0_48px_rgba(0,0,0,0.55)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Top bar */}
        <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#EFEFEF] px-4 sm:h-[64px] sm:px-5 dark:border-[#262634]">
          <div className="flex items-center gap-2">
            <SakuraLogoMark size={26} className="brand-logo-glow" />
            <span className="brand-shimmer-text font-display text-base font-black">
              {isKm ? 'ម៉ឺនុយទាំងអស់' : 'All Menu'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKm ? 'បិទម៉ឺនុយ' : 'Close menu'}
            className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-xl border border-[#E5E5E5] bg-white text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#171717] dark:border-[#2F2F3E] dark:bg-[#1C1C26] dark:text-zinc-300 dark:hover:bg-[#272736] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-4">
          {/* Account summary card */}
          {user ? (
            <button
              type="button"
              onClick={() => runAction(() => onOpenProfile('overview'))}
              className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#FFF6FA] p-3 text-left transition-colors hover:bg-[#FFEBF3] dark:border-blue-500/30 dark:bg-[#261521] dark:hover:bg-[#2E1928]"
            >
              <SafeAvatar
                src={user.photoUrl}
                telegramHandle={user.provider === 'telegram' ? user.email : null}
                alt={user.displayName}
                className="h-10 w-10 shrink-0 rounded-xl border border-white object-cover shadow-xs dark:border-white/15"
                fallback={
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0052CC] shadow-xs dark:bg-[#1C1C26]">
                    <IconUserCute className="h-5.5 w-5.5" />
                  </div>
                }
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-sm font-extrabold text-[#0F172A] dark:text-zinc-100">
                  {user.displayName}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
                  <Wallet className="h-3.5 w-3.5 shrink-0" />
                  <span>{formatUsd(user.walletBalanceUsd)}</span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#B05A80] dark:text-zinc-400" />
            </button>
          ) : (
            <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3 dark:border-[#2A2A38] dark:bg-[#1B1B24]">
              <div className="text-xs font-semibold text-[#525252] dark:text-zinc-300">
                {isKm
                  ? 'ចូលគណនី ដើម្បីរក្សាទុកប្រវត្តិទិញ សន្សំពិន្ទុ VIP និងណែនាំមិត្ត។'
                  : 'Sign in to keep orders, VIP cashback, and friend referrals.'}
              </div>

              <button
                type="button"
                onClick={() => runAction(onOpenLogin)}
                className="btn-obsidian-chrome mt-2.5 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold"
              >
                <LogIn className="h-4 w-4 text-[#0066FF]" />
                <span>{isKm ? 'ចូលគណនី' : 'Sign In'}</span>
              </button>
            </div>
          )}

          {/* Group 1: Pinned Telegram & Main Pages */}
          <div className="mt-4">
            <div className="px-2.5 pb-1 text-[10.5px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'ទំព័រសំខាន់ៗ' : 'Main Pages'}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                data-testid="drawer-tg-market-btn"
                onClick={() => runAction(onOpenTelegramMarket)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[#BAE6FD]/80 bg-[#F0F9FF] px-2.5 py-1.5 text-left text-[13px] font-extrabold text-[#0C4A6E] transition-colors hover:bg-[#E0F2FE] dark:border-sky-500/35 dark:bg-[#112433] dark:text-sky-100 dark:hover:bg-[#163044]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconTelegramSpark className="h-5 w-5 shrink-0" />
                  <span className="truncate">TG Gift & Fragment</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0284C7] px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">
                  <Pin className="h-2.5 w-2.5" />
                  <span>{isKm ? 'ខ្ទាស់' : 'PIN'}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => runAction(onGoHome)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#0052CC] dark:bg-[#2F1625] dark:text-[#60A5FA]">
                    <Home className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{isKm ? 'ទំព័រដើម' : 'Home'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                data-testid="drawer-announcements-btn"
                onClick={() => runAction(onOpenAnnouncements)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#0052CC] dark:bg-[#2F1625] dark:text-[#60A5FA]">
                    <Megaphone className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{isKm ? 'ផ្សព្វផ្សាយ & ព័ត៌មាន' : 'News & Announcements'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('promos'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFF7ED] text-[#EA580C] dark:bg-[#2B1B12] dark:text-[#FB923C]">
                    <Flame className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{isKm ? 'ប្រូម៉ូសិន Flash Sale' : 'Flash Sale & Promos'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>
            </div>
          </div>

          {/* Group 2: Product Categories (compact 2-col grid so everything is immediately visible!) */}
          <div className="my-3 border-t border-[#EFEFEF] dark:border-[#262634]" />
          <div>
            <div className="px-2.5 pb-1.5 text-[10.5px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'ប្រភេទទំនិញ & សេវាកម្ម' : 'Categories'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleCategories.map((cat) => {
                const Icon = cat.icon;
                const count = categoryCounts?.[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`drawer-cat-${cat.id}`}
                    onClick={() =>
                      runAction(() => {
                        if (onSelectCategory) {
                          onSelectCategory(cat.id);
                        } else {
                          onScrollToSection('catalog');
                        }
                      })
                    }
                    className="flex min-h-[38px] cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-[#EFEFEF] bg-[#FAFAFA] px-2.5 py-1.5 text-left text-[11.5px] font-bold text-[#2F2F2F] transition-colors hover:border-[#BFDBFE] hover:bg-[#F8FAFC] dark:border-[#282836] dark:bg-[#1B1B24] dark:text-zinc-200 dark:hover:border-blue-500/40 dark:hover:bg-[#261822]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${cat.iconClass}`} />
                      <span className="truncate">{isKm ? cat.labelKm : cat.labelEn}</span>
                    </span>
                    {typeof count === 'number' && (
                      <span className="shrink-0 tabular-nums text-[10px] font-extrabold text-[#8A8A8A] dark:text-zinc-500">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="my-3 border-t border-[#EFEFEF] dark:border-[#262634]" />

          {/* Group 3: Quick Actions & Tools */}
          <div>
            <div className="px-2.5 pb-1 text-[10.5px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'ឧបករណ៍ & គណនី' : 'Tools & Account'}
            </div>
            <div className="space-y-0.5">
              {user && (
                <button
                  type="button"
                  onClick={() => runAction(() => onOpenProfile('deposit'))}
                  className={rowClass}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#059669] dark:bg-[#10261F] dark:text-[#34D399]">
                      <Wallet className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{isKm ? 'ដាក់លុយកាបូប' : 'Deposit Wallet'}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
                </button>
              )}

              <button
                type="button"
                data-testid="drawer-spin-btn"
                onClick={() => runAction(onOpenSpin)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconLuckyWheel className="h-5 w-5 shrink-0" />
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
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconTrackParcel className="h-5 w-5 shrink-0" />
                  <span className="truncate">{isKm ? 'តាមដាន Order' : 'Track Order'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(onOpenHistory)}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconBagCute className="h-5 w-5 shrink-0" />
                  <span className="truncate">
                    {isKm ? 'ប្រវត្តិការបញ្ជាទិញ' : 'Order History'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {orderCount > 0 && (
                    <span className="rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-display text-[11px] font-extrabold tabular-nums text-[#0052CC] dark:bg-blue-500/20 dark:text-[#60A5FA]">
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
                  <span className="flex min-w-0 items-center gap-2.5">
                    <IconReorderBadge className="h-5 w-5 shrink-0" />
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
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconVipCrown className="h-5 w-5 shrink-0" />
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

          <div className="my-3 border-t border-[#EFEFEF] dark:border-[#262634]" />

          {/* Group 4: Community, Coupons & Support */}
          <div>
            <div className="px-2.5 pb-1 text-[10.5px] font-bold tracking-wide text-[#8A8A8A]">
              {isKm ? 'សេវាកម្មបន្ថែម & ជំនួយ' : 'More & Support'}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('coupons'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconCouponTicket className="h-5 w-5 shrink-0" />
                  <span className="truncate">{isKm ? 'មជ្ឈមណ្ឌលកូប៉ុង' : 'Coupon Center'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('reviews'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconReviewBubble className="h-5 w-5 shrink-0" />
                  <span className="truncate">{isKm ? 'មតិភ្ញៀវ & Top Buyers' : 'Reviews & Top Buyers'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onScrollToSection('faq'))}
                className={rowClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <HelpCircle className="h-4.5 w-4.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                  <span className="truncate">{isKm ? 'សំណួរញឹកញាប់ (FAQ)' : 'FAQ & Buying Guide'}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
              </button>

              {safeTgUrl && (
                <a
                  href={safeTgUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={rowClass}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#E0F2FE] text-[#0284C7] dark:bg-[#102636] dark:text-[#38BDF8]">
                      <Send className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{isKm ? 'ទំនាក់ទំនង Admin Telegram' : 'Telegram Support'}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#BDBDBD]" />
                </a>
              )}
            </div>
          </div>

          <div className="my-3 border-t border-[#EFEFEF] dark:border-[#262634]" />

          {/* Group 5: Language, Theme & Admin / Sign Out */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-2.5">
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
                    locale === 'en' ? 'bg-[#0066FF] text-white' : 'text-[#6B6B6B] dark:text-zinc-300'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onSetLocale('km')}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    locale === 'km' ? 'bg-[#0066FF] text-white' : 'text-[#6B6B6B] dark:text-zinc-300'
                  }`}
                >
                  ខ្មែរ
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-2.5">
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
                          ? 'bg-[#0066FF] text-white'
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
              <>
                <button
                  type="button"
                  onClick={() => runAction(onOpenAdmin)}
                  className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 text-xs font-extrabold text-white transition-opacity hover:opacity-90"
                >
                  <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
                  <span>{isKm ? 'ផ្ទាំងគ្រប់គ្រង Admin' : 'Admin Dashboard'}</span>
                </button>
                {onOpenStoreHub && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenStoreHub)}
                    className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#7C3AED] px-4 text-xs font-extrabold text-white shadow-sm transition-opacity hover:opacity-95"
                  >
                    <Store className="h-4 w-4" />
                    <span>{isKm ? 'ផ្ទាំងវេបសាយមេ (4)' : 'Master Store Hub (4)'}</span>
                  </button>
                )}
              </>
            )}

            {user && (
              <button
                type="button"
                onClick={() => runAction(onSignOut)}
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-300"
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
