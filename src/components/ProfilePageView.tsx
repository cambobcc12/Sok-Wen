import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { MASCOT_WALLET_URL } from '../data/catalog';
import type { Translations } from '../lib/i18n';
import {
  formatUsd,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethodId,
  type UserProfileData,
  type WalletTransaction,
} from '../utils/storeLogic';
import { SafeAvatar } from './SafeAvatar';
import {
  AbaKhqrCombinedLogo,
  AdminCrownTag,
  GoogleLogoSvg,
  OwnerBadge,
  PaymentLogo,
  TelegramLogoSvg,
  VerifiedBadge,
} from './BrandLogo';
import { resolveAccountBadgeKind } from '../utils/authHelpers';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';
import { VipReferralCard } from './VipReferralCard';
import {
  IconBagCute,
  IconLuckyWheel,
  IconReorderBadge,
  IconTelegramSpark,
  IconTrackParcel,
} from './DuolingoIcons';

interface ProfilePageViewProps {
  user: UserProfileData;
  orders: OrderRecord[];
  transactions: WalletTransaction[];
  claimedCashbackOrderIds?: string[];
  referredByCode?: string | null;
  initialTab?: 'overview' | 'deposit';
  isAdmin?: boolean;
  snowEnabled?: boolean;
  t: Translations;
  onBack: () => void;
  onDeposit: (
    amountUsd: number,
    method: Exclude<PaymentMethodId, 'wallet'>,
    paymentReference?: string,
  ) => Promise<void>;
  onClaimCashback?: (amountUsd: number, orderIds: string[]) => Promise<void> | void;
  onReorder?: (order: OrderRecord) => void;
  onUpdateProfile?: (displayName: string, photoUrl: string) => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  onOpenAdmin?: () => void;
  onOpenStoreHub?: () => void;
  onOpenSpin?: () => void;
  onOpenTracker?: () => void;
  onOpenHistory?: () => void;
  onOpenTelegramMarket?: () => void;
  onOpenWalletTopUp?: () => void;
  onToast?: (msg: string) => void;
}

