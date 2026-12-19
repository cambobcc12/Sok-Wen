import React, { useEffect } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { MASCOT_ROCKET_URL } from '../data/catalog';
import { CuteQrPreview, SakuraLogoMark } from './BrandLogo';
import { FluidRippleCanvas } from './FluidRippleCanvas';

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
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Full-screen frosted-glass QR Payment experience shown strictly after tapping Pay.
 * Features:
 * - Interactive Fluid / Smoke & Ocean-Ripple effect reacting to mouse & touch behind the glass
 * - The user's crisp HD lucky-wallet bird mascot positioned cleanly behind the QR card (zero crop/blur)
 * - Prominent Cancel button to return cleanly back to payment selection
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
  onCancel,
  onConfirm,
}) => {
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

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="qr-payment-overlay"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-gradient-to-br from-[#FFF1F7] via-[#E8F4FD] to-[#FDE8F2]"
    >
      {/* Interactive ocean-ripple & smoke canvas following cursor / touch */}
      <FluidRippleCanvas className="z-0" />

      {/* Lightweight luminous crystal sheen over the fluid ocean-smoke layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-white/10"
      />

      {/* Full-screen top bar with Cancel back button */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <button
          type="button"
          data-testid="qr-cancel-top-btn"
          disabled={submitting}
          onClick={onCancel}
          className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#7D1844] whitespace-nowrap disabled:opacity-50"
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

      {/* Centered hero: crisp HD user mascot clearly visible behind the single QR card */}
      <div className="relative z-10 mx-auto flex w-full max-w-[920px] flex-1 flex-col items-center justify-center px-4 py-6">
        <div className="relative flex w-full max-w-[420px] flex-col items-center pt-[112px] sm:pt-[126px]">
          {/* Soft crystal glow behind the user's crisp HD mascot */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-gradient-to-tr from-[#7DD3FC]/45 via-white/75 to-[#F9A8D4]/55 blur-2xl sm:h-60 sm:w-60"
          />

          {/* User's brand-new HD Lucky Wallet Bird Mascot — razor-sharp, zero clipping, hovering cleanly behind QR */}
          <img
            src={MASCOT_ROCKET_URL}
            alt=""
            aria-hidden="true"
            data-testid="qr-rocket-mascot"
            className="animate-rocket-float pointer-events-none absolute top-0 left-1/2 z-[2] h-[170px] w-auto select-none object-contain drop-shadow-[0_14px_24px_rgba(30,64,120,0.22)] sm:h-[196px]"
          />

          {/* Single crisp frosted QR panel */}
          <div className="animate-qr-pop relative z-10 w-full rounded-[32px] border border-white/90 bg-white/86 p-6 text-center shadow-[0_24px_64px_-20px_rgba(179,18,83,0.28)] backdrop-blur-md sm:p-7">
            <h2 className="mb-4 font-display text-xl font-bold text-[#2A1121]">{title}</h2>

            {/* Strictly ONE single QR code card */}
            <CuteQrPreview
              seed={seed}
              amountText={amountText}
              merchant={merchant}
              method={method}
            />

            <p className="mt-4 text-xs leading-relaxed text-[#5C3147]">{hint}</p>

            <div className="mt-5 flex flex-row gap-2.5">
              <button
                type="button"
                data-testid="qr-cancel-btn"
                disabled={submitting}
                onClick={onCancel}
                className="btn-glass-top inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#7D1844] whitespace-nowrap disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                data-testid="qr-confirm-btn"
                disabled={submitting}
                onClick={onConfirm}
                className="btn-hd-primary inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-white whitespace-nowrap disabled:opacity-55"
              >
                <Check className="h-4 w-4 shrink-0" />
                <span>{confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Balanced bottom spacer */}
      <div className="relative z-10 h-6 shrink-0 sm:h-8" aria-hidden="true" />
    </div>
  );
};
