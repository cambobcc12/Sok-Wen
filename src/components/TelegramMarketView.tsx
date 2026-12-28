import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  Info,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import {
  computeClientTonSplit,
  FALLBACK_TON_FEE_WALLET,
  FALLBACK_TON_SERVICE_FEE_PERCENT,
  formatTonAmount,
  shortenWalletAddress,
  useTonWalletState,
  type ClientTonConfig,
  type ClientTonContract,
} from '../utils/tonConnectClient';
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

  // TON Connect & live on-chain Fragment Telemint contract state
  const tonWallet = useTonWalletState();
  const [tonConfig, setTonConfig] = useState<ClientTonConfig>({
    feeWallet: FALLBACK_TON_FEE_WALLET,
    feePercent: FALLBACK_TON_SERVICE_FEE_PERCENT,
    network: '-239',
  });
  const [tonContract, setTonContract] = useState<ClientTonContract | null>(null);
  const [tonContractLoading, setTonContractLoading] = useState(false);
  const [tonContractError, setTonContractError] = useState<string | null>(null);
  const [fragmentPayMode, setFragmentPayMode] = useState<'ton' | 'fiat'>('ton');
  const [fragmentVisibleCount, setFragmentVisibleCount] = useState(60);
  const [tonTxSending, setTonTxSending] = useState(false);
  const [tonTxSubmitted, setTonTxSubmitted] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/ton/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: (ClientTonConfig & { ok?: boolean }) | null) => {
        if (cancelled || !data?.ok || !data.feeWallet) return;
        setTonConfig({
          feeWallet: data.feeWallet,
          feePercent:
            typeof data.feePercent === 'number'
              ? data.feePercent
              : FALLBACK_TON_SERVICE_FEE_PERCENT,
          network: '-239',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch real on-chain Fragment Telemint contract whenever a Fragment username detail screen opens
  useEffect(() => {
    if (!orderTarget || orderTarget.kind !== 'fragment') {
      setTonContract(null);
      setTonContractError(null);
      setTonContractLoading(false);
      setTonTxSubmitted(false);
      return;
    }
    const handle = orderTarget.item.handle;
    let cancelled = false;
    setTonContract(null);
    setTonContractError(null);
    setTonContractLoading(true);
    setTonTxSubmitted(false);
    void fetch(`/api/ton/username-contract?handle=${encodeURIComponent(handle)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          ok?: boolean;
          contract?: ClientTonContract;
          messageKm?: string;
          messageEn?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok || !data.contract) {
          setTonContract(null);
          setTonContractError(
            (isKm ? data.messageKm : data.messageEn) ??
              (isKm
                ? 'មិនទាន់រកឃើញ Smart Contract លើ TON ទេ។'
                : 'On-chain contract not found right now.'),
          );
          return;
        }
        setTonContract(data.contract);
      })
      .catch(() => {
        if (cancelled) return;
        setTonContract(null);
        setTonContractError(
          isKm
            ? 'មិនអាចភ្ជាប់ទៅ TON API បានទេនៅពេលនេះ។'
            : 'Could not reach TON API right now.',
        );
      })
      .finally(() => {
        if (!cancelled) setTonContractLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderTarget, isKm]);

  const tonSplit = useMemo(() => {
    if (!tonContract?.payableNano) return null;
    return computeClientTonSplit(tonContract.payableNano, tonConfig.feePercent);
  }, [tonContract?.payableNano, tonConfig.feePercent]);

  const tonBalanceEnough = useMemo(() => {
    if (!tonSplit || tonWallet.balanceNano === null) return null;
    try {
      return BigInt(tonWallet.balanceNano) >= BigInt(tonSplit.totalNano);
    } catch {
      return null;
    }
  }, [tonSplit, tonWallet.balanceNano]);

  const handleCopyConnectedWallet = useCallback(() => {
    if (!tonWallet.address) return;
    void navigator.clipboard?.writeText(tonWallet.address).then(() => {
      setCopiedWallet(true);
      onToast(isKm ? 'បានចម្លង TON Wallet Address!' : 'Copied TON wallet address!');
      window.setTimeout(() => setCopiedWallet(false), 1800);
    });
  }, [tonWallet.address, onToast, isKm]);

  const handleSendTonCheckout = useCallback(async () => {
    if (!orderTarget || orderTarget.kind !== 'fragment') return;
    if (!tonContract || !tonSplit) {
      setOrderError(
        isKm
          ? 'Username នេះមិនទាន់មាន Smart Contract សម្រាប់ទូទាត់ផ្ទាល់លើ TON ទេ។'
          : 'This username has no payable on-chain TON contract right now.',
      );
      return;
    }
    if (!tonWallet.connected) {
      try {
        await tonWallet.connect();
      } catch {
        setOrderError(
          isKm
            ? 'មិនអាចបើកផ្ទាំងភ្ជាប់ TON Wallet បានទេ។'
            : 'Could not open TON Wallet selector.',
        );
      }
      return;
    }
    if (tonBalanceEnough === false) {
      setOrderError(
        isKm
          ? `សមតុល្យ TON ក្នុងកាបូបមិនគ្រប់គ្រាន់ទេ (ត្រូវការ ${formatTonAmount(tonSplit.totalTon)} TON)។`
          : `Insufficient TON balance (need ${formatTonAmount(tonSplit.totalTon)} TON).`,
      );
      return;
    }

    setTonTxSending(true);
    setOrderError(null);
    try {
      const messages: Array<{ address: string; amount: string }> = [
        {
          address: tonContract.nftAddress,
          amount: tonSplit.contractAmountNano,
        },
      ];
      if (BigInt(tonSplit.feeNano) > 0n) {
        messages.push({
          address: tonConfig.feeWallet,
          amount: tonSplit.feeNano,
        });
      }

      await tonWallet.sendTransaction({
        validUntil: Math.floor(Date.now() / 1000) + 600,
        network: tonConfig.network,
        messages,
      });

      setTonTxSubmitted(true);
      onToast(
        isKm
          ? `បានផ្ញើប្រតិបត្តិការ @${orderTarget.item.handle} លើ TON Blockchain រួចរាល់!`
          : `Transaction submitted for @${orderTarget.item.handle} on TON!`,
      );
      void tonWallet.refreshBalance();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const rejected = /reject|cancel|declin|user/i.test(msg);
      setOrderError(
        rejected
          ? isKm
            ? 'អ្នកបានបោះបង់ការបញ្ជាក់នៅក្នុង TON Wallet។'
            : 'You cancelled the transaction in your TON wallet.'
          : isKm
            ? 'មិនអាចផ្ញើប្រតិបត្តិការតាម TON Wallet បានទេ។ សូមពិនិត្យកាបូប ឬសាកម្តងទៀត។'
            : 'Could not send transaction via TON Wallet. Please try again.',
      );
    } finally {
      setTonTxSending(false);
    }
  }, [orderTarget, tonContract, tonSplit, tonWallet, tonBalanceEnough, tonConfig, onToast, isKm]);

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
        setFragmentVisibleCount(60);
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
    setFragmentPayMode(target.kind === 'fragment' ? 'ton' : 'fiat');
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

  useEffect(() => {
    if (orderTarget) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [orderTarget]);

  const qrOverlayElement = (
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
  );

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

  // Full-page dedicated checkout view when a Username or Gift is selected
  if (orderTarget) {
    const isFragmentOrder = orderTarget.kind === 'fragment';
    const customGiftHydrated =
      orderTarget.kind === 'custom_gift' ? liveBackdrops[orderTarget.item.id] : undefined;
    const customGiftAnimUrl =
      orderTarget.kind === 'custom_gift'
        ? (customGiftHydrated?.fullAnimationUrl ?? orderTarget.item.animationUrl)
        : undefined;
    const customGiftThumbUrl =
      orderTarget.kind === 'custom_gift'
        ? (customGiftHydrated?.fullThumbUrl ?? orderTarget.item.thumbUrl)
        : undefined;
    const customGiftAnimFormat =
      orderTarget.kind === 'custom_gift'
        ? customGiftHydrated?.fullAnimationUrl
          ? 'tgs'
          : orderTarget.item.animationFormat
        : undefined;
    const customGiftComposite = Boolean(
      customGiftAnimUrl?.includes('.lottie.json') ||
        customGiftThumbUrl?.includes('nft.fragment.com%2Fgift%2F'),
    );

    return (
      <section
        data-testid="market-detail-page"
        className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8"
      >
        {!qrOpen && (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                data-testid="market-detail-back-btn"
                onClick={() => setOrderTarget(null)}
                className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844] dark:text-zinc-100"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>
                  {isFragmentOrder
                    ? isKm
                      ? 'ថយក្រោយទៅបញ្ជី Username'
                      : 'Back to Usernames'
                    : isKm
                      ? 'ថយក្រោយទៅបញ្ជី Gifts'
                      : 'Back to Gifts'}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-xl bg-[#FCE4EF] px-3 py-1.5 text-[#9B134C] dark:bg-pink-500/20 dark:text-pink-200">
                  {isFragmentOrder
                    ? isKm
                      ? '១. ជ្រើស Username'
                      : '1. Select Username'
                    : isKm
                      ? '១. ជ្រើស Gift'
                      : '1. Select Gift'}
                </span>
                <span className="rounded-xl bg-[#D81B68] px-3 py-1.5 text-white shadow-sm">
                  {isKm ? '២. ផ្ទៀងផ្ទាត់ & ទូទាត់' : '2. Verify & Pay'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Left Column: Full showcase card with zero truncation */}
              <div className="space-y-4 lg:col-span-5">
                {isFragmentOrder ? (
                  <div className="overflow-hidden rounded-[28px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#FFF4F8] p-5 shadow-[0_14px_34px_-20px_rgba(2,132,199,0.35)] sm:p-6 dark:border-sky-500/30 dark:from-[#132030] dark:via-[#171722] dark:to-[#1e1522]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-[11px] font-bold text-[#0369A1] dark:bg-sky-500/20 dark:text-sky-300">
                        <TelegramLogoSvg className="h-4 w-4" />
                        <span>Fragment Collectible</span>
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          orderTarget.item.status === 'on_auction'
                            ? 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-[#DCFCE7] text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300'
                        }`}
                      >
                        {orderTarget.item.status === 'on_auction'
                          ? isKm
                            ? 'កំពុងដេញថ្លៃ'
                            : 'On Auction'
                          : isKm
                            ? 'កំពុងដាក់លក់'
                            : 'For Sale'}
                      </span>
                    </div>

                    <div className="mt-6 rounded-2xl border border-[#BAE6FD] bg-white/90 p-5 text-center shadow-xs dark:border-sky-500/25 dark:bg-[#11131c]">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-zinc-400">
                        Telegram @username
                      </div>
                      <h1
                        data-testid="market-detail-handle"
                        className="mt-2 font-display text-2xl font-extrabold leading-snug text-[#0F172A] break-all sm:text-3xl dark:text-zinc-100"
                      >
                        <span className="text-[#0284C7] dark:text-sky-400">@</span>
                        {orderTarget.item.handle}
                      </h1>
                      {orderTarget.item.endsText && (
                        <p className="mt-2 text-xs font-semibold text-[#64748B] dark:text-zinc-400">
                          {orderTarget.item.endsText}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl border border-[#BAE6FD]/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#191922]">
                        <div className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
                          {tonContract?.payableTon
                            ? tonContract.isFixedPrice
                              ? isKm
                                ? 'តម្លៃទិញភ្លាម (On-Chain)'
                                : 'Buy Now (On-Chain)'
                              : isKm
                                ? 'ដេញថ្លៃអប្បបរមា (On-Chain)'
                                : 'Min Bid (On-Chain)'
                            : isKm
                              ? 'តម្លៃ TON ផ្ទាល់'
                              : 'Live TON Price'}
                        </div>
                        <div className="mt-1 font-display text-lg font-extrabold tabular-nums text-[#0369A1] dark:text-sky-300">
                          {tonContract?.payableTon
                            ? `${formatTonAmount(tonContract.payableTon)} TON`
                            : orderTarget.item.priceTon !== null
                              ? `${orderTarget.item.priceTon.toLocaleString()} TON`
                              : '—'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#F3C4D8] bg-white p-3.5 dark:border-white/10 dark:bg-[#191922]">
                        <div className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
                          {isKm ? 'តម្លៃប៉ាន់ស្មាន USD' : 'Estimated USD'}
                        </div>
                        <div className="mt-1 font-display text-lg font-extrabold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
                          {tonContract?.payableTon && fragmentTonUsd
                            ? formatUsd(tonContract.payableTon * fragmentTonUsd)
                            : targetPriceUsd > 0
                              ? formatUsd(targetPriceUsd)
                              : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Verified on-chain NFT status strip */}
                    <div className="mt-3 rounded-2xl border border-[#BAE6FD]/80 bg-white p-3 text-[11px] dark:border-white/10 dark:bg-[#191922]">
                      {tonContractLoading ? (
                        <div className="flex items-center gap-2 text-[#475569] dark:text-zinc-300">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7] dark:text-sky-400" />
                          <span>
                            {isKm
                              ? 'កំពុងផ្ទៀងផ្ទាត់ Smart Contract លើ TON...'
                              : 'Verifying on-chain TON smart contract...'}
                          </span>
                        </div>
                      ) : tonContract ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-bold text-[#15803D] dark:text-emerald-300">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>
                                {isKm
                                  ? 'ផ្ទៀងផ្ទាត់ Fragment Contract ពិត'
                                  : 'Verified Fragment Contract'}
                              </span>
                            </span>
                            <a
                              href={tonContract.tonviewerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#0284C7] hover:underline dark:text-sky-300"
                            >
                              <span>{shortenWalletAddress(tonContract.nftAddress, 6, 4)}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          {tonContract.currentBidTon !== null && (
                            <div className="flex items-center justify-between text-[#475569] dark:text-zinc-400">
                              <span>{isKm ? 'ដេញថ្លៃបច្ចុប្បន្ន' : 'Current bid'}</span>
                              <span className="font-mono font-bold text-[#0F172A] dark:text-zinc-200">
                                {formatTonAmount(tonContract.currentBidTon)} TON
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[#64748B] dark:text-zinc-400">
                          {tonContractError ??
                            (isKm
                              ? 'មិនទាន់មានទិន្នន័យ On-Chain Contract ទេ'
                              : 'On-chain contract info unavailable')}
                        </div>
                      )}
                    </div>

                    {/^https:\/\//i.test(orderTarget.item.url) && (
                      <a
                        href={orderTarget.item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-hd-secondary mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-[#0369A1] dark:text-sky-300"
                      >
                        <ExternalLink className="h-4 w-4 shrink-0" />
                        <span>{isKm ? 'មើលផ្ទាល់នៅលើ Fragment.com' : 'View Directly on Fragment.com'}</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-[28px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#FFF4F8] p-5 shadow-[0_14px_34px_-20px_rgba(2,132,199,0.35)] sm:p-6 dark:border-sky-500/30 dark:from-[#132030] dark:via-[#171722] dark:to-[#1e1522]">
                    {orderTarget.kind === 'custom_gift' ? (
                      <TelegramGiftBackdrop
                        centerColor={
                          customGiftComposite
                            ? null
                            : (orderTarget.item.backdropCenterColor ??
                              customGiftHydrated?.backdropCenterColor)
                        }
                        edgeColor={
                          customGiftComposite
                            ? null
                            : (orderTarget.item.backdropEdgeColor ??
                              customGiftHydrated?.backdropEdgeColor)
                        }
                        patternColor={
                          orderTarget.item.backdropPatternColor ??
                          customGiftHydrated?.backdropPatternColor
                        }
                        patternUrl={
                          orderTarget.item.backdropPatternUrl ??
                          customGiftHydrated?.backdropPatternUrl
                        }
                        className={`mx-auto aspect-square w-full max-w-[260px] rounded-2xl ${
                          customGiftComposite ? 'p-0' : 'p-5'
                        }`}
                      >
                        <TelegramGiftMedia
                          animationUrl={customGiftAnimUrl}
                          animationFormat={customGiftAnimFormat}
                          thumbUrl={customGiftThumbUrl}
                          emoji={orderTarget.item.emoji}
                          alt={orderTarget.item.title}
                        />
                      </TelegramGiftBackdrop>
                    ) : (
                      <div className="mx-auto flex aspect-square w-full max-w-[240px] items-center justify-center rounded-2xl bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE]/55 to-[#FFF4F8] p-5 dark:from-[#15283d] dark:via-[#182235] dark:to-[#241724]">
                        <TelegramGiftMedia
                          animationUrl={orderTarget.item.animationUrl}
                          animationFormat={orderTarget.item.animationFormat}
                          thumbUrl={orderTarget.item.thumbUrl}
                          emoji={orderTarget.item.emoji}
                          alt={orderTarget.item.emoji}
                        />
                      </div>
                    )}

                    <div className="mt-5 text-center">
                      <h1 className="font-display text-2xl font-extrabold text-[#0F172A] break-words dark:text-zinc-100">
                        {orderTarget.kind === 'custom_gift'
                          ? orderTarget.item.title
                          : `Telegram Gift ${orderTarget.item.emoji}`}
                      </h1>
                      {orderTarget.kind === 'custom_gift' && orderTarget.item.attributes && (
                        <p className="mt-1 text-xs text-[#64748B] dark:text-zinc-400">
                          {orderTarget.item.attributes}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                        {((orderTarget.kind === 'custom_gift' &&
                          typeof orderTarget.item.stars === 'number' &&
                          orderTarget.item.stars > 0) ||
                          orderTarget.kind === 'gift') && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEFCE8] px-3 py-1 font-display text-sm font-bold text-[#854D0E] dark:bg-amber-500/20 dark:text-amber-300">
                            <Star className="h-4 w-4 fill-[#FACC15] text-[#EAB308]" />
                            <span>
                              {orderTarget.kind === 'custom_gift'
                                ? orderTarget.item.stars
                                : orderTarget.item.stars}{' '}
                              Stars
                            </span>
                          </span>
                        )}
                        <span className="font-display text-2xl font-extrabold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
                          {formatUsd(targetPriceUsd)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 text-xs leading-relaxed text-[#0C4A6E] dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-200">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-sky-400" />
                    <p>
                      {isFragmentOrder
                        ? fragmentPayMode === 'ton'
                          ? isKm
                            ? 'ដឹកជញ្ជូនអូតូ ១០០% (On-Chain)៖ ពេលទិញភ្លាម ឬដេញថ្លៃឈ្នះ Fragment Smart Contract នឹងផ្ទេរ NFT Username ចូលកាបូប TON របស់អ្នកទិញដោយស្វ័យប្រវត្តិ (មិនបាច់ Admin ផ្ញើដោយដៃទេ)។ ប្រសិនបើមានអ្នកដេញថ្លៃខ្ពស់ជាង លុយ TON នឹងបង្វិលសងអ្នកទិញវិញអូតូ!'
                            : '100% Automatic On-Chain Delivery: When your buy-now or auction bid wins, Fragment smart contract transfers the NFT username directly to your TON wallet automatically (no manual admin work). Outbid funds are refunded automatically.'
                          : isKm
                            ? 'បើបង់តាម ABA / KHQR ជាលុយ USD Admin នឹងជួយទិញតាម TON Wallet រួចផ្ទេរជូនអ្នកដោយដៃ។ បើចង់បានអូតូ ១០០% សូមជ្រើស «TON Wallet ផ្ទាល់»។'
                            : 'ABA / KHQR orders are fulfilled manually by our Admin via TON wallet. Choose TON Connect for 100% automatic on-chain delivery.'
                        : isKm
                          ? 'ក្រោយទូទាត់ប្រាក់រួច ប្រព័ន្ធនឹងផ្ញើ Gift ID & @username របស់អ្នកទៅកាន់ Admin Telegram Bot ភ្លាមៗ។'
                          : 'Once paid, your exact Gift ID and @username are sent straight to our Admin Telegram Bot.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Column: TON Connect direct checkout + Assisted ABA/KHQR checkout */}
              <div className="rounded-[28px] border border-[#BAE6FD] bg-white p-5 shadow-[0_14px_34px_-20px_rgba(2,132,199,0.28)] sm:p-7 lg:col-span-7 dark:border-white/10 dark:bg-[#14141b]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-bold text-[#0C4A6E] dark:text-zinc-100">
                    {isKm ? 'ទូទាត់ & ផ្ទៀងផ្ទាត់គណនី' : 'Checkout & Account Verification'}
                  </h2>

                  {isFragmentOrder && (
                    <div
                      data-testid="fragment-pay-mode-tabs"
                      className="inline-flex rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-1 dark:border-sky-500/30 dark:bg-[#111b28]"
                    >
                      <button
                        type="button"
                        data-testid="fragment-mode-ton"
                        onClick={() => {
                          setFragmentPayMode('ton');
                          setOrderError(null);
                        }}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                          fragmentPayMode === 'ton'
                            ? 'bg-[#0284C7] text-white shadow-xs'
                            : 'text-[#0C4A6E] hover:bg-white/60 dark:text-sky-200 dark:hover:bg-white/10'
                        }`}
                      >
                        {isKm ? 'TON Wallet ផ្ទាល់' : 'TON Connect'}
                      </button>
                      <button
                        type="button"
                        data-testid="fragment-mode-fiat"
                        onClick={() => {
                          setFragmentPayMode('fiat');
                          setOrderError(null);
                        }}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                          fragmentPayMode === 'fiat'
                            ? 'bg-[#D81B68] text-white shadow-xs'
                            : 'text-[#0C4A6E] hover:bg-white/60 dark:text-sky-200 dark:hover:bg-white/10'
                        }`}
                      >
                        ABA / KHQR
                      </button>
                    </div>
                  )}
                </div>

                {isFragmentOrder && fragmentPayMode === 'ton' ? (
                  <div data-testid="ton-checkout-panel" className="mt-5 space-y-4">
                    {/* Connected Telegram / TON Wallet Card */}
                    <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 dark:border-sky-500/30 dark:bg-[#111d2c]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0284C7] text-white">
                            <Wallet className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0C4A6E] dark:text-sky-200">
                              {tonWallet.connected
                                ? tonWallet.walletName
                                : isKm
                                  ? 'My TON Wallet (Telegram / Tonkeeper)'
                                  : 'My TON Wallet (Telegram / Tonkeeper)'}
                            </div>
                            <div className="font-mono text-xs text-[#475569] break-all dark:text-zinc-300">
                              {tonWallet.connected
                                ? tonWallet.shortAddress
                                : isKm
                                  ? 'មិនទាន់ភ្ជាប់កាបូបលុយទេ'
                                  : 'No wallet connected'}
                            </div>
                          </div>
                        </div>

                        {tonWallet.connected ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void tonWallet.refreshBalance()}
                              className="btn-hd-secondary inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-bold text-[#0369A1] dark:text-sky-200"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${tonWallet.balanceLoading ? 'animate-spin' : ''}`}
                              />
                              <span>
                                {tonWallet.balanceTon !== null
                                  ? `${formatTonAmount(tonWallet.balanceTon)} TON`
                                  : '—'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void tonWallet.disconnect()}
                              aria-label="Disconnect TON Wallet"
                              className="btn-glass-top inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-bold text-[#B91C1C] dark:text-red-300"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              <span>{isKm ? 'ផ្ដាច់' : 'Disconnect'}</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid="ton-connect-detail-btn"
                            onClick={() => void tonWallet.connect()}
                            className="btn-hd-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
                          >
                            <Wallet className="h-4 w-4" />
                            <span>{isKm ? 'ភ្ជាប់ TON Wallet' : 'Connect TON Wallet'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Transparent on-chain fee split breakdown */}
                    {tonContractLoading ? (
                      <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:border-white/10 dark:bg-[#191922] dark:text-zinc-300">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-sky-400" />
                        <span>
                          {isKm
                            ? 'កំពុងអានតម្លៃពិតពី Fragment Smart Contract...'
                            : 'Reading live price from Fragment smart contract...'}
                        </span>
                      </div>
                    ) : tonContract && tonSplit ? (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs dark:border-white/10 dark:bg-[#191922]">
                        <div className="mb-2 flex items-center justify-between gap-2 font-bold text-[#0F172A] dark:text-zinc-100">
                          <span className="min-w-0">
                            {isKm
                              ? 'ការបែងចែកទឹកប្រាក់ដោយតម្លាភាព (On-Chain Split)'
                              : 'Transparent On-Chain Split'}
                          </span>
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300">
                            {isKm ? '១ ចុចបញ្ជាក់' : '1 Approval'}
                          </span>
                        </div>

                        <div className="space-y-2 border-t border-[#E2E8F0] pt-2.5 dark:border-zinc-800">
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 text-[#475569] dark:text-zinc-400">
                              {isKm
                                ? '១. ផ្ញើទៅ Fragment Contract (តម្លៃដើម)'
                                : '1. To Fragment Contract (Base Price)'}
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-mono font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                              {formatTonAmount(tonSplit.baseTon)} TON
                            </span>
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0 text-[#475569] dark:text-zinc-400">
                              {isKm
                                ? 'បម្រុង Gas Network (សល់នឹងបង្វិលសងវិញ)'
                                : 'Network Gas Buffer (excess auto-refunded)'}
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-mono font-bold tabular-nums text-[#64748B] dark:text-zinc-300">
                              +{formatTonAmount(tonSplit.gasBufferTon)} TON
                            </span>
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 text-[#475569] dark:text-zinc-400">
                              <div>
                                {isKm
                                  ? `២. ថ្លៃសេវា (${tonSplit.feePercent}%)`
                                  : `2. Service Fee (${tonSplit.feePercent}%)`}
                              </div>
                              <div className="font-mono text-[10px] text-[#64748B] dark:text-zinc-500">
                                → {shortenWalletAddress(tonConfig.feeWallet, 6, 5)}
                              </div>
                            </div>
                            <span className="shrink-0 whitespace-nowrap font-mono font-bold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
                              +{formatTonAmount(tonSplit.feeTon)} TON
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 dark:border-zinc-800">
                            <span className="shrink-0 text-sm font-bold text-[#0F172A] dark:text-zinc-100">
                              {isKm ? 'សរុបត្រូវបង់' : 'Total Due'}
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-display text-xl font-extrabold tabular-nums text-[#0369A1] sm:text-2xl dark:text-sky-300">
                              {formatTonAmount(tonSplit.totalTon)} TON
                            </span>
                          </div>
                        </div>

                        {tonWallet.connected && tonBalanceEnough === false && (
                          <p className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] font-semibold text-[#92400E] dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
                            {isKm
                              ? `សមតុល្យ TON ក្នុងកាបូបអ្នកមាន ${formatTonAmount(tonWallet.balanceTon ?? 0)} TON — មិនគ្រប់គ្រាន់សម្រាប់ ${formatTonAmount(tonSplit.totalTon)} TON ទេ។`
                              : `Your wallet has ${formatTonAmount(tonWallet.balanceTon ?? 0)} TON — not enough for ${formatTonAmount(tonSplit.totalTon)} TON.`}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E] dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200">
                        {isKm
                          ? 'Username នេះមិនទាន់មានការដាក់លក់/ដេញថ្លៃសកម្មនៅលើ Smart Contract TON ទេ។ សូមជ្រើស ABA / KHQR ឬមើលផ្ទាល់នៅលើ Fragment.com។'
                          : 'This username does not have an active payable on-chain auction right now. Use ABA / KHQR or check Fragment.com directly.'}
                      </div>
                    )}

                    {tonTxSubmitted && (
                      <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-xs font-semibold text-[#166534] dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200">
                        {isKm
                          ? 'បានផ្ញើប្រតិបត្តិការទៅ TON Blockchain រួចរាល់! សូមពិនិត្យស្ថានភាពក្នុង Telegram Wallet / Tonkeeper ឬ Tonviewer របស់អ្នក។'
                          : 'Transaction submitted to TON Blockchain! Check your wallet or Tonviewer for confirmation.'}
                      </div>
                    )}

                    {orderError && (
                      <p className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#B91C1C] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
                        {orderError}
                      </p>
                    )}

                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setOrderTarget(null)}
                        className="btn-glass-top inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-[#7D1844] sm:w-auto dark:text-zinc-100"
                      >
                        <ArrowLeft className="h-4 w-4 shrink-0" />
                        <span>{isKm ? 'ថយក្រោយ' : 'Back'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="ton-pay-submit-btn"
                        disabled={
                          tonTxSending ||
                          tonContractLoading ||
                          (tonWallet.connected && (!tonContract || !tonSplit || tonBalanceEnough === false))
                        }
                        onClick={() => void handleSendTonCheckout()}
                        className="btn-hd-primary inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {tonTxSending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Wallet className="h-4 w-4 shrink-0" />
                        )}
                        <span>
                          {!tonWallet.connected
                            ? isKm
                              ? 'ភ្ជាប់ TON Wallet ដើម្បីទូទាត់'
                              : 'Connect TON Wallet to Pay'
                            : tonSplit
                              ? isKm
                                ? `បញ្ជាក់ទូទាត់ ${formatTonAmount(tonSplit.totalTon)} TON`
                                : `Confirm Pay ${formatTonAmount(tonSplit.totalTon)} TON`
                              : isKm
                                ? 'មិនអាចទូទាត់ On-Chain បានទេ'
                                : 'Unavailable On-Chain'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                <form onSubmit={handleSubmitOrder} className="mt-5 space-y-5">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#0C4A6E] dark:text-zinc-200">
                      {isFragmentOrder
                        ? isKm
                          ? 'Telegram @username របស់អ្នក (សម្រាប់ផ្ទៀងផ្ទាត់ & ផ្ទេរចូល) *'
                          : 'Your Telegram @username (to verify & transfer into) *'
                        : isKm
                          ? 'Telegram @username របស់អ្នក (ទទួល Gift & វិក្កយបត្រ) *'
                          : 'Your Telegram @username (for Gift delivery & receipt) *'}
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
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
                        className="min-h-[46px] min-w-0 flex-1 rounded-2xl border border-[#7DD3FC] bg-[#F8FDFF] px-4 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#64748B] focus:border-[#0284C7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 dark:border-sky-500/35 dark:bg-[#191922] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-sky-400 dark:focus:bg-[#1d202b]"
                      />
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => void verifyTelegramHandle()}
                        className="btn-hd-secondary inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-bold text-[#0369A1] whitespace-nowrap disabled:opacity-60 dark:text-sky-300"
                      >
                        {verifying ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" />
                        )}
                        <span>{isKm ? 'ឆែកឈ្មោះ' : 'Verify'}</span>
                      </button>
                    </div>

                    {verifyResult && (
                      <div
                        className={`mt-2.5 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
                          verifyResult.ok
                            ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200'
                            : 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-500/35 dark:bg-amber-950/35 dark:text-amber-200'
                        }`}
                      >
                        {verifyResult.ok && verifyResult.avatarUrl ? (
                          <SafeAvatar
                            src={verifyResult.avatarUrl}
                            telegramHandle={telegramHandle}
                            alt=""
                            className="h-7 w-7 shrink-0 rounded-full object-cover"
                            fallback={null}
                          />
                        ) : null}
                        <div className="min-w-0 flex-1 break-words">
                          {verifyResult.ok ? (
                            <div className="flex items-center gap-1.5">
                              <Check className="h-4 w-4 shrink-0" />
                              <span className="break-all">{verifyResult.label}</span>
                            </div>
                          ) : (
                            <span>{verifyResult.message}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Payment method selector */}
                  <div className="space-y-3 border-t border-[#E2E8F0] pt-5 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0C4A6E] dark:text-zinc-200">
                        {isKm ? 'ជ្រើសរើសវិធីទូទាត់ប្រាក់ *' : 'Choose payment method *'}
                      </span>
                      <span className="text-[11px] font-bold text-[#C9145C] dark:text-[#ff70ab]">
                        {isKm ? 'បង់ប្រាក់មុន → ទើបដំណើរការ' : 'Pay first → Process order'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('aba');
                          setOrderError(null);
                        }}
                        className={`flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-3 transition-all ${
                          paymentMethod === 'aba'
                            ? 'border-[#0284C7] bg-[#F0F9FF] shadow-xs dark:border-sky-400 dark:bg-sky-950/40'
                            : 'border-[#E2E8F0] bg-white hover:border-[#BAE6FD] dark:border-white/10 dark:bg-[#191922] dark:hover:border-sky-500/40'
                        }`}
                      >
                        <AbaRealLogo className="h-6" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('khqr');
                          setOrderError(null);
                        }}
                        className={`flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-3 transition-all ${
                          paymentMethod === 'khqr'
                            ? 'border-[#0284C7] bg-[#F0F9FF] shadow-xs dark:border-sky-400 dark:bg-sky-950/40'
                            : 'border-[#E2E8F0] bg-white hover:border-[#BAE6FD] dark:border-white/10 dark:bg-[#191922] dark:hover:border-sky-500/40'
                        }`}
                      >
                        <KhqrRealLogo className="h-6" />
                      </button>
                    </div>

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
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all ${
                        paymentMethod === 'wallet' && user
                          ? 'border-[#C9145C] bg-[#FFF4F8] shadow-xs dark:border-[#ff4d94] dark:bg-[#2d1624]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#F3C4D8] dark:border-white/10 dark:bg-[#191922] dark:hover:border-pink-500/40'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Wallet className="h-5 w-5 shrink-0 text-[#C9145C] dark:text-[#ff70ab]" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#2A1121] dark:text-zinc-100">
                            Sakura Wallet
                          </div>
                          <div className="text-xs text-[#64748B] dark:text-zinc-400">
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
                          className="shrink-0 rounded-xl bg-[#FCE7F3] px-3 py-1.5 text-[11px] font-bold text-[#BE185D] dark:bg-pink-500/20 dark:text-pink-200"
                        >
                          {isKm ? 'បញ្ចូលលុយ' : 'Top Up'}
                        </span>
                      ) : paymentMethod === 'wallet' && user ? (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C9145C] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      ) : null}
                    </button>
                  </div>

                  {/* Summary box */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs dark:border-white/10 dark:bg-[#191922]">
                    <div className="flex items-start justify-between gap-3 py-1">
                      <span className="shrink-0 text-[#64748B] dark:text-zinc-400">
                        {isKm ? 'ទំនិញ' : 'Item'}
                      </span>
                      <span className="text-right font-mono font-bold text-[#0F172A] break-all dark:text-zinc-100">
                        {isFragmentOrder
                          ? `@${orderTarget.item.handle}`
                          : orderTarget.kind === 'custom_gift'
                            ? orderTarget.item.title
                            : `Gift ${orderTarget.item.emoji}`}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 dark:border-zinc-800">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-zinc-100">
                        {isKm ? 'សរុបត្រូវបង់' : 'Total Due'}
                      </span>
                      <span className="font-display text-2xl font-extrabold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
                        {formatUsd(targetPriceUsd)}
                      </span>
                    </div>
                  </div>

                  {orderError && (
                    <p className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#B91C1C] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
                      {orderError}
                    </p>
                  )}

                  <div className="flex flex-col-reverse gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setOrderTarget(null)}
                      className="btn-glass-top inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-[#7D1844] sm:w-auto dark:text-zinc-100"
                    >
                      <ArrowLeft className="h-4 w-4 shrink-0" />
                      <span>{isKm ? 'ថយក្រោយ' : 'Back'}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={
                        submittingOrder ||
                        (paymentMethod === 'wallet' && (!user || !walletEnough))
                      }
                      className="btn-hd-primary inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white disabled:opacity-60"
                    >
                      {submittingOrder ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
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
                  </div>
                </form>
                )}
              </div>
            </div>
          </>
        )}

        {qrOverlayElement}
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
          className="btn-glass-top inline-flex min-h-[42px] w-fit cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-[#7D1844] dark:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isKm ? 'ត្រឡប់ទៅទំព័រដើម' : 'Back to Store'}</span>
        </button>

        {/* Sub-tab switcher: Telegram Live Gifts vs Fragment Usernames */}
        <div className="inline-flex w-fit items-center gap-1 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-1 dark:border-sky-500/30 dark:bg-[#131d29]">
          <button
            type="button"
            onClick={() => setTab('gifts')}
            className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-all whitespace-nowrap ${
              tab === 'gifts'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-sm'
                : 'text-[#0C4A6E] hover:bg-white/75 dark:text-sky-200 dark:hover:bg-white/10'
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
                : 'text-[#0C4A6E] hover:bg-white/75 dark:text-sky-200 dark:hover:bg-white/10'
            }`}
          >
            <AtSign className="h-3.5 w-3.5" />
            <span>{isKm ? 'Fragment Usernames' : 'Fragment Usernames'}</span>
          </button>
        </div>
      </div>

      {/* Hero banner */}
      <div className="mb-6 overflow-hidden rounded-[26px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#FFF4F8] p-5 shadow-[0_14px_34px_-18px_rgba(14,165,233,0.32)] sm:p-6 dark:border-sky-500/30 dark:from-[#122030] dark:via-[#171722] dark:to-[#1f1522]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#0369A1] text-white shadow-sm">
              <TelegramLogoSvg className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#0C4A6E] sm:text-2xl dark:text-zinc-100">
                {tab === 'gifts'
                  ? isKm
                    ? 'Telegram Gifts (ទាញផ្ទាល់ពី Telegram)'
                    : 'Live Telegram Gifts'
                  : isKm
                    ? 'Fragment.com Collectible Usernames'
                    : 'Fragment.com Collectible Usernames'}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm dark:text-zinc-300">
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
            className="btn-hd-secondary inline-flex min-h-[40px] w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#0C4A6E] dark:text-sky-200"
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
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-[#0C4A6E] dark:text-sky-200">
                <Sparkles className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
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
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#7DD3FC] bg-white p-3.5 shadow-[0_12px_28px_-16px_rgba(2,132,199,0.45)] transition-all hover:-translate-y-0.5 hover:border-[#0284C7] dark:border-sky-500/40 dark:bg-[#191922] dark:hover:border-sky-400"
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

                      <div className="mt-2.5 line-clamp-1 font-display text-xs font-bold text-[#0C4A6E] dark:text-zinc-100">
                        {gift.title}
                      </div>

                      {gift.attributes && (
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-[#64748B] dark:text-zinc-400">
                          {gift.attributes}
                        </p>
                      )}

                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        {typeof gift.stars === 'number' && gift.stars > 0 ? (
                          <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-[#0C4A6E] dark:text-zinc-200">
                            <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]" />
                            <span>{gift.stars}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-[#0284C7] dark:text-sky-400">
                            {isKm ? 'Collectible' : 'Collectible'}
                          </span>
                        )}
                        <span className="font-display text-sm font-extrabold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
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
                          className="btn-hd-secondary inline-flex min-h-[38px] w-9 items-center justify-center rounded-xl text-[#0369A1] dark:text-sky-300"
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
              <div className="mb-3 flex items-center justify-between gap-2 text-xs font-bold text-[#475569] dark:text-zinc-300">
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
                    className="h-52 animate-pulse rounded-2xl border border-[#BAE6FD] bg-white/80 dark:border-white/10 dark:bg-[#191922]"
                  />
                ))}
              </div>
            ) : giftsError ? (
              activeCustomGifts.length === 0 ? (
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center text-sm text-[#991B1B] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
                  <p className="font-semibold">{giftsError}</p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-xs text-[#0C4A6E] dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-200">
                  {giftsError}
                </div>
              )
            ) : gifts.length === 0 ? (
              activeCustomGifts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center text-sm text-[#475569] dark:border-white/15 dark:bg-[#191922] dark:text-zinc-400">
                  {isKm
                    ? 'មិនមាន Telegram Gift ណាកំពុងដាក់លក់នៅពេលនេះទេ។'
                    : 'No Telegram Gifts are currently available.'}
                </div>
              ) : null
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-zinc-400">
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
                      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#BAE6FD] bg-white p-3.5 shadow-[0_10px_24px_-16px_rgba(14,165,233,0.42)] transition-all hover:-translate-y-0.5 hover:border-[#38BDF8] dark:border-sky-500/30 dark:bg-[#191922] dark:hover:border-sky-400"
                    >
                      <div>
                        <div className="relative flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE]/55 to-[#FFF4F8] p-3 dark:from-[#15283d] dark:via-[#182235] dark:to-[#241724]">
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
                          <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-[#0C4A6E] dark:text-zinc-200">
                            <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]" />
                            <span>{gift.stars}</span>
                          </span>
                          <span className="font-display text-sm font-extrabold tabular-nums text-[#C9145C] dark:text-[#ff70ab]">
                            {formatUsd(gift.priceUsd)}
                          </span>
                        </div>

                        {gift.upgradeStars !== null && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#0284C7] dark:text-sky-400">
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
          {/* Clear Khmer/English explanation of safe assisted purchasing & Telegram Bot limits */}
          <div className="mb-5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 text-xs text-[#0C4A6E] sm:p-5 dark:border-sky-500/30 dark:bg-[#111e2d] dark:text-sky-100">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-sky-400" />
              <div className="space-y-2 leading-relaxed">
                <p className="font-bold">
                  {isKm
                    ? 'របៀបទិញ Fragment @username ឱ្យងាយស្រួល & សុវត្ថិភាព (មិនប៉ះពាល់ដល់ Fragment.com)'
                    : 'How Fragment @username buying works safely (Assisted Order)'}
                </p>
                <p className="text-[#334155] dark:text-zinc-300">
                  {isKm
                    ? 'Username លើ Fragment.com ជា NFT លើ TON Blockchain (ទិញលក់ដោយ TON)។ ឥឡូវអ្នកអាចភ្ជាប់ Telegram Wallet / Tonkeeper តាម TON Connect ដើម្បីទូទាត់/ដេញថ្លៃផ្ទាល់លើ Smart Contract (កាត់សេវាតម្លាភាព) ឬជ្រើស ABA / KHQR ឱ្យ Admin ជួយទិញ៖'
                    : 'Fragment usernames are TON blockchain NFTs (traded in TON). Connect your Telegram Wallet / Tonkeeper via TON Connect to pay/bid on-chain with a transparent fee split, or use ABA / KHQR for an assisted order:'}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2 dark:border-sky-500/25 dark:bg-[#171c28]">
                    <div className="font-bold text-[#0369A1] dark:text-sky-300">
                      {isKm ? '១. ជ្រើស @username' : '1. Pick @username'}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-zinc-400">
                      {isKm ? 'ចុចបើកផ្ទាំងធំមើល Contract ពិត' : 'Open full page to check contract'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2 dark:border-sky-500/25 dark:bg-[#171c28]">
                    <div className="font-bold text-[#0369A1] dark:text-sky-300">
                      {isKm ? '២. ភ្ជាប់ TON Wallet' : '2. Connect TON Wallet'}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-zinc-400">
                      {isKm ? 'Telegram Wallet ឬ Tonkeeper' : 'Telegram Wallet or Tonkeeper'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2 dark:border-sky-500/25 dark:bg-[#171c28]">
                    <div className="font-bold text-[#0369A1] dark:text-sky-300">
                      {isKm ? '៣. កាត់សេវាតម្លាភាព' : '3. Transparent Fee'}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-zinc-400">
                      {isKm
                        ? `តម្លៃដើម → Fragment · +${tonConfig.feePercent}% សេវា`
                        : `Base → Fragment · +${tonConfig.feePercent}% fee`}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#BAE6FD]/80 bg-white px-3 py-2 dark:border-sky-500/25 dark:bg-[#171c28]">
                    <div className="font-bold text-[#0369A1] dark:text-sky-300">
                      {isKm ? '៤. ឬបង់ ABA / KHQR' : '4. Or Pay ABA / KHQR'}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-zinc-400">
                      {isKm ? 'Admin ជួយទិញ & ផ្ទេរឱ្យដោយសុវត្ថិភាព' : 'Safe assisted order via Admin'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* My TON Wallet (TON Connect) panel matching Fragment-style wallet connection */}
          <div
            data-testid="ton-wallet-bar"
            className="mb-5 rounded-2xl border border-[#BAE6FD] bg-white p-4 shadow-[0_10px_24px_-18px_rgba(2,132,199,0.35)] dark:border-sky-500/30 dark:bg-[#151822]"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] text-white shadow-xs">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-[#0C4A6E] dark:text-zinc-100">
                      My TON Wallet
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        tonWallet.connected
                          ? 'bg-[#DCFCE7] text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-[#E2E8F0] text-[#475569] dark:bg-zinc-700/70 dark:text-zinc-300'
                      }`}
                    >
                      {tonWallet.connected
                        ? tonWallet.walletName
                        : isKm
                          ? 'មិនទាន់ភ្ជាប់'
                          : 'Not connected'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569] dark:text-zinc-400">
                    {tonWallet.connected ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-[#0F172A] dark:text-zinc-200">
                          {tonWallet.shortAddress}
                        </span>
                        <span className="font-bold text-[#0369A1] dark:text-sky-300">
                          {tonWallet.balanceLoading
                            ? '...'
                            : tonWallet.balanceTon !== null
                              ? `${formatTonAmount(tonWallet.balanceTon)} TON`
                              : '— TON'}
                        </span>
                      </div>
                    ) : isKm ? (
                      `ភ្ជាប់ Telegram Wallet / Tonkeeper ដើម្បីទូទាត់ផ្ទាល់លើ TON (ថ្លៃសេវា ${tonConfig.feePercent}%)`
                    ) : (
                      `Connect Telegram Wallet / Tonkeeper to pay on-chain (${tonConfig.feePercent}% service fee)`
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tonWallet.connected ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyConnectedWallet}
                      className="btn-hd-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#0369A1] dark:text-sky-200"
                    >
                      {copiedWallet ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{isKm ? 'ចម្លង' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void tonWallet.refreshBalance()}
                      className="btn-hd-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#0369A1] dark:text-sky-200"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${tonWallet.balanceLoading ? 'animate-spin' : ''}`}
                      />
                      <span>{isKm ? 'អាប់ដេត' : 'Refresh'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void tonWallet.disconnect()}
                      className="btn-glass-top inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#B91C1C] dark:text-red-300"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{isKm ? 'ផ្ដាច់' : 'Disconnect'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="ton-connect-bar-btn"
                    onClick={() => void tonWallet.connect()}
                    className="btn-hd-primary inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-bold text-white"
                  >
                    <Wallet className="h-4 w-4" />
                    <span>{isKm ? 'ភ្ជាប់ TON Wallet' : 'Connect TON Wallet'}</span>
                  </button>
                )}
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
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-zinc-400" />
              <input
                type="text"
                value={fragmentQuery}
                onChange={(e) => setFragmentQuery(e.target.value)}
                placeholder={
                  isKm
                    ? 'ស្វែងរក @username លើ Fragment.com (ឧ. sakura, king)...'
                    : 'Search @username on Fragment.com...'
                }
                className="min-h-[42px] w-full rounded-xl border border-[#BAE6FD] bg-white pr-4 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 dark:border-sky-500/35 dark:bg-[#191922] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-sky-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFragmentFilter('sale');
                  void loadFragment(fragmentQuery, 'sale');
                }}
                className={`min-h-[42px] cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-all whitespace-nowrap ${
                  fragmentFilter === 'sale'
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-[#BAE6FD] bg-white text-[#0C4A6E] dark:border-sky-500/35 dark:bg-[#191922] dark:text-sky-200'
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
                    : 'border border-[#BAE6FD] bg-white text-[#0C4A6E] dark:border-sky-500/35 dark:bg-[#191922] dark:text-sky-200'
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#64748B] dark:text-zinc-400">
              <span>
                {isKm
                  ? `អត្រាប្តូរប្រាក់ TON ផ្ទាល់៖ 1 TON ≈ ${formatUsd(fragmentTonUsd)}`
                  : `Live TON rate: 1 TON ≈ ${formatUsd(fragmentTonUsd)}`}
              </span>
              {fragmentItems.length > 0 && (
                <span className="font-bold text-[#0369A1] dark:text-sky-300">
                  {isKm
                    ? `តម្រៀបថោកបំផុតមុនគេ · ${Math.min(fragmentVisibleCount, fragmentItems.length)} / ${fragmentItems.length} ឈ្មោះ`
                    : `Cheapest first · ${Math.min(fragmentVisibleCount, fragmentItems.length)} / ${fragmentItems.length} listings`}
                </span>
              )}
            </div>
          )}

          {fragmentLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="h-28 animate-pulse rounded-2xl border border-[#BAE6FD] bg-white/80 dark:border-white/10 dark:bg-[#191922]"
                />
              ))}
            </div>
          ) : fragmentError ? (
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center text-sm text-[#991B1B] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
              <p className="font-semibold">{fragmentError}</p>
              <a
                href="https://fragment.com/usernames"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-hd-secondary mt-3 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#0369A1] dark:text-sky-300"
              >
                <span>{isKm ? 'បើក Fragment.com ផ្ទាល់' : 'Open Fragment.com'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : fragmentItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center text-sm text-[#475569] dark:border-white/15 dark:bg-[#191922] dark:text-zinc-400">
              {isKm
                ? 'រកមិនឃើញ Username ដែលកំពុងលក់ ឬដេញថ្លៃត្រូវនឹងការស្វែងរកនេះទេ។'
                : 'No active For Sale or Auction usernames matched your search.'}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {fragmentItems.slice(0, fragmentVisibleCount).map((item) => (
                  <article
                    key={item.handle}
                    data-testid={`fragment-card-${item.handle}`}
                    className="flex flex-col justify-between rounded-2xl border border-[#BAE6FD] bg-white p-4 shadow-[0_10px_24px_-18px_rgba(14,165,233,0.45)] transition-all hover:border-[#0EA5E9] dark:border-sky-500/30 dark:bg-[#191922] dark:hover:border-sky-400"
                  >
                    <button
                      type="button"
                      onClick={() => openOrderModal({ kind: 'fragment', item })}
                      className="flex w-full cursor-pointer flex-col gap-2 text-left sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-0.5 font-display text-base font-extrabold leading-snug text-[#0F172A] break-all dark:text-zinc-100">
                          <span className="shrink-0 text-[#0284C7] dark:text-sky-400">@</span>
                          <span className="min-w-0 break-all">{item.handle}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span
                            className={`rounded-full px-2 py-0.5 ${
                              item.status === 'on_auction'
                                ? 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-300'
                                : 'bg-[#DCFCE7] text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300'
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
                            <span className="text-[#64748B] dark:text-zinc-400">{item.endsText}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-baseline justify-between gap-2 border-t border-[#E2E8F0]/70 pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0 sm:text-right dark:border-white/10">
                        <div className="font-display text-base font-extrabold tabular-nums text-[#0369A1] dark:text-sky-300">
                          {item.priceTon !== null ? `${item.priceTon.toLocaleString()} TON` : '—'}
                        </div>
                        {item.priceUsd !== null && (
                          <div className="text-[11px] font-semibold tabular-nums text-[#64748B] dark:text-zinc-400">
                            ≈ {formatUsd(item.priceUsd)}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="mt-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openOrderModal({ kind: 'fragment', item })}
                        className="btn-hd-primary inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{isKm ? 'បញ្ជាទិញ' : 'Order'}</span>
                      </button>
                      {/^https:\/\//i.test(item.url) && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-hd-secondary inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold text-[#0369A1] dark:text-sky-300"
                          aria-label={`View @${item.handle} on Fragment`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              {fragmentVisibleCount < fragmentItems.length && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    data-testid="fragment-load-more-btn"
                    onClick={() => setFragmentVisibleCount((prev) => prev + 30)}
                    className="btn-hd-secondary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-xs font-bold text-[#0369A1] dark:text-sky-200"
                  >
                    <span>
                      {isKm
                        ? `បង្ហាញបន្ថែម (+${Math.min(30, fragmentItems.length - fragmentVisibleCount)})`
                        : `Load More (+${Math.min(30, fragmentItems.length - fragmentVisibleCount)})`}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {qrOverlayElement}
    </section>
  );
};
