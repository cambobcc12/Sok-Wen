import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { ShoppingBag, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { maskBuyerLabel } from '../utils/communityLogic';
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
  const [firestoreItems, setFirestoreItems] = useState<LiveActivityItem[]>([]);
  const [serverItems, setServerItems] = useState<LiveActivityItem[]>([]);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, 'communityPurchases'),
      orderBy('createdAt', 'desc'),
      limit(12),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: LiveActivityItem[] = [];
        for (const docSnap of snap.docs) {
          const d = docSnap.data() as Record<string, unknown>;
          const id = typeof d.id === 'string' ? d.id : docSnap.id;
          const totalUsd = typeof d.totalUsd === 'number' ? d.totalUsd : 0;
          if (!id || totalUsd <= 0) continue;
          list.push({
            id,
            maskedBuyer: maskBuyerLabel(typeof d.maskedBuyer === 'string' ? d.maskedBuyer : ''),
            productTitle: typeof d.productTitle === 'string' ? d.productTitle : 'Sakura TopUp',
            packageLabel: typeof d.packageLabel === 'string' ? d.packageLabel : 'TopUp',
            totalUsd,
          });
        }
        setFirestoreItems(list);
      },
      () => {
        // non-blocking
      },
    );
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/community/highlights');
        if (!res.ok) return;
        const data = (await res.json()) as { recentActivity?: LiveActivityItem[] };
        if (active && Array.isArray(data.recentActivity)) {
          setServerItems(data.recentActivity);
        }
      } catch {
        // non-blocking
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const items = React.useMemo(() => {
    const map = new Map<string, LiveActivityItem>();
    for (const item of firestoreItems) map.set(item.id, item);
    for (const item of serverItems) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).slice(0, 12);
  }, [firestoreItems, serverItems]);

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
      className="fixed bottom-[76px] left-3 z-30 flex max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-2xl border border-[#7dd3fc] bg-white/95 px-3 py-2 shadow-[0_12px_28px_-10px_rgba(14,165,233,0.45),0_0_14px_-6px_rgba(225,29,72,0.35)] backdrop-blur-md dark:border-[#1E4761] dark:bg-[#1B1B24]/95 sm:bottom-4 sm:left-5 sm:max-w-[270px]"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e11d48] to-[#0ea5e9] text-white">
        <ShoppingBag className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 text-[10.5px] leading-snug">
        <div className="truncate font-bold text-[#2A1121] dark:text-zinc-100">
          <span className="font-mono text-[#0284c7] dark:text-sky-400">{current.maskedBuyer}</span>{' '}
          {isKm ? 'ទើបទិញ' : 'bought'}
        </div>
        <div className="truncate text-[#475569] dark:text-zinc-300">
          {current.packageLabel} ·{' '}
          <strong className="font-display text-[#e11d48] dark:text-rose-400">
            {formatUsd(current.totalUsd)}
          </strong>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#94a3b8] hover:bg-[#f1f5f9] hover:text-[#475569] dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
};
