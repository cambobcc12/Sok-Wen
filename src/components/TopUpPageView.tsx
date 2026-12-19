import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Minus,
  Plus,
  SearchCheck,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import { MASCOT_RECEIPT_URL, MASCOT_SCOOTER_URL } from '../data/catalog';
import type { Translations } from '../lib/i18n';
import {
  calculatePriceBreakdown,
  canPayWithWallet,
  checkAccountFormat,
  formatUsd,
  generateOrderId,
  getEffectiveDiscountPercent,
  getIceBorderTier,
  normalizeTelegramUsername,
  validateTopUpForm,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethodId,
  type ProductItem,
  type PromoCodeRule,
  type UserProfileData,
} from '../utils/storeLogic';
import { PaymentLogo, TelegramLogoSvg } from './BrandLogo';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';
import { ProductArtwork } from './ProductArtwork';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';

const CUSTOMER_TG_STORAGE_KEY = 'sakura_topup_customer_tg_v1';

interface TopUpPageViewProps {
  product: ProductItem;
  initialPromoCode?: string;
  promoCodes?: PromoCodeRule[];
  user: UserProfileData | null;
  t: Translations;
  onBack: () => void;
  onOrderComplete: (order: OrderRecord) => Promise<void> | void;
  onOrderStatusChange?: (orderId: string, status: OrderStatus) => void;
  onOpenHistory: () => void;
  onOpenDeposit: () => void;
  onOpenLogin: () => void;
}

const BANK_METHODS: Array<{ id: Exclude<PaymentMethodId, 'wallet'>; name: string; noteKm: string; noteEn: string }> = [
  { id: 'aba', name: 'ABA QR / Pay', noteKm: 'ទូទាត់រហ័ស ឥតគិតថ្លៃ', noteEn: 'Instant zero-fee pay' },
  { id: 'khqr', name: 'KHQR Bakong', noteKm: 'ស្កេនបានគ្រប់ធនាគារ', noteEn: 'Scan from any bank' },
];

type Step = 'select' | 'pay' | 'receipt';

