import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { MASCOT_ROCKET_URL } from '../data/catalog';
import { CuteQrPreview, SakuraLogoMark } from './BrandLogo';
import { FluidRippleCanvas } from './FluidRippleCanvas';

export interface KhqrOrderDraft {
  referenceId: string;
  amount: number;
  currency?: 'USD' | 'KHR';
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  telegramUsername: string;
  verifiedName?: string;
  buyerName?: string;
  buyerEmail?: string;
  orderKind?: 'wallet_deposit' | 'topup';
  quantity: number;
}

interface ActiveKhqrPayment {
  paymentId: string;
  referenceId: string;
  status: string;
  livemode: boolean;
  amount: string;
  currency: string;
  requestedAmount: string;
  requestedCurrency: string;
  conversionRate: number | null;
  qrString: string;
  qrImageUrl: string;
  checkoutUrl: string;
  expiresAt: string;
}

interface QrPaymentOverlayProps {
  open: boolean;
  seed: string;
  amountText: string;
  merchant: string;
  method: 'aba' | 'khqr';
  title: string;
  hint: string;
  cancelLabel: string;
  confirmLabel: string;
  submitting?: boolean;
  isKm?: boolean;
  orderDraft?: KhqrOrderDraft;
  onCancel: () => void;
  onConfirm: (meta?: { paymentId?: string; referenceId?: string; khqrPaid?: boolean }) => void;
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.floor(msLeft / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Full-screen frosted-glass QR Payment experience shown strictly after tapping Pay.
 * - When KHQRPay is configured on the server, creates a real KHQR payment and displays
 *   the official KHQR SVG card, countdown to expires_at, conversion rate (if any), and
 *   waits for the signed server webhook (payment.completed) before fulfilling.
 * - When KHQRPay is not configured yet, gracefully displays the Preview QR with an
 *   honest notice pointing the admin to Secrets.
 */
export const QrPaymentOverlay: React.FC<QrPaymentOverlayProps> = ({
  open,
  seed,
  amountText,
  merchant,
  method,
  title,
  hint,
  cancelLabel,
  confirmLabel,
  submitting = false,
  isKm = true,
  orderDraft,
  onCancel,
  onConfirm,
}) => {
  const [loading, setLoading] = useState(false);
  const [attemptNum, setAttemptNum] = useState(1);
  const [khqrConfigured, setKhqrConfigured] = useState<boolean | null>(null);
  const [activePayment, setActivePayment] = useState<ActiveKhqrPayment | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<string>('unpaid');
  const [createError, setCreateError] = useState<string | null>(null);
  const [monitoringGap, setMonitoringGap] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, submitting, onCancel]);

