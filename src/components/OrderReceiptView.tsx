import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Mail,
  MessageSquareText,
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

interface ReceiptMeta {
  categoryLabel: string;
  badgeClass: string;
  accountLabel: string;
  isLink: boolean;
}

function getReceiptMeta(order: OrderRecord, isKm: boolean): ReceiptMeta {
  const hay = `${order.productId} ${order.productTitle} ${order.packageLabel}`.toLowerCase();
  const target = (order.playerId || '').trim();
  const isUrl = /^https?:\/\//i.test(target);

  if (hay.includes('love-gift') || hay.includes('កាតជូនពរ') || hay.includes('gift card studio') || order.productId === 'gift-card-studio') {
    return {
      categoryLabel: isKm ? 'កាតជូនពរ' : 'Gift Card',
      badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#F7BDD3] dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35',
      accountLabel: isKm ? 'អ្នកទទួល / គណនី' : 'Recipient',
      isLink: isUrl,
    };
  }
  if (hay.includes('fragment') || hay.includes('tg-username') || hay.includes('username telegram')) {
    return {
      categoryLabel: isKm ? 'Fragment @username' : 'Fragment @username',
      badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/35',
      accountLabel: isKm ? 'Telegram @username ទទួល' : 'Recipient @username',
      isLink: false,
    };
  }
  if (hay.includes('tg-gift') || hay.includes('telegram gift') || hay.includes('កាដូ telegram')) {
    return {
      categoryLabel: isKm ? 'កាដូ Telegram' : 'Telegram Gift',
      badgeClass: 'bg-[#F3E8FF] text-[#7E22CE] border-[#E9D5FF] dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-500/35',
      accountLabel: isKm ? 'Telegram @username ទទួល' : 'Recipient @username',
      isLink: false,
    };
  }
  if (hay.includes('boost') || hay.includes('ប៊ូស') || hay.includes('បូស') || isUrl) {
    return {
      categoryLabel: isKm ? 'ប៊ូសសេវាកម្ម' : 'Boost Service',
      badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA] dark:bg-red-500/20 dark:text-red-200 dark:border-red-500/35',
      accountLabel: isKm ? 'លីងប៊ូស' : 'Boost Link',
      isLink: true,
    };
  }
  if (order.deliveryEmail || hay.includes('capcut') || hay.includes('canva') || hay.includes('chatgpt') || hay.includes('netflix') || hay.includes('spotify') || hay.includes('youtube premium')) {
    return {
      categoryLabel: isKm ? 'កម្មវិធី Pro' : 'Pro App',
      badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/35',
      accountLabel: isKm ? 'គណនី / អ៊ីមែលទទួល' : 'Account / Contact',
      isLink: false,
    };
  }
  if (hay.includes('gift') || hay.includes('steam') || hay.includes('apple') || hay.includes('google play') || hay.includes('កាតកាដូ')) {
    return {
      categoryLabel: isKm ? 'កាតកាដូ' : 'Gift Card',
      badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#F7BDD3] dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35',
      accountLabel: isKm ? 'អ៊ីមែល / Telegram ទទួល' : 'Delivery Contact',
      isLink: false,
    };
  }
  if (hay.includes('telegram') || hay.includes('តេឡេក្រាម')) {
    return {
      categoryLabel: isKm ? 'Telegram' : 'Telegram',
      badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/35',
      accountLabel: isKm ? 'Telegram @username' : 'Telegram @username',
      isLink: false,
    };
  }
  return {
    categoryLabel: isKm ? 'ហ្គេម' : 'Game Top-Up',
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35',
    accountLabel: isKm ? 'ID ហ្គេម' : 'Game ID',
    isLink: false,
  };
}

interface TextSegment {
  text: string;
  href?: string;
}

function getSafeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function splitTextWithSafeLinks(input: string): TextSegment[] {
  const regex = /(https?:\/\/[^\s]+)/gi;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: input.slice(lastIndex, match.index) });
    }
    const rawUrl = match[0];
    const trimmedUrl = rawUrl.replace(/[),.;!?]+$/g, '');
    const trailingPunct = rawUrl.slice(trimmedUrl.length);
    const safeHref = getSafeHttpUrl(trimmedUrl);
    if (safeHref) {
      segments.push({ text: trimmedUrl, href: safeHref });
    } else {
      segments.push({ text: trimmedUrl });
    }
    if (trailingPunct) {
      segments.push({ text: trailingPunct });
    }
    lastIndex = match.index + rawUrl.length;
  }

  if (lastIndex < input.length) {
    segments.push({ text: input.slice(lastIndex) });
  }
  return segments;
}

function hasKhmerChars(text: string): boolean {
  return /[\u1780-\u17FF]/.test(text);
}