const PRESET_AMOUNTS = [5, 10, 20, 50, 100];
const DEPOSIT_METHODS: Array<{ id: Exclude<PaymentMethodId, 'wallet'>; name: string }> = [
  { id: 'aba', name: 'ABA KHQR' },
];
const PRESET_AVATARS = [
  { id: 'sakura', label: 'Sakura', url: '/assets/aistudio/sakura_logo_transparent.png' },
  { id: 'blossom', label: 'Blossom', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=SakuraBlossom' },
  { id: 'kawaii', label: 'Sky', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=PhnomPenhSky' },
  { id: 'star', label: 'Star', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=GoldenStar' },
  { id: 'night', label: 'Cyber', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=CyberKhmer' },
];

export const ProfilePageView: React.FC<ProfilePageViewProps> = ({
  user,
  orders,
  transactions,
  claimedCashbackOrderIds = [],
  referredByCode = null,
  initialTab = 'overview',
  isAdmin = false,
  snowEnabled = true,
  t,
  onBack,
  onDeposit,
  onClaimCashback,
  onReorder,
  onUpdateProfile,
  onSignOut,
  onOpenAdmin,
  onOpenStoreHub,
  onOpenSpin,
  onOpenTracker,
  onOpenHistory,
  onOpenTelegramMarket,
  onOpenWalletTopUp,
  onToast,
}) => {
  const [tab, setTab] = useState<'overview' | 'deposit'>(initialTab);
  const [selectedAmount, setSelectedAmount] = useState<number>(10);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [depositMethod, setDepositMethod] = useState<Exclude<PaymentMethodId, 'wallet'>>('aba');
  const [submitting, setSubmitting] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [depositRefId, setDepositRefId] = useState('');
  const depositHandledRef = useRef(false);
  const [liveStatuses, setLiveStatuses] = useState<Record<string, OrderStatus>>({});
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(user.displayName);
  const [draftPhotoUrl, setDraftPhotoUrl] = useState(user.photoUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const isKm = t.nav.home === 'ទំព័រដើម';

  useEffect(() => {
    if (!editingProfile) {
      setDraftName(user.displayName);
      setDraftPhotoUrl(user.photoUrl);
    }
  }, [user.displayName, user.photoUrl, editingProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    const cleanName = draftName.trim().slice(0, 80);
    const cleanPhoto = draftPhotoUrl.trim();
    if (cleanName.length < 2) {
      setProfileErr(isKm ? 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច ២ តួអក្សរ។' : 'Please enter at least 2 characters.');
      return;
    }
    if (
      cleanPhoto &&
      !/^https:\/\//i.test(cleanPhoto) &&
      !cleanPhoto.startsWith('/api/telegram/avatar/') &&
      !cleanPhoto.startsWith('/api/auth/avatar/') &&
      !cleanPhoto.startsWith('/assets/aistudio/')
    ) {
      setProfileErr(
        isKm
          ? 'តំណរូបថតត្រូវតែចាប់ផ្តើមដោយ https:// ឬជ្រើសរូបគំរូខាងក្រោម។'
          : 'Photo URL must start with https:// or pick one of the presets below.',
      );
      return;
    }
    if (cleanPhoto.length > 500) {
      setProfileErr(isKm ? 'តំណរូបថតវែងពេក (អតិបរមា 500 តួអក្សរ)។' : 'Photo URL is too long (max 500 chars).');
      return;
    }
    setProfileErr(null);
    setSavingProfile(true);
    try {
      await onUpdateProfile(cleanName, cleanPhoto);
      setEditingProfile(false);
    } catch (err) {
      setProfileErr(
        err instanceof Error
          ? err.message
          : isKm
            ? 'រក្សាទុកមិនបានជោគជ័យទេ។'
            : 'Failed to update profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  useEffect(() => {
    if (orders.length === 0) return;
    let active = true;
    const ids = orders.slice(0, 12).map((o) => o.id).join(',');
    const loadStatuses = async () => {
      try {
        const res = await fetch(`/api/orders/status?ids=${encodeURIComponent(ids)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          statuses?: Record<string, { status: OrderStatus }>;
        };
        if (active && data.statuses) {
          const map: Record<string, OrderStatus> = {};
          for (const [k, v] of Object.entries(data.statuses)) {
            map[k] = v.status;
          }
          setLiveStatuses(map);
        }
      } catch {
        // ignore
      }
    };
    void loadStatuses();
    const timer = window.setInterval(() => {
      void loadStatuses();
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [orders]);

  const effectiveAmount = (() => {
    const parsed = parseFloat(customAmount);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return Math.min(5000, Math.round(parsed * 100) / 100);
    }
    return selectedAmount;
  })();

  const depositDraft = useMemo<KhqrOrderDraft | undefined>(() => {
    if (!qrOpen || !depositRefId || effectiveAmount <= 0) return undefined;
    return {
      referenceId: depositRefId,
      amount: effectiveAmount,
      currency: 'USD',
      orderKind: 'wallet_deposit',
      productTitle: 'Sakura Wallet Deposit',
      packageLabel: `${formatUsd(effectiveAmount)} Wallet Top-Up`,
      playerId: user.uid,
      telegramUsername: user.provider === 'telegram' ? user.email : '',
      buyerEmail: user.provider === 'google' || user.provider === 'email' ? user.email : '',
      buyerName: user.displayName,
      quantity: 1,
    };
  }, [qrOpen, depositRefId, effectiveAmount, user.uid, user.provider, user.email, user.displayName]);

  const handleConfirmDeposit = useCallback(
    async (meta?: { paymentId?: string; referenceId?: string; khqrPaid?: boolean }) => {
      if (effectiveAmount <= 0 || submitting || depositHandledRef.current) return;
      depositHandledRef.current = true;
      setSubmitting(true);
      try {
        await onDeposit(effectiveAmount, depositMethod, meta?.referenceId);
        setQrOpen(false);
        setCustomAmount('');
        setTab('overview');
      } finally {
        setSubmitting(false);
      }
    },
    [effectiveAmount, submitting, onDeposit, depositMethod],
  );

  return (
    <section
      aria-label={t.profile.title}
      className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Top navigation row */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#1E3A8A] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{t.profile.backToStore}</span>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#9B1C1C] whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t.auth.signOut}</span>
        </button>
      </div>

      {/* Hero Profile + Wallet Card */}
      <div
        className={`overflow-hidden rounded-[24px] border p-4 sm:rounded-[30px] sm:p-8 ${
          isAdmin
            ? 'border-[#3B82F6]/60 bg-gradient-to-br from-[#EFF6FF] via-[#EFF6FF] to-[#EDE9FE] shadow-[0_18px_46px_-20px_rgba(29,99,237,0.38)] dark:border-[#3B82F6]/45 dark:from-[#12203A] dark:via-[#241322] dark:to-[#1B142E]'
            : user.verifiedRole === 'admin'
              ? 'border-[#8B5CF6]/55 bg-gradient-to-br from-[#EFF6FF] via-[#F5F3FF] to-[#FDF2F8] shadow-[0_18px_46px_-20px_rgba(109,40,217,0.32)] dark:border-[#8B5CF6]/45 dark:from-[#141E38] dark:via-[#1F1534] dark:to-[#291525]'
              : 'border-[#E5E7EB] bg-gradient-to-br from-[#EFF6FF] via-[#DBEAFE] to-[#F7C6DA] shadow-[0_18px_42px_-24px_rgba(15, 23, 42,0.34)] dark:border-[#3A2434] dark:from-[#1F131D] dark:via-[#221520] dark:to-[#291726]'
        }`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <SafeAvatar
              src={user.photoUrl}
              telegramHandle={user.provider === 'telegram' ? user.email : null}
              alt={user.displayName}
              className={`h-14 w-14 shrink-0 rounded-2xl object-cover shadow-md sm:h-20 sm:w-20 ${
                isAdmin
                  ? 'border-2 border-[#DBEAFE] ring-2 ring-[#1D63ED] ring-offset-2 ring-offset-[#EFF6FF] dark:ring-offset-[#12203A]'
                  : user.verifiedRole === 'admin'
                    ? 'border-2 border-[#EDE9FE] ring-2 ring-[#7C3AED] ring-offset-2 ring-offset-[#F5F3FF] dark:ring-offset-[#1F1534]'
                    : 'border-2 border-white'
              }`}
              fallback={
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0052CC] shadow-md sm:h-20 sm:w-20 dark:bg-[#23192B] dark:text-[#60A5FA] ${
                    isAdmin
                      ? 'border-2 border-[#DBEAFE] ring-2 ring-[#1D63ED] ring-offset-2 ring-offset-[#EFF6FF] dark:ring-offset-[#12203A]'
                      : user.verifiedRole === 'admin'
                        ? 'border-2 border-[#EDE9FE] ring-2 ring-[#7C3AED] ring-offset-2 ring-offset-[#F5F3FF] dark:ring-offset-[#1F1534]'
                        : 'border-2 border-white dark:border-white/20'
                  }`}
                >
                  {user.provider === 'telegram' ? (
                    <TelegramLogoSvg className="h-8 w-8 sm:h-9 sm:w-9" />
                  ) : (
                    <User className="h-7 w-7 sm:h-8 sm:w-8" />
                  )}
                </div>
              }
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#1E40AF] sm:text-xs dark:text-blue-300">
                {user.provider === 'google' ? (
                  <GoogleLogoSvg className="h-4 w-4 shrink-0" />
                ) : user.provider === 'email' ? (
                  <Mail className="h-4 w-4 shrink-0 text-[#1D63ED] dark:text-[#60A5FA]" />
                ) : user.provider === 'phone' ? (
                  <Smartphone className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <TelegramLogoSvg className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">
                  {user.provider === 'google'
                    ? t.profile.providerGoogle
                    : user.provider === 'email'
                      ? isKm
                        ? 'គណនី Gmail / Email'
                        : 'Email Account'
                      : user.provider === 'phone'
                        ? isKm
                          ? 'គណនីលេខទូរសព្ទ'
                          : 'Phone Account'
                        : t.profile.providerTelegram}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 sm:mt-1">
                <h1 className="truncate font-display text-xl font-bold text-[#0F172A] sm:text-2xl dark:text-white">
                  {user.displayName}
                </h1>
                {(() => {
                  const badge = resolveAccountBadgeKind({ isOwner: isAdmin, verifiedRole: user.verifiedRole });
                  if (badge === 'owner') {
                    return <OwnerBadge />;
                  }
                  if (badge === 'admin') {
                    return <AdminCrownTag label="ADMIN" />;
                  }
                  if (badge === 'verified') {
                    return (
                      <span
                        data-testid="verified-member-badge"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-extrabold text-[#1D4ED8] ring-1 ring-[#93C5FD]/60 dark:bg-sky-500/15 dark:text-sky-200"
                      >
                        <VerifiedBadge className="h-3.5 w-3.5 shrink-0" tone="blue" />
                        <span>{isKm ? 'ផ្ទៀងផ្ទាត់' : 'Verified'}</span>
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <p className="truncate text-xs text-[#475569] dark:text-zinc-300">{user.email}</p>
                {onUpdateProfile && (
                  <button
                    type="button"
                    data-testid="edit-profile-btn"
                    onClick={() => {
                      setProfileErr(null);
                      setDraftName(user.displayName);
                      setDraftPhotoUrl(user.photoUrl);
                      setEditingProfile((v) => !v);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E5B6CA] bg-white/85 px-2.5 py-0.5 text-[11px] font-bold text-[#9D174D] transition-colors hover:bg-white dark:border-white/20 dark:bg-white/10 dark:text-blue-200"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{isKm ? 'កែប្រែប្រូហ្វាល' : 'Edit Profile'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 items-center gap-3 rounded-[20px] border border-white/80 bg-white/80 p-3.5 backdrop-blur-md sm:flex sm:flex-wrap sm:gap-4 sm:rounded-[24px] sm:px-6 sm:py-4 dark:border-white/12 dark:bg-[#171422]/85">
            <img
              src={MASCOT_WALLET_URL}
              alt=""
              aria-hidden="true"
              className="animate-mascot-bob hidden h-16 w-auto shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(15, 23, 42,0.18)] sm:block"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#64748B] dark:text-zinc-400">
                {t.profile.availableBalance}
              </div>
              <div
                data-testid="wallet-balance-display"
                className="font-display text-2xl font-bold tabular-nums text-[#0052CC] sm:text-3xl dark:text-[#FF7EB3]"
              >
                {formatUsd(user.walletBalanceUsd)}
              </div>
            </div>
            <div className="hidden h-10 w-px bg-[#F2C8DA] sm:block dark:bg-white/15" aria-hidden="true" />
            <div className="min-w-0 border-l border-[#F2C8DA] pl-3 sm:border-l-0 sm:pl-0 dark:border-white/15">
              <div className="text-[11px] font-semibold text-[#64748B] dark:text-zinc-400">
                {t.profile.ordersCountLabel}
              </div>
              <div className="font-display text-2xl font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                {orders.length}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Edit Profile Drawer */}
        {editingProfile && onUpdateProfile && (
          <form
            onSubmit={(e) => {
              void handleSaveProfile(e);
            }}
            data-testid="edit-profile-form"
            className="mt-5 rounded-[22px] border border-[#CBD5E1] bg-white/95 p-4 shadow-sm backdrop-blur-md sm:p-5 dark:border-white/15 dark:bg-[#111827]/95"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-white">
                {isKm ? 'កែប្រែឈ្មោះ និងរូបថតប្រូហ្វាល' : 'Edit Display Name & Photo'}
              </h2>
              <button
                type="button"
                aria-label={isKm ? 'បិទ' : 'Close'}
                onClick={() => setEditingProfile(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[#475569] hover:bg-[#EFF6FF] dark:text-zinc-300 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
              <div className="flex flex-col items-center gap-2">
                <SafeAvatar
                  src={draftPhotoUrl}
                  telegramHandle={user.provider === 'telegram' ? user.email : null}
                  alt={draftName || user.displayName}
                  className={`h-16 w-16 rounded-2xl object-cover shadow-sm ${
                    isAdmin ? 'ring-2 ring-[#1D63ED]' : user.verifiedRole === 'admin' ? 'ring-2 ring-[#7C3AED]' : 'border-2 border-[#E5E7EB]'
                  }`}
                  fallback={
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#E5E7EB] bg-[#EFF6FF] text-[#0052CC]">
                      <User className="h-7 w-7" />
                    </div>
                  }
                />
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-zinc-400">
                  {isKm ? 'រូបភាពមើលជាមុន' : 'Preview'}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="profile-edit-name"
                    className="mb-1 block text-xs font-bold text-[#334155] dark:text-zinc-200"
                  >
                    {isKm ? 'ឈ្មោះបង្ហាញ' : 'Display Name'}
                  </label>
                  <input
                    id="profile-edit-name"
                    type="text"
                    maxLength={80}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={isKm ? 'វាយឈ្មោះថ្មីរបស់អ្នក...' : 'Enter your display name...'}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-white/15 dark:bg-[#231C2B] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#231C2B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-edit-photo"
                    className="mb-1 block text-xs font-bold text-[#334155] dark:text-zinc-200"
                  >
                    {isKm ? 'តំណរូបថត (URL https://)' : 'Profile Photo URL (https://)'}
                  </label>
                  <input
                    id="profile-edit-photo"
                    type="text"
                    maxLength={500}
                    value={draftPhotoUrl}
                    onChange={(e) => setDraftPhotoUrl(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#0F172A] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-white/15 dark:bg-[#231C2B] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#231C2B]"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#64748B] dark:text-zinc-400">
                      {isKm ? 'ជ្រើសរូបគំរូ៖' : 'Presets:'}
                    </span>
                    {PRESET_AVATARS.map((preset) => {
                      const active = draftPhotoUrl === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setDraftPhotoUrl(preset.url)}
                          title={preset.label}
                          className={`h-9 w-9 cursor-pointer overflow-hidden rounded-xl border-2 bg-white transition-transform hover:scale-105 ${
                            active
                              ? 'border-[#0052CC] ring-2 ring-[#0052CC]/25'
                              : 'border-[#F0C8DA] dark:border-white/20'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                    {draftPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftPhotoUrl('')}
                        className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold text-[#9D174D] hover:bg-[#EFF6FF] dark:text-blue-300"
                      >
                        {isKm ? 'សម្អាត' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>

                {profileErr && (
                  <p className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                    {profileErr}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    data-testid="save-profile-btn"
                    disabled={savingProfile}
                    className="btn-hd-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingProfile
                        ? isKm
                          ? 'កំពុងរក្សាទុក...'
                          : 'Saving...'
                        : isKm
                          ? 'រក្សាទុក'
                          : 'Save Changes'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#475569] hover:bg-[#EFF6FF] dark:border-white/20 dark:bg-transparent dark:text-zinc-300"
                  >
                    {isKm ? 'បោះបង់' : 'Cancel'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Dedicated Menu Tabs: Deposit Funds / Profile Overview */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:flex sm:flex-wrap sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (onOpenWalletTopUp) {
                onOpenWalletTopUp();
              } else {
                setTab('deposit');
              }
            }}
            className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition-all sm:min-h-[44px] sm:px-5 sm:text-sm sm:whitespace-nowrap ${
              tab === 'deposit' ? 'btn-neon-emerald text-white' : 'btn-glass-top text-[#0f766e]'
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.profile.depositBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition-all sm:min-h-[44px] sm:px-5 sm:text-sm sm:whitespace-nowrap ${
              tab === 'overview' ? 'btn-royal-violet text-white' : 'btn-glass-top text-[#6d28d9]'
            }`}
          >
            <Wallet className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.profile.title}</span>
          </button>
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              data-testid="open-admin-btn"
              onClick={onOpenAdmin}
              className="btn-obsidian-chrome col-span-2 inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold transition-all sm:col-span-1 sm:min-h-[44px] sm:px-5 sm:text-sm sm:whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t.profile.adminPanelBtn}</span>
            </button>
          )}
          {isAdmin && onOpenStoreHub && (
            <button
              type="button"
              data-testid="profile-open-store-hub-btn"
              onClick={onOpenStoreHub}
              className="col-span-2 inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0052CC] to-[#7C3AED] px-4 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 sm:col-span-1 sm:min-h-[44px] sm:px-5 sm:text-sm sm:whitespace-nowrap"
            >
              <Store className="h-4 w-4 shrink-0" />
              <span>{t.admin.title.includes('គ្រប់គ្រង') ? 'ផ្ទាំងវេបសាយមេ (4)' : 'Store Hub (4)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* DEPOSIT MENU */}
      {tab === 'deposit' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-[28px] border border-[#E5E7EB] bg-white p-6 lg:col-span-7 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-zinc-100">
                {t.profile.depositMenuTitle}
              </h2>
              <p className="mt-1 text-sm text-[#475569] dark:text-zinc-400">{t.profile.depositMenuSub}</p>
            </div>

            <div>
              <div className="mb-2.5 text-xs font-bold text-[#334155] dark:text-zinc-200">
                {t.profile.chooseAmount}
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {PRESET_AMOUNTS.map((amt) => {
                  const active = !customAmount && selectedAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setCustomAmount('');
                        setSelectedAmount(amt);
                      }}
                      className={`min-h-[48px] cursor-pointer rounded-2xl border font-display text-base font-bold tabular-nums transition-all ${
                        active
                          ? 'border-[#0052CC] bg-gradient-to-b from-[#EFF6FF] to-[#FFE0ED] text-[#0052CC] shadow-sm dark:border-[#FF5B9E] dark:from-[#3B182C] dark:to-[#2D1422] dark:text-[#60A5FA]'
                          : 'border-[#F3CFE0] bg-[#FFFFFF] text-[#0F172A] hover:border-[#E48EB5] dark:border-[#2E2E3E] dark:bg-[#1C1C28] dark:text-zinc-100 dark:hover:border-[#FF5B9E]/60'
                      }`}
                    >
                      ${amt}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3">
                <label
                  htmlFor="custom-deposit-input"
                  className="mb-1 block text-xs font-semibold text-[#334155] dark:text-zinc-300"
                >
                  {t.profile.customAmount}
                </label>
                <input
                  id="custom-deposit-input"
                  type="number"
                  min={1}
                  max={5000}
                  step="0.01"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="10.00"
                  className="min-h-[46px] w-full max-w-xs rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 font-display text-sm font-semibold tabular-nums text-[#0F172A] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-[#303042] dark:bg-[#1C1C28] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-[#222232]"
                />
              </div>
            </div>

            <div>
              <div className="mb-2.5 text-xs font-bold text-[#334155] dark:text-zinc-200">
                {t.profile.chooseBank}
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {DEPOSIT_METHODS.map((pm) => {
                  const active = depositMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setDepositMethod(pm.id)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-[#1D63ED] bg-[#F0F6FF] shadow-[0_6px_18px_-12px_rgba(29,99,237,0.45)] dark:border-[#3B82F6] dark:bg-[#142038]'
                          : 'border-[#E5E7EB] bg-white hover:border-[#93C5FD] dark:border-[#2E2E3E] dark:bg-[#1A1A24]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <AbaKhqrCombinedLogo className="h-11 w-11" />
                        <div>
                          <div
                            className={`text-sm font-extrabold ${
                              active
                                ? 'text-[#1D63ED] dark:text-[#60A5FA]'
                                : 'text-[#0F172A] dark:text-white'
                            }`}
                          >
                            {pm.name}
                          </div>
                          <div className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
                            {isKm
                              ? 'ស្កេនបង់បានគ្រប់ធនាគារ'
                              : 'Scan to pay with any banking app'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? 'border-[#1D63ED] bg-[#1D63ED] text-white'
                            : 'border-[#CBD5E1] bg-white dark:border-white/25 dark:bg-transparent'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between rounded-[28px] border border-[#E5E7EB] bg-gradient-to-b from-[#F8FAFC] to-[#DBEAFE] p-6 text-center lg:col-span-5 dark:border-[#3A2434] dark:from-[#1F131D] dark:to-[#291726]">
            <div className="flex w-full flex-col items-center space-y-3 rounded-[24px] border border-[#E5E7EB] bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#181420]">
              <img
                src={MASCOT_WALLET_URL}
                alt=""
                aria-hidden="true"
                className="animate-mascot-bob h-28 w-auto object-contain drop-shadow-[0_10px_18px_rgba(15, 23, 42,0.18)]"
              />
              <AbaKhqrCombinedLogo className="h-12 w-12" />
              <div className="text-xs font-medium text-[#64748B] dark:text-zinc-400">
                {t.profile.depositMenuTitle}
              </div>
              <div className="font-display text-3xl font-bold tabular-nums text-[#0052CC] dark:text-[#FF7EB3]">
                {formatUsd(effectiveAmount)}
              </div>
              <p className="max-w-[240px] text-xs leading-relaxed text-[#475569] dark:text-zinc-400">
                {t.topup.scanPrompt}
              </p>
            </div>
            <button
              type="button"
              data-testid="deposit-pay-btn"
              disabled={submitting || effectiveAmount <= 0}
              onClick={() => {
                depositHandledRef.current = false;
                setDepositRefId(`WAL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
                setQrOpen(true);
              }}
              className="btn-hd-primary mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white disabled:opacity-60"
            >
              <Wallet className="h-4 w-4" />
              <span>
                {t.topup.payBtn} {formatUsd(effectiveAmount)}
              </span>
            </button>
          </div>
        </div>
      )}

      <QrPaymentOverlay
        open={qrOpen}
        seed={`deposit-${user.uid}-${effectiveAmount}-${depositMethod}`}
        amountText={formatUsd(effectiveAmount)}
        merchant="Sakura Wallet"
        method={depositMethod}
        title={t.topup.qrOverlayTitle}
        hint={t.topup.qrScanHint}
        cancelLabel={t.topup.cancelBtn}
        confirmLabel={t.topup.confirmPaidBtn}
        submitting={submitting}
        isKm={isKm}
        orderDraft={depositDraft}
        onCancel={() => {
          setQrOpen(false);
          depositHandledRef.current = false;
        }}
        onConfirm={(meta) => {
          void handleConfirmDeposit(meta);
        }}
      />

      {/* PROFILE OVERVIEW: VIP & REFERRAL + TRANSACTIONS + ORDERS */}
      {tab === 'overview' && (
        <>
          {/* Grouped Quick Services Hub — Lucky Spin, Track Order, Gift Cards, TG Gift, Orders, Reorder */}
          <div className="mt-6 mb-6 rounded-[24px] border border-[#E5E5E5] bg-white p-4 sm:p-5 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-zinc-100">
                {isKm ? 'មជ្ឈមណ្ឌលមុខងារ & សេវាកម្ម' : 'Quick Actions & Services'}
              </h2>
              <span className="text-[11px] font-medium text-[#7A7A7A] dark:text-zinc-400">
                {isKm ? 'ប្រមូលផ្តុំនៅទីនេះទាំងអស់' : 'All in one place'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {onOpenSpin && (
                <button
                  type="button"
                  onClick={onOpenSpin}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-3 text-center text-xs font-extrabold text-[#0C4A6E] transition-colors hover:bg-[#E0F2FE] dark:border-sky-500/30 dark:bg-sky-950/35 dark:text-sky-200 dark:hover:bg-sky-950/55"
                >
                  <IconLuckyWheel className="h-7 w-7" />
                  <span>{isKm ? 'កង់សំណាង' : 'Lucky Spin'}</span>
                </button>
              )}
              {onOpenTracker && (
                <button
                  type="button"
                  onClick={onOpenTracker}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-3 text-center text-xs font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-200 dark:hover:bg-rose-950/55"
                >
                  <IconTrackParcel className="h-7 w-7" />
                  <span>{isKm ? 'តាមដាន Order' : 'Track Order'}</span>
                </button>
              )}
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FBCFE8] bg-[#EFF6FF] px-3 py-3 text-center text-xs font-extrabold text-[#9D174D] transition-colors hover:bg-[#DBEAFE] dark:border-blue-500/30 dark:bg-pink-950/35 dark:text-blue-200 dark:hover:bg-pink-950/55"
                >
                  <IconBagCute className="h-7 w-7" />
                  <span>
                    {isKm
                      ? `ប្រវត្តិទិញ (${orders.length})`
                      : `Orders (${orders.length})`}
                  </span>
                </button>
              )}
              {onOpenTelegramMarket && (
                <button
                  type="button"
                  onClick={onOpenTelegramMarket}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-3 text-center text-xs font-extrabold text-[#5B21B6] transition-colors hover:bg-[#EDE9FE] dark:border-violet-500/30 dark:bg-violet-950/35 dark:text-violet-200 dark:hover:bg-violet-950/55"
                >
                  <IconTelegramSpark className="h-7 w-7" />
                  <span>TG Gift & NFT</span>
                </button>
              )}
              {onReorder && orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => onReorder(orders[0])}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] px-3 py-3 text-center text-xs font-extrabold text-[#854D0E] transition-colors hover:bg-[#FEF9C3] dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200 dark:hover:bg-amber-950/55"
                >
                  <IconReorderBadge className="h-7 w-7" />
                  <span>{isKm ? 'ទិញឡើងវិញ' : 'Reorder'}</span>
                </button>
              )}
            </div>
          </div>

          <VipReferralCard
            user={user}
            orders={orders}
            claimedOrderIds={claimedCashbackOrderIds}
            referredByCode={referredByCode}
            isKm={isKm}
            snowEnabled={snowEnabled}
            onClaimCashback={(amount, ids) => onClaimCashback?.(amount, ids)}
            onToast={onToast}
          />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-[28px] border border-[#E5E7EB] bg-white p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-zinc-100">
              {t.profile.transactionsTitle}
            </h2>
            {transactions.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#E2E8F0] bg-[#FFFFFF] p-6 text-center text-xs text-[#475569] dark:border-[#343449] dark:bg-[#1C1C28] dark:text-zinc-400">
                {t.profile.noTransactions}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {transactions.map((tx) => {
                  const isDeposit = tx.type === 'deposit';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6DCE8] bg-[#FFFFFF] p-3.5 dark:border-[#2E2E42] dark:bg-[#1C1C28]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isDeposit
                              ? 'bg-[#E6F8F1] text-[#0D7A56] dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-[#EFF6FF] text-[#0052CC] dark:bg-pink-950/60 dark:text-blue-300'
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#0F172A] dark:text-zinc-100">
                            {tx.description}
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-zinc-400">{tx.createdAt}</div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={`font-display text-sm font-bold tabular-nums ${
                            isDeposit ? 'text-[#0D7A56] dark:text-emerald-300' : 'text-[#0052CC] dark:text-blue-300'
                          }`}
                        >
                          {isDeposit ? '+' : '-'}
                          {formatUsd(tx.amountUsd)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-[28px] border border-[#E5E7EB] bg-white p-6 dark:border-[#2A2A3B] dark:bg-[#15151E]">
            <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-zinc-100">
              {t.profile.recentOrdersTitle}
            </h2>
            {orders.length === 0 ? (
              <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-[#E2E8F0] bg-[#FFFFFF] p-6 text-center text-xs text-[#475569] dark:border-[#343449] dark:bg-[#1C1C28] dark:text-zinc-400">
                <ShoppingBag className="mb-2 h-5 w-5 text-[#0052CC] dark:text-blue-400" />
                {t.profile.noOrders}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {orders.slice(0, 6).map((order) => (
                  <div
                    key={`${order.id}-${order.createdAt}`}
                    className="space-y-2.5 rounded-2xl border border-[#F6DCE8] bg-[#FFFFFF] p-3.5 dark:border-[#2E2E42] dark:bg-[#1C1C28]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#0052CC] dark:text-blue-300">
                            {order.id}
                          </span>
                          {order.telegramUsername && (
                            <span className="font-mono text-[11px] font-semibold text-[#0284C7] dark:text-sky-300">
                              {order.telegramUsername}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-sm font-semibold text-[#0F172A] dark:text-zinc-100">
                          {order.productTitle}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-zinc-400">
                          {order.packageLabel} × {order.quantity}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-display text-sm font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                          {formatUsd(order.totalUsd)}
                        </div>
                        <PaymentLogo
                          method={order.paymentMethod}
                          className="mt-1 !h-5 !min-w-[42px] !text-[9px]"
                        />
                      </div>
                    </div>
                    <DeliveryStatusTrack
                      status={liveStatuses[order.id] ?? order.status}
                      isKm={isKm}
                      compact
                    />
                    {onReorder && (
                      <button
                        type="button"
                        onClick={() => onReorder(order)}
                        className="btn-hd-red-gold inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ទិញឡើងវិញ ១ ចុច' : '1-Click Reorder'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </>
      )}
    </section>
  );
};
