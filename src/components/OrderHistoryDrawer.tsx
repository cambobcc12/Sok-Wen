import React, { useEffect, useState } from 'react';
import { Clock, PackageSearch, RotateCcw, ShoppingBag, Trash2, X } from 'lucide-react';
import type { Translations } from '../lib/i18n';
import {
  formatUsd,
  getOrderDeliveryMeta,
  type OrderRecord,
  type OrderStatus,
} from '../utils/storeLogic';
import { PaymentLogo } from './BrandLogo';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';

interface OrderHistoryDrawerProps {
  open: boolean;
  orders: OrderRecord[];
  t: Translations;
  onClose: () => void;
  onClearOrders: () => void;
  onReorder?: (order: OrderRecord) => void;
  onOpenTracker?: () => void;
  canClear?: boolean;
}

export const OrderHistoryDrawer: React.FC<OrderHistoryDrawerProps> = ({
  open,
  orders,
  t,
  onClose,
  onClearOrders,
  onReorder,
  onOpenTracker,
  canClear = true,
}) => {
  const [liveStatuses, setLiveStatuses] = useState<Record<string, OrderStatus>>({});
  const isKm = t.nav.home === 'ទំព័រដើម';

  useEffect(() => {
    if (!open || orders.length === 0) return;
    let active = true;
    const ids = orders.slice(0, 30).map((o) => o.id).join(',');
    const fetchStatuses = async () => {
      try {
        const res = await fetch(`/api/orders/status?ids=${encodeURIComponent(ids)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          statuses?: Record<string, { status: OrderStatus }>;
        };
        if (active && data.statuses) {
          const map: Record<string, OrderStatus> = {};
          for (const [k, v] of Object.entries(data.statuses)) {
            map[k] = v.status;
          }
          setLiveStatuses(map);
        }
      } catch {
        // ignore
      }
    };
    void fetchStatuses();
    const timer = window.setInterval(() => {
      void fetchStatuses();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, orders]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.history.title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[#E5E7EB] bg-[#FFF9FB] shadow-[-20px_0_50px_-20px_rgba(15, 23, 42,0.3)]">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-gradient-to-r from-[#EFF6FF] to-[#FFE5EF] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#0052CC]" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {t.history.title} ({orders.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-glass-top flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {onOpenTracker && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTracker();
              }}
              className="btn-hd-gold mb-4 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-xs font-extrabold"
            >
              <PackageSearch className="h-4 w-4" />
              <span>{isKm ? 'តាមដាន Order តាម ID (SK-XXXX)' : 'Track Order by ID (SK-XXXX)'}</span>
            </button>
          )}
          {orders.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-3xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC]">
                <Clock className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">{t.history.emptyTitle}</p>
              <p className="mt-1 text-xs text-[#475569]">{t.history.emptyDesc}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const currentStatus = liveStatuses[order.id] ?? order.status;
                const meta = getOrderDeliveryMeta(currentStatus);
                return (
                  <div
                    key={`${order.id}-${order.createdAt}`}
                    className="space-y-2.5 rounded-2xl border border-[#F3C8DB] bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-[#0052CC]">{order.id}</div>
                        <div className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                          {order.productTitle}
                        </div>
                        <div className="text-xs text-[#475569]">
                          {order.packageLabel} × {order.quantity}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-display text-base font-bold tabular-nums text-[#0F172A]">
                          {formatUsd(order.totalUsd)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            currentStatus === 'completed'
                              ? 'text-[#059669]'
                              : currentStatus === 'checking'
                                ? 'text-[#B45309]'
                                : 'text-[#1E40AF]'
                          }`}
                        >
                          {isKm ? meta.shortKm : meta.shortEn}
                        </div>
                      </div>
                    </div>

                    {/* Real-time delivery truck progress line */}
                    <DeliveryStatusTrack status={currentStatus} isKm={isKm} compact />

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-[11px] text-[#64748B]">
                      <div className="flex items-center gap-2">
                        <PaymentLogo
                          method={order.paymentMethod}
                          className="!h-6 !min-w-[46px] !text-[9px]"
                        />
                        <span className="font-mono">{order.playerId}</span>
                        {order.telegramUsername && (
                          <span className="font-mono font-semibold text-[#0284C7]">
                            {order.telegramUsername}
                          </span>
                        )}
                      </div>
                      <span>{order.createdAt}</span>
                    </div>
                    {onReorder && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onReorder(order);
                        }}
                        className="btn-hd-red-gold inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ទិញឡើងវិញ ១ ចុច' : '1-Click Reorder'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {canClear && orders.length > 0 && (
          <div className="border-t border-[#E5E7EB] bg-white p-4">
            <button
              type="button"
              onClick={onClearOrders}
              className="btn-hd-secondary inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#9B1C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.history.clearAll}</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
