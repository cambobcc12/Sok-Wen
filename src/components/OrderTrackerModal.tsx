import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  PackageSearch,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  formatUsd,
  getOrderDeliveryMeta,
  maskOrderTarget,
  type OrderRecord,
  type OrderStatus,
} from '../utils/storeLogic';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';

interface TrackedOrderView {
  id: string;
  productTitle: string;
  packageLabel: string;
  quantity: number;
  totalUsd: number;
  status: OrderStatus;
  maskedTarget: string;
  createdAtLabel: string;
  localOrder?: OrderRecord;
}

interface OrderTrackerModalProps {
  open: boolean;
  isKm: boolean;
  localOrders: OrderRecord[];
  onClose: () => void;
  onReorder?: (order: OrderRecord) => void;
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  open,
  isKm,
  localOrders,
  onClose,
  onReorder,
}) => {
  const [queryId, setQueryId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedOrderView | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
  }, [open]);

  if (!open) return null;

  const handleTrack = async (rawInput: string) => {
    const clean = rawInput.trim().toUpperCase();
    if (!clean) {
      setError(
        isKm
          ? 'សូមបញ្ចូលលេខ Order ID ជាមុនសិន (ឧ. SK-1234)។'
          : 'Please enter an Order ID first (e.g. SK-1234).',
      );
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    const localMatch = localOrders.find((o) => o.id.toUpperCase() === clean);

    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          order?: {
            id: string;
            productTitle: string;
            packageLabel: string;
            quantity: number;
            totalUsd: number;
            status: OrderStatus;
            maskedTarget: string;
            createdAtIso: string;
          };
        };
        if (data.ok && data.order) {
          const dt = new Date(data.order.createdAtIso);
          const createdAtLabel = Number.isNaN(dt.getTime())
            ? localMatch?.createdAt ?? ''
            : dt.toLocaleString(isKm ? 'km-KH' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
                day: '2-digit',
                month: 'short',
              });
          setResult({
            id: data.order.id,
            productTitle: data.order.productTitle,
            packageLabel: data.order.packageLabel,
            quantity: data.order.quantity,
            totalUsd: data.order.totalUsd,
            status: data.order.status,
            maskedTarget: data.order.maskedTarget,
            createdAtLabel,
            localOrder: localMatch,
          });
          setLoading(false);
          return;
        }
      }

      if (localMatch) {
        setResult({
          id: localMatch.id,
          productTitle: localMatch.productTitle,
          packageLabel: localMatch.packageLabel,
          quantity: localMatch.quantity,
          totalUsd: localMatch.totalUsd,
          status: localMatch.status,
          maskedTarget: maskOrderTarget(localMatch.playerId || localMatch.telegramUsername || ''),
          createdAtLabel: localMatch.createdAt,
          localOrder: localMatch,
        });
        setLoading(false);
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as {
        messageKm?: string;
        messageEn?: string;
      };
      setError(
        (isKm ? payload.messageKm : payload.messageEn) ||
          (isKm
            ? `រកមិនឃើញលេខកុម្ម៉ង់ ${clean} នៅក្នុងប្រព័ន្ធទេ។`
            : `Order ${clean} could not be found.`),
      );
    } catch {
      if (localMatch) {
        setResult({
          id: localMatch.id,
          productTitle: localMatch.productTitle,
          packageLabel: localMatch.packageLabel,
          quantity: localMatch.quantity,
          totalUsd: localMatch.totalUsd,
          status: localMatch.status,
          maskedTarget: maskOrderTarget(localMatch.playerId || localMatch.telegramUsername || ''),
          createdAtLabel: localMatch.createdAt,
          localOrder: localMatch,
        });
      } else {
        setError(
          isKm
            ? 'មិនអាចភ្ជាប់ទៅ Server បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។'
            : 'Could not reach server right now. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const recentIds = localOrders.slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1121]/45 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'តាមដាន Order តាម ID' : 'Track Order by ID'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card-hd-vip relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[24px] p-4 sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EF233C] to-[#F59E0B] text-white shadow-[0_6px_14px_-4px_rgba(220,20,60,0.48)] sm:h-10 sm:w-10">
              <PackageSearch className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-[#2A1121] sm:text-lg">
                {isKm ? 'តាមដាន Order តាម ID' : 'Track Order by ID'}
              </h2>
              <p className="text-[11px] leading-snug text-[#6E455C]">
                {isKm
                  ? 'ពិនិត្យស្ថានភាព SK-XXXX ភ្លាមៗដោយមិនចាំបាច់ចូលគណនី'
                  : 'Check any SK-XXXX order status instantly without logging in'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-glass-top flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleTrack(queryId);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#D97706]" />
            <input
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value.toUpperCase())}
              placeholder="SK-1234"
              aria-label={isKm ? 'លេខ Order ID' : 'Order ID'}
              className="min-h-[44px] w-full rounded-2xl border border-[#F59E0B]/60 bg-white pr-3 pl-9 font-mono text-sm font-bold uppercase text-[#2A1121] placeholder:text-[#B48A9E] focus:border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/30"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-hd-red-gold inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>{isKm ? 'ពិនិត្យ' : 'Track'}</span>
          </button>
        </form>

        {recentIds.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#7B4D66]">
              {isKm ? 'ថ្មីៗ:' : 'Recent:'}
            </span>
            {recentIds.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => {
                  setQueryId(ord.id);
                  void handleTrack(ord.id);
                }}
                className="cursor-pointer rounded-lg border border-[#F59E0B]/40 bg-white/90 px-2 py-0.5 font-mono text-[11px] font-bold text-[#9B134C] hover:border-[#DC2626] hover:bg-[#FFF5F5]"
              >
                {ord.id}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#F59E0B]/55 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-xs font-extrabold text-[#DC2626]">{result.id}</div>
                <div className="mt-0.5 truncate text-sm font-bold text-[#2A1121]">
                  {result.productTitle}
                </div>
                <div className="text-xs text-[#6E455C]">
                  {result.packageLabel} × {result.quantity}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-display text-base font-extrabold tabular-nums text-[#2A1121]">
                  {formatUsd(result.totalUsd)}
                </div>
                <div
                  className={`text-[11px] font-bold ${
                    result.status === 'completed'
                      ? 'text-[#059669]'
                      : result.status === 'checking'
                        ? 'text-[#B45309]'
                        : 'text-[#B91C1C]'
                  }`}
                >
                  {isKm
                    ? getOrderDeliveryMeta(result.status).shortKm
                    : getOrderDeliveryMeta(result.status).shortEn}
                </div>
              </div>
            </div>

            <DeliveryStatusTrack status={result.status} isKm={isKm} compact />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F7DCE8] pt-2.5 text-[11px] text-[#6E455C]">
              <span className="font-mono">
                {isKm ? 'គណនី:' : 'Target:'} {result.maskedTarget}
              </span>
              {result.createdAtLabel && <span>{result.createdAtLabel}</span>}
            </div>

            {result.localOrder && onReorder && (
              <button
                type="button"
                onClick={() => {
                  onReorder(result.localOrder!);
                  onClose();
                }}
                className="btn-hd-red-gold inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-xs font-extrabold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isKm ? 'ទិញឡើងវិញ ១ ចុច' : '1-Click Reorder'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
