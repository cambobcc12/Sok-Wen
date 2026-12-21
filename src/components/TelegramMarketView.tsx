import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Check,
  CheckCircle2,
  ExternalLink,
  Gift,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatUsd,
  generateOrderId,
  normalizeTelegramUsername,
  type CustomTelegramGift,
  type OrderRecord,
  type PaymentMethodId,
  type UserProfileData,
} from '../utils/storeLogic';
import { AbaRealLogo, KhqrRealLogo, TelegramLogoSvg } from './BrandLogo';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';
import { OrderReceiptView } from './OrderReceiptView';
import { SafeAvatar } from './SafeAvatar';
import { TelegramGiftBackdrop, TelegramGiftMedia } from './TelegramGiftMedia';

interface LiveTelegramGift {
  id: string;
  emoji: string;
  stars: number;
  priceUsd: number;
  upgradeStars: number | null;
  totalCount: number | null;
  remainingCount: number | null;
  isLimited: boolean;
  thumbUrl: string | null;
  animationUrl?: string | null;
  animationFormat?: 'tgs' | 'webm' | 'image';
}

interface LiveFragmentUsername {
  handle: string;
  status: 'for_sale' | 'on_auction' | 'sold' | 'unavailable';
  priceTon: number | null;
  priceUsd: number | null;
  endsText: string | null;
  url: string;
}

interface TelegramMarketViewProps {
  isKm: boolean;
  user: UserProfileData | null;
  customTelegramGifts?: CustomTelegramGift[];
  onBack: () => void;
  onOrderComplete: (order: OrderRecord) => Promise<void> | void;
  onOpenLogin?: () => void;
  onOpenDeposit?: () => void;
  onOpenHistory?: () => void;
  onToast: (message: string) => void;
}

type MarketTab = 'gifts' | 'fragment';

type OrderTarget =
  | { kind: 'custom_gift'; item: CustomTelegramGift }
  | { kind: 'gift'; item: LiveTelegramGift }
  | { kind: 'fragment'; item: LiveFragmentUsername };

interface VerifyState {
  ok: boolean;
  label: string;
  avatarUrl?: string;
  message: string;
}

