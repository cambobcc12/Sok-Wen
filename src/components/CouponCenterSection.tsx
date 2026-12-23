import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { IconCouponTicket } from './DuolingoIcons';
import { formatUsd, type PromoCodeRule } from '../utils/storeLogic';

interface CouponCenterSectionProps {
  promoCodes: PromoCodeRule[];
  claimedCodes: string[];
  isKm: boolean;
  onClaimCode: (code: string) => void;
}

export const CouponCenterSection: React.FC<CouponCenterSectionProps> = ({
  promoCodes,
  claimedCodes,
  isKm,
  onClaimCode,
}) => {
  const activePromos = promoCodes.filter((p) => p.active);
  if (activePromos.length === 0) return null;

  return (
    <section
      id="coupons"
      aria-label={isKm ? 'មជ្ឈមណ្ឌលកូប៉ុងបញ្ចុះតម្លៃ' : 'Coupon Center'}
      className="mx-auto max-w-[1360px] px-3 pt-6 sm:px-6"
    >
      <div className="card-hd-frost rounded-[24px] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-[#FFE08A] bg-[#FFF9DB] dark:border-[#6B511A] dark:bg-[#2C2415]">
              <IconCouponTicket className="h-6 w-6" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[#2A1121] sm:text-base dark:text-zinc-100">
                {isKm ? 'មជ្ឈមណ្ឌលកូប៉ុងបញ្ចុះតម្លៃ' : 'Coupon Center'}
              </h2>
              <p className="text-[11px] text-[#6E455C] dark:text-zinc-400">
                {isKm
                  ? 'ចុចទទួលកូប៉ុង ១ ចុច — ចម្លង និងអាចប្រើភ្លាមពេលទូទាត់'
                  : '1-click claim & copy coupons ready for instant checkout'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E455C] dark:text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-[#C9145C] dark:text-[#FF85B8]" />
            {isKm ? `${activePromos.length} កូប៉ុងសកម្ម` : `${activePromos.length} active`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {activePromos.map((promo) => {
            const code = promo.code.trim().toUpperCase();
            const isClaimed = claimedCodes.includes(code);
            return (
              <div
                key={code}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[#E5E5E5] bg-white px-3.5 py-3 shadow-[0_2px_0_#E5E5E5] transition-colors hover:border-[#D4D4D4] sm:flex-nowrap dark:border-[#2C2C3A] dark:bg-[#1C1C26] dark:shadow-[0_2px_0_#0D0D12] dark:hover:border-[#424257]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold tracking-wide text-[#2F2F2F] break-all dark:text-white">
                      {code}
                    </span>
                    <span className="rounded-lg bg-[#FFF0F6] px-1.5 py-0.5 text-[11px] font-extrabold text-[#D81B68] dark:bg-[#3A1829] dark:text-[#FF85B8]">
                      -{promo.discountPercent}%
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold leading-snug text-[#6B6B6B] break-words sm:truncate dark:text-zinc-400">
                    {promo.label} · {isKm ? 'ចាប់ពី' : 'Min'} {formatUsd(promo.minUsd)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onClaimCode(code)}
                  className={`${
                    isClaimed ? 'btn-hd-gold' : 'btn-neon-emerald'
                  } inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold whitespace-nowrap`}
                >
                  {isClaimed ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>{isKm ? 'បានទទួល' : 'Claimed'}</span>
                    </>
                  ) : (
                    <>
                      <IconCouponTicket className="h-5 w-5" />
                      <span>{isKm ? 'ទទួលកូប៉ុង' : 'Claim'}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