function getFirstSafeUrl(text: string): string | null {
  const found = splitTextWithSafeLinks(text).find((seg) => Boolean(seg.href));
  return found?.href ?? null;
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
  const receiptMeta = getReceiptMeta(order, isKm);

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
      className="mx-auto max-w-xl rounded-[24px] border border-[#E5E7EB] bg-white p-4 text-center shadow-[0_20px_50px_-24px_rgba(15, 23, 42,0.3)] sm:rounded-[30px] sm:p-9 dark:border-white/10 dark:bg-[#191922]"
    >
      <div className="relative mx-auto flex w-fit items-center justify-center">
        <img
          src={MASCOT_RECEIPT_URL}
          alt=""
          aria-hidden="true"
          className="animate-mascot-bob h-28 w-auto object-contain drop-shadow-[0_12px_20px_rgba(15, 23, 42,0.18)]"
        />
        <div className="absolute -right-2 -bottom-1 flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-white bg-gradient-to-br from-[#FF5CA1] to-[#0052CC] text-white shadow-md dark:border-[#191922]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
      </div>

      <h2 className="mt-4 font-display text-2xl font-bold text-[#0F172A] dark:text-zinc-100">
        {t.topup.orderSuccess}
      </h2>
      <div className="mt-2 flex justify-center">
        <span
          data-testid="receipt-service-badge"
          className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${receiptMeta.badgeClass}`}
        >
          {receiptMeta.categoryLabel}
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-[#475569] dark:text-zinc-400">
        {t.topup.orderSuccessSub}
      </p>

      {/* Real-time Delivery Truck Progress Line */}
      <div className="mt-5 text-left">
        <DeliveryStatusTrack status={liveStatus} isKm={isKm} />
      </div>

      {/* Waiting banner for Pro Apps while the truck is still on the road */}
      {Boolean(order.deliveryEmail?.trim() || order.deliveryPassword?.trim()) &&
        liveStatus !== 'completed' && (
          <div
            data-testid="pro-credentials-waiting"
            className="mt-4 flex items-center gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-left text-xs text-[#92400E] dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300">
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
                  ? 'Gmail, Password ឬលីងចូលប្រើ នឹងបង្ហាញឡើងស្វ័យប្រវត្តិពេលឡានទៅដល់ «រួចរាល់»។'
                  : 'Your Gmail, Password, or access link will appear automatically once delivery reaches Completed.'}
              </div>
            </div>
          </div>
        )}

      {/* Copyable Pro App Credentials / Link Box — revealed ONLY when truck reaches Completed */}
      {Boolean(order.deliveryEmail?.trim() || order.deliveryPassword?.trim()) &&
        liveStatus === 'completed' && (
          <div
            data-testid="pro-credentials-box"
            className="mt-5 rounded-2xl border-2 border-[#BFDBFE] bg-gradient-to-br from-[#FFF1F6] via-white to-[#F8FAFC] p-4 text-left shadow-sm dark:border-blue-500/40 dark:from-[#261420] dark:via-[#191922] dark:to-[#1F1520]"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E40AF] dark:text-blue-300">
                <KeyRound className="h-4 w-4 shrink-0" />
                <span>{t.topup.credentialsTitle}</span>
              </div>
              <span className="rounded-md bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C] dark:bg-blue-500/20 dark:text-blue-200">
                {t.topup.credentialsDemoBadge}
              </span>
            </div>

            <div className="space-y-2.5">
              {order.deliveryEmail?.trim() && (() => {
                const val = order.deliveryEmail.trim();
                const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
                const firstUrl = getFirstSafeUrl(val);
                const segments = splitTextWithSafeLinks(val);
                return (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DBEAFE] bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-[#64748B] dark:text-zinc-400">
                        {isEmail ? <Mail className="h-3 w-3" /> : <MessageSquareText className="h-3 w-3" />}
                        {isEmail
                          ? t.topup.emailLabel
                          : isKm ? 'សារណែនាំ / Gmail' : 'Instructions / Gmail'}
                      </div>
                      <div
                        className={`mt-0.5 break-words text-xs font-bold leading-relaxed text-[#0F172A] dark:text-zinc-100 ${
                          hasKhmerChars(val) ? 'font-sans' : 'font-mono'
                        }`}
                      >
                        {segments.map((seg, idx) =>
                          seg.href ? (
                            <a
                              key={idx}
                              href={seg.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[#0052CC] underline decoration-[#0052CC]/50 underline-offset-2 hover:text-[#1E40AF] dark:text-blue-400"
                            >
                              <span className="break-all">{seg.text}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <span key={idx}>{seg.text}</span>
                          ),
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {firstUrl && (
                        <a
                          href={firstUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0052CC] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1E40AF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{isKm ? 'បើកលីង' : 'Open'}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy('email', val)}
                        className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#1E3A8A] dark:text-zinc-100"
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
                  </div>
                );
              })()}

              {order.deliveryPassword?.trim() && (() => {
                const val = order.deliveryPassword.trim();
                const firstUrl = getFirstSafeUrl(val);
                const segments = splitTextWithSafeLinks(val);
                return (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DBEAFE] bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-[#64748B] dark:text-zinc-400">
                        {firstUrl ? <Link2 className="h-3 w-3" /> : <KeyRound className="h-3 w-3" />}
                        {firstUrl
                          ? isKm ? 'លីងចូលប្រើ / Password' : 'Access Link / Password'
                          : t.topup.passwordLabel}
                      </div>
                      <div
                        className={`mt-0.5 break-words text-xs font-bold leading-relaxed text-[#0F172A] dark:text-zinc-100 ${
                          hasKhmerChars(val) ? 'font-sans' : 'font-mono'
                        }`}
                      >
                        {segments.map((seg, idx) =>
                          seg.href ? (
                            <a
                              key={idx}
                              href={seg.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[#0052CC] underline decoration-[#0052CC]/50 underline-offset-2 hover:text-[#1E40AF] dark:text-blue-400"
                            >
                              <span className="break-all">{seg.text}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <span key={idx}>{seg.text}</span>
                          ),
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {firstUrl && (
                        <a
                          href={firstUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0052CC] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1E40AF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{isKm ? 'បើកលីង' : 'Open'}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy('password', val)}
                        className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#1E3A8A] dark:text-zinc-100"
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
                );
              })()}
            </div>
          </div>
        )}

      {/* Detailed Receipt Slip */}
      <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#FFF9FB] p-4 text-left sm:p-5 dark:border-white/10 dark:bg-[#13131b]">
        <div className="flex items-center justify-between border-b border-dashed border-[#E5E7EB] pb-3 dark:border-white/15">
          <div>
            <div className="text-[11px] text-[#64748B] dark:text-zinc-400">{t.topup.orderIdLabel}</div>
            <div className="font-mono text-base font-bold text-[#0F172A] dark:text-zinc-100">{order.id}</div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('orderId', order.id)}
            className="btn-hd-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] dark:text-blue-200"
          >
            {copiedField === 'orderId' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0D7A56] dark:text-emerald-400" />
                <span className="text-[#0D7A56] dark:text-emerald-400">{t.topup.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{t.topup.copy}</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-3 space-y-2.5 text-xs text-[#334155] dark:text-zinc-300">
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.buyerLabel}</span>
            <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">
              {order.buyerName}
            </span>
          </div>
          {order.telegramUsername && (
            <div className="flex items-center justify-between gap-3">
              <span>Telegram</span>
              <span className="truncate font-mono font-bold text-[#0284C7] dark:text-sky-400">
                {order.telegramUsername}
              </span>
            </div>
          )}
          {order.verifiedName && (
            <div className="flex items-center justify-between gap-3">
              <span>{isKm ? 'ឈ្មោះផ្ទៀងផ្ទាត់' : 'Verified Name'}</span>
              <span className="truncate font-semibold text-[#0E7250] dark:text-emerald-400">
                {order.verifiedName}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.dateTimeLabel}</span>
            <span className="font-mono font-semibold text-[#0F172A] dark:text-zinc-100">
              {order.createdAt}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>{t.topup.itemLabel}</span>
            <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">{order.productTitle}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0">{t.topup.packageLabel}</span>
            <span className="break-all text-right font-semibold text-[#0F172A] dark:text-zinc-100">
              {order.packageLabel} × {order.quantity}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0">{receiptMeta.accountLabel}</span>
            <span
              className={`max-w-[65%] text-right font-mono font-semibold text-[#0F172A] dark:text-zinc-100 ${
                receiptMeta.isLink ? 'break-all text-[#B91C1C] dark:text-rose-400' : 'break-all'
              }`}
            >
              {order.playerId}
              {order.serverId ? ` (${order.serverId})` : ''}
            </span>
          </div>
          {order.discountUsd > 0 && (
            <div className="flex items-center justify-between gap-3 text-[#0D7A56] dark:text-emerald-400">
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
          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-sm dark:border-white/10">
            <span className="font-semibold text-[#0F172A] dark:text-zinc-100">{t.topup.paidTotal}</span>
            <span className="font-display text-xl font-bold tabular-nums text-[#0052CC] dark:text-blue-400">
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
            className="btn-hd-secondary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-semibold text-[#1E3A8A] dark:text-zinc-100"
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
