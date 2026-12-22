import React from 'react';
import { Check, Ticket, Sparkles } from 'lucide-react';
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
      aria-label={isKm ? 'មជ្ឈមណ្ឌលកូប៉ុងបញ្ចុះតម្លៃ' : 'Coupon Center'}
      className="mx-auto max-w-[1200px] px-3 pt-4 sm:px-6"
    >
      <div className="card-hd-frost rounded-[24px] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#e11d48] to-[#0ea5e9] text-white shadow-sm">
              <Ticket className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-extrabold text-[#2A1121] sm:text-base">
                {isKm ? 'មជ្ឈមណ្ឌលកូប៉ុងបញ្ចុះតម្លៃ' : 'Coupon Center'}
              </h2>
              <p className="text-[11px] text-[#475569]">
                {isKm
                  ? 'ចុចទទួលកូប៉ុង ១ ចុច — ចម្លង និងអាចប្រើភ្លាមពេលទូទាត់'
                  : '1-click claim & copy coupons ready for instant checkout'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#7dd3fc] bg-[#f0f9ff] px-2.5 py-1 text-[10px] font-bold text-[#0369a1]">
            <Sparkles className="h-3 w-3" />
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
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-dashed border-[#38bdf8]/80 bg-white/95 px-3 py-2.5 shadow-[0_6px_14px_-10px_rgba(14,165,233,0.45)] sm:flex-nowrap sm:px-3.5 sm:py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-sm font-extrabold tracking-wide text-[#e11d48] break-all">
                      {code}
                    </span>
                    <span className="rounded-md bg-[#e0f2fe] px-1.5 py-0.5 font-display text-[10px] font-extrabold text-[#0369a1]">
                      -{promo.discountPercent}%
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold leading-snug text-[#475569] break-words sm:truncate">
                    {promo.label} · {isKm ? 'ចាប់ពី' : 'Min'} {formatUsd(promo.minUsd)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onClaimCode(code)}
                  className={`${
                    isClaimed ? 'btn-hd-gold' : 'btn-neon-emerald'
                  } inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold whitespace-nowrap`}
                >
                  {isClaimed ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{isKm ? 'បានទទួល' : 'Claimed'}</span>
                    </>
                  ) : (
                    <span>{isKm ? 'ទទួលកូប៉ុង' : 'Claim'}</span>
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
