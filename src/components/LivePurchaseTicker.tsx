import React, { useEffect, useState } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import { formatUsd } from '../utils/storeLogic';

interface LiveActivityItem {
  id: string;
  maskedBuyer: string;
  productTitle: string;
  packageLabel: string;
  totalUsd: number;
}

interface LivePurchaseTickerProps {
  isKm: boolean;
}

export const LivePurchaseTicker: React.FC<LivePurchaseTickerProps> = ({ isKm }) => {
  const [items, setItems] = useState<LiveActivityItem[]>([]);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/community/highlights');
        if (!res.ok) return;
        const data = (await res.json()) as { recentActivity?: LiveActivityItem[] };
        if (active && Array.isArray(data.recentActivity) && data.recentActivity.length > 0) {
          setItems(data.recentActivity);
        }
      } catch {
        // non-blocking
      }
    };
    void load();
    const refresh = window.setInterval(() => {
      void load();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, []);

  useEffect(() => {
    if (items.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [items.length]);

  if (dismissed || items.length === 0) return null;
  const current = items[index % items.length];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[76px] left-3 z-30 flex max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-2xl border border-[#7dd3fc] bg-white/95 px-3 py-2 shadow-[0_12px_28px_-10px_rgba(14,165,233,0.45),0_0_14px_-6px_rgba(225,29,72,0.35)] backdrop-blur-md sm:bottom-4 sm:left-5 sm:max-w-[270px]"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e11d48] to-[#0ea5e9] text-white">
        <ShoppingBag className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 text-[10.5px] leading-snug">
        <div className="truncate font-bold text-[#2A1121]">
          <span className="font-mono text-[#0284c7]">{current.maskedBuyer}</span>{' '}
          {isKm ? 'ទើបទិញ' : 'bought'}
        </div>
        <div className="truncate text-[#475569]">
          {current.packageLabel} ·{' '}
          <strong className="font-display text-[#e11d48]">{formatUsd(current.totalUsd)}</strong>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#94a3b8] hover:bg-[#f1f5f9] hover:text-[#475569]"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
};
