import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Clock,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';
import {
  formatUsd,
  type PaymentMethodId,
  type UserProfileData,
  type WalletTransaction,
} from '../utils/storeLogic';
import {
  WALLET_PRESET_TIERS,
} from '../utils/authHelpers';
import { AbaKhqrCombinedLogo } from './BrandLogo';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';

interface WalletTopUpPageViewProps {
  user: UserProfileData;
  transactions: WalletTransaction[];
  orderCount: number;
  vipRatePercent: number;
  t: Translations;
  onBack: () => void;
  onOpenProfile: () => void;
  onDeposit: (
    amountUsd: number,
    method: Exclude<PaymentMethodId, 'wallet'>,
    paymentReference?: string,
  ) => Promise<void>;
}

const DEPOSIT_METHODS: Array<{
  id: Exclude<PaymentMethodId, 'wallet'>;
  name: string;
  subtitleKm: string;
  subtitleEn: string;
}> = [
  {
    id: 'aba',
    name: 'ABA KHQR',
    subtitleKm: 'ស្កេនបង់បានគ្រប់ធនាគារ (ABA, ACLEDA, Wing, Bakong...)',
    subtitleEn: 'Scan to pay with any banking app',
  },
];

export const WalletTopUpPageView: React.FC<WalletTopUpPageViewProps> = ({
  user,
  transactions,
  orderCount,
  vipRatePercent,
  t,
  onBack,
  onOpenProfile,
  onDeposit,
}) => {
  const [selectedAmount, setSelectedAmount] = useState<number>(10);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [depositMethod, setDepositMethod] = useState<Exclude<PaymentMethodId, 'wallet'>>('aba');
  const [submitting, setSubmitting] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [depositRefId, setDepositRefId] = useState('');
  const depositHandledRef = useRef(false);

  const isKm = t.nav.home === 'ទំព័រដើម';

  const effectiveAmount = (() => {
    const parsed = parseFloat(customAmount);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return Math.min(5000, Math.round(parsed * 100) / 100);
    }
    return selectedAmount;
  })();

  const amountValid = effectiveAmount >= 0.1 && effectiveAmount <= 5000;

  const depositDraft = useMemo<KhqrOrderDraft | undefined>(() => {
    if (!qrOpen || !depositRefId || !amountValid) return undefined;
    return {
      referenceId: depositRefId,
      amount: effectiveAmount,
      currency: 'USD',
      orderKind: 'wallet_deposit',
      productTitle: 'Sakura Wallet Deposit',
      packageLabel: `${formatUsd(effectiveAmount)} Wallet Top-Up`,
      playerId: user.uid,
      telegramUsername: user.provider === 'telegram' ? user.email : '',
      buyerEmail: user.provider === 'email' || user.provider === 'google' ? user.email : '',
      buyerName: user.displayName,
      quantity: 1,
    };
  }, [qrOpen, depositRefId, effectiveAmount, amountValid, user.uid, user.provider, user.email, user.displayName]);

  const handleConfirmDeposit = useCallback(
    async (meta?: { paymentId?: string; referenceId?: string; khqrPaid?: boolean }) => {
      if (!amountValid || submitting || depositHandledRef.current) return;
      depositHandledRef.current = true;
      setSubmitting(true);
      try {
        await onDeposit(effectiveAmount, depositMethod, meta?.referenceId);
        setQrOpen(false);
        setCustomAmount('');
      } finally {
        setSubmitting(false);
      }
    },
    [amountValid, effectiveAmount, submitting, onDeposit, depositMethod],
  );

  return (
    <section
      aria-label={isKm ? 'ដាក់លុយចូលកាបូប' : 'Wallet Top-Up'}
      data-testid="wallet-topup-page"
      className="mx-auto max-w-[1220px] px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Top Page Navigation Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#1E3A8A] shadow-xs transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] dark:border-[#2E344A] dark:bg-[#171A26] dark:text-zinc-100"
            aria-label={isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-black tracking-tight text-[#0F172A] sm:text-2xl dark:text-white">
              {isKm ? 'ដាក់លុយចូលកាបូប' : 'Wallet Top-Up'}
            </h1>
            <p className="truncate text-xs font-medium text-[#64748B] sm:text-[13px] dark:text-zinc-400">
              {isKm
                ? 'បញ្ចូលទឹកប្រាក់ដោយសុវត្ថិភាពតាម ABA KHQR'
                : 'Top up your SakuraTopup wallet with ABA KHQR'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-bold text-[#1E3A8A] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] dark:border-[#2E344A] dark:bg-[#171A26] dark:text-[#93C5FD]"
        >
          <Wallet className="h-4 w-4 text-[#0052CC] dark:text-[#60A5FA]" />
          <span>{isKm ? 'ទៅកាន់គណនី' : 'My Account'}</span>
        </button>
      </div>

      {/* Main 2-Column Layout — Distinct Sakura Blue + Rose Aesthetic */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN (7 cols): Balance Banner + Step 1 Amount + Step 2 Method */}
        <div className="space-y-5 lg:col-span-7">
          {/* Signature Dual-Tone Balance Card (Royal Sapphire → Sakura Rose sheen) */}
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#0F3EC7] via-[#1D63ED] to-[#0052CC] p-6 text-white shadow-[0_20px_46px_-18px_rgba(29,78,216,0.52)] sm:p-7">
            {/* Subtle geometric diagonal sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-12 h-52 w-52 rounded-full bg-white/14 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-[#60A5FA]/24 blur-2xl"
            />

            <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-blue-100 uppercase">
                  <Wallet className="h-3.5 w-3.5" />
                  <span>{isKm ? 'សមតុល្យកាបូបបច្ចុប្បន្ន' : 'Account Balance'}</span>
                </div>
                <div
                  data-testid="standalone-wallet-balance"
                  className="mt-1.5 font-display text-4xl font-black tabular-nums tracking-tight sm:text-[42px]"
                >
                  {formatUsd(user.walletBalanceUsd)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-white/90">
                  <span className="truncate">{user.displayName}</span>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="truncate text-blue-100">{user.email}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4 border-t border-white/20 pt-3.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                <div>
                  <div className="text-[10.5px] font-semibold text-blue-100/85">
                    {isKm ? 'ការបញ្ជាទិញ' : 'Orders'}
                  </div>
                  <div className="font-display text-xl font-extrabold tabular-nums">
                    {orderCount}
                  </div>
                </div>
                <div className="h-8 w-px bg-white/20" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] font-semibold text-blue-100/85">
                    {isKm ? 'VIP Cashback' : 'VIP Rate'}
                  </div>
                  <div className="font-display text-xl font-extrabold tabular-nums text-[#FFE4F0]">
                    {vipRatePercent}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 1: Choose Amount */}
          <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.16)] sm:p-6 dark:border-[#262B3D] dark:bg-[#151822]">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#0EA5E9] font-display text-xs font-black text-white shadow-xs">
                1
              </span>
              <h2 className="font-display text-base font-extrabold text-[#1E3A8A] sm:text-lg dark:text-white">
                {isKm ? 'ជ្រើសរើសចំនួនទឹកប្រាក់' : 'Choose amount'}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {WALLET_PRESET_TIERS.map((tier, idx) => {
                const active = !customAmount && selectedAmount === tier.amountUsd;
                const isLastOdd = idx === WALLET_PRESET_TIERS.length - 1;
                return (
                  <button
                    key={tier.amountUsd}
                    type="button"
                    data-testid={`wallet-preset-${tier.amountUsd}`}
                    onClick={() => {
                      setCustomAmount('');
                      setSelectedAmount(tier.amountUsd);
                    }}
                    className={`relative flex min-h-[78px] cursor-pointer flex-col items-center justify-center rounded-2xl border px-2 py-3 text-center transition-colors ${
                      isLastOdd ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      active
                        ? 'border-[#1D63ED] bg-gradient-to-b from-[#EFF6FF] to-[#EFF6FF] shadow-[0_8px_20px_-10px_rgba(29,99,237,0.45)] ring-1 ring-[#1D63ED]/25 dark:border-[#3B82F6] dark:from-[#162544] dark:to-[#291726]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#93C5FD] hover:bg-white dark:border-[#2A3044] dark:bg-[#1B1F2D] dark:hover:border-[#3B82F6]/60'
                    }`}
                  >
                    {tier.amountUsd >= 10 && (
                      <span
                        className={`mb-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none ${
                          active
                            ? 'bg-[#0052CC] text-white'
                            : tier.amountUsd >= 50
                              ? 'bg-[#1D63ED] text-white'
                              : 'bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#1E2E4F] dark:text-[#93C5FD]'
                        }`}
                      >
                        {tier.amountUsd === 10
                          ? isKm
                            ? 'ពេញនិយម'
                            : 'POPULAR'
                          : tier.amountUsd === 20
                            ? isKm
                              ? 'សន្សំ'
                              : 'VALUE'
                            : tier.amountUsd === 50
                              ? isKm
                                ? 'ប្រូ'
                                : 'PRO'
                              : isKm
                                ? 'ពិសេស'
                                : 'ELITE'}
                      </span>
                    )}
                    <span
                      className={`font-display text-lg font-black tabular-nums ${
                        active
                          ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                          : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      ${tier.amountUsd}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold text-[#64748B] dark:text-zinc-400">
                      {isKm ? tier.labelKm : tier.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <label
                htmlFor="standalone-custom-amount"
                className="mb-1.5 block text-xs font-bold text-[#334155] dark:text-zinc-300"
              >
                {isKm
                  ? 'ឬបញ្ចូលចំនួនទឹកប្រាក់ផ្ទាល់ខ្លួន ($0.10 – $5,000)'
                  : 'Custom amount (min $0.10 – max $5,000)'}
              </label>
              <div className="relative max-w-sm">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-display text-sm font-black text-[#1D63ED] dark:text-[#60A5FA]">
                  $
                </span>
                <input
                  id="standalone-custom-amount"
                  type="number"
                  min={0.1}
                  max={5000}
                  step="0.01"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pr-4 pl-8 font-display text-sm font-bold tabular-nums text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D63ED] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/20 dark:border-[#2E344A] dark:bg-[#1B1F2D] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#60A5FA] dark:focus:bg-[#1B1F2D]"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Payment Method */}
          <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.16)] sm:p-6 dark:border-[#262B3D] dark:bg-[#151822]">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#0052CC] font-display text-xs font-black text-white shadow-xs">
                2
              </span>
              <h2 className="font-display text-base font-extrabold text-[#1E3A8A] sm:text-lg dark:text-white">
                {isKm ? 'វិធីទូទាត់ប្រាក់' : 'Payment method'}
              </h2>
            </div>

            <div className="space-y-2.5">
              {DEPOSIT_METHODS.map((pm) => {
                const active = depositMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setDepositMethod(pm.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#1D63ED] bg-[#EFF6FF]/75 shadow-[0_8px_22px_-14px_rgba(29,99,237,0.45)] dark:border-[#3B82F6] dark:bg-[#16233B]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#93C5FD] dark:border-[#2A3044] dark:bg-[#1B1F2D]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <AbaKhqrCombinedLogo className="h-11 w-11 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#1D4ED8] dark:text-[#60A5FA]">
                          {pm.name}
                        </div>
                        <div className="truncate text-[11.5px] font-medium text-[#64748B] dark:text-zinc-400">
                          {isKm ? pm.subtitleKm : pm.subtitleEn}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? 'border-[#1D63ED] bg-[#1D63ED] text-white'
                          : 'border-[#CBD5E1] bg-white dark:border-white/25 dark:bg-transparent'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-zinc-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#059669] dark:text-[#34D399]" />
              <span>
                {isKm
                  ? 'ទឹកប្រាក់ចូលកាបូបដោយស្វ័យប្រវត្តិក្រោយទូទាត់ KHQR ជោគជ័យ។'
                  : 'Complete payment via secure KHQR gateway — balance updates automatically.'}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Deposit Summary CTA + Live Transactions History */}
        <div className="space-y-5 lg:col-span-5 lg:sticky lg:top-[88px]">
          {/* Summary & Action Card */}
          <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_32px_-20px_rgba(15,23,42,0.18)] sm:p-6 dark:border-[#262B3D] dark:bg-[#151822]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3.5 dark:border-[#262B3D]">
              <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
                {isKm ? 'សេចក្តីសង្ខេបការដាក់ប្រាក់' : 'Top-Up Summary'}
              </h2>
              <AbaKhqrCombinedLogo className="h-8 w-8" />
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-[#475569] dark:text-zinc-300">
                <span>{isKm ? 'ចំនួនដាក់ប្រាក់' : 'Deposit amount'}</span>
                <span className="font-display font-bold tabular-nums text-[#0F172A] dark:text-white">
                  {formatUsd(amountValid ? effectiveAmount : 0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#1D4ED8] dark:text-[#60A5FA]">
                <span className="flex items-center gap-1 font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-[#0052CC] dark:text-[#60A5FA]" />
                  {isKm ? 'ទទួលបានក្នុងកាបូប' : 'Credited to wallet'}
                </span>
                <span className="font-display font-bold tabular-nums">
                  {formatUsd(amountValid ? effectiveAmount : 0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569] dark:text-zinc-300">
                <span>{isKm ? 'ថ្លៃសេវា' : 'Service fee'}</span>
                <span className="font-bold text-[#059669] dark:text-[#34D399]">
                  {isKm ? 'ឥតគិតថ្លៃ ($0.00)' : 'Free ($0.00)'}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-dashed border-[#E2E8F0] pt-3 dark:border-[#2E344A]">
                <span className="font-bold text-[#0F172A] dark:text-white">
                  {isKm ? 'សរុបត្រូវទូទាត់' : 'Total payable'}
                </span>
                <span className="font-display text-2xl font-black tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
                  {formatUsd(amountValid ? effectiveAmount : 0)}
                </span>
              </div>
            </div>

            <button
              type="button"
              data-testid="standalone-deposit-pay-btn"
              disabled={submitting || !amountValid}
              onClick={() => {
                depositHandledRef.current = false;
                setDepositRefId(`WAL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
                setQrOpen(true);
              }}
              className="mt-5 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#1D63ED] via-[#2563EB] to-[#0052CC] px-5 font-display text-sm font-extrabold text-white shadow-[0_12px_26px_-10px_rgba(29,78,216,0.62)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-55"
            >
              <Wallet className="h-4.5 w-4.5" />
              <span>
                {isKm
                  ? `ទូទាត់តាម KHQR · ${formatUsd(amountValid ? effectiveAmount : 0)}`
                  : `Pay with KHQR · ${formatUsd(amountValid ? effectiveAmount : 0)}`}
              </span>
            </button>
          </div>

          {/* Transaction History Card (right side matching reference screenshot) */}
          <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.16)] sm:p-6 dark:border-[#262B3D] dark:bg-[#151822]">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-[#1E3A8A] sm:text-base dark:text-white">
                {isKm ? 'ប្រវត្តិប្រតិបត្តិការកាបូប' : 'Recent Transactions'}
              </h2>
              <span className="text-[11px] font-semibold tabular-nums text-[#64748B] dark:text-zinc-400">
                {transactions.length}
              </span>
            </div>

            {transactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-10 text-center dark:border-[#2E344A] dark:bg-[#1B1F2D]">
                <Clock className="mb-2 h-6 w-6 text-[#94A3B8] dark:text-zinc-500" />
                <p className="text-xs font-semibold text-[#64748B] dark:text-zinc-400">
                  {isKm ? 'មិនទាន់មានប្រតិបត្តិការនៅឡើយទេ' : 'No transactions yet'}
                </p>
              </div>
            ) : (
              <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                {transactions.slice(0, 15).map((tx) => {
                  const isDeposit = tx.type === 'deposit';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC] p-3 dark:border-[#262B3D] dark:bg-[#1B1F2D]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isDeposit
                              ? 'bg-[#DCFCE7] text-[#059669] dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-[#FFE4F0] text-[#0052CC] dark:bg-pink-950/60 dark:text-blue-300'
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#0F172A] dark:text-zinc-100">
                            {tx.description}
                          </div>
                          <div className="text-[10.5px] font-medium text-[#64748B] dark:text-zinc-400">
                            {tx.createdAt}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-display text-xs font-extrabold tabular-nums ${
                          isDeposit
                            ? 'text-[#059669] dark:text-emerald-300'
                            : 'text-[#0052CC] dark:text-blue-300'
                        }`}
                      >
                        {isDeposit ? '+' : '-'}
                        {formatUsd(tx.amountUsd)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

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
    </section>
  );
};