export const TelegramMarketView: React.FC<TelegramMarketViewProps> = ({
  isKm,
  user,
  customTelegramGifts = [],
  onBack,
  onOrderComplete,
  onOpenLogin,
  onOpenDeposit,
  onOpenHistory,
  onToast,
}) => {
  const [tab, setTab] = useState<MarketTab>('gifts');
  const activeCustomGifts = useMemo(
    () => customTelegramGifts.filter((g) => g.active),
    [customTelegramGifts],
  );

  // Hydrate authentic Telegram backdrop colors & full 4-layer .lottie.json for any saved NFT gift missing them
  const [liveBackdrops, setLiveBackdrops] = useState<
    Record<
      string,
      {
        backdropCenterColor?: string;
        backdropEdgeColor?: string;
        backdropPatternColor?: string;
        backdropTextColor?: string;
        backdropPatternUrl?: string;
        fullAnimationUrl?: string;
        fullThumbUrl?: string;
      }
    >
  >({});
  const requestedBackdropsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const missing = activeCustomGifts.filter(
      (g) =>
        g.kind === 'nft_gift' &&
        !g.animationUrl?.includes('.lottie.json') &&
        !requestedBackdropsRef.current.has(g.id) &&
        (g.sourceUrl || g.inputCode),
    );
    if (missing.length === 0) return;

    let cancelled = false;
    for (const gift of missing) {
      requestedBackdropsRef.current.add(gift.id);
      const source = gift.sourceUrl || gift.inputCode;
      void fetch(`/api/telegram/nft-backdrop?source=${encodeURIComponent(source)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              ok?: boolean;
              backdropCenterColor?: string;
              backdropEdgeColor?: string;
              backdropPatternColor?: string;
              backdropTextColor?: string;
              backdropPatternUrl?: string;
              fullAnimationUrl?: string;
              fullThumbUrl?: string;
            } | null,
          ) => {
            if (cancelled || !data?.ok) return;
            setLiveBackdrops((prev) => ({
              ...prev,
              [gift.id]: {
                backdropCenterColor: data.backdropCenterColor,
                backdropEdgeColor: data.backdropEdgeColor,
                backdropPatternColor: data.backdropPatternColor,
                backdropTextColor: data.backdropTextColor,
                backdropPatternUrl: data.backdropPatternUrl,
                fullAnimationUrl: data.fullAnimationUrl,
                fullThumbUrl: data.fullThumbUrl,
              },
            }));
          },
        )
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [activeCustomGifts]);

  // Telegram Gifts live state
  const [gifts, setGifts] = useState<LiveTelegramGift[]>([]);
  const [giftsLoading, setGiftsLoading] = useState(true);
  const [giftsError, setGiftsError] = useState<string | null>(null);
  const [starPriceUsd, setStarPriceUsd] = useState<number>(0.018);

  // Fragment.com live state
  const [fragmentItems, setFragmentItems] = useState<LiveFragmentUsername[]>([]);
  const [fragmentLoading, setFragmentLoading] = useState(false);
  const [fragmentError, setFragmentError] = useState<string | null>(null);
  const [fragmentFilter, setFragmentFilter] = useState<'sale' | 'auction'>('sale');
  const [fragmentQuery, setFragmentQuery] = useState('');
  const [fragmentTonUsd, setFragmentTonUsd] = useState<number | null>(null);
  const [fragmentLoadedOnce, setFragmentLoadedOnce] = useState(false);

  // Single-username checkout + payment-required modal state
  const [orderTarget, setOrderTarget] = useState<OrderTarget | null>(null);
  const [telegramHandle, setTelegramHandle] = useState(() =>
    user?.provider === 'telegram' && user.email ? user.email : '',
  );
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyState | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('aba');
  const [qrOpen, setQrOpen] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState('');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const verifySeqRef = useRef(0);

  const loadGifts = useCallback(
    async (refresh = false) => {
      setGiftsLoading(true);
      setGiftsError(null);
      try {
        const res = await fetch(`/api/telegram/gifts${refresh ? '?refresh=1' : ''}`);
        const data = (await res.json()) as {
          ok?: boolean;
          gifts?: LiveTelegramGift[];
          starPriceUsd?: number;
          messageKm?: string;
          messageEn?: string;
        };
        if (!res.ok || !data.ok) {
          setGifts([]);
          setGiftsError(
            (isKm ? data.messageKm : data.messageEn) ??
              (isKm
                ? 'មិនអាចទាញបញ្ជី Telegram Gift បានទេនៅពេលនេះ។'
                : 'Could not load Telegram Gifts right now.'),
          );
          return;
        }
        setGifts(Array.isArray(data.gifts) ? data.gifts : []);
        if (typeof data.starPriceUsd === 'number') {
          setStarPriceUsd(data.starPriceUsd);
        }
      } catch {
        setGifts([]);
        setGiftsError(
          isKm
            ? 'មិនអាចភ្ជាប់ទៅ Server បានទេនៅពេលនេះ។'
            : 'Could not reach server right now.',
        );
      } finally {
        setGiftsLoading(false);
      }
    },
    [isKm],
  );

  const loadFragment = useCallback(
    async (q = fragmentQuery, filter = fragmentFilter) => {
      setFragmentLoading(true);
      setFragmentError(null);
      setFragmentLoadedOnce(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        params.set('filter', filter);
        const res = await fetch(`/api/fragment/usernames?${params.toString()}`);
        const data = (await res.json()) as {
          ok?: boolean;
          items?: LiveFragmentUsername[];
          tonUsd?: number | null;
          messageKm?: string;
          messageEn?: string;
        };
        if (!res.ok || !data.ok) {
          setFragmentItems([]);
          setFragmentError(
            (isKm ? data.messageKm : data.messageEn) ??
              (isKm
                ? 'មិនអាចទាញទិន្នន័យពី Fragment.com បានទេនៅពេលនេះ។'
                : 'Could not load listings from Fragment.com right now.'),
          );
          return;
        }
        setFragmentItems(Array.isArray(data.items) ? data.items : []);
        setFragmentTonUsd(typeof data.tonUsd === 'number' ? data.tonUsd : null);
      } catch {
        setFragmentItems([]);
        setFragmentError(
          isKm
            ? 'មិនអាចភ្ជាប់ទៅ Fragment.com បានទេ។'
            : 'Could not reach Fragment.com right now.',
        );
      } finally {
        setFragmentLoading(false);
      }
    },
    [fragmentQuery, fragmentFilter, isKm],
  );

  useEffect(() => {
    void loadGifts(false);
  }, [loadGifts]);

  useEffect(() => {
    if (tab === 'fragment' && !fragmentLoadedOnce) {
      void loadFragment('', fragmentFilter);
    }
  }, [tab, fragmentLoadedOnce, fragmentFilter, loadFragment]);

  const getTargetPriceUsd = (target: OrderTarget | null): number => {
    if (!target) return 0;
    if (target.kind === 'custom_gift') return Math.max(0, target.item.priceUsd);
    if (target.kind === 'gift') return Math.max(0, target.item.priceUsd);
    return target.item.priceUsd !== null && target.item.priceUsd > 0 ? target.item.priceUsd : 0;
  };

  const targetPriceUsd = getTargetPriceUsd(orderTarget);
  const walletBalance = user?.walletBalanceUsd ?? 0;
  const walletEnough = Boolean(user && targetPriceUsd > 0 && walletBalance >= targetPriceUsd);

  const verifyTelegramHandle = useCallback(
    async (raw?: string) => {
      const candidate = (raw ?? telegramHandle).trim();
      const cleaned = normalizeTelegramUsername(candidate);
      if (!cleaned) {
        setVerifyResult({
          ok: false,
          label: '',
          message: isKm
            ? 'សូមបញ្ចូល Telegram @username ឱ្យបានត្រឹមត្រូវជាមុនសិន។'
            : 'Please enter a valid Telegram @username first.',
        });
        return;
      }

      const seq = ++verifySeqRef.current;
      setVerifying(true);
      try {
        const res = await fetch('/api/verify-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: 'telegram-market',
            playerId: `@${cleaned}`,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          nickname?: string;
          avatarUrl?: string;
          messageKm?: string;
          messageEn?: string;
        };
        if (seq !== verifySeqRef.current) return;
        setVerifyResult({
          ok: Boolean(data.ok),
          label: data.nickname?.trim() || `@${cleaned}`,
          avatarUrl: data.avatarUrl,
          message: (isKm ? data.messageKm : data.messageEn) ?? '',
        });
      } catch {
        if (seq !== verifySeqRef.current) return;
        setVerifyResult({
          ok: false,
          label: '',
          message: isKm
            ? 'មិនអាចភ្ជាប់ទៅសេវាកម្មឆែកឈ្មោះ Telegram បានទេ។ សូមសាកម្តងទៀត។'
            : 'Could not reach Telegram verification service. Please retry.',
        });
      } finally {
        if (seq === verifySeqRef.current) {
          setVerifying(false);
        }
      }
    },
    [telegramHandle, isKm],
  );

  // Auto-verify Telegram handle smoothly after typing pauses
  useEffect(() => {
    if (!orderTarget || qrOpen) return;
    const cleaned = normalizeTelegramUsername(telegramHandle);
    if (!cleaned || cleaned.length < 4) return;
    const timer = window.setTimeout(() => {
      void verifyTelegramHandle(`@${cleaned}`);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [orderTarget, qrOpen, telegramHandle, verifyTelegramHandle]);

  const openOrderModal = (target: OrderTarget) => {
    setOrderTarget(target);
    setOrderError(null);
    setVerifyResult(null);
    setQrOpen(false);
    setPendingOrderId('');
    const prefill =
      telegramHandle || (user?.provider === 'telegram' && user.email ? user.email : '');
    setTelegramHandle(prefill);
    const price = getTargetPriceUsd(target);
    if (user && price > 0 && user.walletBalanceUsd >= price) {
      setPaymentMethod('wallet');
    } else {
      setPaymentMethod('aba');
    }
  };

  const buildOrderRecord = useCallback(
    (orderId: string, method: PaymentMethodId): OrderRecord | null => {
      if (!orderTarget) return null;
      const cleanHandle = normalizeTelegramUsername(telegramHandle);
      if (!cleanHandle) return null;
      const tgDisplay = `@${cleanHandle}`;
      const priceUsd = getTargetPriceUsd(orderTarget);
      const nowStr = new Date().toLocaleString(isKm ? 'km-KH' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (orderTarget.kind === 'custom_gift') {
        return {
          id: orderId,
          productId: 'telegram-custom-gift',
          productTitle: orderTarget.item.title,
          packageLabel: `${
            orderTarget.item.kind === 'nft_gift' ? 'NFT Gift' : 'Star Gift'
          } · ${orderTarget.item.sourceUrl || orderTarget.item.inputCode}`,
          playerId: tgDisplay,
          telegramUsername: tgDisplay,
          verifiedName: verifyResult?.ok ? verifyResult.label : undefined,
          buyerName: user?.displayName ?? (isKm ? 'ភ្ញៀវទូទៅ (Guest)' : 'Guest'),
          quantity: 1,
          subtotalUsd: priceUsd,
          discountUsd: 0,
          totalUsd: priceUsd,
          paymentMethod: method,
          createdAt: nowStr,
          status: 'confirmed',
        };
      }

      if (orderTarget.kind === 'gift') {
        return {
          id: orderId,
          productId: 'telegram-live-gift',
          productTitle: `Telegram Gift ${orderTarget.item.emoji}`,
          packageLabel: `Gift ID ${orderTarget.item.id} · ${orderTarget.item.stars} Stars`,
          playerId: tgDisplay,
          telegramUsername: tgDisplay,
          verifiedName: verifyResult?.ok ? verifyResult.label : undefined,
          buyerName: user?.displayName ?? (isKm ? 'ភ្ញៀវទូទៅ (Guest)' : 'Guest'),
          quantity: 1,
          subtotalUsd: priceUsd,
          discountUsd: 0,
          totalUsd: priceUsd,
          paymentMethod: method,
          createdAt: nowStr,
          status: 'confirmed',
        };
      }

      return {
        id: orderId,
        productId: 'fragment-username',
        productTitle: 'Fragment Username',
        packageLabel: `@${orderTarget.item.handle} (${
          orderTarget.item.priceTon !== null
            ? `${orderTarget.item.priceTon} TON`
            : 'Check Fragment'
        }) · ${orderTarget.item.url}`,
        playerId: tgDisplay,
        telegramUsername: tgDisplay,
        verifiedName: verifyResult?.ok ? verifyResult.label : undefined,
        buyerName: user?.displayName ?? (isKm ? 'ភ្ញៀវទូទៅ (Guest)' : 'Guest'),
        quantity: 1,
        subtotalUsd: priceUsd,
        discountUsd: 0,
        totalUsd: priceUsd,
        paymentMethod: method,
        createdAt: nowStr,
        status: 'confirmed',
      };
    },
    [orderTarget, telegramHandle, verifyResult, user?.displayName, isKm],
  );

  const finalizePaidOrder = useCallback(
    async (meta?: { paymentId?: string; referenceId?: string; khqrPaid?: boolean }) => {
      if (!orderTarget) return;
      if (paymentMethod === 'wallet' && (!user || !walletEnough)) return;
      const resolvedId = meta?.referenceId || pendingOrderId || generateOrderId(Date.now());
      const order = buildOrderRecord(resolvedId, paymentMethod);
      if (!order) return;

      setSubmittingOrder(true);
      setOrderError(null);
      try {
        await onOrderComplete(order);
        setQrOpen(false);
        setOrderTarget(null);
        setPendingOrderId('');
        setCreatedOrder(order);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        onToast(
          isKm
            ? 'ទូទាត់ជោគជ័យ! បានផ្ញើការបញ្ជាទិញទៅ Admin Telegram Bot ដើម្បីផ្ទេរចូលគណនីរបស់អ្នកភ្លាមៗ។'
            : 'Payment confirmed! Order sent to Admin Telegram Bot for delivery.',
        );
      } catch {
        setOrderError(
          isKm
            ? 'បញ្ជាក់ការបញ្ជាទិញមិនបានសម្រេច។ សូមសាកម្តងទៀត។'
            : 'Could not finalize paid order. Please try again.',
        );
      } finally {
        setSubmittingOrder(false);
      }
    },
    [
      orderTarget,
      paymentMethod,
      user,
      walletEnough,
      pendingOrderId,
      buildOrderRecord,
      onOrderComplete,
      onToast,
      isKm,
    ],
  );

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderTarget) return;

    const cleanHandle = normalizeTelegramUsername(telegramHandle);
    if (!cleanHandle) {
      setOrderError(
        isKm
          ? 'សូមបញ្ចូល Telegram @username របស់អ្នកឱ្យបានត្រឹមត្រូវ។'
          : 'Please enter a valid Telegram @username.',
      );
      return;
    }

    if (targetPriceUsd <= 0) {
      setOrderError(
        isKm
          ? 'មិនទាន់មានតម្លៃ USD ច្បាស់លាស់ទេ។ សូមចុច «អាប់ដេតស្តុកផ្ទាល់» ម្តងទៀត។'
          : 'Live USD price is unavailable right now. Please refresh and try again.',
      );
      return;
    }

    if (paymentMethod === 'wallet') {
      if (!user) {
        onOpenLogin?.();
        return;
      }
      if (!walletEnough) {
        setOrderError(
          isKm
            ? `ទឹកប្រាក់ក្នុង Sakura Wallet មិនគ្រប់គ្រាន់ទេ (${formatUsd(walletBalance)}) — សូមបញ្ចូលលុយ ឬជ្រើស ABA / KHQR។`
            : `Insufficient Sakura Wallet balance (${formatUsd(walletBalance)}). Top up or pay with ABA / KHQR.`,
        );
        return;
      }
      await finalizePaidOrder();
      return;
    }

    // Require ABA / KHQR payment confirmation BEFORE creating order & notifying Admin Bot
    setOrderError(null);
    setPendingOrderId(generateOrderId(Date.now()));
    setQrOpen(true);
  };

  const khqrOrderDraft = useMemo<KhqrOrderDraft | undefined>(() => {
    if (!qrOpen || paymentMethod === 'wallet' || !pendingOrderId || !orderTarget) {
      return undefined;
    }
    const draftOrder = buildOrderRecord(pendingOrderId, paymentMethod);
    if (!draftOrder) return undefined;
    return {
      referenceId: pendingOrderId,
      amount: draftOrder.totalUsd,
      currency: 'USD',
      productTitle: draftOrder.productTitle,
      packageLabel: draftOrder.packageLabel,
      playerId: draftOrder.playerId,
      telegramUsername: draftOrder.telegramUsername ?? draftOrder.playerId,
      verifiedName: draftOrder.verifiedName,
      buyerName: draftOrder.buyerName,
      quantity: 1,
    };
  }, [qrOpen, paymentMethod, pendingOrderId, orderTarget, buildOrderRecord]);

  if (createdOrder) {
    return (
      <section className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
        <OrderReceiptView
          order={createdOrder}
          liveStatus="pending"
          isKm={isKm}
          onOpenHistory={onOpenHistory}
          onBack={() => {
            setCreatedOrder(null);
            onBack();
          }}
        />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="btn-glass-top inline-flex min-h-[42px] w-fit cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isKm ? 'ត្រឡប់ទៅទំព័រដើម' : 'Back to Store'}</span>
        </button>

        {/* Sub-tab switcher: Telegram Live Gifts vs Fragment Usernames */}
        <div className="inline-flex w-fit items-center gap-1 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-1">
          <button
            type="button"
            onClick={() => setTab('gifts')}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-all whitespace-nowrap ${
              tab === 'gifts'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-sm'
                : 'text-[#0C4A6E] hover:bg-white/75'
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            <span>{isKm ? 'Telegram Gifts ផ្ទាល់' : 'Live Telegram Gifts'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('fragment')}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-all whitespace-nowrap ${
              tab === 'fragment'
                ? 'bg-gradient-to-r from-[#0F172A] to-[#0369A1] text-white shadow-sm'
                : 'text-[#0C4A6E] hover:bg-white/75'
            }`}
          >
            <AtSign className="h-3.5 w-3.5" />
            <span>{isKm ? 'Fragment Usernames' : 'Fragment Usernames'}</span>
          </button>
        </div>
      </div>

      {/* Hero banner */}
      <div className="mb-6 overflow-hidden rounded-[26px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#FFF4F8] p-5 shadow-[0_14px_34px_-18px_rgba(14,165,233,0.32)] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#0369A1] text-white shadow-sm">
              <TelegramLogoSvg className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#0C4A6E] sm:text-2xl">
                {tab === 'gifts'
                  ? isKm
                    ? 'Telegram Gifts (ទាញផ្ទាល់ពី Telegram)'
                    : 'Live Telegram Gifts'
                  : isKm
                    ? 'Fragment.com Collectible Usernames'
                    : 'Fragment.com Collectible Usernames'}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
                {tab === 'gifts'
                  ? isKm
                    ? 'Gift ណាដែលដាច់ស្តុក ឬ Telegram ដកចេញ នឹងបាត់ដោយស្វ័យប្រវត្តិ។ ចុចទិញ → Bot ផ្ញើដំណឹងទៅ Admin ទិញផ្ញើជូនភ្លាមៗ!'
                    : 'Sold-out or delisted gifts hide automatically. Tapping Buy sends the exact Gift ID straight to our Telegram Bot.'
                  : isKm
                    ? 'ទាញតម្លៃ TON & USD ផ្ទាល់ពី Fragment.com — បង្ហាញតែ Username ដែលនៅលក់ ឬដេញថ្លៃបាន។'
                    : 'Live listings fetched directly from Fragment.com — showing active For Sale and Auction usernames only.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              tab === 'gifts' ? void loadGifts(true) : void loadFragment(fragmentQuery, fragmentFilter)
            }
            className="btn-hd-secondary inline-flex min-h-[40px] w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#0C4A6E]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                (tab === 'gifts' ? giftsLoading : fragmentLoading) ? 'animate-spin' : ''
              }`}
            />
            <span>{isKm ? 'អាប់ដេតស្តុកផ្ទាល់' : 'Refresh Live'}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: TELEGRAM LIVE GIFTS */}
      {tab === 'gifts' && (
        <div className="space-y-6">
          {/* Admin-Imported Featured Animated Gifts (always shown even if live Bot API is offline) */}
          {activeCustomGifts.length > 0 && (
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-[#0C4A6E]">
                <Sparkles className="h-4 w-4 text-[#0284C7]" />
                <span>
                  {isKm
                    ? `Telegram Gifts ពិសេសមានចលនាផ្ទាល់ (${activeCustomGifts.length})`
                    : `Featured Animated Telegram Gifts (${activeCustomGifts.length})`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {activeCustomGifts.map((gift) => {
                  const hydrated = liveBackdrops[gift.id];
                  const effectiveAnimUrl = hydrated?.fullAnimationUrl ?? gift.animationUrl;
                  const effectiveAnimFormat = hydrated?.fullAnimationUrl
                    ? 'tgs'
                    : gift.animationFormat;
                  const effectiveThumbUrl = hydrated?.fullThumbUrl ?? gift.thumbUrl;
                  const isFullComposite = Boolean(
                    effectiveAnimUrl?.includes('.lottie.json') ||
                      effectiveThumbUrl?.includes('nft.fragment.com%2Fgift%2F'),
                  );
                  const hasBackdrop =
                    isFullComposite ||
                    Boolean(gift.backdropCenterColor ?? hydrated?.backdropCenterColor);

                  return (
                  <article
                    key={gift.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#7DD3FC] bg-white p-3.5 shadow-[0_12px_28px_-16px_rgba(2,132,199,0.45)] transition-all hover:-translate-y-0.5 hover:border-[#0284C7]"
                  >
                    <div>
                      <TelegramGiftBackdrop
                        centerColor={
                          isFullComposite
                            ? null
                            : (gift.backdropCenterColor ?? hydrated?.backdropCenterColor)
                        }
                        edgeColor={
                          isFullComposite
                            ? null
                            : (gift.backdropEdgeColor ?? hydrated?.backdropEdgeColor)
                        }
                        patternColor={gift.backdropPatternColor ?? hydrated?.backdropPatternColor}
                        patternUrl={gift.backdropPatternUrl ?? hydrated?.backdropPatternUrl}
                        className={`aspect-square rounded-xl ${isFullComposite ? 'p-0' : 'p-3'}`}
                      >
                        <TelegramGiftMedia
                          animationUrl={effectiveAnimUrl}
                          animationFormat={effectiveAnimFormat}
                          thumbUrl={effectiveThumbUrl}
                          emoji={gift.emoji}
                          alt={gift.title}
                        />
                        <span
                          className={`absolute top-1.5 right-1.5 z-20 rounded-full px-2 py-0.5 text-[9px] font-bold shadow-xs ${
                            hasBackdrop
                              ? 'bg-black/35 text-white backdrop-blur-[2px]'
                              : 'bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white'
                          }`}
                        >
                          {gift.kind === 'nft_gift'
                            ? 'NFT'
                            : isKm
                              ? 'ពិសេស'
                              : 'Featured'}
                        </span>
                      </TelegramGiftBackdrop>

                      <div className="mt-2.5 line-clamp-1 font-display text-xs font-bold text-[#0C4A6E]">
                        {gift.title}
                      </div>

                      {gift.attributes && (
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-[#64748B]">
                          {gift.attributes}
                        </p>
                      )}

                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        {typeof gift.stars === 'number' && gift.stars > 0 ? (
                          <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-[#0C4A6E]">
                            <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]" />
                            <span>{gift.stars}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-[#0284C7]">
                            {isKm ? 'Collectible' : 'Collectible'}
                          </span>
                        )}
                        <span className="font-display text-sm font-extrabold tabular-nums text-[#C9145C]">
                          {formatUsd(gift.priceUsd)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openOrderModal({ kind: 'custom_gift', item: gift })}
                        className="btn-hd-primary inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold text-white"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ទិញ' : 'Buy'}</span>
                      </button>
                      {gift.sourceUrl && /^https:\/\//i.test(gift.sourceUrl) && (
                        <a
                          href={gift.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View ${gift.title}`}
                          className="btn-hd-secondary inline-flex min-h-[38px] w-9 items-center justify-center rounded-xl text-[#0369A1]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Telegram Bot API Available Gifts */}
          <div>
            {activeCustomGifts.length > 0 && (
              <div className="mb-3 flex items-center justify-between gap-2 text-xs font-bold text-[#475569]">
                <span>
                  {isKm ? 'Telegram Gifts ទាញផ្ទាល់ពី Bot API' : 'Live Gifts from Telegram Bot API'}
                </span>
              </div>
            )}

            {giftsLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    aria-hidden="true"
                    className="h-52 animate-pulse rounded-2xl border border-[#BAE6FD] bg-white/80"
                  />
                ))}
              </div>
            ) : giftsError ? (
              activeCustomGifts.length === 0 ? (
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center text-sm text-[#991B1B]">
                  <p className="font-semibold">{giftsError}</p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-xs text-[#0C4A6E]">
                  {giftsError}
                </div>
              )
            ) : gifts.length === 0 ? (
              activeCustomGifts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center text-sm text-[#475569]">
                  {isKm
                    ? 'មិនមាន Telegram Gift ណាកំពុងដាក់លក់នៅពេលនេះទេ។'
                    : 'No Telegram Gifts are currently available.'}
                </div>
              ) : null
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span>
                    {isKm
                      ? `រកឃើញ ${gifts.length} Gift កំពុងមានស្តុក (1 Star ≈ $${starPriceUsd.toFixed(3)})`
                      : `${gifts.length} available gifts in stock (1 Star ≈ $${starPriceUsd.toFixed(3)})`}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {gifts.map((gift) => (
                    <article
                      key={gift.id}
                      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#BAE6FD] bg-white p-3.5 shadow-[0_10px_24px_-16px_rgba(14,165,233,0.42)] transition-all hover:-translate-y-0.5 hover:border-[#38BDF8]"
                    >
                      <div>
                        <div className="relative flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE]/55 to-[#FFF4F8] p-3">
                          <TelegramGiftMedia
                            animationUrl={gift.animationUrl}
                            animationFormat={gift.animationFormat}
                            thumbUrl={gift.thumbUrl}
                            emoji={gift.emoji}
                            alt={gift.emoji}
                          />

                          {gift.isLimited && gift.remainingCount !== null && (
                            <span className="absolute top-1.5 right-1.5 rounded-full bg-[#0369A1] px-2 py-0.5 text-[9px] font-bold text-white shadow-xs">
                              {isKm
                                ? `នៅសល់ ${gift.remainingCount}`
                                : `${gift.remainingCount} left`}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-[#0C4A6E]">
                            <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]" />
                            <span>{gift.stars}</span>
                          </span>
                          <span className="font-display text-sm font-extrabold tabular-nums text-[#C9145C]">
                            {formatUsd(gift.priceUsd)}
                          </span>
                        </div>

                        {gift.upgradeStars !== null && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#0284C7]">
                            <Sparkles className="h-2.5 w-2.5" />
                            <span>
                              {isKm
                                ? `អាច Upgrade បាន (${gift.upgradeStars} ⭐)`
                                : `Upgradeable (${gift.upgradeStars} ⭐)`}
                            </span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openOrderModal({ kind: 'gift', item: gift })}
                        className="btn-hd-primary mt-3 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ទិញ Gift នេះ' : 'Buy Gift'}</span>
                      </button>
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FRAGMENT.COM USERNAMES */}
      {tab === 'fragment' && (
        <div>
          {/* Clear Khmer/English explanation of safe assisted/concierge purchasing */}
          <div className="mb-5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 text-xs text-[#0C4A6E] sm:p-5">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
              <div className="space-y-2 leading-relaxed">
                <p className="font-bold">
                  {isKm
                    ? 'របៀបទិញ Fragment @username ឱ្យងាយស្រួល & សុវត្ថិភាព (មិនប៉ះពាល់ដល់ Fragment.com)'
                    : 'How Fragment @username buying works safely (Assisted Order)'}
                </p>
                <p className="text-[#334155]">
                  {isKm
                    ? 'Username លើ Fragment.com ជា NFT លើ TON Blockchain ដែលត្រូវការ TON Wallet ផ្ទាល់ដើម្បីទិញ និងផ្ទេរ។ ដូច្នេះវេបសាយយើងប្រើរបៀប «កម្ម៉ង់ឱ្យ Admin ជួយទិញ»៖'
                    : 'Fragment collectible usernames are TON blockchain NFTs that require a TON wallet to buy and transfer. Our store uses a safe assisted order flow:'}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2">
                    <div className="font-bold text-[#0369A1]">
                      {isKm ? '១. ជ្រើសរើស @username' : '1. Pick @username'}
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {isKm ? 'មើលតម្លៃ TON & USD ផ្ទាល់' : 'Check live TON & USD price'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2">
                    <div className="font-bold text-[#0369A1]">
                      {isKm ? '២. ដាក់កម្ម៉ង់' : '2. Place Order'}
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {isKm ? 'ទូទាត់ USD តាម ABA / KHQR ងាយស្រួល' : 'Pay USD easily via ABA / KHQR'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2">
                    <div className="font-bold text-[#0369A1]">
                      {isKm ? '៣. Bot ផ្ញើទៅ Admin' : '3. Bot Notifies Admin'}
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {isKm ? 'ទទួល @username + តម្លៃ & លីង Fragment' : 'Sends handle, TON price & link'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2">
                    <div className="font-bold text-[#0369A1]">
                      {isKm ? '៤. Admin ទិញ & ផ្ទេរឱ្យ' : '4. Admin Buys & Transfers'}
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {isKm ? 'ទិញតាម TON Wallet ពិត រួចផ្ទេរចូលគណនីភ្ញៀវ' : 'Bought via TON wallet & assigned'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadFragment(fragmentQuery, fragmentFilter);
            }}
            className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={fragmentQuery}
                onChange={(e) => setFragmentQuery(e.target.value)}
                placeholder={
                  isKm
                    ? 'ស្វែងរក @username លើ Fragment.com (ឧ. sakura, king)...'
                    : 'Search @username on Fragment.com...'
                }
                className="min-h-[42px] w-full rounded-xl border border-[#BAE6FD] bg-white pr-4 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFragmentFilter('sale');
                  void loadFragment(fragmentQuery, 'sale');
                }}
                className={`min-h-[42px] cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-all whitespace-nowrap ${
                  fragmentFilter === 'sale'
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-[#BAE6FD] bg-white text-[#0C4A6E]'
                }`}
              >
                {isKm ? 'លក់ភ្លាម (Sale)' : 'For Sale'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFragmentFilter('auction');
                  void loadFragment(fragmentQuery, 'auction');
                }}
                className={`min-h-[42px] cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-all whitespace-nowrap ${
                  fragmentFilter === 'auction'
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-[#BAE6FD] bg-white text-[#0C4A6E]'
                }`}
              >
                {isKm ? 'ដេញថ្លៃ (Auction)' : 'On Auction'}
              </button>
              <button
                type="submit"
                className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center rounded-xl px-4 text-xs font-bold text-white whitespace-nowrap"
              >
                {isKm ? 'ស្វែងរក' : 'Search'}
              </button>
            </div>
          </form>

          {fragmentTonUsd !== null && (
            <div className="mb-3 text-xs font-medium text-[#64748B]">
              {isKm
                ? `អត្រាប្តូរប្រាក់ TON ផ្ទាល់៖ 1 TON ≈ ${formatUsd(fragmentTonUsd)}`
                : `Live TON rate: 1 TON ≈ ${formatUsd(fragmentTonUsd)}`}
            </div>
          )}

          {fragmentLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="h-28 animate-pulse rounded-2xl border border-[#BAE6FD] bg-white/80"
                />
              ))}
            </div>
          ) : fragmentError ? (
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center text-sm text-[#991B1B]">
              <p className="font-semibold">{fragmentError}</p>
              <a
                href="https://fragment.com/usernames"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0369A1] shadow-xs"
              >
                <span>{isKm ? 'បើក Fragment.com ផ្ទាល់' : 'Open Fragment.com'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : fragmentItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center text-sm text-[#475569]">
              {isKm
                ? 'រកមិនឃើញ Username ដែលកំពុងលក់ ឬដេញថ្លៃត្រូវនឹងការស្វែងរកនេះទេ។'
                : 'No active For Sale or Auction usernames matched your search.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fragmentItems.map((item) => (
                <article
                  key={item.handle}
                  className="flex flex-col justify-between rounded-2xl border border-[#BAE6FD] bg-white p-4 shadow-[0_10px_24px_-18px_rgba(14,165,233,0.45)] transition-all hover:border-[#0EA5E9]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 font-display text-base font-extrabold text-[#0F172A]">
                        <span className="text-[#0284C7]">@</span>
                        <span>{item.handle}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] font-semibold">
                        <span
                          className={`rounded-full px-2 py-0.5 ${
                            item.status === 'on_auction'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#DCFCE7] text-[#166534]'
                          }`}
                        >
                          {item.status === 'on_auction'
                            ? isKm
                              ? 'ដេញថ្លៃ'
                              : 'Auction'
                            : isKm
                              ? 'ដាក់លក់'
                              : 'For Sale'}
                        </span>
                        {item.endsText && (
                          <span className="text-[#64748B]">{item.endsText}</span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-display text-base font-extrabold tabular-nums text-[#0369A1]">
                        {item.priceTon !== null ? `${item.priceTon.toLocaleString()} TON` : '—'}
                      </div>
                      {item.priceUsd !== null && (
                        <div className="text-[11px] font-semibold tabular-nums text-[#64748B]">
                          ≈ {formatUsd(item.priceUsd)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openOrderModal({ kind: 'fragment', item })}
                      className="btn-hd-primary inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>{isKm ? 'បញ្ជាទិញ' : 'Order'}</span>
                    </button>
                    {/^https:\/\//i.test(item.url) && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-hd-secondary inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold text-[#0369A1]"
                        aria-label={`View @${item.handle} on Fragment`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Checkout Modal: ONE verified Telegram @username + Payment required before sending order */}
      {orderTarget && !qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-xs">
          <div className="animate-qr-pop relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[26px] border border-[#BAE6FD] bg-white p-5 shadow-2xl sm:p-6">
            <button
              type="button"
              onClick={() => setOrderTarget(null)}
              aria-label="Close"
              className="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
            >
              <X className="h-4 w-4" />
            </button>

            <h2 className="pr-8 font-display text-lg font-bold text-[#0C4A6E]">
              {orderTarget.kind === 'custom_gift'
                ? isKm
                  ? `ទិញ ${orderTarget.item.title}`
                  : `Buy ${orderTarget.item.title}`
                : orderTarget.kind === 'gift'
                  ? isKm
                    ? `ទិញ Telegram Gift ${orderTarget.item.emoji}`
                    : `Buy Telegram Gift ${orderTarget.item.emoji}`
                  : isKm
                    ? `ទិញ Username @${orderTarget.item.handle}`
                    : `Buy @${orderTarget.item.handle}`}
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#64748B]">
              {orderTarget.kind === 'custom_gift'
                ? `${
                    orderTarget.item.kind === 'nft_gift'
                      ? 'NFT Gift'
                      : `${orderTarget.item.stars ?? ''} Stars`
                  } · ${formatUsd(targetPriceUsd)}`
                : orderTarget.kind === 'gift'
                  ? `${orderTarget.item.stars} Stars · ${formatUsd(targetPriceUsd)}`
                  : `${
                      orderTarget.item.priceTon !== null
                        ? `${orderTarget.item.priceTon} TON`
                        : 'Fragment Listing'
                    }${targetPriceUsd > 0 ? ` (≈ ${formatUsd(targetPriceUsd)})` : ''}`}
            </p>

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-4">
              {/* SINGLE Telegram @username field with live verification */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#0C4A6E]">
                  {orderTarget.kind === 'fragment'
                    ? isKm
                      ? 'Telegram @username របស់អ្នក (សម្រាប់ផ្ទៀងផ្ទាត់ & ផ្ទេរចូល) *'
                      : 'Your Telegram @username (to verify & transfer into) *'
                    : isKm
                      ? 'Telegram @username របស់អ្នក (ទទួល Gift & វិក្កយបត្រ) *'
                      : 'Your Telegram @username (for Gift delivery & receipt) *'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={telegramHandle}
                    onChange={(e) => {
                      setTelegramHandle(e.target.value);
                      setVerifyResult(null);
                      setOrderError(null);
                    }}
                    placeholder="@your_telegram"
                    className="min-h-[42px] flex-1 rounded-xl border border-[#7DD3FC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                  />
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void verifyTelegramHandle()}
                    className="btn-hd-secondary inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#0369A1] disabled:opacity-60"
                  >
                    {verifying ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    <span>{isKm ? 'ឆែកឈ្មោះ' : 'Verify'}</span>
                  </button>
                </div>

                {verifyResult && (
                  <div
                    className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                      verifyResult.ok
                        ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                        : 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    {verifyResult.ok && verifyResult.avatarUrl ? (
                      <SafeAvatar
                        src={verifyResult.avatarUrl}
                        telegramHandle={telegramHandle}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover"
                        fallback={null}
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      {verifyResult.ok ? (
                        <div className="flex items-center gap-1">
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{verifyResult.label}</span>
                        </div>
                      ) : (
                        <span>{verifyResult.message}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Payment method selector (must pay before order is confirmed & sent) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0C4A6E]">
                    {isKm ? 'ជ្រើសរើសវិធីទូទាត់ប្រាក់ *' : 'Choose payment method *'}
                  </span>
                  <span className="text-[11px] font-bold text-[#C9145C]">
                    {isKm ? 'បង់ប្រាក់មុន → ទើបផ្ញើជូន' : 'Pay first → Instant send'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('aba');
                      setOrderError(null);
                    }}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 transition-all ${
                      paymentMethod === 'aba'
                        ? 'border-[#0284C7] bg-[#F0F9FF] shadow-xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#BAE6FD]'
                    }`}
                  >
                    <AbaRealLogo className="h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('khqr');
                      setOrderError(null);
                    }}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 transition-all ${
                      paymentMethod === 'khqr'
                        ? 'border-[#0284C7] bg-[#F0F9FF] shadow-xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#BAE6FD]'
                    }`}
                  >
                    <KhqrRealLogo className="h-5" />
                  </button>
                </div>

                {/* Sakura Wallet option */}
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onOpenLogin?.();
                      return;
                    }
                    setPaymentMethod('wallet');
                    setOrderError(null);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition-all ${
                    paymentMethod === 'wallet' && user
                      ? 'border-[#C9145C] bg-[#FFF4F8] shadow-xs'
                      : 'border-[#E2E8F0] bg-white hover:border-[#F3C4D8]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#C9145C]" />
                    <div>
                      <div className="text-xs font-bold text-[#2A1121]">Sakura Wallet</div>
                      <div className="text-[11px] text-[#64748B]">
                        {user
                          ? isKm
                            ? `សមតុល្យ៖ ${formatUsd(walletBalance)}`
                            : `Balance: ${formatUsd(walletBalance)}`
                          : isKm
                            ? 'ចូលគណនីដើម្បីប្រើកាបូបលុយ'
                            : 'Sign in to use wallet balance'}
                      </div>
                    </div>
                  </div>
                  {user && !walletEnough && onOpenDeposit ? (
                    <span
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setOrderTarget(null);
                        onOpenDeposit();
                      }}
                      className="rounded-lg bg-[#FCE7F3] px-2.5 py-1 text-[10px] font-bold text-[#BE185D]"
                    >
                      {isKm ? 'បញ្ចូលលុយ' : 'Top Up'}
                    </span>
                  ) : paymentMethod === 'wallet' && user ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#C9145C] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : null}
                </button>
              </div>

              {orderError && (
                <p className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                  {orderError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingOrder || (paymentMethod === 'wallet' && (!user || !walletEnough))}
                className="btn-hd-primary inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {submittingOrder ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  {paymentMethod === 'wallet'
                    ? isKm
                      ? `ទូទាត់ពីកាបូប ${formatUsd(targetPriceUsd)}`
                      : `Pay ${formatUsd(targetPriceUsd)} from Wallet`
                    : isKm
                      ? `ទូទាត់ប្រាក់ ${formatUsd(targetPriceUsd)} (${paymentMethod === 'khqr' ? 'KHQR' : 'ABA'})`
                      : `Pay ${formatUsd(targetPriceUsd)} (${paymentMethod === 'khqr' ? 'KHQR' : 'ABA'})`}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Real ABA / KHQR Bakong Payment Overlay — ONLY creates & sends order after payment completes */}
      <QrPaymentOverlay
        open={Boolean(orderTarget && qrOpen && paymentMethod !== 'wallet')}
        seed={`${orderTarget?.kind ?? 'tg'}-${telegramHandle}-${targetPriceUsd}-${paymentMethod}`}
        amountText={formatUsd(targetPriceUsd)}
        merchant="Sakura TopUp"
        method={paymentMethod === 'khqr' ? 'khqr' : 'aba'}
        title={isKm ? 'ស្កេន QR ដើម្បីទូទាត់ប្រាក់' : 'Scan QR to Pay'}
        hint={
          isKm
            ? 'ទូទាត់រួច ប្រព័ន្ធនឹងផ្ញើការបញ្ជាទិញទៅ Admin Telegram Bot ភ្លាមៗ។'
            : 'Once paid, your order is sent to Admin Telegram Bot immediately.'
        }
        cancelLabel={isKm ? 'បោះបង់' : 'Cancel'}
        confirmLabel={isKm ? 'ខ្ញុំបានបង់រួចហើយ' : 'I Have Paid'}
        submitting={submittingOrder}
        isKm={isKm}
        orderDraft={khqrOrderDraft}
        onCancel={() => setQrOpen(false)}
        onConfirm={(meta) => {
          void finalizePaidOrder(meta);
        }}
      />
    </section>
  );
};