export const TopUpPageView: React.FC<TopUpPageViewProps> = ({
  product,
  initialPromoCode = '',
  promoCodes,
  user,
  t,
  onBack,
  onOrderComplete,
  onOrderStatusChange,
  onOpenHistory,
  onOpenDeposit,
  onOpenLogin,
}) => {
  const [step, setStep] = useState<Step>('select');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [serverId, setServerId] = useState('');
  const [telegramUsername, setTelegramUsername] = useState(() => {
    try {
      const saved = window.localStorage.getItem(CUSTOMER_TG_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return user?.provider === 'telegram' && user.email ? user.email : '';
  });
  const [quantity, setQuantity] = useState(1);
  const [promoInput, setPromoInput] = useState(initialPromoCode);
  const [appliedPromoInput, setAppliedPromoInput] = useState(initialPromoCode);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(user ? 'wallet' : 'aba');
  const [formErrors, setFormErrors] = useState<{
    playerIdError: string | null;
    serverIdError: string | null;
    telegramError: string | null;
  }>({ playerIdError: null, serverIdError: null, telegramError: null });
  const [verifyResult, setVerifyResult] = useState<{
    ok: boolean;
    live?: boolean;
    label: string;
    extra?: string;
    avatarUrl?: string;
    source?: string;
    message: string;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const verifySeqRef = useRef(0);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [liveReceiptStatus, setLiveReceiptStatus] = useState<OrderStatus>('pending');
  const [submitting, setSubmitting] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const isKm = t.nav.home === 'ទំព័រដើម';
  const billingMode = product.billingMode ?? 'standard';
  const isTelegramProduct = product.id.includes('telegram');
  // Telegram Stars & Premium are fulfilled manually via Telegram Bot buttons, not auto credentials
  const isProApp = product.category === 'pro_apps' && !isTelegramProduct;
  const isBoost = billingMode === 'boost_link';
  const supportsNameVerify =
    isTelegramProduct ||
    product.id === 'genshin' ||
    product.id === 'roblox' ||
    product.id === 'tiktok-boost' ||
    product.id === 'tiktok' ||
    product.id === 'mlbb' ||
    product.id === 'starlight-pass' ||
    product.id === 'free-fire' ||
    product.id === 'valorant';

  useEffect(() => {
    const defaultPkg = product.packages.find((p) => p.popular) ?? product.packages[0];
    setSelectedPackageId(defaultPkg?.id ?? '');
    setPlayerId('');
    setServerId('');
    setQuantity(1);
    setPromoInput(initialPromoCode);
    setAppliedPromoInput(initialPromoCode);
    setFormErrors({ playerIdError: null, serverIdError: null, telegramError: null });
    setVerifyResult(null);
    setCreatedOrder(null);
    setLiveReceiptStatus('pending');
    setCopiedField(null);
    setQrOpen(false);
    setStep('select');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product, initialPromoCode]);

  // Pro Apps drive the delivery truck automatically and reveal Gmail/Password on arrival.
  // All other products wait strictly for Admin Telegram Bot button clicks via /api/orders/status.
  useEffect(() => {
    if (step !== 'receipt' || !createdOrder) return;
    const isAutoCredentialOrder = Boolean(
      createdOrder.deliveryEmail && createdOrder.deliveryPassword,
    );

    if (isAutoCredentialOrder) {
      setLiveReceiptStatus('pending');
      const toChecking = window.setTimeout(() => {
        setLiveReceiptStatus('checking');
        onOrderStatusChange?.(createdOrder.id, 'checking');
      }, 900);
      const toCompleted = window.setTimeout(() => {
        setLiveReceiptStatus('completed');
        onOrderStatusChange?.(createdOrder.id, 'completed');
      }, 2800);
      return () => {
        window.clearTimeout(toChecking);
        window.clearTimeout(toCompleted);
      };
    }

    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/orders/status?ids=${encodeURIComponent(createdOrder.id)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          statuses?: Record<string, { status: OrderStatus }>;
        };
        const latest = data.statuses?.[createdOrder.id]?.status;
        if (active && latest) {
          setLiveReceiptStatus(latest);
          onOrderStatusChange?.(createdOrder.id, latest);
        }
      } catch {
        // ignore transient network glitches
      }
    };
    void checkStatus();
    const timer = window.setInterval(() => {
      void checkStatus();
    }, 4500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [step, createdOrder, onOrderStatusChange]);

  const selectedPackage = useMemo(
    () => product.packages.find((p) => p.id === selectedPackageId) ?? product.packages[0],
    [product, selectedPackageId],
  );

  const pricing = useMemo(
    () =>
      calculatePriceBreakdown(
        selectedPackage?.priceUsd ?? 0,
        quantity,
        appliedPromoInput,
        promoCodes,
      ),
    [selectedPackage, quantity, appliedPromoInput, promoCodes],
  );

  const walletBalance = user?.walletBalanceUsd ?? 0;
  const walletEnough = user ? canPayWithWallet(walletBalance, pricing.totalUsd) : false;

  const handleVerifyAccount = useCallback(
    async (opts?: { silentEmpty?: boolean }) => {
      const trimmedId = playerId.trim();
      if (!trimmedId) {
        if (!opts?.silentEmpty) {
          setVerifyResult({
            ok: false,
            live: false,
            label: '',
            message: isKm
              ? 'សូមបញ្ចូល ID ឬ @username មុនចុចឆែកឈ្មោះ។'
              : 'Please enter an ID or @username first.',
          });
        }
        return;
      }

      const seq = ++verifySeqRef.current;
      setVerifying(true);
      try {
        const res = await fetch('/api/verify-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: product.id,
            playerId: trimmedId,
            serverId: serverId.trim(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          live?: boolean;
          nickname?: string;
          extra?: string;
          avatarUrl?: string;
          source?: string;
          messageKm?: string;
          messageEn?: string;
        };
        if (seq !== verifySeqRef.current) return;
        setVerifyResult({
          ok: Boolean(data.ok),
          live: Boolean(data.live),
          label: data.nickname?.trim() || trimmedId,
          extra: data.extra,
          avatarUrl: data.avatarUrl,
          source: data.source,
          message: (isKm ? data.messageKm : data.messageEn) ?? '',
        });
      } catch {
        if (seq !== verifySeqRef.current) return;
        setVerifyResult({
          ok: false,
          live: false,
          label: '',
          message: isKm
            ? 'មិនអាចភ្ជាប់ទៅសេវាកម្មឆែកឈ្មោះបានទេ។ សូមសាកម្តងទៀត។'
            : 'Could not reach the verification service. Please retry.',
        });
      } finally {
        if (seq === verifySeqRef.current) {
          setVerifying(false);
        }
      }
    },
    [playerId, serverId, product.id, isKm],
  );

  // Automatically verify account names only for products that support name lookup
  useEffect(() => {
    if (step !== 'select' || !supportsNameVerify) return;
    const idVal = playerId.trim();
    const srvVal = serverId.trim();
    if (!idVal) return;

    const looksEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idVal);
    if (looksEmail) return;

    let ready = false;
    if (product.id === 'genshin') {
      ready = /^[1-9][0-9]{8,9}$/.test(idVal);
    } else if (product.id === 'tiktok-boost' || product.id === 'tiktok') {
      ready = idVal.replace(/^@+/, '').length >= 2 || /tiktok\.com\//i.test(idVal);
    } else if (product.id === 'roblox') {
      ready = /^[a-zA-Z0-9_]{3,20}$/.test(idVal.replace(/^@+/, ''));
    } else if (isTelegramProduct) {
      ready = idVal.replace(/^@+/, '').length >= 4 || /t\.me\//i.test(idVal);
    } else if (product.needsServerId) {
      ready = /^[0-9]{5,15}$/.test(idVal) && /^[0-9]{3,6}$/.test(srvVal);
    } else {
      ready = /^[0-9]{6,14}$/.test(idVal);
    }

    if (!ready) return;

    const timer = window.setTimeout(() => {
      void handleVerifyAccount({ silentEmpty: true });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    step,
    supportsNameVerify,
    isTelegramProduct,
    playerId,
    serverId,
    product.id,
    product.needsServerId,
    handleVerifyAccount,
  ]);

  const isEmailValue = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleProceedToPay = (event: React.FormEvent) => {
    event.preventDefault();

    // Mode 1: Non-verifiable items (Pro Apps, Gift Cards, etc.) — buy directly with ONE Gmail or Telegram field
    if (!supportsNameVerify) {
      const contactRaw = telegramUsername.trim();
      const validEmail = isEmailValue(contactRaw);
      const normalizedTg = !validEmail ? normalizeTelegramUsername(contactRaw) : null;
      if (!validEmail && !normalizedTg) {
        setFormErrors({
          playerIdError: null,
          serverIdError: null,
          telegramError: isKm
            ? 'សូមបញ្ចូល Gmail (ឧ. name@gmail.com) ឬ Telegram Username (ឧ. @username)។'
            : 'Please enter a valid Gmail or Telegram @username.',
        });
        return;
      }
      const finalContact = validEmail ? contactRaw : normalizedTg!;
      setFormErrors({ playerIdError: null, serverIdError: null, telegramError: null });
      setPlayerId(finalContact);
      setTelegramUsername(finalContact);
      if (normalizedTg) {
        try {
          window.localStorage.setItem(CUSTOMER_TG_STORAGE_KEY, normalizedTg);
        } catch {
          // ignore
        }
      }
      if (user && canPayWithWallet(user.walletBalanceUsd, pricing.totalUsd)) {
        setPaymentMethod('wallet');
      } else if (paymentMethod === 'wallet') {
        setPaymentMethod('aba');
      }
      setStep('pay');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Mode 2: Telegram products — single Telegram @username field (no duplicate box)
    if (isTelegramProduct) {
      const normalizedTg = normalizeTelegramUsername(playerId);
      if (!normalizedTg) {
        setFormErrors({
          playerIdError: isKm
            ? 'សូមបញ្ចូល Telegram @username ត្រឹមត្រូវ (ឧ. @username)។'
            : 'Please enter a valid Telegram @username.',
          serverIdError: null,
          telegramError: null,
        });
        return;
      }
      setFormErrors({ playerIdError: null, serverIdError: null, telegramError: null });
      setPlayerId(normalizedTg);
      setTelegramUsername(normalizedTg);
      try {
        window.localStorage.setItem(CUSTOMER_TG_STORAGE_KEY, normalizedTg);
      } catch {
        // ignore
      }
      if (user && canPayWithWallet(user.walletBalanceUsd, pricing.totalUsd)) {
        setPaymentMethod('wallet');
      } else if (paymentMethod === 'wallet') {
        setPaymentMethod('aba');
      }
      setStep('pay');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Mode 3: Games / Roblox / TikTok — verify ID field + required customer Telegram @username
    const normalizedTg = normalizeTelegramUsername(telegramUsername);
    const telegramError = normalizedTg
      ? null
      : isKm
        ? 'សូមភ្ជាប់ Telegram @username របស់អ្នកជាមុនសិន (ឧ. @username)។'
        : 'Please link your Telegram @username (e.g. @username).';

    if (isBoost) {
      const check = checkAccountFormat({
        billingMode,
        playerId,
        serverId,
        needsServerId: false,
      });
      setFormErrors({
        playerIdError: check.ok ? null : (isKm ? check.messageKm : check.messageEn),
        serverIdError: null,
        telegramError,
      });
      if (!check.ok || !normalizedTg) return;
    } else {
      const validation = validateTopUpForm({
        playerId,
        serverId,
        needsServerId: product.needsServerId,
      });
      setFormErrors({
        playerIdError: validation.playerIdError,
        serverIdError: validation.serverIdError,
        telegramError,
      });
      if (!validation.valid || !normalizedTg) return;
    }

    setTelegramUsername(normalizedTg);
    try {
      window.localStorage.setItem(CUSTOMER_TG_STORAGE_KEY, normalizedTg);
    } catch {
      // ignore
    }

    if (user && canPayWithWallet(user.walletBalanceUsd, pricing.totalUsd)) {
      setPaymentMethod('wallet');
    } else if (paymentMethod === 'wallet') {
      setPaymentMethod('aba');
    }
    setStep('pay');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmPayment = async (meta?: {
    paymentId?: string;
    referenceId?: string;
    khqrPaid?: boolean;
  }) => {
    if (paymentMethod === 'wallet' && (!user || !walletEnough)) return;
    const rawContact = telegramUsername.trim() || playerId.trim();
    const resolvedContact = isEmailValue(rawContact)
      ? rawContact
      : normalizeTelegramUsername(telegramUsername) ??
        normalizeTelegramUsername(playerId) ??
        '@customer';
    const resolvedPlayerId = supportsNameVerify ? playerId.trim() : resolvedContact;
    setSubmitting(true);
    try {
      const nowStr = new Date().toLocaleString(isKm ? 'km-KH' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const newOrder: OrderRecord = {
        id: meta?.referenceId || pendingOrderId || generateOrderId(Date.now()),
        productId: product.id,
        productTitle: product.title,
        packageLabel: selectedPackage.label,
        playerId: resolvedPlayerId,
        serverId: supportsNameVerify && product.needsServerId ? serverId.trim() : undefined,
        telegramUsername: resolvedContact,
        verifiedName: supportsNameVerify && verifyResult?.ok ? verifyResult.label : undefined,
        buyerName: user?.displayName ?? (isKm ? 'ភ្ញៀវទូទៅ (Guest)' : 'Guest Customer'),
        monthsSelected: selectedPackage.months,
        quantity,
        subtotalUsd: pricing.subtotalUsd,
        discountUsd: pricing.discountUsd,
        totalUsd: pricing.totalUsd,
        promoCode: pricing.appliedCode ?? undefined,
        paymentMethod,
        createdAt: nowStr,
        status: 'confirmed',
        deliveryEmail: isProApp
          ? (product.demoDeliveryEmail ?? 'demo.pro@sakuratopup.example')
          : undefined,
        deliveryPassword: isProApp
          ? (product.demoDeliveryPassword ?? 'DemoPass#2026')
          : undefined,
      };
      await onOrderComplete(newOrder);
      setQrOpen(false);
      setCreatedOrder(newOrder);
      setLiveReceiptStatus('pending');
      setStep('receipt');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayClick = () => {
    if (paymentMethod === 'wallet') {
      if (!user || !walletEnough) return;
      void handleConfirmPayment();
      return;
    }
    setPendingOrderId(generateOrderId(Date.now()));
    setQrOpen(true);
  };

  const khqrOrderDraft = useMemo<KhqrOrderDraft | undefined>(() => {
    if (!qrOpen || paymentMethod === 'wallet' || !pendingOrderId) return undefined;
    const rawContact = telegramUsername.trim() || playerId.trim();
    const resolvedContact = isEmailValue(rawContact)
      ? rawContact
      : normalizeTelegramUsername(telegramUsername) ??
        normalizeTelegramUsername(playerId) ??
        '@customer';
    return {
      referenceId: pendingOrderId,
      amount: pricing.totalUsd,
      currency: 'USD',
      productTitle: product.title,
      packageLabel: selectedPackage.label,
      playerId: supportsNameVerify ? playerId.trim() : resolvedContact,
      serverId: supportsNameVerify && product.needsServerId ? serverId.trim() : undefined,
      telegramUsername: resolvedContact,
      verifiedName: supportsNameVerify && verifyResult?.ok ? verifyResult.label : undefined,
      buyerName: user?.displayName ?? (isKm ? 'ភ្ញៀវទូទៅ (Guest)' : 'Guest Customer'),
      quantity,
    };
  }, [
    qrOpen,
    paymentMethod,
    pendingOrderId,
    pricing.totalUsd,
    product.title,
    product.needsServerId,
    selectedPackage.label,
    playerId,
    serverId,
    telegramUsername,
    supportsNameVerify,
    verifyResult,
    user?.displayName,
    isKm,
    quantity,
  ]);

  const handleCopy = (fieldKey: string, text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedField(fieldKey);
    window.setTimeout(() => {
      setCopiedField((cur) => (cur === fieldKey ? null : cur));
    }, 1800);
  };

  return (
    <section
      aria-label={product.title}
      className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Back navigation bar + 3-step indicator */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => (step === 'pay' ? setStep('select') : onBack())}
          className="btn-glass-top inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#7D1844] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{step === 'pay' ? t.topup.editOrder : t.topup.backToGames}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {(
            [
              { id: 'select', label: t.topup.stepSelect },
              { id: 'pay', label: t.topup.stepPay },
              { id: 'receipt', label: t.topup.stepReceipt },
            ] as const
          ).map((s, idx) => {
            const isActive = step === s.id;
            const isDone =
              (step === 'pay' && idx === 0) || (step === 'receipt' && idx < 2);
            return (
              <span
                key={s.id}
                className={`rounded-xl px-3 py-1.5 whitespace-nowrap ${
                  isActive
                    ? 'bg-[#D81B68] text-white shadow-sm'
                    : isDone
                      ? 'bg-[#FCE4EF] text-[#9B134C]'
                      : 'bg-white/75 text-[#8F657B]'
                }`}
              >
                {s.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* STEP 1: FULL-PAGE SELECT PACKAGE & ACCOUNT WITH PEEKING DUCK MASCOT */}
      {step === 'select' && (
        <form
          onSubmit={handleProceedToPay}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8"
        >
          {/* Left column: HD Game Banner Card */}
          <div className="space-y-5 lg:col-span-5">
            <div
              className={`overflow-hidden rounded-[28px] bg-white ${
                getIceBorderTier(product.discountPercent) === 'red'
                  ? 'ice-box-red'
                  : 'ice-box-white'
              }`}
            >
              <ProductArtwork product={product} />
              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 text-xs text-[#7B4D66]">
                  <span className="font-semibold">{product.publisher}</span>
                  <span className="font-semibold text-[#0E7250]">{t.catalog.inStock}</span>
                </div>
                <h1 className="mt-1.5 font-display text-2xl font-bold leading-[1.35] text-[#2A1121]">
                  {product.title}
                </h1>
                <p className="mt-1 text-sm leading-[1.6] text-[#6E455C]">{product.subtitle}</p>
                <div className="mt-4 flex items-center gap-2 border-t border-[#F7DCE8] pt-4 text-xs text-[#6E455C]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#C9145C]" />
                  <span>{product.deliveryNote} · {t.topup.safeNote}</span>
                </div>
              </div>
            </div>

            {/* Sticky summary card on desktop */}
            <div className="hidden rounded-[24px] border border-[#F3C4D8] bg-gradient-to-b from-[#FFF3F8] to-white p-5 lg:block">
              <div className="flex items-center justify-between text-xs text-[#6E455C]">
                <span>{t.topup.subtotal} ({quantity}×)</span>
                <span className="font-display font-semibold tabular-nums">
                  {formatUsd(pricing.subtotalUsd)}
                </span>
              </div>
              {pricing.discountUsd > 0 && (
                <div className="mt-2 flex items-center justify-between text-xs text-[#0D7A56]">
                  <span>{t.topup.discount} ({pricing.appliedCode})</span>
                  <span className="font-display font-semibold tabular-nums">
                    -{formatUsd(pricing.discountUsd)}
                  </span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between border-t border-[#F1C5D8] pt-3">
                <span className="text-sm font-semibold text-[#2A1121]">{t.topup.total}</span>
                <span className="font-display text-2xl font-bold tabular-nums text-[#C9145C]">
                  {formatUsd(pricing.totalUsd)}
                </span>
              </div>
              <button
                type="submit"
                className="btn-hd-primary mt-4 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{t.topup.proceedPay} {formatUsd(pricing.totalUsd)}</span>
              </button>
            </div>
          </div>

          {/* Right column: Cute Scooter Bird Mascot peeking from behind the top-up box */}
          <div className="relative pt-16 sm:pt-20 lg:col-span-7 lg:pt-20">
            <div
              className="pointer-events-none absolute top-0 left-4 z-0 flex items-end gap-2.5 sm:left-6"
              aria-hidden="true"
            >
              <img
                src={MASCOT_SCOOTER_URL}
                alt=""
                className="animate-mascot-bob h-24 w-auto object-contain drop-shadow-[0_10px_18px_rgba(179,18,83,0.18)] sm:h-28"
              />
              <div className="mb-12 rounded-2xl border border-[#F5CBD9] bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#8C1D4E] shadow-[0_8px_20px_-10px_rgba(179,18,83,0.28)] sm:mb-14 sm:text-xs">
                {t.topup.duckGreeting}
              </div>
            </div>

            <div className="relative z-10 space-y-6 rounded-[28px] border border-[#F3C4D8] bg-white p-5 shadow-[0_14px_34px_-20px_rgba(179,18,83,0.22)] sm:p-7">
              {/* 1. Choose Package / Duration */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#2A1121]">
                    1.{' '}
                    {billingMode === 'monthly'
                      ? t.topup.chooseDuration
                      : `${t.topup.choosePackage} ${product.currencyUnit}`}
                  </h2>
                  <span className="text-xs text-[#7B4D66]">
                    {t.catalog.packagesCount(product.packages.length)}
                  </span>
                </div>

                {billingMode === 'fixed_yearly' && (
                  <div className="mb-3 flex items-center gap-2 rounded-2xl border border-[#F5CBE0] bg-[#FFF4F9] px-3.5 py-2 text-xs font-medium text-[#8C1D4E]">
                    <CalendarDays className="h-4 w-4 shrink-0 text-[#C9145C]" />
                    <span>{t.topup.fixedYearlyNote}</span>
                  </div>
                )}

                {isBoost && (
                  <div className="mb-3 flex items-center gap-2 rounded-2xl border border-[#F5CBE0] bg-[#FFF4F9] px-3.5 py-2 text-xs font-medium text-[#8C1D4E]">
                    <Link2 className="h-4 w-4 shrink-0 text-[#C9145C]" />
                    <span>{t.topup.boostLinkNote}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {product.packages.map((pkg) => {
                    const active = pkg.id === selectedPackage.id;
                    const pct = getEffectiveDiscountPercent(
                      pkg.priceUsd,
                      pkg.originalPriceUsd,
                      pkg.discountPercent ?? product.discountPercent,
                    );
                    const iceClass =
                      getIceBorderTier(pct) === 'red' ? 'ice-box-red' : 'ice-box-white';

                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPackageId(pkg.id)}
                        className={`flex min-h-[104px] cursor-pointer flex-col items-start justify-between rounded-2xl p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9145C] ${iceClass} ${
                          active
                            ? 'ring-2 ring-[#D81B68] bg-gradient-to-b from-[#FFF2F7] to-[#FFE2EE]'
                            : 'hover:translate-y-[-1px]'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-1.5">
                          <span className="text-[13px] font-semibold leading-snug text-[#2A1121]">
                            {pkg.label}
                          </span>
                          {active && (
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#D81B68] text-white">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="mt-2 w-full">
                          <div className="flex items-center justify-between gap-1">
                            {pkg.bonus ? (
                              <span className="truncate text-[11px] font-medium text-[#8C1D4E]">
                                {pkg.bonus}
                              </span>
                            ) : (
                              <span />
                            )}
                            {pct > 0 && (
                              <span
                                className={`shrink-0 text-[10px] font-bold ${
                                  pct >= 15 ? 'text-[#D61C4E]' : 'text-[#6E455C]'
                                }`}
                              >
                                -{pct}%
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                            <span className="font-display text-base font-bold tabular-nums text-[#C9145C]">
                              {formatUsd(pkg.priceUsd)}
                            </span>
                            {pkg.originalPriceUsd && (
                              <span className="font-display text-[11px] tabular-nums text-[#9B7287] line-through">
                                {formatUsd(pkg.originalPriceUsd)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Account Details:
                  - Games/Roblox/TikTok: Verify ID + required customer Telegram @username
                  - Telegram products: Single Telegram @username + Verify (no duplicate box)
                  - Pro Apps & other non-verified items: Single required Gmail or Telegram @username (buy directly, no Verify) */}
              <div className="space-y-3 border-t border-[#F7DCE8] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#2A1121]">2. {t.topup.enterAccount}</h2>
                  {supportsNameVerify && (
                    <button
                      type="button"
                      data-testid="verify-id-btn"
                      disabled={verifying}
                      onClick={() => {
                        void handleVerifyAccount();
                      }}
                      className="btn-hd-secondary inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#7D1844] whitespace-nowrap disabled:opacity-60"
                    >
                      {verifying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C9145C]" />
                      ) : (
                        <SearchCheck className="h-3.5 w-3.5 text-[#C9145C]" />
                      )}
                      <span>{verifying ? (isKm ? 'កំពុងឆែក...' : 'Checking...') : t.topup.verifyIdBtn}</span>
                    </button>
                  )}
                </div>

                {supportsNameVerify && (
                  <>
                    <div className={product.needsServerId ? 'grid gap-3 sm:grid-cols-3' : 'grid gap-3'}>
                      <div className={product.needsServerId ? 'sm:col-span-2' : ''}>
                        <label
                          htmlFor="player-id-input"
                          className="mb-1.5 block text-xs font-semibold text-[#5C3147]"
                        >
                          {product.playerIdLabel}
                        </label>
                        <input
                          id="player-id-input"
                          type="text"
                          value={playerId}
                          onChange={(e) => {
                            setPlayerId(e.target.value);
                            setVerifyResult(null);
                            if (formErrors.playerIdError) {
                              setFormErrors((prev) => ({ ...prev, playerIdError: null }));
                            }
                          }}
                          placeholder={product.playerIdPlaceholder}
                          className="min-h-[46px] w-full rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 text-sm text-[#2A1121] placeholder:text-[#A47B90] focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20"
                        />
                        {formErrors.playerIdError && (
                          <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                            {formErrors.playerIdError}
                          </p>
                        )}
                      </div>

                      {product.needsServerId && (
                        <div>
                          <label
                            htmlFor="server-id-input"
                            className="mb-1.5 block text-xs font-semibold text-[#5C3147]"
                          >
                            Server / Zone ID
                          </label>
                          <input
                            id="server-id-input"
                            type="text"
                            value={serverId}
                            onChange={(e) => {
                              setServerId(e.target.value);
                              setVerifyResult(null);
                              if (formErrors.serverIdError) {
                                setFormErrors((prev) => ({ ...prev, serverIdError: null }));
                              }
                            }}
                            placeholder={product.serverIdPlaceholder ?? 'Zone'}
                            className="min-h-[46px] w-full rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-4 text-sm text-[#2A1121] placeholder:text-[#A47B90] focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20"
                          />
                          {formErrors.serverIdError && (
                            <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                              {formErrors.serverIdError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {verifyResult && (
                      <div
                        data-testid="verify-id-result"
                        className={`rounded-2xl border px-3.5 py-2.5 text-xs ${
                          verifyResult.ok
                            ? verifyResult.live
                              ? 'border-[#BCE7D5] bg-[#F1FBF6] text-[#0E7250]'
                              : 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]'
                            : 'border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span className="inline-flex items-center gap-2">
                            {verifyResult.ok && verifyResult.avatarUrl && (
                              <img
                                src={verifyResult.avatarUrl}
                                alt=""
                                className="h-7 w-7 rounded-full border border-white/80 object-cover shadow-xs"
                              />
                            )}
                            <span>
                              {verifyResult.ok
                                ? verifyResult.label
                                : isKm
                                  ? 'មិនទាន់ផ្ទៀងផ្ទាត់ឈ្មោះបាន'
                                  : 'Could not verify name'}
                            </span>
                          </span>
                          {verifyResult.source && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                verifyResult.live
                                  ? 'bg-[#0E7250] text-white'
                                  : verifyResult.ok
                                    ? 'bg-[#0284C7] text-white'
                                    : 'bg-[#FEE2E2] text-[#991B1B]'
                              }`}
                            >
                              {verifyResult.source}
                            </span>
                          )}
                        </div>
                        {verifyResult.ok && verifyResult.extra && (
                          <div className="mt-0.5 font-mono text-[11px] font-semibold opacity-90">
                            {verifyResult.extra}
                          </div>
                        )}
                        <div className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                          {verifyResult.message}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Contact field:
                    - Hidden on Telegram products (already entered above with live verify)
                    - Required Telegram @username on Games / Roblox / TikTok
                    - Single required Gmail or Telegram @username on Pro Apps & other direct-buy items */}
                {!isTelegramProduct && (
                  <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF]/75 p-3.5">
                    <label
                      htmlFor="customer-telegram-input"
                      className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0C4A6E]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {supportsNameVerify ? (
                          <TelegramLogoSvg className="h-4 w-4" />
                        ) : (
                          <Mail className="h-4 w-4 text-[#0284C7]" />
                        )}
                        <span>
                          {supportsNameVerify
                            ? isKm
                              ? 'Telegram Username របស់ភ្ញៀវ *'
                              : 'Your Telegram Username *'
                            : isKm
                              ? 'Gmail ឬ Telegram Username (ចាំបាច់) *'
                              : 'Gmail or Telegram Username (Required) *'}
                        </span>
                      </span>
                      <span className="text-[10px] font-semibold text-[#0284C7]">
                        {supportsNameVerify
                          ? isKm
                            ? 'សម្រាប់ទទួលការជូនដំណឹង'
                            : 'For order updates'
                          : isKm
                            ? 'ទិញយកផ្ទាល់ — មិនបាច់ឆែកឈ្មោះ'
                            : 'Direct order contact'}
                      </span>
                    </label>
                    <input
                      id="customer-telegram-input"
                      data-testid="customer-telegram-input"
                      type="text"
                      required
                      value={telegramUsername}
                      onChange={(e) => {
                        setTelegramUsername(e.target.value);
                        if (formErrors.telegramError) {
                          setFormErrors((prev) => ({ ...prev, telegramError: null }));
                        }
                      }}
                      placeholder={
                        supportsNameVerify
                          ? isKm
                            ? 'ឧទាហរណ៍ @your_telegram'
                            : 'e.g. @your_telegram'
                          : isKm
                            ? 'ឧទាហរណ៍ name@gmail.com ឬ @your_telegram'
                            : 'e.g. name@gmail.com or @your_telegram'
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[#7DD3FC] bg-white px-3.5 font-mono text-sm text-[#0C4A6E] placeholder:font-sans placeholder:text-[#649CB8] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                    />
                    {formErrors.telegramError && (
                      <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                        {formErrors.telegramError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Quantity & Promo Code */}
              <div className="grid gap-4 border-t border-[#F7DCE8] pt-5 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#5C3147]">
                    {t.topup.quantity}
                  </span>
                  <div className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-9 text-center font-display text-base font-bold tabular-nums text-[#2A1121]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      aria-label="Increase quantity"
                      className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="promo-code-input"
                    className="mb-1.5 block text-xs font-semibold text-[#5C3147]"
                  >
                    {t.topup.promoLabel}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-code-input"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder={t.topup.promoPlaceholder}
                      className="min-h-[46px] min-w-0 flex-1 rounded-2xl border border-[#EAC0D4] bg-[#FFFBFD] px-3.5 font-mono text-xs uppercase text-[#2A1121] placeholder:font-sans placeholder:normal-case placeholder:text-[#A47B90] focus:border-[#D81B68] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D81B68]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setAppliedPromoInput(promoInput)}
                      className="btn-hd-secondary inline-flex min-h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold text-[#7D1844] whitespace-nowrap"
                    >
                      <Tag className="h-3.5 w-3.5" />
                      <span>{t.topup.applyPromo}</span>
                    </button>
                  </div>
                  {pricing.promoError && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">{pricing.promoError}</p>
                  )}
                  {pricing.appliedCode && !pricing.promoError && (
                    <p className="mt-1 text-xs font-medium text-[#0D7A56]">
                      {t.topup.savedText(pricing.appliedCode, formatUsd(pricing.discountUsd))}
                    </p>
                  )}
                </div>
              </div>

              {/* Mobile/Tablet summary & submit button */}
              <div className="rounded-2xl border border-[#F4D0E0] bg-[#FFF2F7] p-4 lg:hidden">
                <div className="flex items-center justify-between text-xs text-[#6E455C]">
                  <span>{t.topup.subtotal} ({quantity}×)</span>
                  <span className="font-display font-semibold tabular-nums">
                    {formatUsd(pricing.subtotalUsd)}
                  </span>
                </div>
                {pricing.discountUsd > 0 && (
                  <div className="mt-1 flex items-center justify-between text-xs text-[#0D7A56]">
                    <span>{t.topup.discount} ({pricing.appliedCode})</span>
                    <span className="font-display font-semibold tabular-nums">
                      -{formatUsd(pricing.discountUsd)}
                    </span>
                  </div>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-[#F1C5D8] pt-2.5">
                  <span className="text-sm font-semibold text-[#2A1121]">{t.topup.total}</span>
                  <span
                    data-testid="checkout-total-mobile"
                    className="font-display text-2xl font-bold tabular-nums text-[#C9145C]"
                  >
                    {formatUsd(pricing.totalUsd)}
                  </span>
                </div>
                <button
                  type="submit"
                  className="btn-hd-primary mt-4 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{t.topup.proceedPay} {formatUsd(pricing.totalUsd)}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* STEP 2: FULL-PAGE CUTE PAYMENT (Wallet + STRICTLY ABA & KHQR ONLY) */}
      {step === 'pay' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="space-y-4 rounded-[28px] border border-[#F3C4D8] bg-white p-5 sm:p-7 lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-[#2A1121]">
              {t.topup.selectMethod}
            </h2>

            {/* Wallet payment option */}
            <div
              className={`rounded-2xl border p-4 transition-all ${
                paymentMethod === 'wallet'
                  ? 'border-[#D81B68] bg-gradient-to-r from-[#FFF0F6] to-[#FFE1EE]'
                  : 'border-[#F3CFE0] bg-[#FFFBFD]'
              }`}
            >
              <button
                type="button"
                onClick={() => (user ? setPaymentMethod('wallet') : onOpenLogin())}
                className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PaymentLogo method="wallet" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#2A1121]">
                      {t.topup.walletOptionName}
                    </div>
                    <div className="text-xs text-[#6E455C]">
                      {user
                        ? `${t.topup.walletBalanceLabel}: ${formatUsd(walletBalance)}`
                        : t.auth.subtitle}
                    </div>
                  </div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    paymentMethod === 'wallet' && user
                      ? 'border-[#D81B68] bg-[#D81B68] text-white'
                      : 'border-[#E6B8CC] bg-white'
                  }`}
                >
                  {paymentMethod === 'wallet' && user && <Check className="h-3 w-3" />}
                </span>
              </button>

              {user && paymentMethod === 'wallet' && !walletEnough && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs text-[#9B1C1C]">
                  <span>{t.topup.walletInsufficient}</span>
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="btn-hd-primary cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap"
                  >
                    {t.topup.depositNow}
                  </button>
                </div>
              )}
            </div>

            {/* Strictly ABA & KHQR Bank Options */}
            <div className="space-y-3">
              {BANK_METHODS.map((pm) => {
                const active = pm.id === paymentMethod;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#D81B68] bg-gradient-to-r from-[#FFF0F6] to-[#FFE1EE] shadow-[0_6px_16px_-10px_rgba(201,20,92,0.4)]'
                        : 'border-[#F3CFE0] bg-white hover:border-[#E48EB5]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <PaymentLogo method={pm.id} className="h-9" />
                      <div>
                        <div className="text-sm font-bold text-[#2A1121]">{pm.name}</div>
                        <div className="text-xs text-[#7B4D66]">
                          {isKm ? pm.noteKm : pm.noteEn}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? 'border-[#D81B68] bg-[#D81B68] text-white'
                          : 'border-[#E6B8CC] bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right column: Clean payment summary (QR appears ONLY after clicking Pay!) */}
          <div className="flex flex-col justify-between rounded-[28px] border border-[#F3C4D8] bg-gradient-to-b from-[#FFF3F8] to-[#FCE4EF] p-6 lg:col-span-5">
            <div className="space-y-4">
              {paymentMethod === 'wallet' && user ? (
                <div className="rounded-[24px] border border-[#F2C3D7] bg-white p-6 text-center shadow-sm">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF0F6] text-[#C9145C]">
                    <Wallet className="h-7 w-7" />
                  </div>
                  <div className="mt-3 text-xs font-medium text-[#7B4D66]">
                    {t.topup.walletOptionName}
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-[#C9145C]">
                    {formatUsd(pricing.totalUsd)}
                  </div>
                  <div className="mt-2 text-xs text-[#6E455C]">
                    {t.topup.walletBalanceLabel}:{' '}
                    <span className="font-display font-bold tabular-nums text-[#2A1121]">
                      {formatUsd(walletBalance)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center rounded-[24px] border border-[#F2C3D7] bg-white p-6 text-center shadow-sm">
                  <img
                    src={MASCOT_SCOOTER_URL}
                    alt=""
                    aria-hidden="true"
                    className="animate-mascot-bob h-24 w-auto object-contain drop-shadow-[0_10px_18px_rgba(179,18,83,0.16)]"
                  />
                  <div className="mt-3">
                    <PaymentLogo method={paymentMethod} className="h-9" />
                  </div>
                  <div className="mt-3 font-display text-3xl font-bold tabular-nums text-[#C9145C]">
                    {formatUsd(pricing.totalUsd)}
                  </div>
                  <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-[#6E455C]">
                    {t.topup.scanPrompt}
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-[#F2C3D7] bg-white p-4 text-xs text-[#5C3147]">
                <div className="flex justify-between py-1">
                  <span>{t.topup.itemLabel}</span>
                  <span className="font-semibold text-[#2A1121]">{product.title}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>{t.topup.packageLabel}</span>
                  <span className="font-semibold text-[#2A1121]">
                    {selectedPackage.label} × {quantity}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0">{t.topup.accountLabel}</span>
                  <span className="truncate font-mono font-semibold text-[#2A1121]">
                    {playerId.trim()}
                    {product.needsServerId && serverId.trim() ? ` (${serverId.trim()})` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0">Telegram</span>
                  <span className="truncate font-mono font-semibold text-[#0284C7]">
                    {telegramUsername.trim()}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-[#F4D0E0] pt-2">
                  <span className="text-sm font-semibold text-[#2A1121]">{t.topup.total}</span>
                  <span className="font-display text-xl font-bold tabular-nums text-[#C9145C]">
                    {formatUsd(pricing.totalUsd)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="open-qr-pay-btn"
              disabled={submitting || (paymentMethod === 'wallet' && !walletEnough)}
              onClick={handlePayClick}
              className="btn-hd-primary mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {paymentMethod === 'wallet'
                  ? t.topup.confirmPay
                  : `${t.topup.payBtn} ${formatUsd(pricing.totalUsd)}`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Single QR Payment Overlay with bouncing astronaut rocket mascot behind it */}
      <QrPaymentOverlay
        open={qrOpen && paymentMethod !== 'wallet'}
        seed={`${product.id}-${playerId}-${pricing.totalUsd}-${paymentMethod}`}
        amountText={formatUsd(pricing.totalUsd)}
        merchant="Sakura TopUp"
        method={paymentMethod === 'khqr' ? 'khqr' : 'aba'}
        title={t.topup.qrOverlayTitle}
        hint={t.topup.qrScanHint}
        cancelLabel={t.topup.cancelBtn}
        confirmLabel={t.topup.confirmPaidBtn}
        submitting={submitting}
        isKm={isKm}
        orderDraft={khqrOrderDraft}
        onCancel={() => setQrOpen(false)}
        onConfirm={(meta) => {
          void handleConfirmPayment(meta);
        }}
      />

      {/* STEP 3: DETAILED BEAUTIFUL RECEIPT + PRO APP COPYABLE CREDENTIALS BOX */}
      {step === 'receipt' && createdOrder && (
        <div
          data-testid="order-receipt"
          className="mx-auto max-w-xl rounded-[30px] border border-[#F3C4D8] bg-white p-6 text-center shadow-[0_20px_50px_-24px_rgba(179,18,83,0.3)] sm:p-9"
        >
          <div className="relative mx-auto flex w-fit items-center justify-center">
            <img
              src={MASCOT_RECEIPT_URL}
              alt=""
              aria-hidden="true"
              className="animate-mascot-bob h-28 w-auto object-contain drop-shadow-[0_12px_20px_rgba(179,18,83,0.18)]"
            />
            <div className="absolute -right-2 -bottom-1 flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-white bg-gradient-to-br from-[#FF5CA1] to-[#C9145C] text-white shadow-md">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-[#2A1121]">
            {t.topup.orderSuccess}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#6E455C]">
            {t.topup.orderSuccessSub}
          </p>

          {/* Real-time Delivery Truck Progress Line:
              - Pro Apps drive automatically and reveal Gmail/Password ONLY on completion
              - All other products wait strictly for Telegram Bot button clicks */}
          <div className="mt-5 text-left">
            <DeliveryStatusTrack status={liveReceiptStatus} isKm={isKm} />
          </div>

          {/* Waiting banner for Pro Apps while the truck is still on the road */}
          {createdOrder.deliveryEmail &&
            createdOrder.deliveryPassword &&
            liveReceiptStatus !== 'completed' && (
              <div
                data-testid="pro-credentials-waiting"
                className="mt-4 flex items-center gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-left text-xs text-[#92400E]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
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
                      ? 'Gmail និង Password នឹងបង្ហាញឡើងស្វ័យប្រវត្តិពេលឡានទៅដល់ «រួចរាល់»។'
                      : 'Your Gmail and Password will appear automatically once delivery reaches Completed.'}
                  </div>
                </div>
              </div>
            )}

          {/* Copyable Pro App Credentials Box — revealed ONLY when truck reaches Completed */}
          {createdOrder.deliveryEmail &&
            createdOrder.deliveryPassword &&
            liveReceiptStatus === 'completed' && (
            <div
              data-testid="pro-credentials-box"
              className="ice-box-red mt-5 rounded-2xl p-4 text-left"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#9B134C]">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>{t.topup.credentialsTitle}</span>
                </div>
                <span className="rounded-md bg-[#FFE4EE] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                  {t.topup.credentialsDemoBadge}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5CBE0] bg-white px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#7B4D66]">
                      <Mail className="h-3 w-3" />
                      {t.topup.emailLabel}
                    </div>
                    <div className="truncate font-mono text-xs font-bold text-[#2A1121]">
                      {createdOrder.deliveryEmail}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', createdOrder.deliveryEmail!)}
                    className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#7D1844]"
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

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F5CBE0] bg-white px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#7B4D66]">
                      <KeyRound className="h-3 w-3" />
                      {t.topup.passwordLabel}
                    </div>
                    <div className="truncate font-mono text-xs font-bold text-[#2A1121]">
                      {createdOrder.deliveryPassword}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('password', createdOrder.deliveryPassword!)}
                    className="btn-hd-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#7D1844]"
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
            </div>
          )}

          {/* Detailed Receipt Slip */}
          <div className="mt-4 rounded-2xl border border-[#F3C4D8] bg-[#FFF9FB] p-4 text-left sm:p-5">
            <div className="flex items-center justify-between border-b border-dashed border-[#F2C3D7] pb-3">
              <div>
                <div className="text-[11px] text-[#7B4D66]">{t.topup.orderIdLabel}</div>
                <div className="font-mono text-base font-bold text-[#2A1121]">{createdOrder.id}</div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('orderId', createdOrder.id)}
                className="btn-hd-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#7D1844]"
              >
                {copiedField === 'orderId' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#0D7A56]" />
                    <span className="text-[#0D7A56]">{t.topup.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t.topup.copy}</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs text-[#5C3147]">
              <div className="flex items-center justify-between gap-3">
                <span>{t.topup.buyerLabel}</span>
                <span className="truncate font-semibold text-[#2A1121]">
                  {createdOrder.buyerName}
                </span>
              </div>
              {createdOrder.telegramUsername && (
                <div className="flex items-center justify-between gap-3">
                  <span>Telegram</span>
                  <span className="truncate font-mono font-bold text-[#0284C7]">
                    {createdOrder.telegramUsername}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span>{t.topup.dateTimeLabel}</span>
                <span className="font-mono font-semibold text-[#2A1121]">
                  {createdOrder.createdAt}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>{t.topup.itemLabel}</span>
                <span className="font-semibold text-[#2A1121]">{createdOrder.productTitle}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>{t.topup.packageLabel}</span>
                <span className="font-semibold text-[#2A1121]">
                  {createdOrder.packageLabel} × {createdOrder.quantity}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0">{t.topup.accountLabel}</span>
                <span className="truncate font-mono font-semibold text-[#2A1121]">
                  {createdOrder.playerId}
                  {createdOrder.serverId ? ` (${createdOrder.serverId})` : ''}
                </span>
              </div>
              {createdOrder.discountUsd > 0 && (
                <div className="flex items-center justify-between gap-3 text-[#0D7A56]">
                  <span>{t.topup.discount} ({createdOrder.promoCode})</span>
                  <span className="font-display font-bold tabular-nums">
                    -{formatUsd(createdOrder.discountUsd)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span>{t.topup.methodLabel}</span>
                <PaymentLogo method={createdOrder.paymentMethod} className="h-6" />
              </div>
              <div className="flex items-center justify-between border-t border-[#F4D0E0] pt-3 text-sm">
                <span className="font-semibold text-[#2A1121]">{t.topup.paidTotal}</span>
                <span className="font-display text-xl font-bold tabular-nums text-[#C9145C]">
                  {formatUsd(createdOrder.totalUsd)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onOpenHistory}
              className="btn-hd-secondary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-semibold text-[#7D1844]"
            >
              {t.topup.viewHistory}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="btn-hd-primary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-5 text-sm font-semibold text-white"
            >
              {t.topup.continueShopping}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
