import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  Truck,
} from 'lucide-react';
import { MASCOT_RECEIPT_URL } from '../data/catalog';
import { COPY } from '../lib/i18n';
import {
  formatUsd,
  type OrderRecord,
  type OrderStatus,
} from '../utils/storeLogic';
import { PaymentLogo } from './BrandLogo';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';

interface OrderReceiptViewProps {
  order: OrderRecord;
  liveStatus?: OrderStatus;
  isKm: boolean;
  onOpenHistory?: () => void;
  onBack: () => void;
  extraSection?: React.ReactNode;
}

/**
 * Single unified receipt component displayed identically across ALL services:
 * Games, Pro Apps, Boost, Gift Cards, Memberships, Telegram Gifts, Fragment Usernames,
 * and Love Gift Card Studio.
 */
export const OrderReceiptView: React.FC<OrderReceiptViewProps> = ({
  order,
  liveStatus = order.status,
  isKm,
  onOpenHistory,
  onBack,
  extraSection,
}) => {
  const t = COPY[isKm ? 'km' : 'en'];
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = (fieldKey: string, text: string) => {
    try {
      void navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedField(fieldKey);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 1800);
  };

  return (
    <div
      data-testid="order-receipt"
      className="mx-auto max-w-xl rounded-[30px] border border-[#F3C4D8] bg-white p-6 text-center shadow-[0_20px_50px_-24px_rgba(179,18,83,0.3)] sm:p-9"
    >
      <div className="relative mx-auto flex w-fit items-center justify-center">
        <img
          src={MASCOT_RECEIPT_URL}
          alt=""
          aria-hidden="true"
          className="animate-mascot-bob h-28 w-auto object-contain drop-shadow-[0_12px_20px_rgba(179,18,83,0.18)]"
        />
        <div className="absolute -right-2 -bottom-1 flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-white bg-gradient-to-br from-[#FF5CA1] to-[#C9145C] text-white shadow-md">
          <CheckCircle2 className="h-5 w-5" />
        </div>
      </div>

      <h2 className="mt-4 font-display text-2xl font-bold text-[#2A1121]">
        {t.topup.orderSuccess}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[#6E455C]">
        {t.topup.orderSuccessSub}
      </p>

      {/* Real-time Delivery Truck Progress Line */}
      <div className="mt-5 text-left">
        <DeliveryStatusTrack status={liveStatus} isKm={isKm} />
      </div>

      {/* Waiting banner for Pro Apps while the truck is still on the road */}
      {order.deliveryEmail &&
        order.deliveryPassword &&
        liveStatus !== 'completed' && (
          <div
            data-testid="pro-credentials-waiting"
            className="mt-4 flex items-center gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-left text-xs text-[#92400E]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
              <Truck className="h-4 w-4 animate-pulse" />
            </div>
            <div>
              <div className="font-bold">
                {isKm
                  ? 'កំពុងដឹកជញ្ជូនគណនី Pro ទៅជូនបង...'
                  : 'Delivering your Pro account...'}
              </div>
              <div className="mt-0.5 text-[11px] opacity-90">
                {isKm
                  ? 'Gmail និង Password នឹងបង្ហាញឡើងស្វ័យប្រវត្តិពេលឡានទៅដល់ «រួចរាល់»។'
                  : 'Your Gmail and Password will appear automatically once delivery reaches Completed.'}
              </div>
            </div>
          </div>
        )}

      {/* Copyable Pro App Credentials Box — revealed ONLY when truck reaches Completed */}
      {order.deliveryEmail &&
        order.deliveryPassword &&
        liveStatus === 'completed' && (
          <div
            data-testid="pro-credentials-box"
            className="ice-box-red mt-5 rounded-2xl p-4 text-left"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#9B134C]">
                <KeyRound className="h-4 w-4 shrink-0" />
                <span>{t.topup.credentialsTitle}</span>
              </div>
              <span className="rounded-md bg-[#FFE4EE] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                {t.topup.credentialsDemoBadge}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5CBE0] bg-white px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-[#7B4D66]">
                    <Mail className="h-3 w-3" />
                    {t.topup.emailLabel}
                  </div>
                  <div className="truncate font-mono text-xs font-bold text-[#2A1121]">
                    {order.deliveryEmail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('email', order.deliveryEmail!)}
                  className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#7D1844]"
                >
                  {copiedField === 'email' ? (
                    <>
                      <Check className="h-3 w-3 text-[#0D7A56]" />
                      <span className="text-[#0D7A56]">{t.topup.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t.topup.copy}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5CBE0] bg-white px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-[#7B4D66]">
                    <KeyRound className="h-3 w-3" />
                    {t.topup.passwordLabel}
                  </div>
                  <div className="truncate font-mono text-xs font-bold text-[#2A1121]">
                    {order.deliveryPassword}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('password', order.deliveryPassword!)}
                  className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#7D1844]"
                >
                  {copiedField === 'password' ? (
                    <>
                      <Check className="h-3 w-3 text-[#0D7A56]" />
                      <span className="text-[#0D7A56]">{t.topup.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t.topup.copy}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Detailed Receipt Slip */}
      <div className="mt-4 rounded-2xl border border-[#F3C4D8] bg-[#FFF9FB] p-4 text-left sm:p-5">
        <div className="flex items-center justify-between border-b border-dashed border-[#F2C3D7] pb-3">
          <div>
            <div className="text-[11px] text-[#7B4D66]">{t.topup.orderIdLabel}</div>
            <div className="font-mono text-base font-bold text-[#2A1121]">{order.id}</div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('orderId', order.id)}
            className="btn-hd-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#7D1844]"
          >
            {copiedField === 'orderId' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0D7A56]" />
                <span className="text-[#0D7A56]">{t.topup.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{t.topup.copy}</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-3 space-y-2.5 text-xs text-[#5C3147]">
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.buyerLabel}</span>
            <span className="truncate font-semibold text-[#2A1121]">
              {order.buyerName}
            </span>
          </div>
          {order.telegramUsername && (
            <div className="flex items-center justify-between gap-3">
              <span>Telegram</span>
              <span className="truncate font-mono font-bold text-[#0284C7]">
                {order.telegramUsername}
              </span>
            </div>
          )}
          {order.verifiedName && (
            <div className="flex items-center justify-between gap-3">
              <span>{isKm ? 'ឈ្មោះផ្ទៀងផ្ទាត់' : 'Verified Name'}</span>
              <span className="truncate font-semibold text-[#0E7250]">
                {order.verifiedName}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.dateTimeLabel}</span>
            <span className="font-mono font-semibold text-[#2A1121]">
              {order.createdAt}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.itemLabel}</span>
            <span className="truncate font-semibold text-[#2A1121]">{order.productTitle}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0">{t.topup.packageLabel}</span>
            <span className="truncate text-right font-semibold text-[#2A1121]">
              {order.packageLabel} × {order.quantity}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0">{t.topup.accountLabel}</span>
            <span className="truncate font-mono font-semibold text-[#2A1121]">
              {order.playerId}
              {order.serverId ? ` (${order.serverId})` : ''}
            </span>
          </div>
          {order.discountUsd > 0 && (
            <div className="flex items-center justify-between gap-3 text-[#0D7A56]">
              <span>
                {t.topup.discount} ({order.promoCode})
              </span>
              <span className="font-display font-bold tabular-nums">
                -{formatUsd(order.discountUsd)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.methodLabel}</span>
            <PaymentLogo method={order.paymentMethod} className="h-6" />
          </div>
          <div className="flex items-center justify-between border-t border-[#F4D0E0] pt-3 text-sm">
            <span className="font-semibold text-[#2A1121]">{t.topup.paidTotal}</span>
            <span className="font-display text-xl font-bold tabular-nums text-[#C9145C]">
              {formatUsd(order.totalUsd)}
            </span>
          </div>
        </div>
      </div>

      {/* Optional extra section (e.g. Love Gift Card visual + share link) */}
      {extraSection}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="btn-hd-secondary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-semibold text-[#7D1844]"
          >
            {t.topup.viewHistory}
          </button>
        )}
        <button
          type="button"
          onClick={onBack}
          className="btn-hd-primary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-semibold text-white"
        >
          {t.topup.continueShopping}
        </button>
      </div>
    </div>
  );
};