  // Create real KHQRPay payment when overlay opens (if configured on the server)
  useEffect(() => {
    if (!open) {
      setActivePayment(null);
      setCreateError(null);
      setPaymentStatus('unpaid');
      setMonitoringGap(false);
      setAttemptNum(1);
      return;
    }

    let cancelled = false;
    const init = async () => {
      setLoading(true);
      setCreateError(null);
      try {
        const cfgRes = await fetch('/api/khqrpay/config');
        const cfg = (await cfgRes.json()) as { configured?: boolean };
        if (cancelled) return;
        if (!cfg.configured || !orderDraft) {
          setKhqrConfigured(false);
          setLoading(false);
          return;
        }
        setKhqrConfigured(true);

        const payRes = await fetch('/api/khqrpay/create-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...orderDraft,
            attemptNumber: attemptNum,
          }),
        });
        const data = (await payRes.json()) as {
          ok?: boolean;
          code?: string;
          error?: string;
        } & Partial<ActiveKhqrPayment>;

        if (cancelled) return;
        if (!payRes.ok || !data.ok || !data.paymentId || !data.qrImageUrl) {
          setCreateError(data.error ?? (data.code ? `Error: ${data.code}` : 'Payment creation failed'));
          setLoading(false);
          return;
        }

        setActivePayment(data as ActiveKhqrPayment);
        setPaymentStatus(data.status ?? 'pending');
      } catch {
        if (!cancelled) {
          setKhqrConfigured(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [open, attemptNum, orderDraft]);

  // Live countdown tick to expires_at
  useEffect(() => {
    if (!open || !activePayment) return;
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, activePayment]);

  // Poll strictly OUR OWN server status store (updated by signed KHQRPay webhook!)
  // Never polls KHQRPay API directly so daily read budgets are never consumed.
  useEffect(() => {
    if (!open || !activePayment) return;
    if (paymentStatus === 'paid' || paymentStatus === 'failed') return;

    let active = true;
    const check = async () => {
      try {
        const res = await fetch(
          `/api/khqrpay/payment-status/${encodeURIComponent(activePayment.referenceId)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          status?: string;
          monitoringGap?: boolean;
        };
        if (!active || !data.ok) return;
        if (data.status) setPaymentStatus(data.status);
        if (data.monitoringGap) setMonitoringGap(true);
        if (data.status === 'paid') {
          onConfirm({
            paymentId: activePayment.paymentId,
            referenceId: activePayment.referenceId,
            khqrPaid: true,
          });
        }
      } catch {
        // ignore transient error
      }
    };

    const timer = window.setInterval(() => {
      void check();
    }, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, activePayment, paymentStatus, onConfirm]);

  if (!open) return null;

  const expiresMs = activePayment ? Date.parse(activePayment.expiresAt) : 0;
  const msRemaining = activePayment ? expiresMs - nowMs : 0;
  const isExpired = Boolean(activePayment && (paymentStatus === 'expired' || msRemaining <= 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="qr-payment-overlay"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-gradient-to-br from-[#FFF1F7] via-[#E8F4FD] to-[#FDE8F2] dark:from-[#0e0e13] dark:via-[#14141d] dark:to-[#1a111a]"
    >
      {/* Interactive ocean-ripple & smoke canvas following cursor / touch */}
      <FluidRippleCanvas className="z-0" />

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-white/10 dark:bg-black/35"
      />

      {/* Full-screen top bar with Cancel back button */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <button
          type="button"
          data-testid="qr-cancel-top-btn"
          disabled={submitting}
          onClick={onCancel}
          className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#7D1844] whitespace-nowrap disabled:opacity-50 dark:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{cancelLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          <SakuraLogoMark size={30} />
          <span className="hd-wordmark hidden font-display text-lg font-bold sm:inline">
            Sakura TopUp
          </span>
        </div>
      </div>

      {/* Centered hero: crisp HD user mascot behind the single QR card */}
      <div className="relative z-10 mx-auto flex w-full max-w-[920px] flex-1 flex-col items-center justify-center px-4 py-6">
        <div className="relative flex w-full max-w-[420px] flex-col items-center pt-[112px] sm:pt-[126px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-gradient-to-tr from-[#7DD3FC]/45 via-white/75 to-[#F9A8D4]/55 blur-2xl sm:h-60 sm:w-60 dark:from-sky-500/20 dark:via-pink-500/15 dark:to-purple-500/20"
          />

          <img
            src={MASCOT_ROCKET_URL}
            alt=""
            aria-hidden="true"
            data-testid="qr-rocket-mascot"
            className="animate-rocket-float pointer-events-none absolute top-0 left-1/2 z-[2] h-[170px] w-auto select-none object-contain drop-shadow-[0_14px_24px_rgba(30,64,120,0.22)] sm:h-[196px]"
          />

          <div className="animate-qr-pop relative z-10 w-full rounded-[26px] border border-white/90 bg-white/90 p-4 text-center shadow-[0_24px_64px_-20px_rgba(179,18,83,0.28)] backdrop-blur-md sm:rounded-[32px] sm:p-7 dark:border-white/10 dark:bg-[#191922]/95 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.75)]">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
              <h2 className="font-display text-lg font-bold text-[#2A1121] sm:text-xl dark:text-zinc-100">{title}</h2>
              {activePayment && !activePayment.livemode && (
                <span className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300">
                  TEST MODE
                </span>
              )}
              {activePayment && activePayment.livemode && (
                <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857] dark:bg-emerald-500/20 dark:text-emerald-300">
                  LIVE ABA KHQR
                </span>
              )}
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-xs font-semibold text-[#6E455C] dark:text-zinc-300">
                <Loader2 className="h-8 w-8 animate-spin text-[#C9145C] dark:text-[#ff70ab]" />
                <span>
                  {isKm ? 'កំពុងបង្កើត KHQR ពិតប្រាកដ...' : 'Generating KHQR payment...'}
                </span>
              </div>
            ) : createError ? (
              <div className="space-y-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
                <AlertTriangle className="mx-auto h-6 w-6" />
                <p className="font-semibold">{createError}</p>
                <button
                  type="button"
                  onClick={() => setAttemptNum((n) => n + 1)}
                  className="btn-hd-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#7D1844] dark:text-zinc-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isKm ? 'សាកល្បងម្តងទៀត' : 'Try Again'}</span>
                </button>
              </div>
            ) : activePayment ? (
              <div className="space-y-3">
                <div className="mx-auto w-full max-w-[230px] overflow-hidden rounded-2xl border border-[#EAC0D4] bg-white p-1.5 shadow-sm sm:max-w-[240px] dark:border-white/15">
                  {/^https:\/\//i.test(activePayment.qrImageUrl) && (
                    <img
                      src={activePayment.qrImageUrl}
                      alt="KHQR payment card"
                      className={`h-auto w-full rounded-xl object-contain transition-opacity ${
                        isExpired ? 'opacity-35 grayscale' : 'opacity-100'
                      }`}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                  <span className="font-display text-lg text-[#C9145C] dark:text-[#ff70ab]">
                    {activePayment.amount} {activePayment.currency}
                  </span>
                  {activePayment.conversionRate && (
                    <span className="rounded-md bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-semibold text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300">
                      1 USD = {activePayment.conversionRate.toLocaleString()} KHR
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 text-xs font-semibold">
                  {paymentStatus === 'paid' ? (
                    <span className="inline-flex items-center gap-1 text-[#047857] dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      {isKm ? 'បានទទួលការទូទាត់!' : 'Payment Confirmed!'}
                    </span>
                  ) : paymentStatus === 'scanned' ? (
                    <span className="inline-flex items-center gap-1.5 text-[#0369A1] dark:text-sky-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {isKm ? 'បានស្កេនហើយ · សូមបញ្ជាក់ក្នុង ABA App' : 'QR scanned · confirm in bank app'}
                    </span>
                  ) : isExpired ? (
                    <span className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-red-400">
                      <Clock className="h-3.5 w-3.5" />
                      {isKm ? 'QR ផុតកំណត់ហើយ' : 'QR Expired'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[#6E455C] dark:text-zinc-300">
                      <Clock className="h-3.5 w-3.5 text-[#C9145C] dark:text-[#ff70ab]" />
                      {formatCountdown(msRemaining)}
                    </span>
                  )}
                </div>

                {monitoringGap && paymentStatus !== 'paid' && (
                  <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[11px] font-medium text-[#92400E] dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
                    {isKm
                      ? 'បើបងបានផ្ទេរលុយរួចហើយ សូមរង់ចាំ ឬទាក់ទង Admin ដើម្បីពិនិត្យ ABA App។'
                      : 'If you already paid, please contact support to verify directly in ABA App.'}
                  </div>
                )}

                {activePayment.checkoutUrl &&
                  /^https:\/\//i.test(activePayment.checkoutUrl) &&
                  !isExpired && (
                  <a
                    href={activePayment.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-hd-secondary inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#7D1844] dark:text-zinc-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{isKm ? 'បើកទំព័រទូទាត់ KHQRPay' : 'Open KHQRPay Checkout'}</span>
                  </a>
                )}

                {isExpired && (
                  <button
                    type="button"
                    onClick={() => setAttemptNum((n) => n + 1)}
                    className="btn-hd-primary inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isKm ? 'បង្កើត QR ថ្មី' : 'Generate New QR'}</span>
                  </button>
                )}

                <p className="text-[11px] leading-relaxed text-[#6E455C] dark:text-zinc-400">
                  {isKm
                    ? 'ប្រព័ន្ធនឹងបើកវិក្កយបត្រដោយស្វ័យប្រវត្តិភ្លាមៗ ពេល KHQRPay បញ្ជាក់ថាបានទទួលប្រាក់។'
                    : 'Your receipt will open automatically once payment is confirmed by webhook.'}
                </p>
              </div>
            ) : (
              <>
                <CuteQrPreview
                  seed={seed}
                  amountText={amountText}
                  merchant={merchant}
                  method={method}
                />
                {khqrConfigured === false && (
                  <p className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] font-medium text-[#92400E] dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
                    {isKm
                      ? 'កំពុងបង្ហាញ Preview QR។ ដើម្បីទទួលប្រាក់ KHQR ពិតប្រាកដ សូមដាក់ KHQRPAY_SECRET_KEY និង KHQRPAY_WEBHOOK_SECRET ក្នុង Secrets។'
                      : 'Preview QR mode. Add KHQRPAY_SECRET_KEY and KHQRPAY_WEBHOOK_SECRET in Secrets to enable live ABA KHQR payments.'}
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-[#5C3147] dark:text-zinc-300">{hint}</p>
              </>
            )}

            <div className="mt-5 flex flex-row gap-2.5">
              <button
                type="button"
                data-testid="qr-cancel-btn"
                disabled={submitting}
                onClick={onCancel}
                className="btn-glass-top inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#7D1844] whitespace-nowrap disabled:opacity-50 dark:text-zinc-100"
              >
                {cancelLabel}
              </button>
              {!activePayment && khqrConfigured === false && (
                <button
                  type="button"
                  data-testid="qr-confirm-btn"
                  disabled={submitting}
                  onClick={() => onConfirm({ khqrPaid: false })}
                  className="btn-hd-primary inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-white whitespace-nowrap disabled:opacity-55"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{confirmLabel}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 h-6 shrink-0 sm:h-8" aria-hidden="true" />
    </div>
  );
};
