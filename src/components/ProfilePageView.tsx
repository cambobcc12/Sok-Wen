import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  User,
  Wallet,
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
  GoogleLogoSvg,
  PaymentLogo,
  TelegramLogoSvg,
} from './BrandLogo';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';
import { VipReferralCard } from './VipReferralCard';
import {
  IconBagCute,
  IconGiftBox,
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
  onSignOut: () => Promise<void> | void;
  onOpenAdmin?: () => void;
  onOpenSpin?: () => void;
  onOpenTracker?: () => void;
  onOpenHistory?: () => void;
  onOpenGiftCards?: () => void;
  onOpenTelegramMarket?: () => void;
  onToast?: (msg: string) => void;
}

const PRESET_AMOUNTS = [5, 10, 20, 50, 100];
const DEPOSIT_METHODS: Array<{ id: Exclude<PaymentMethodId, 'wallet'>; name: string }> = [
  { id: 'aba', name: 'ABA QR / Pay' },
  { id: 'khqr', name: 'KHQR Bakong' },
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
  onSignOut,
  onOpenAdmin,
  onOpenSpin,
  onOpenTracker,
  onOpenHistory,
  onOpenGiftCards,
  onOpenTelegramMarket,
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
  const isKm = t.nav.home === 'ទំព័រដើម';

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
      productTitle: 'Sakura Wallet Deposit',
      packageLabel: `${formatUsd(effectiveAmount)} Wallet Top-Up`,
      playerId: user.uid,
      telegramUsername: user.provider === 'telegram' ? user.email : '',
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
          className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#7D1844] whitespace-nowrap"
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
      <div className="overflow-hidden rounded-[24px] border border-[#F3C4D8] bg-gradient-to-br from-[#FFF0F6] via-[#FCE4EC] to-[#F7C6DA] p-4 shadow-[0_18px_42px_-24px_rgba(179,18,83,0.34)] sm:rounded-[30px] sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <SafeAvatar
              src={user.photoUrl}
              telegramHandle={user.provider === 'telegram' ? user.email : null}
              alt={user.displayName}
              className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white object-cover shadow-md sm:h-20 sm:w-20"
              fallback={
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white bg-white text-[#C9145C] shadow-md sm:h-20 sm:w-20">
                  {user.provider === 'telegram' ? (
                    <TelegramLogoSvg className="h-8 w-8 sm:h-9 sm:w-9" />
                  ) : (
                    <User className="h-7 w-7 sm:h-8 sm:w-8" />
                  )}
                </div>
              }
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8C1D4E] sm:text-xs">
                {user.provider === 'google' ? (
                  <GoogleLogoSvg className="h-4 w-4 shrink-0" />
                ) : (
                  <TelegramLogoSvg className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">
                  {user.provider === 'google'
                    ? t.profile.providerGoogle
                    : t.profile.providerTelegram}
                </span>
              </div>
              <h1 className="mt-0.5 truncate font-display text-xl font-bold text-[#2A1121] sm:mt-1 sm:text-2xl">
                {user.displayName}
              </h1>
              <p className="truncate text-xs text-[#6E455C]">{user.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 items-center gap-3 rounded-[20px] border border-white/80 bg-white/80 p-3.5 backdrop-blur-md sm:flex sm:flex-wrap sm:gap-4 sm:rounded-[24px] sm:px-6 sm:py-4">
            <img
              src={MASCOT_WALLET_URL}
              alt=""
              aria-hidden="true"
              className="animate-mascot-bob hidden h-16 w-auto shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(179,18,83,0.18)] sm:block"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#7B4D66]">
                {t.profile.availableBalance}
              </div>
              <div
                data-testid="wallet-balance-display"
                className="font-display text-2xl font-bold tabular-nums text-[#C9145C] sm:text-3xl"
              >
                {formatUsd(user.walletBalanceUsd)}
              </div>
            </div>
            <div className="hidden h-10 w-px bg-[#F2C8DA] sm:block" aria-hidden="true" />
            <div className="min-w-0 border-l border-[#F2C8DA] pl-3 sm:border-l-0 sm:pl-0">
              <div className="text-[11px] font-semibold text-[#7B4D66]">
                {t.profile.ordersCountLabel}
              </div>
              <div className="font-display text-2xl font-bold tabular-nums text-[#2A1121]">
                {orders.length}
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Menu Tabs: Deposit Funds / Profile Overview */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:flex sm:flex-wrap sm:gap-2.5">
          <button
            type="button"
            onClick={() => setTab('deposit')}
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
        </div>
      </div>

      {/* DEPOSIT MENU */}
      {tab === 'deposit' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-[28px] border border-[#F3C4D8] bg-white p-6 lg:col-span-7">
            <div>
              <h2 className="font-display text-xl font-bold text-[#2A1121]">
                {t.profile.depositMenuTitle}
              </h2>
              <p className="mt-1 text-sm text-[#6E455C]">{t.profile.depositMenuSub}</p>
            </div>

            <div>
              <div className="mb-2.5 text-xs font-bold text-[#5C3147]">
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
                          ? 'border-[#D81B68] bg-gradient-to-b from-[#FFF0F6] to-[#FFE0ED] text-[#C9145C] shadow-sm'
                          : 'border-[#F3CFE0] bg-[#FFFBFD] text-[#2A1121] hover:border-[#E48EB5]'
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
                  className="mb-1 block text-xs font-semibold text-[#5C3147]"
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
                  className="min-h-[46px] w-full max-w-xs rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 font-display text-sm font-semibold tabular-nums text-[#2A1121] focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20"
                />
              </div>
            </div>

            <div>
              <div className="mb-2.5 text-xs font-bold text-[#5C3147]">{t.profile.chooseBank}</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {DEPOSIT_METHODS.map((pm) => {
                  const active = depositMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setDepositMethod(pm.id)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-[#D81B68] bg-gradient-to-r from-[#FFF0F6] to-[#FFE1EE]'
                          : 'border-[#F3CFE0] bg-white hover:border-[#E48EB5]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <PaymentLogo method={pm.id} />
                        <span className="text-sm font-bold text-[#2A1121]">{pm.name}</span>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? 'border-[#D81B68] bg-[#D81B68] text-white'
                            : 'border-[#E6B8CC] bg-white'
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

          <div className="flex flex-col items-center justify-between rounded-[28px] border border-[#F3C4D8] bg-gradient-to-b from-[#FFF3F8] to-[#FCE4EF] p-6 text-center lg:col-span-5">
            <div className="flex w-full flex-col items-center space-y-3 rounded-[24px] border border-[#F2C3D7] bg-white p-6 shadow-sm">
              <img
                src={MASCOT_WALLET_URL}
                alt=""
                aria-hidden="true"
                className="animate-mascot-bob h-28 w-auto object-contain drop-shadow-[0_10px_18px_rgba(179,18,83,0.18)]"
              />
              <PaymentLogo method={depositMethod} className="h-9" />
              <div className="text-xs font-medium text-[#7B4D66]">
                {t.profile.depositMenuTitle}
              </div>
              <div className="font-display text-3xl font-bold tabular-nums text-[#C9145C]">
                {formatUsd(effectiveAmount)}
              </div>
              <p className="max-w-[240px] text-xs leading-relaxed text-[#6E455C]">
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
          <div className="mb-6 rounded-[24px] border border-[#E5E5E5] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-[#2A1121] sm:text-base">
                {isKm ? 'មជ្ឈមណ្ឌលមុខងារ & សេវាកម្ម' : 'Quick Actions & Services'}
              </h2>
              <span className="text-[11px] font-medium text-[#7A7A7A]">
                {isKm ? 'ប្រមូលផ្តុំនៅទីនេះទាំងអស់' : 'All in one place'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {onOpenSpin && (
                <button
                  type="button"
                  onClick={onOpenSpin}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-3 text-center text-xs font-extrabold text-[#0C4A6E] transition-colors hover:bg-[#E0F2FE]"
                >
                  <IconLuckyWheel className="h-7 w-7" />
                  <span>{isKm ? 'កង់សំណាង' : 'Lucky Spin'}</span>
                </button>
              )}
              {onOpenTracker && (
                <button
                  type="button"
                  onClick={onOpenTracker}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-3 text-center text-xs font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
                >
                  <IconTrackParcel className="h-7 w-7" />
                  <span>{isKm ? 'តាមដាន Order' : 'Track Order'}</span>
                </button>
              )}
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FBCFE8] bg-[#FFF0F6] px-3 py-3 text-center text-xs font-extrabold text-[#9D174D] transition-colors hover:bg-[#FCE4EC]"
                >
                  <IconBagCute className="h-7 w-7" />
                  <span>
                    {isKm
                      ? `ប្រវត្តិទិញ (${orders.length})`
                      : `Orders (${orders.length})`}
                  </span>
                </button>
              )}
              {onOpenGiftCards && (
                <button
                  type="button"
                  onClick={onOpenGiftCards}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-3 text-center text-xs font-extrabold text-[#9A3412] transition-colors hover:bg-[#FFEDD5]"
                >
                  <IconGiftBox className="h-7 w-7" />
                  <span>{isKm ? 'កាដូកាត' : 'Gift Cards'}</span>
                </button>
              )}
              {onOpenTelegramMarket && (
                <button
                  type="button"
                  onClick={onOpenTelegramMarket}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-3 text-center text-xs font-extrabold text-[#5B21B6] transition-colors hover:bg-[#EDE9FE]"
                >
                  <IconTelegramSpark className="h-7 w-7" />
                  <span>TG Gift & NFT</span>
                </button>
              )}
              {onReorder && orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => onReorder(orders[0])}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] px-3 py-3 text-center text-xs font-extrabold text-[#854D0E] transition-colors hover:bg-[#FEF9C3]"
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
          <div className="rounded-[28px] border border-[#F3C4D8] bg-white p-6">
            <h2 className="font-display text-lg font-bold text-[#2A1121]">
              {t.profile.transactionsTitle}
            </h2>
            {transactions.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#EAC0D4] bg-[#FFFBFD] p-6 text-center text-xs text-[#6E455C]">
                {t.profile.noTransactions}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {transactions.map((tx) => {
                  const isDeposit = tx.type === 'deposit';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6DCE8] bg-[#FFFBFD] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isDeposit
                              ? 'bg-[#E6F8F1] text-[#0D7A56]'
                              : 'bg-[#FFF0F6] text-[#C9145C]'
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#2A1121]">
                            {tx.description}
                          </div>
                          <div className="text-[11px] text-[#7B4D66]">{tx.createdAt}</div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={`font-display text-sm font-bold tabular-nums ${
                            isDeposit ? 'text-[#0D7A56]' : 'text-[#C9145C]'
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

          <div className="rounded-[28px] border border-[#F3C4D8] bg-white p-6">
            <h2 className="font-display text-lg font-bold text-[#2A1121]">
              {t.profile.recentOrdersTitle}
            </h2>
            {orders.length === 0 ? (
              <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-[#EAC0D4] bg-[#FFFBFD] p-6 text-center text-xs text-[#6E455C]">
                <ShoppingBag className="mb-2 h-5 w-5 text-[#C9145C]" />
                {t.profile.noOrders}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {orders.slice(0, 6).map((order) => (
                  <div
                    key={`${order.id}-${order.createdAt}`}
                    className="space-y-2.5 rounded-2xl border border-[#F6DCE8] bg-[#FFFBFD] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#C9145C]">
                            {order.id}
                          </span>
                          {order.telegramUsername && (
                            <span className="font-mono text-[11px] font-semibold text-[#0284C7]">
                              {order.telegramUsername}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-sm font-semibold text-[#2A1121]">
                          {order.productTitle}
                        </div>
                        <div className="text-[11px] text-[#7B4D66]">
                          {order.packageLabel} × {order.quantity}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-display text-sm font-bold tabular-nums text-[#2A1121]">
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
