import React from 'react';
import { CheckCircle2, Clock, PackageCheck, Truck } from 'lucide-react';
import { getOrderDeliveryMeta, type OrderStatus } from '../utils/storeLogic';

interface DeliveryStatusTrackProps {
  status: OrderStatus;
  isKm: boolean;
  compact?: boolean;
}

/**
 * Real-time delivery progress bar with a moving delivery truck.
 * - pending / confirmed: truck starts at the beginning (14%)
 * - checking: truck stops halfway (50%) — "ទំនិញរបស់អ្នកកំពុងត្រួតពិនិត្យ"
 * - completed: truck arrives at destination (100%) — "ទំនិញរបស់អ្នករួចរាល់"
 */
export const DeliveryStatusTrack: React.FC<DeliveryStatusTrackProps> = ({
  status,
  isKm,
  compact = false,
}) => {
  const meta = getOrderDeliveryMeta(status);
  const isCompleted = meta.stepIndex === 2;
  const isChecking = meta.stepIndex === 1;

  const badgeClass = isCompleted
    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300'
    : isChecking
      ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300'
      : 'border-[#F3C8DB] bg-[#F1F5F9] text-[#1E40AF] dark:border-blue-500/40 dark:bg-pink-950/40 dark:text-blue-300';

  const fillClass = isCompleted
    ? 'bg-gradient-to-r from-[#10B981] to-[#059669]'
    : isChecking
      ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706]'
      : 'bg-gradient-to-r from-[#3B82F6] to-[#0052CC]';

  const truckBadgeClass = isCompleted
    ? 'border-[#10B981] bg-[#059669] text-white'
    : isChecking
      ? 'border-[#F59E0B] bg-[#D97706] text-white animate-pulse'
      : 'border-[#0052CC] bg-[#0052CC] text-white';

  const steps = [
    {
      idx: 0,
      label: isKm ? 'ទទួលបញ្ជាទិញ' : 'Ordered',
      Icon: Clock,
    },
    {
      idx: 1,
      label: isKm ? 'កំពុងត្រួតពិនិត្យ' : 'Checking',
      Icon: Truck,
    },
    {
      idx: 2,
      label: isKm ? 'រួចរាល់' : 'Done',
      Icon: PackageCheck,
    },
  ] as const;

  return (
    <div
      data-testid="delivery-status-track"
      data-status={status}
      className={`rounded-2xl border border-[#F3C8DB] bg-white/95 dark:border-white/10 dark:bg-[#191922] ${
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[#334155] dark:text-zinc-300">
          {isKm ? 'ស្ថានភាពដឹកជញ្ជូន' : 'Delivery Status'}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
        >
          {isCompleted ? (
            <CheckCircle2 className="h-3 w-3 shrink-0" />
          ) : isChecking ? (
            <Truck className="h-3 w-3 shrink-0" />
          ) : (
            <Clock className="h-3 w-3 shrink-0" />
          )}
          <span>{isKm ? meta.labelKm : meta.labelEn}</span>
        </span>
      </div>

      {/* Road track with animated truck marker */}
      <div className={`relative ${compact ? 'mt-3.5 mb-2' : 'mt-5 mb-3'} px-2`}>
        {/* Base road line */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#F8E2EC] dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${fillClass}`}
            style={{ width: `${meta.percent}%` }}
          />
        </div>

        {/* Dashed center highway stripes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 border-t border-dashed border-white/80 dark:border-white/30"
        />

        {/* Road checkpoint dots */}
        <div className="pointer-events-none absolute inset-x-2 top-1/2 flex -translate-y-1/2 items-center justify-between">
          {steps.map((s) => {
            const reached = meta.stepIndex >= s.idx;
            return (
              <span
                key={s.idx}
                className={`h-3 w-3 rounded-full border-2 border-white shadow-xs transition-colors dark:border-[#191922] ${
                  reached
                    ? isCompleted
                      ? 'bg-[#059669]'
                      : isChecking
                        ? 'bg-[#D97706]'
                        : 'bg-[#0052CC]'
                    : 'bg-[#E9C6D6] dark:bg-zinc-700'
                }`}
              />
            );
          })}
        </div>

        {/* Delivery Truck badge riding on the track */}
        <div
          className={`absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-md transition-all duration-700 ease-out ${
            compact ? 'h-6 w-6' : 'h-8 w-8'
          } ${truckBadgeClass}`}
          style={{
            left: `calc(${Math.min(96, Math.max(6, meta.percent))}%)`,
          }}
          title={isKm ? meta.labelKm : meta.labelEn}
        >
          {isCompleted ? (
            <PackageCheck className={compact ? 'h-3 w-3' : 'h-4 w-4'} />
          ) : (
            <Truck className={compact ? 'h-3 w-3' : 'h-4 w-4'} />
          )}
        </div>
      </div>

      {/* Labels under checkpoints */}
      <div className="grid grid-cols-3 text-[10px] font-semibold">
        {steps.map((s, idx) => {
          const active = meta.stepIndex >= s.idx;
          const alignClass =
            idx === 0 ? 'text-left' : idx === 1 ? 'text-center' : 'text-right';
          return (
            <span
              key={s.idx}
              className={`${alignClass} ${
                active
                  ? isCompleted
                    ? 'text-[#047857] dark:text-emerald-400'
                    : isChecking
                      ? 'text-[#B45309] dark:text-amber-300'
                      : 'text-[#1E40AF] dark:text-blue-400'
                  : 'text-[#9B7287] dark:text-zinc-500'
              }`}
            >
              {s.label}
            </span>
          );
        })}
      </div>
    </div>
  );
};
