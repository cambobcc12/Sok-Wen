import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  Gift,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  computeClaimableCashback,
  computeReferralMilestone,
  computeVipStatus,
  formatUsd,
  generateReferralCode,
  type OrderRecord,
  type UserProfileData,
} from '../utils/storeLogic';
import { SnowIceButton } from './SnowIceButton';

interface VipReferralCardProps {
  user: UserProfileData;
  orders: OrderRecord[];
  claimedOrderIds: string[];
  referralCount?: number;
  referredByCode?: string | null;
  isKm: boolean;
  snowEnabled?: boolean;
  onClaimCashback: (amountUsd: number, orderIds: string[]) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

export const VipReferralCard: React.FC<VipReferralCardProps> = ({
  user,
  orders,
  claimedOrderIds,
  referralCount = 0,
  referredByCode,
  isKm,
  snowEnabled = true,
  onClaimCashback,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const vip = useMemo(() => computeVipStatus(orders), [orders]);
  const cashback = useMemo(
    () => computeClaimableCashback(orders, claimedOrderIds),
    [orders, claimedOrderIds],
  );
  const referralCode = useMemo(
    () => generateReferralCode(user.uid || user.email),
    [user.uid, user.email],
  );
  const referralMilestone = useMemo(
    () => computeReferralMilestone(referralCount),
    [referralCount],
  );
  const referralUrl = useMemo(() => {
    if (typeof window === 'undefined') return `?ref=${referralCode}`;
    return `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      onToast?.(
        isKm ? 'បានចម្លងលីងណែនាំមិត្តភក្តិរួចរាល់!' : 'Referral link copied!',
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.(
        isKm ? 'មិនអាចចម្លងបានទេ សូមចម្លងដោយដៃ។' : 'Could not copy automatically.',
      );
    }
  };

  const telegramShareUrl = useMemo(() => {
    const msg = isKm
      ? `ចូលទិញ Diamond & Telegram Stars លឿន និងមានការបញ្ចុះតម្លៃពិសេសនៅ Sakura TopUp! ប្រើលីងរបស់ខ្ញុំ៖ ${referralUrl}`
      : `Top up games & Telegram Stars fast at Sakura TopUp! Join with my invite link: ${referralUrl}`;
    return `https://t.me/share/url?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent(msg)}`;
  }, [isKm, referralUrl]);

  const handleClaim = async () => {
    if (claiming || cashback.claimableUsd <= 0 || cashback.unclaimedOrderIds.length === 0) return;
    setClaiming(true);
    try {
      await onClaimCashback(cashback.claimableUsd, cashback.unclaimedOrderIds);
    } finally {
      setClaiming(false);
    }
  };

  const tierAccent =
    vip.tier === 'gold'
      ? 'from-[#F59E0B] via-[#FACC15] to-[#DC2626] text-[#450A0A]'
      : vip.tier === 'silver'
        ? 'from-[#E2E8F0] via-[#F8FAFC] to-[#CBD5E1] text-[#1E293B]'
        : 'from-[#FED7AA] via-[#FDBA74] to-[#EA580C] text-[#431407]';

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* VIP Loyalty & Cashback Card */}
      <div className="card-hd-vip flex min-w-0 flex-col justify-between rounded-[28px] p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tierAccent} shadow-[0_6px_16px_-6px_rgba(220,20,60,0.45)]`}
              >
                <Crown className="h-5 w-5 shrink-0" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-extrabold leading-tight text-[#2A1121] dark:text-zinc-100">
                  {isKm ? 'ពិន្ទុ & កម្រិត VIP' : 'VIP Points & Cashback'}
                </h2>
                <p className="mt-0.5 text-[11px] font-semibold leading-snug text-[#991B1B] dark:text-amber-300">
                  {isKm ? vip.labelKm : vip.labelEn} ·{' '}
                  {Math.round(vip.cashbackRate * 100)}% Cashback
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#F59E0B]/60 bg-[#FEF9C3] px-2.5 py-1 font-display text-xs font-extrabold tabular-nums whitespace-nowrap text-[#854D0E] dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200">
              <Coins className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-300" />
              {vip.points} {isKm ? 'ពិន្ទុ' : 'pts'}
            </span>
          </div>

          {/* Progress toward next tier */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5C3147] dark:text-zinc-300">
              <span>
                {isKm ? 'ចំណាយសរុប:' : 'Total spent:'}{' '}
                <strong className="font-display tabular-nums text-[#2A1121] dark:text-white">
                  {formatUsd(vip.totalSpentUsd)}
                </strong>
              </span>
              <span className="text-[11px] text-[#991B1B] dark:text-amber-300">
                {vip.nextTierSpentUsd !== null
                  ? isKm
                    ? `នៅខ្វះ ${formatUsd(Math.max(0, vip.nextTierSpentUsd - vip.totalSpentUsd))} ឡើង ${vip.nextTierLabelKm}`
                    : `${formatUsd(Math.max(0, vip.nextTierSpentUsd - vip.totalSpentUsd))} to ${vip.nextTierLabelEn}`
                  : isKm
                    ? 'កម្រិតខ្ពស់បំផុត 3%'
                    : 'Max Tier 3%'}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#FDE68A]/55 p-0.5 shadow-inner dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#EF233C] via-[#F59E0B] to-[#FACC15] transition-all duration-500"
                style={{ width: `${Math.max(4, vip.progressPercent)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold text-[#7B4D66] dark:text-zinc-400">
              <span>Bronze 1% ($0)</span>
              <span>Silver 2% ($25)</span>
              <span>Gold 3% ($100)</span>
            </div>
          </div>
        </div>

        {/* Claimable cashback action row */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/45 bg-white/90 p-3.5 dark:border-amber-500/30 dark:bg-[#191522]/95">
          <div>
            <div className="text-[11px] font-semibold text-[#7B4D66] dark:text-zinc-400">
              {isKm ? 'ប្រាក់ត្រឡប់អាចបើកបាន' : 'Claimable Cashback'}
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums text-[#DC2626] dark:text-rose-400">
              {formatUsd(cashback.claimableUsd)}
            </div>
            {cashback.alreadyClaimedUsd > 0 && (
              <div className="text-[10px] font-medium text-[#059669] dark:text-emerald-400">
                {isKm
                  ? `បានបើករួច: ${formatUsd(cashback.alreadyClaimedUsd)}`
                  : `Claimed: ${formatUsd(cashback.alreadyClaimedUsd)}`}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={claiming || cashback.claimableUsd <= 0}
            onClick={() => void handleClaim()}
            className="btn-hd-red-gold inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-extrabold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {claiming
                ? isKm
                  ? 'កំពុងបើក...'
                  : 'Claiming...'
                : isKm
                  ? 'បើកចូលកាបូប'
                  : 'Claim to Wallet'}
            </span>
          </button>
        </div>
      </div>

      {/* Referral Invite Link Card */}
      <div className="card-hd-vip flex min-w-0 flex-col justify-between rounded-[28px] p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FACC15] to-[#EF233C] text-white shadow-[0_6px_16px_-6px_rgba(245,158,11,0.55)]">
                <Users className="h-5 w-5 shrink-0" />
              </span>
              <h2 className="font-display text-lg font-extrabold leading-tight text-[#2A1121] dark:text-zinc-100">
                {isKm ? 'ណែនាំមិត្តភក្តិ' : 'Invite Friends'}
              </h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#DC2626]/35 bg-[#FEF2F2] px-2.5 py-1 font-mono text-[11px] font-extrabold whitespace-nowrap text-[#B91C1C] dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
              <Gift className="h-3 w-3 shrink-0" />
              {referralCode}
            </span>
          </div>
          <p className="mt-2 text-xs font-semibold leading-relaxed text-[#B45309] dark:text-amber-300">
            {isKm
              ? 'ណែនាំមិត្តបាន 10 នាក់ ទទួលបាន Bonus $0.50 / 10 នាក់'
              : 'Earn $0.50 bonus for every 10 referred friends'}
          </p>

          {/* 10-Friend Milestone Progress */}
          <div className="mt-4 space-y-1.5 rounded-2xl border border-[#F59E0B]/40 bg-white/85 p-3 dark:border-amber-500/30 dark:bg-[#191522]/90">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#5C3147] dark:text-zinc-300">
              <span>
                {isKm ? 'មិត្តដែលបានណែនាំ:' : 'Friends referred:'}{' '}
                <strong className="font-display tabular-nums text-[#2A1121] dark:text-white">
                  {referralMilestone.referredCount}
                </strong>{' '}
                <span className="text-[11px] text-[#B45309] dark:text-amber-300">
                  ({referralMilestone.progressInCurrentTier}/{referralMilestone.friendsPerBonus})
                </span>
              </span>
              <span className="font-display text-xs font-extrabold tabular-nums text-[#059669] dark:text-emerald-400">
                {isKm
                  ? `Bonus សរុប: ${formatUsd(referralMilestone.earnedBonusUsd)}`
                  : `Total bonus: ${formatUsd(referralMilestone.earnedBonusUsd)}`}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FDE68A]/55 p-0.5 shadow-inner dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#EF233C] transition-all duration-500"
                style={{ width: `${Math.max(4, referralMilestone.progressPercent)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold text-[#7B4D66] dark:text-zinc-400">
              <span>
                {isKm
                  ? `នៅខ្វះ ${referralMilestone.remainingToNext} នាក់ទៀត ទទួលបាន +$0.50`
                  : `${referralMilestone.remainingToNext} more friends to earn +$0.50`}
              </span>
              <span className="text-[#B91C1C] dark:text-rose-300">$0.50 / 10</span>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#6E455C] dark:text-zinc-400">
            {isKm
              ? 'ចែករំលែកលីងខាងក្រោមទៅមិត្តភក្តិ។ រាល់ពេលអ្នកណែនាំមិត្តបានគ្រប់ 10 នាក់ អ្នកនឹងទទួលបាន Bonus $0.50 ក្នុង 10 នាក់។'
              : 'Share your invite link below. For every 10 friends who join via your link and purchase, you earn a $0.50 bonus.'}
          </p>

          {referredByCode && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#059669]/35 bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold text-[#047857] dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              <span>
                {isKm
                  ? `អ្នកបានចូលតាមលីងណែនាំ: ${referredByCode}`
                  : `Referred by: ${referredByCode}`}
              </span>
            </div>
          )}

          <div className="mt-4 rounded-2xl border border-[#F59E0B]/50 bg-white p-2.5 dark:border-amber-500/30 dark:bg-[#191522]">
            <div className="truncate px-1 font-mono text-xs font-semibold text-[#2A1121] dark:text-zinc-100">
              {referralUrl}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="btn-hd-gold inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold whitespace-nowrap"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>
              {copied
                ? isKm
                  ? 'បានចម្លង!'
                  : 'Copied!'
                : isKm
                  ? 'ចម្លងលីងអញ្ជើញ'
                  : 'Copy Invite Link'}
            </span>
          </button>
          <SnowIceButton
            href={telegramShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            snowEnabled={snowEnabled}
            className="flex-1"
          >
            <Share2 className="h-4 w-4 text-[#182722]" />
            <span>{isKm ? 'ផ្ញើទៅមិត្តភក្តិ' : 'Send to Friends'}</span>
          </SnowIceButton>
        </div>
      </div>
    </div>
  );
};
