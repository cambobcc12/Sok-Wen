import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  CirclePlus,
  ClipboardList,
  Gift,
  LogOut,
  Monitor,
  Moon,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
  User,
} from 'lucide-react';
import type { ThemeMode } from '../utils/platformAnalytics';
import type { UserProfileData } from '../utils/storeLogic';
import { SafeAvatar } from './SafeAvatar';
import { AdminCrownBadge, VerifiedBadge } from './BrandLogo';
import { resolveAccountBadgeKind } from '../utils/authHelpers';

interface HeaderThemeDropdownProps {
  themeMode: ThemeMode;
  isKm: boolean;
  onChange: (next: ThemeMode) => void;
}

export const HeaderThemeDropdown: React.FC<HeaderThemeDropdownProps> = ({
  themeMode,
  isKm,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const ActiveIcon = themeMode === 'dark' ? Moon : themeMode === 'system' ? Monitor : Sun;
  const options: Array<{ id: ThemeMode; labelEn: string; labelKm: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'light', labelEn: 'Light', labelKm: 'ពន្លឺ (Light)', icon: Sun },
    { id: 'dark', labelEn: 'Dark', labelKm: 'ងងឹត (Dark)', icon: Moon },
    { id: 'system', labelEn: 'System', labelKm: 'តាមឧបករណ៍', icon: Monitor },
  ];

  return (
    <div ref={rootRef} className="relative hidden sm:block">
      <button
        type="button"
        data-testid="header-theme-btn"
        aria-label={isKm ? 'ប្តូរពន្លឺ និងងងឹត' : 'Theme selector'}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1D63ED] shadow-[0_2px_6px_-2px_rgba(29,99,237,0.14)] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D63ED] dark:border-[#2E344A] dark:bg-[#171A26] dark:text-[#60A5FA] dark:hover:border-[#3B82F6]/60 dark:hover:bg-[#1D2538]"
      >
        <ActiveIcon className="h-[18px] w-[18px]" />
      </button>

      {open && (
        <div
          role="menu"
          data-testid="header-theme-menu"
          className="absolute right-0 mt-2.5 z-50 w-[188px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.22)] dark:border-[#2B3044] dark:bg-[#171A26] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.68)]"
        >
          {options.map(({ id, labelEn, labelKm, icon: Icon }) => {
            const active = themeMode === id;
            return (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                data-testid={`header-theme-option-${id}`}
                onClick={() => {
                  onChange(id);
                  setOpen(false);
                }}
                className={`flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-bold transition-colors ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1B2B4A] dark:text-[#60A5FA]'
                    : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-zinc-200 dark:hover:bg-white/6 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#1D63ED] dark:text-[#60A5FA]'
                        : 'text-[#3B82F6]/80 dark:text-sky-400/80'
                    }`}
                  />
                  <span>{isKm ? labelKm : labelEn}</span>
                </span>
                {active && <Check className="h-4 w-4 shrink-0 text-[#1D63ED] dark:text-[#60A5FA]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface HeaderAccountDropdownProps {
  user: UserProfileData;
  isAdmin: boolean;
  isKm: boolean;
  onBrowseProducts: () => void;
  onOpenHistory: () => void;
  onOpenAccount: () => void;
  onOpenWalletTopUp: () => void;
  onOpenRedeem: () => void;
  onOpenCoins: () => void;
  onOpenAdmin: () => void;
  onOpenStoreHub?: () => void;
  onSignOut: () => void;
}

export const HeaderAccountDropdown: React.FC<HeaderAccountDropdownProps> = ({
  user,
  isAdmin,
  isKm,
  onBrowseProducts,
  onOpenHistory,
  onOpenAccount,
  onOpenWalletTopUp,
  onOpenRedeem,
  onOpenCoins,
  onOpenAdmin,
  onOpenStoreHub,
  onSignOut,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = (user.displayName.trim()[0] || 'S').toUpperCase();
  const shortName = user.displayName.trim().split(/\s+/)[0] || user.displayName;

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  const menuItemClass =
    'flex min-h-[41px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-bold text-[#1E3A8A] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8] dark:text-zinc-100 dark:hover:bg-[#1E293B] dark:hover:text-[#93C5FD]';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="header-account-btn"
        aria-label={user.displayName}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border text-xs font-extrabold whitespace-nowrap transition-colors sm:h-[40px] sm:w-auto sm:rounded-full sm:pr-3 sm:pl-1.5 ${
          isAdmin
            ? 'border-[#3B82F6]/70 bg-gradient-to-r from-[#EFF6FF] via-white to-[#EFF6FF] text-[#1E3A8A] shadow-[0_3px_10px_-4px_rgba(29,99,237,0.45)] dark:border-[#3B82F6]/60 dark:from-[#122242] dark:via-[#172033] dark:to-[#281523] dark:text-white'
            : 'border-[#CBD5E1] bg-white text-[#1E3A8A] shadow-[0_2px_6px_-2px_rgba(15,23,42,0.1)] hover:border-[#93C5FD] hover:bg-[#F8FAFF] dark:border-[#2E344A] dark:bg-[#171A26] dark:text-zinc-100 dark:hover:border-[#3B82F6]/60'
        }`}
      >
        <SafeAvatar
          src={user.photoUrl}
          telegramHandle={user.provider === 'telegram' ? user.email : null}
          alt={user.displayName}
          className={`h-7 w-7 shrink-0 rounded-full object-cover ${
            isAdmin ? 'ring-2 ring-[#1D63ED]' : user.verifiedRole === 'admin' ? 'ring-2 ring-[#7C3AED]' : 'ring-1 ring-[#BFDBFE] dark:ring-sky-500/40'
          }`}
          fallback={
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#0052CC] text-[12px] font-black text-white">
              {initial}
            </span>
          }
        />
        <span className="hidden max-w-[104px] truncate uppercase tracking-wide sm:inline">
          {shortName}
        </span>
        {(() => {
          const badge = resolveAccountBadgeKind({ isOwner: isAdmin, verifiedRole: user.verifiedRole });
          if (badge === 'owner') {
            return (
              <VerifiedBadge
                className="hidden h-4 w-4 shrink-0 sm:inline-block"
                tone="blue"
                title={isKm ? 'ម្ចាស់វេបសាយផ្លូវការ' : 'Verified Owner'}
              />
            );
          }
          if (badge === 'admin') {
            return (
              <AdminCrownBadge
                className="hidden h-4 w-4 shrink-0 sm:inline-block"
                title={isKm ? 'Admin បានផ្ទៀងផ្ទាត់' : 'Verified Admin'}
              />
            );
          }
          if (badge === 'verified') {
            return (
              <VerifiedBadge
                className="hidden h-4 w-4 shrink-0 sm:inline-block"
                tone="blue"
                title={isKm ? 'គណនីបានផ្ទៀងផ្ទាត់' : 'Verified Account'}
              />
            );
          }
          return null;
        })()}
        <ChevronDown
          className={`hidden h-3.5 w-3.5 shrink-0 text-[#1D63ED] transition-transform sm:inline-block dark:text-[#60A5FA] ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          data-testid="header-account-menu"
          className="absolute right-0 mt-2.5 z-50 w-[264px] overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-[0_22px_52px_-16px_rgba(15,23,42,0.28)] dark:border-[#2B3044] dark:bg-[#171A26] dark:shadow-[0_22px_52px_-16px_rgba(0,0,0,0.72)]"
        >
          {/* User Identity Header */}
          <div className="flex items-center gap-3 border-b border-[#F1F5F9] bg-gradient-to-br from-[#EFF6FF]/75 via-white to-[#EFF6FF]/70 px-4 py-3.5 dark:border-[#262B3D] dark:from-[#1B253A]/70 dark:via-[#171A26] dark:to-[#291726]/65">
            <SafeAvatar
              src={user.photoUrl}
              telegramHandle={user.provider === 'telegram' ? user.email : null}
              alt={user.displayName}
              className={`h-11 w-11 shrink-0 rounded-full object-cover shadow-xs ${
                isAdmin ? 'ring-2 ring-[#1D63ED]' : user.verifiedRole === 'admin' ? 'ring-2 ring-[#7C3AED]' : 'ring-2 ring-white dark:ring-[#2A3046]'
              }`}
              fallback={
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#0052CC] text-base font-black text-white shadow-xs">
                  {initial}
                </span>
              }
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-[14px] font-extrabold text-[#1E3A8A] dark:text-white">
                  {user.displayName}
                </span>
                {(() => {
                  const badge = resolveAccountBadgeKind({ isOwner: isAdmin, verifiedRole: user.verifiedRole });
                  if (badge === 'owner') {
                    return <VerifiedBadge className="h-4 w-4 shrink-0" tone="blue" title={isKm ? 'ម្ចាស់វេបសាយផ្លូវការ' : 'Verified Owner'} />;
                  }
                  if (badge === 'admin') {
                    return <AdminCrownBadge className="h-4 w-4 shrink-0" title={isKm ? 'Admin បានផ្ទៀងផ្ទាត់' : 'Verified Admin'} />;
                  }
                  if (badge === 'verified') {
                    return <VerifiedBadge className="h-4 w-4 shrink-0" tone="blue" title={isKm ? 'គណនីបានផ្ទៀងផ្ទាត់' : 'Verified Account'} />;
                  }
                  return null;
                })()}
              </div>
              <div className="truncate text-[11.5px] font-medium text-[#64748B] dark:text-zinc-400">
                {user.email}
              </div>
            </div>
          </div>

          {/* Menu Items matching screenshot with crisp Blue + Sakura accent icons */}
          <div className="p-2 space-y-0.5">
            <button type="button" role="menuitem" onClick={() => run(onBrowseProducts)} className={menuItemClass}>
              <ShoppingBag className="h-4.5 w-4.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>{isKm ? 'មើលទំនិញទាំងអស់' : 'Browse Products'}</span>
            </button>

            <button type="button" role="menuitem" onClick={() => run(onOpenHistory)} className={menuItemClass}>
              <ClipboardList className="h-4.5 w-4.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>{isKm ? 'ប្រវត្តិការបញ្ជាទិញ' : 'Order History'}</span>
            </button>

            <button type="button" role="menuitem" onClick={() => run(onOpenAccount)} className={menuItemClass}>
              <User className="h-4.5 w-4.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>{isKm ? 'គណនីរបស់ខ្ញុំ' : 'Account'}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="account-menu-add-balance"
              onClick={() => run(onOpenWalletTopUp)}
              className="flex min-h-[41px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-bold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
            >
              <Plus className="h-4.5 w-4.5 shrink-0 text-[#0052CC] dark:text-[#60A5FA]" />
              <span>{isKm ? 'ដាក់លុយកាបូប' : 'Add Balance'}</span>
            </button>

            <button type="button" role="menuitem" onClick={() => run(onOpenRedeem)} className={menuItemClass}>
              <Gift className="h-4.5 w-4.5 shrink-0 text-[#0052CC] dark:text-[#60A5FA]" />
              <span>{isKm ? 'ប្តូរកូដកូប៉ុង' : 'Redeem Code'}</span>
            </button>

            <button type="button" role="menuitem" onClick={() => run(onOpenCoins)} className={menuItemClass}>
              <CirclePlus className="h-4.5 w-4.5 shrink-0 text-[#059669] dark:text-[#34D399]" />
              <span>{isKm ? 'ពិន្ទុរង្វាន់ (Coins)' : 'Reward Coins'}</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => run(onOpenAdmin)}
                  className="flex min-h-[41px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-bold text-[#B45309] transition-colors hover:bg-[#FFFBEB] dark:text-amber-300 dark:hover:bg-amber-950/35"
                >
                  <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
                  <span>{isKm ? 'ផ្ទាំងគ្រប់គ្រង Admin' : 'Admin Panel'}</span>
                </button>
                {onOpenStoreHub && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => run(onOpenStoreHub)}
                    className="flex min-h-[41px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-extrabold text-[#4F46E5] transition-colors hover:bg-[#EEF2FF] dark:text-indigo-300 dark:hover:bg-indigo-950/35"
                  >
                    <Store className="h-4.5 w-4.5 shrink-0" />
                    <span>{isKm ? 'ផ្ទាំងវេបសាយមេ (4)' : 'Master Store Hub (4)'}</span>
                  </button>
                )}
              </>
            )}
          </div>

          {/* Sign Out */}
          <div className="border-t border-[#F1F5F9] p-2 dark:border-[#262B3D]">
            <button
              type="button"
              role="menuitem"
              data-testid="account-menu-signout"
              onClick={() => run(onSignOut)}
              className="flex min-h-[40px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-extrabold text-[#DC2626] transition-colors hover:bg-[#FEF2F2] dark:text-red-400 dark:hover:bg-red-950/35"
            >
              <LogOut className="h-4.5 w-4.5 shrink-0" />
              <span>{isKm ? 'ចាកចេញ' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
