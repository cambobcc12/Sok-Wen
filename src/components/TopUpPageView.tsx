import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  HelpCircle,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Minus,
  Plus,
  SearchCheck,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { MASCOT_RECEIPT_URL, MASCOT_SCOOTER_URL } from '../data/catalog';
import type { Translations } from '../lib/i18n';
import {
  calculatePriceBreakdown,
  canPayWithWallet,
  detectBoostPlatform,
  formatUsd,
  generateOrderId,
  getEffectiveDiscountPercent,
  getIceBorderTier,
  isBoostProduct,
  isRobloxProduct,
  normalizeTelegramUsername,
  validateBoostLink,
  validateTopUpForm,
  type BoostPlatform,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethodId,
  type ProductItem,
  type PromoCodeRule,
  type UserProfileData,
} from '../utils/storeLogic';
import { AbaKhqrCombinedLogo, RealWalletLogo, TelegramLogoSvg } from './BrandLogo';
import { OrderReceiptView } from './OrderReceiptView';
import { ProductArtwork } from './ProductArtwork';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';
import { RedIceShatterCard } from './RedIceShatterCard';
import { FrostCapSvg, ProAppIcePackageList } from './ProAppIcePackageList';
import { SafeAvatar } from './SafeAvatar';
import { FlashSaleCountdown } from './FlashSaleCountdown';
import { isVipCardKind, resolvePackageKind } from '../utils/platformAnalytics';
import { PackageArtIcon, VipCardPillBadge } from './PackageBadgeIcons';


const CUSTOMER_TG_STORAGE_KEY = 'sakura_topup_customer_tg_v1';

interface BoostGuideConfig {
  labelKm: string;
  labelEn: string;
  placeholderKm: string;
  placeholderEn: string;
  bannerKm: string;
  bannerEn: string;
  guideTitleKm: string;
  guideTitleEn: string;
  stepsKm: string[];
  stepsEn: string[];
  goodExamples: string[];
  badExamples: string[];
}

const BOOST_LINK_GUIDES: Record<BoostPlatform, BoostGuideConfig> = {
  telegram: {
    labelKm: 'លីង Bot Channel / ឆានែល Telegram *',
    labelEn: 'Telegram Bot Channel / Channel Link *',
    placeholderKm: 'https://t.me/my_channel ឬ https://t.me/my_bot',
    placeholderEn: 'https://t.me/my_channel or https://t.me/my_bot',
    bannerKm:
      'សេវាកម្មប៊ូស Telegram ត្រូវប្រើលីង Bot Channel ឬ Public Channel Telegram (ឧ. https://t.me/my_channel ឬ https://t.me/my_bot)',
    bannerEn:
      'Telegram Boost requires a Bot Channel or Channel link (e.g. https://t.me/my_channel or https://t.me/my_bot).',
    guideTitleKm: 'របៀបដាក់លីង Bot Channel / ឆានែល Telegram ឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid Telegram Bot Channel / Channel Link',
    stepsKm: [
      'បើក Bot Channel ឬ Public Channel Telegram ដែលអ្នកចង់ប៊ូស។',
      'ចុចលើឈ្មោះ Channel ឬ Bot → ចុចលើ «Copy Link» (ឬ Invite Link)។',
      'យកលីង https://t.me/... មកបិទភ្ជាប់នៅប្រអប់ខាងក្រោម (កុំដាក់លេខទូរស័ព្ទ ឬលីង TikTok/Facebook)។',
    ],
    stepsEn: [
      'Open the Telegram Bot Channel or Public Channel you want to boost.',
      'Tap the channel/bot name → tap Copy Link (or Invite Link).',
      'Paste the https://t.me/... link below (do not paste phone numbers or TikTok/Facebook links).',
    ],
    goodExamples: [
      'https://t.me/sakura_channel',
      'https://t.me/my_boost_bot',
      'https://t.me/+AbCdEfGhIjKlMn',
    ],
    badExamples: [
      'https://tiktok.com/@username',
      '012345678',
      'my channel name',
    ],
  },
  tiktok: {
    labelKm: 'លីង TikTok (វីដេអូ ឬ ប្រូហ្វាល់) *',
    labelEn: 'TikTok Link (Video or Profile) *',
    placeholderKm: 'https://www.tiktok.com/@username/video/... ឬ https://vt.tiktok.com/...',
    placeholderEn: 'https://www.tiktok.com/@username/video/... or https://vt.tiktok.com/...',
    bannerKm:
      'សេវាកម្មប៊ូស TikTok ត្រូវប្រើលីង TikTok ផ្ទាល់ (ឧ. https://www.tiktok.com/@username ឬ https://vt.tiktok.com/...)',
    bannerEn:
      'TikTok Boost requires a direct TikTok link (e.g. https://www.tiktok.com/@username or https://vt.tiktok.com/...).',
    guideTitleKm: 'របៀបដាក់លីង TikTok ឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid TikTok Boost Link',
    stepsKm: [
      'បើកកម្មវិធី TikTok ហើយចូលទៅកាន់វីដេអូ ឬប្រូហ្វាល់ដែលអ្នកចង់ប៊ូស។',
      'ចុចប៊ូតុង Share (សញ្ញាព្រួញ) → ជ្រើសរើស «Copy Link»។',
      'យកលីង https://www.tiktok.com/... ឬ https://vt.tiktok.com/... មកបិទភ្ជាប់នៅប្រអប់ខាងក្រោម។',
    ],
    stepsEn: [
      'Open TikTok and go to the video or profile you want to boost.',
      'Tap Share → select Copy Link.',
      'Paste the https://www.tiktok.com/... or https://vt.tiktok.com/... link below.',
    ],
    goodExamples: [
      'https://www.tiktok.com/@sakura_kh/video/7123456789',
      'https://vt.tiktok.com/ZS123456/',
      'https://www.tiktok.com/@sakura_kh',
    ],
    badExamples: [
      'https://t.me/sakura_channel',
      '123456789',
      'my tiktok video',
    ],
  },
  facebook: {
    labelKm: 'លីង Facebook (ផេក ឬ ផុស/វីដេអូ) *',
    labelEn: 'Facebook Link (Page, Post, or Video) *',
    placeholderKm: 'https://www.facebook.com/yourpage ឬ https://fb.watch/...',
    placeholderEn: 'https://www.facebook.com/yourpage or https://fb.watch/...',
    bannerKm:
      'សេវាកម្មប៊ូស Facebook ត្រូវប្រើលីង Facebook ផ្ទាល់ (ឧ. https://www.facebook.com/yourpage)',
    bannerEn:
      'Facebook Boost requires a valid Facebook URL (e.g. https://www.facebook.com/yourpage).',
    guideTitleKm: 'របៀបដាក់លីង Facebook ឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid Facebook Boost Link',
    stepsKm: [
      'បើក Facebook ហើយចូលទៅផេក ប្រូហ្វាល់ ឬផុស/វីដេអូដែលអ្នកចង់ប៊ូស។',
      'ចុច Share ឬ (…) → ជ្រើសរើស «Copy Link» (ត្រូវបើកជា Public)។',
      'យកលីង https://www.facebook.com/... ឬ https://fb.watch/... មកបិទភ្ជាប់នៅប្រអប់ខាងក្រោម។',
    ],
    stepsEn: [
      'Open Facebook and navigate to the public page, post, or video to boost.',
      'Tap Share or (…) → select Copy Link.',
      'Paste the https://www.facebook.com/... or https://fb.watch/... link below.',
    ],
    goodExamples: [
      'https://www.facebook.com/sakurashopkh',
      'https://fb.watch/abc123XYZ/',
    ],
    badExamples: [
      'https://t.me/sakura_channel',
      'my facebook page',
    ],
  },
  youtube: {
    labelKm: 'លីង YouTube (វីដេអូ ឬ ឆានែល) *',
    labelEn: 'YouTube Link (Video or Channel) *',
    placeholderKm: 'https://www.youtube.com/watch?v=... ឬ https://youtu.be/...',
    placeholderEn: 'https://www.youtube.com/watch?v=... or https://youtu.be/...',
    bannerKm:
      'សេវាកម្មប៊ូស YouTube ត្រូវប្រើលីង YouTube ផ្ទាល់ (ឧ. https://youtu.be/...)',
    bannerEn:
      'YouTube Boost requires a valid YouTube URL (e.g. https://youtu.be/...).',
    guideTitleKm: 'របៀបដាក់លីង YouTube ឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid YouTube Boost Link',
    stepsKm: [
      'បើក YouTube ហើយចូលទៅកាន់វីដេអូ ឬឆានែលដែលអ្នកចង់ប៊ូស។',
      'ចុច Share → «Copy Link»។',
      'យកលីង https://www.youtube.com/... ឬ https://youtu.be/... មកបិទភ្ជាប់ខាងក្រោម។',
    ],
    stepsEn: [
      'Open YouTube and go to the video or channel to boost.',
      'Tap Share → Copy Link.',
      'Paste the https://www.youtube.com/... or https://youtu.be/... link below.',
    ],
    goodExamples: [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
    ],
    badExamples: [
      'https://www.tiktok.com/@username',
      'my youtube video',
    ],
  },
  instagram: {
    labelKm: 'លីង Instagram (ប្រូហ្វាល់ ឬ ផុស/Reel) *',
    labelEn: 'Instagram Link (Profile, Post, or Reel) *',
    placeholderKm: 'https://www.instagram.com/username ឬ /p/...',
    placeholderEn: 'https://www.instagram.com/username or /p/...',
    bannerKm:
      'សេវាកម្មប៊ូស Instagram ត្រូវប្រើលីង Instagram ផ្ទាល់ (ឧ. https://www.instagram.com/username)',
    bannerEn:
      'Instagram Boost requires a valid Instagram URL (e.g. https://www.instagram.com/username).',
    guideTitleKm: 'របៀបដាក់លីង Instagram ឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid Instagram Boost Link',
    stepsKm: [
      'បើក Instagram ហើយចូលទៅកាន់គណនី ឬផុស/Reel ដែលអ្នកចង់ប៊ូស (ត្រូវបើក Public)។',
      'ចុច (…) ឬ Share → «Copy Link»។',
      'យកលីង https://www.instagram.com/... មកបិទភ្ជាប់ខាងក្រោម។',
    ],
    stepsEn: [
      'Open Instagram and navigate to the public profile, post, or Reel.',
      'Tap (…) or Share → Copy Link.',
      'Paste the https://www.instagram.com/... link below.',
    ],
    goodExamples: [
      'https://www.instagram.com/sakura_kh',
      'https://www.instagram.com/reel/AbCd1234/',
    ],
    badExamples: [
      'https://facebook.com/mypage',
      'sakura_kh',
    ],
  },
  other: {
    labelKm: 'លីងសេវាកម្មប៊ូស (URL) *',
    labelEn: 'Boost Target Link (URL) *',
    placeholderKm: 'https://...',
    placeholderEn: 'https://...',
    bannerKm:
      'គ្រប់សេវាកម្មប៊ូសទាំងអស់ត្រូវប្រើលីង URL ពេញលេញ (ចាប់ផ្តើមដោយ https://...)',
    bannerEn:
      'All boost services require a full URL link starting with https://...',
    guideTitleKm: 'របៀបដាក់លីងប៊ូសឲ្យត្រឹមត្រូវ',
    guideTitleEn: 'How to paste a valid Boost Link',
    stepsKm: [
      'ចូលទៅកាន់វេបសាយ ឬកម្មវិធីដែលអ្នកចង់ប៊ូស។',
      'ចុច Share → «Copy Link» ដើម្បីចម្លងលីងពេញលេញ។',
      'យកលីងដែលចាប់ផ្តើមដោយ https:// មកបិទភ្ជាប់នៅប្រអប់ខាងក្រោម (កុំដាក់ដកឃ្លា ឬលេខ ID ទទេ)។',
    ],
    stepsEn: [
      'Open the app or webpage you want to boost.',
      'Tap Share → Copy Link to copy the full URL.',
      'Paste the https://... link below (no spaces or bare numeric IDs).',
    ],
    goodExamples: [
      'https://t.me/my_channel',
      'https://www.tiktok.com/@username/video/12345',
    ],
    badExamples: [
      '123456789',
      'my channel link',
    ],
  },
};

interface ReorderPreset {
  packageLabel: string;
  playerId: string;
  serverId?: string;
  quantity: number;
}

interface TopUpPageViewProps {
  product: ProductItem;
  initialPromoCode?: string;
  reorderPreset?: ReorderPreset | null;
  vipCashbackRate?: number;
  promoCodes?: PromoCodeRule[];
  snowEnabled?: boolean;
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
  { id: 'aba', name: 'ABA KHQR', noteKm: 'ស្កេនបង់បានគ្រប់ធនាគារ', noteEn: 'Scan to pay with any banking app' },
];

type Step = 'select' | 'pay' | 'receipt';

export const TopUpPageView: React.FC<TopUpPageViewProps> = ({
  product,
  initialPromoCode = '',
  reorderPreset = null,
  vipCashbackRate = 0.01,
  promoCodes,
  snowEnabled = true,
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
  const [shatteredPkgIds, setShatteredPkgIds] = useState<Record<string, boolean>>({});
  const [showBoostGuide, setShowBoostGuide] = useState(false);
  const [showFullMobileDesc, setShowFullMobileDesc] = useState(false);

  const isKm = t.nav.home === 'ទំព័រដើម';
  const billingMode = product.billingMode ?? 'standard';
  const isBoost = isBoostProduct(product);
  const boostPlatform: BoostPlatform | null = isBoost ? detectBoostPlatform(product) : null;
  const boostGuide = boostPlatform ? BOOST_LINK_GUIDES[boostPlatform] : null;
  const isTelegramBoost = boostPlatform === 'telegram';
  const isTelegramProduct = product.id.includes('telegram') || isTelegramBoost;
  const isTikTokProduct = boostPlatform === 'tiktok';
  // Telegram Stars & Premium are fulfilled manually via Telegram Bot buttons, not auto credentials
  const proAppNameHint =
    /capcut|canva|chatgpt|netflix|spotify|youtube\s*premium|disney|adobe|microsoft\s*365|alight\s*motion|lovable|pro\s*app|កម្មវិធីប្រូ|កម្មវិធី\s*pro/i;
  const isProApp =
    !isTelegramProduct &&
    !isBoost &&
    (product.category === 'pro_apps' ||
      billingMode === 'monthly' ||
      billingMode === 'fixed_yearly' ||
      Boolean(product.demoDeliveryEmail?.trim() || product.demoDeliveryPassword?.trim()) ||
      proAppNameHint.test(`${product.id} ${product.title} ${product.publisher}`));
  const isRoblox = !isBoost && !isTelegramProduct && isRobloxProduct(product);
  const gameLookupHint = `${product.id} ${product.artworkVariant ?? ''} ${product.title}`;
  const isMlbbProduct =
    !isBoost &&
    !isTelegramProduct &&
    !isProApp &&
    (product.id === 'mlbb' ||
      product.id === 'starlight-pass' ||
      product.artworkVariant === 'starlight' ||
      /(mlbb|mobile[\s_-]*legends?|starlight)/i.test(gameLookupHint));
  const isFreeFireProduct =
    !isBoost &&
    !isTelegramProduct &&
    !isProApp &&
    (product.id === 'free-fire' ||
      /(free[\s_-]*fire|\bff\b)/i.test(gameLookupHint));
  const effectiveNeedsServerId = Boolean(product.needsServerId || isMlbbProduct);
  const supportsNameVerify =
    isTelegramProduct ||
    isBoost ||
    isRoblox ||
    isMlbbProduct ||
    isFreeFireProduct ||
    product.id === 'genshin' ||
    product.id === 'valorant';
  const showVerifyButton =
    supportsNameVerify && (!isBoost || boostPlatform === 'telegram' || boostPlatform === 'tiktok');

  const specialPackages = useMemo(() => {
    const flagged = product.packages.filter((p) => p.specialDiscount === true);
    if (flagged.length > 0) return flagged;
    // Fallback for existing Firestore-saved products without explicit flags yet:
    // highlight packages that actually have a real discount >= 15%
    return product.packages.filter(
      (p) =>
        getEffectiveDiscountPercent(
          p.priceUsd,
          p.originalPriceUsd,
          p.discountPercent ?? product.discountPercent,
        ) >= 15,
    );
  }, [product.packages, product.discountPercent]);
  const regularPackages = useMemo(() => {
    const specialIds = new Set(specialPackages.map((p) => p.id));
    return product.packages.filter((p) => !specialIds.has(p.id));
  }, [product.packages, specialPackages]);
  const unshatteredSpecialCount = specialPackages.filter((p) => {
    const pct = getEffectiveDiscountPercent(
      p.priceUsd,
      p.originalPriceUsd,
      p.discountPercent ?? product.discountPercent,
    );
    return pct > 0 && !shatteredPkgIds[p.id];
  }).length;

  const boostLinkCheck = useMemo(
    () =>
      isBoost && boostPlatform && playerId.trim().length > 0
        ? validateBoostLink(playerId, boostPlatform)
        : null,
    [isBoost, boostPlatform, playerId],
  );

  useEffect(() => {
    const flagged = product.packages.filter((p) => p.specialDiscount === true);
    const specialSet = new Set(
      (flagged.length > 0
        ? flagged
        : product.packages.filter(
            (p) =>
              getEffectiveDiscountPercent(
                p.priceUsd,
                p.originalPriceUsd,
                p.discountPercent ?? product.discountPercent,
              ) >= 15,
          )
      ).map((p) => p.id),
    );
    const reg = product.packages.filter((p) => !specialSet.has(p.id));
    const defaultPool = reg.length > 0 ? reg : product.packages;
    const presetPkg = reorderPreset
      ? product.packages.find((p) => p.label === reorderPreset.packageLabel)
      : undefined;
    const defaultPkg = presetPkg ?? defaultPool.find((p) => p.popular) ?? defaultPool[0];
    setSelectedPackageId(defaultPkg?.id ?? '');
    setShatteredPkgIds(presetPkg ? { [presetPkg.id]: true } : {});
    setShowBoostGuide(false);
    setShowFullMobileDesc(false);
    setPlayerId(reorderPreset?.playerId ?? '');
    setServerId(reorderPreset?.serverId ?? '');
    setQuantity(
      reorderPreset?.quantity ? Math.max(1, Math.min(20, reorderPreset.quantity)) : 1,
    );
    setPromoInput(initialPromoCode);
    setAppliedPromoInput(initialPromoCode);
    setFormErrors({ playerIdError: null, serverIdError: null, telegramError: null });
    setVerifyResult(null);
    setCreatedOrder(null);
    setLiveReceiptStatus('pending');
    setCopiedField(null);
    setQrOpen(false);
    setStep('select');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [product, initialPromoCode, reorderPreset]);

  const onOrderStatusChangeRef = useRef(onOrderStatusChange);
  useEffect(() => {
    onOrderStatusChangeRef.current = onOrderStatusChange;
  }, [onOrderStatusChange]);

  // Pro Apps drive the delivery truck automatically and reveal Gmail/Password on arrival.
  // All other products wait strictly for Admin Telegram Bot button clicks via /api/orders/status.
  useEffect(() => {
    if (step !== 'receipt' || !createdOrder) return;
    const isAutoCredentialOrder = Boolean(
      createdOrder.deliveryEmail?.trim() || createdOrder.deliveryPassword?.trim(),
    );

    if (isAutoCredentialOrder) {
      setLiveReceiptStatus('pending');
      const toChecking = window.setTimeout(() => {
        setLiveReceiptStatus('checking');
        onOrderStatusChangeRef.current?.(createdOrder.id, 'checking');
      }, 1000);
      const toCompleted = window.setTimeout(() => {
        setLiveReceiptStatus('completed');
        onOrderStatusChangeRef.current?.(createdOrder.id, 'completed');
      }, 3000);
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
          onOrderStatusChangeRef.current?.(createdOrder.id, latest);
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
  }, [step, createdOrder]);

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
            artworkVariant: product.artworkVariant,
            productTitle: product.title,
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
    [playerId, serverId, product.id, product.artworkVariant, product.title, isKm],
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
    } else if (isBoost && boostPlatform === 'tiktok') {
      const check = validateBoostLink(idVal, 'tiktok');
      ready = check.valid;
    } else if (isBoost && boostPlatform === 'telegram') {
      const check = validateBoostLink(idVal, 'telegram');
      ready = check.valid && !check.isInvite;
    } else if (isBoost) {
      ready = false;
    } else if (isRoblox) {
      ready = /^[a-zA-Z0-9_]{3,20}$/.test(idVal.replace(/^@+/, ''));
    } else if (isTelegramProduct) {
      ready = idVal.replace(/^@+/, '').length >= 4 || /t\.me\//i.test(idVal);
    } else if (effectiveNeedsServerId) {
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
    isBoost,
    isRoblox,
    boostPlatform,
    isTelegramProduct,
    playerId,
    serverId,
    product.id,
    effectiveNeedsServerId,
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

    // Mode 2A: ALL Boost services — STRICT platform-specific link-only validation
    if (isBoost && boostPlatform) {
      const check = validateBoostLink(playerId, boostPlatform);
      if (isTelegramBoost) {
        if (!check.valid || !check.normalized) {
          setShowBoostGuide(true);
          setFormErrors({
            playerIdError: isKm ? check.errorKm : check.errorEn,
            serverIdError: null,
            telegramError: null,
          });
          return;
        }
        setFormErrors({ playerIdError: null, serverIdError: null, telegramError: null });
        setPlayerId(check.normalized);
        setTelegramUsername(check.normalized);
        if (user && canPayWithWallet(user.walletBalanceUsd, pricing.totalUsd)) {
          setPaymentMethod('wallet');
        } else if (paymentMethod === 'wallet') {
          setPaymentMethod('aba');
        }
        setStep('pay');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const normalizedTg = normalizeTelegramUsername(telegramUsername);
      const telegramError = normalizedTg
        ? null
        : isKm
          ? 'សូមភ្ជាប់ Telegram @username របស់អ្នកជាមុនសិន (ឧ. @username)។'
          : 'Please link your Telegram @username (e.g. @username).';
      if (!check.valid || !check.normalized) {
        setShowBoostGuide(true);
      }
      setFormErrors({
        playerIdError: check.valid ? null : (isKm ? check.errorKm : check.errorEn),
        serverIdError: null,
        telegramError,
      });
      if (!check.valid || !check.normalized || !normalizedTg) return;
      setPlayerId(check.normalized);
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

    // Mode 2B: Telegram products (Stars / Premium) — single Telegram @username field (no duplicate box)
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

    // Mode 3: Games / Roblox — verify ID field + required customer Telegram @username
    const normalizedTg = normalizeTelegramUsername(telegramUsername);
    const telegramError = normalizedTg
      ? null
      : isKm
        ? 'សូមភ្ជាប់ Telegram @username របស់អ្នកជាមុនសិន (ឧ. @username)។'
        : 'Please link your Telegram @username (e.g. @username).';

    const validation = validateTopUpForm({
      playerId,
      serverId,
      needsServerId: effectiveNeedsServerId,
    });
    setFormErrors({
      playerIdError: validation.playerIdError,
      serverIdError: validation.serverIdError,
      telegramError,
    });
    if (!validation.valid || !normalizedTg) return;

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
      const customEmailOrNote = product.demoDeliveryEmail?.trim() || '';
      const customPasswordOrLink = product.demoDeliveryPassword?.trim() || '';
      const hasCustomDelivery = Boolean(customEmailOrNote || customPasswordOrLink);
      const newOrder: OrderRecord = {
        id: meta?.referenceId || pendingOrderId || generateOrderId(Date.now()),
        productId: product.id,
        productTitle: product.title,
        packageLabel: selectedPackage.label,
        playerId: resolvedPlayerId,
        serverId: supportsNameVerify && effectiveNeedsServerId ? serverId.trim() : undefined,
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
          ? hasCustomDelivery
            ? customEmailOrNote || undefined
            : 'demo.pro@sakuratopup.example'
          : undefined,
        deliveryPassword: isProApp
          ? hasCustomDelivery
            ? customPasswordOrLink || undefined
            : 'DemoPass#2026'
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
      serverId: supportsNameVerify && effectiveNeedsServerId ? serverId.trim() : undefined,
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
    effectiveNeedsServerId,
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
      className="mx-auto max-w-[1200px] px-3 py-3 sm:px-6 sm:py-6"
    >
      {/* Back navigation bar + 3-step indicator */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-5 sm:gap-3">
        <button
          type="button"
          onClick={() => (step === 'pay' ? setStep('select') : onBack())}
          className="btn-glass-top inline-flex min-h-[38px] w-fit cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-xs font-semibold text-[#1E3A8A] whitespace-nowrap sm:min-h-[42px] sm:rounded-xl sm:px-4 sm:text-sm dark:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
          <span>{step === 'pay' ? t.topup.editOrder : t.topup.backToGames}</span>
        </button>

        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold sm:gap-2 sm:text-xs">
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
                className={`rounded-[6px] px-2 py-1 whitespace-nowrap sm:rounded-lg sm:px-2.5 sm:py-1.5 ${
                  isActive
                    ? 'bg-[#0052CC] text-white shadow-xs'
                    : isDone
                      ? 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-blue-500/20 dark:text-blue-200'
                      : 'bg-white text-[#64748B] dark:border dark:border-white/10 dark:bg-[#191922] dark:text-zinc-400'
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
          {/* Left column: Compact horizontal product strip on mobile for Pro Apps, full card on desktop */}
          <div className="space-y-3 sm:space-y-4 lg:col-span-5">
            {isProApp ? (
              <div className="relative rounded-[10px] border border-[#9AD3EE] bg-white shadow-[0_6px_18px_-14px_rgba(14,165,233,0.28)] dark:border-sky-400/30 dark:bg-[#191922]">
                {/* Mobile compact strip (< lg): immediately shows packages above the fold */}
                <div className="p-2.5 lg:hidden">
                  <div className="flex items-center gap-2.5">
                    <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[8px] border border-[#E6F1FA] bg-zinc-50 dark:border-white/10 dark:bg-[#121622]">
                      <ProductArtwork product={product} square compact />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="truncate font-semibold text-[#64748B] dark:text-zinc-400">
                          {product.publisher}
                        </span>
                        <span className="shrink-0 font-bold text-[#0E7250] dark:text-emerald-400">
                          {t.catalog.inStock}
                        </span>
                      </div>
                      <h1 className="mt-0.5 truncate font-display text-[17px] font-bold leading-tight text-[#0F172A] dark:text-zinc-100">
                        {product.title}
                      </h1>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-[#64748B] dark:text-zinc-400">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <ShieldCheck className="h-3 w-3 shrink-0 text-[#1D63ED] dark:text-sky-400" />
                          <span className="truncate">{product.deliveryNote}</span>
                        </span>
                        {product.subtitle && (
                          <button
                            type="button"
                            onClick={() => setShowFullMobileDesc((v) => !v)}
                            className="shrink-0 cursor-pointer font-bold text-[#1D63ED] underline-offset-2 hover:underline dark:text-sky-300"
                          >
                            {showFullMobileDesc
                              ? isKm ? 'លាក់' : 'Hide'
                              : isKm ? 'ព័ត៌មាន' : 'Info'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {showFullMobileDesc && product.subtitle && (
                    <p className="mt-2 border-t border-[#E6F1FA] pt-2 text-[11.5px] leading-[1.55] text-[#475569] dark:border-zinc-800 dark:text-zinc-300">
                      {product.subtitle}
                    </p>
                  )}
                </div>

                {/* Desktop rich banner card (lg+) */}
                <div className="hidden lg:block">
                  <FrostCapSvg
                    variant="panel"
                    className="absolute -top-[8px] left-4 right-4 z-20 h-[16px] w-[calc(100%-32px)]"
                  />
                  <div className="overflow-hidden rounded-t-[9px]">
                    <ProductArtwork product={product} />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-zinc-400">
                      <span className="font-semibold">{product.publisher}</span>
                      <span className="font-semibold text-[#0E7250] dark:text-emerald-400">{t.catalog.inStock}</span>
                    </div>
                    <h1 className="mt-1 font-display text-xl font-bold leading-[1.3] text-[#0F172A] dark:text-zinc-100">
                      {product.title}
                    </h1>
                    <p className="mt-1 text-xs leading-[1.6] text-[#475569] dark:text-zinc-400">{product.subtitle}</p>
                    <div className="mt-3 flex items-center gap-2 border-t border-[#E6F1FA] pt-3 text-xs text-[#475569] dark:border-zinc-800 dark:text-zinc-400">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#1D63ED] dark:text-sky-400" />
                      <span>{product.deliveryNote} · {t.topup.safeNote}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`relative rounded-[14px] border bg-white shadow-sm sm:rounded-[20px] dark:bg-[#191922] ${
                  getIceBorderTier(product.discountPercent) === 'red'
                    ? 'border-[#BFDBFE] dark:border-blue-500/40'
                    : 'border-[#E5E7EB] dark:border-white/10'
                }`}
              >
                <div className="overflow-hidden rounded-t-[13px] sm:rounded-t-[19px]">
                  <ProductArtwork product={product} />
                </div>
                <div className="p-3.5 sm:p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-zinc-400">
                    <span className="font-semibold">{product.publisher}</span>
                    <span className="font-semibold text-[#0E7250] dark:text-emerald-400">{t.catalog.inStock}</span>
                  </div>
                  <h1 className="mt-1 font-display text-xl font-bold leading-[1.3] text-[#0F172A] sm:text-2xl dark:text-zinc-100">
                    {product.title}
                  </h1>
                  <p className="mt-1 text-xs leading-[1.55] text-[#475569] sm:text-sm dark:text-zinc-400">{product.subtitle}</p>
                  <div className="mt-3 flex items-center gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#475569] dark:border-zinc-800 dark:text-zinc-400">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#0052CC] dark:text-[#60A5FA]" />
                    <span>{product.deliveryNote} · {t.topup.safeNote}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Sticky summary card on desktop */}
            <div className="hidden rounded-[24px] border border-[#E5E7EB] bg-gradient-to-b from-[#F8FAFC] to-white p-5 lg:block dark:border-zinc-800 dark:from-[#111827] dark:to-[#14141b]">
              <div className="flex items-center justify-between text-xs text-[#475569] dark:text-zinc-400">
                <span>{t.topup.subtotal} ({quantity}×)</span>
                <span className="font-display font-semibold tabular-nums">
                  {formatUsd(pricing.subtotalUsd)}
                </span>
              </div>
              {pricing.discountUsd > 0 && (
                <div className="mt-2 flex items-center justify-between text-xs text-[#0D7A56] dark:text-emerald-400">
                  <span>{t.topup.discount} ({pricing.appliedCode})</span>
                  <span className="font-display font-semibold tabular-nums">
                    -{formatUsd(pricing.discountUsd)}
                  </span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-3 dark:border-zinc-800">
                <span className="text-sm font-semibold text-[#0F172A] dark:text-zinc-100">{t.topup.total}</span>
                <span className="font-display text-2xl font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
                  {formatUsd(pricing.totalUsd)}
                </span>
              </div>
              {pricing.totalUsd > 0 && (
                <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#F59E0B]/45 bg-[#FEFCE8] px-3 py-1.5 text-[11px] font-bold text-[#854D0E] dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-300">
                  <span className="inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 text-[#D97706] dark:text-amber-400" />
                    <span>
                      {isKm
                        ? `ទទួល Cashback ${Math.round(vipCashbackRate * 100)}%`
                        : `Earn ${Math.round(vipCashbackRate * 100)}% Cashback`}
                    </span>
                  </span>
                  <span className="font-display tabular-nums text-[#B45309] dark:text-amber-300">
                    +{formatUsd(Math.max(0.01, Math.round(pricing.totalUsd * vipCashbackRate * 100) / 100))}
                  </span>
                </div>
              )}
              <button
                type="submit"
                className="btn-hd-primary mt-4 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{t.topup.proceedPay} {formatUsd(pricing.totalUsd)}</span>
              </button>
            </div>
          </div>

          {/* Right column: compact immediately-accessible form on mobile */}
          <div className={`relative lg:col-span-7 ${isProApp ? 'pt-0 lg:pt-20' : 'pt-14 sm:pt-20 lg:pt-20'}`}>
            <div
              className={`pointer-events-none absolute top-0 left-4 z-0 items-end gap-2.5 sm:left-6 ${
                isProApp ? 'hidden lg:flex' : 'flex'
              }`}
              aria-hidden="true"
            >
              <img
                src={MASCOT_SCOOTER_URL}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-20 w-auto object-contain sm:h-28"
              />
              <div className="mb-10 rounded-xl border border-[#DBEAFE] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1E40AF] shadow-xs sm:mb-14 sm:text-xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-200">
                {t.topup.duckGreeting}
              </div>
            </div>

            <div
              className={`relative z-10 border bg-white dark:bg-[#14141b] ${
                isProApp
                  ? 'space-y-4 rounded-[10px] border-[#CFE0EE] p-3 shadow-[0_8px_22px_-16px_rgba(14,116,178,0.2)] sm:space-y-5 sm:p-5 dark:border-zinc-800'
                  : 'space-y-5 rounded-[14px] border-[#E5E7EB] p-3.5 shadow-[0_10px_24px_-18px_rgba(15, 23, 42,0.18)] sm:space-y-6 sm:rounded-[20px] sm:p-6 dark:border-zinc-800'
              }`}
            >
              {/* 1. Choose Package / Duration */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[14px] font-bold text-[#0F172A] sm:text-base dark:text-zinc-100">
                    1.{' '}
                    {isProApp || billingMode === 'monthly'
                      ? t.topup.chooseDuration
                      : `${t.topup.choosePackage} ${product.currencyUnit}`}
                  </h2>
                  <span className="text-[11px] text-[#64748B] sm:text-xs dark:text-zinc-400">
                    {t.catalog.packagesCount(product.packages.length)}
                  </span>
                </div>

                {billingMode === 'fixed_yearly' && (
                  <div className="mb-3 flex items-center gap-2 rounded-2xl border border-[#DBEAFE] bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#1E40AF] dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                    <CalendarDays className="h-4 w-4 shrink-0 text-[#0052CC] dark:text-[#60A5FA]" />
                    <span>{t.topup.fixedYearlyNote}</span>
                  </div>
                )}

                {isBoost && boostGuide && (
                  <div className="mb-3 flex items-center gap-2 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-xs font-medium text-[#991B1B] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
                    {isTelegramBoost ? (
                      <TelegramLogoSvg className="h-4 w-4 shrink-0" />
                    ) : (
                      <Link2 className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400" />
                    )}
                    <span>{isKm ? boostGuide.bannerKm : boostGuide.bannerEn}</span>
                  </div>
                )}

                {isProApp ? (
                  <ProAppIcePackageList
                    packages={product.packages}
                    selectedPackageId={selectedPackage.id}
                    productDiscountPercent={product.discountPercent}
                    inStock={product.stockStatus !== 'out_of_stock'}
                    isKm={isKm}
                    onSelect={(id) => setSelectedPackageId(id)}
                  />
                ) : (
                  <>
                    {/* TOP SECTION: SPECIAL / PROMO PACKAGES (clean normal buttons — no ice shatter) */}
                    {specialPackages.length > 0 && (
                      <div className="mb-3 rounded-[20px] border border-[#BFDBFE] bg-gradient-to-br from-[#F8FAFC] via-white to-[#F8FAFC] p-2.5 sm:mb-4 sm:rounded-[22px] sm:p-3.5 dark:border-blue-500/30 dark:from-[#111827] dark:via-[#171620] dark:to-[#181622]">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#0066FF] to-[#0052CC] text-white shadow-xs">
                              <Sparkles className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="font-display text-[13px] font-extrabold text-[#0F172A] sm:text-sm dark:text-zinc-100">
                                {isKm ? 'កញ្ចប់ពិសេស / ប្រូម៉ូសិន' : 'Special / Promo Packages'}
                              </div>
                              <div className="text-[11px] font-medium text-[#64748B] dark:text-zinc-400">
                                {isKm
                                  ? 'ជ្រើសរើសកញ្ចប់ពិសេសខាងក្រោមបានភ្លាមៗ'
                                  : 'Pick any special package directly below'}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <FlashSaleCountdown isKm={isKm} variant="badge" />
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DBEAFE] px-2.5 py-1 text-[10px] font-bold text-[#1E40AF] dark:bg-blue-500/20 dark:text-blue-200">
                              <span>
                                {isKm
                                  ? `${specialPackages.length} កញ្ចប់ពិសេស`
                                  : `${specialPackages.length} specials`}
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-4">
                          {specialPackages.map((pkg) => {
                            const hasAnyIcon = specialPackages.some(
                              (p) =>
                                isVipCardKind(resolvePackageKind(p, product.category)) ||
                                resolvePackageKind(p, product.category) === 'diamond' ||
                                Boolean(p.iconUrl),
                            );
                            return (
                              <RedIceShatterCard
                                key={pkg.id}
                                pkg={pkg}
                                tone="red"
                                reserveIconSlot={hasAnyIcon}
                                productDiscountPercent={product.discountPercent}
                                active={pkg.id === selectedPackage.id}
                                isKm={isKm}
                                onShatterAndSelect={(id) => setSelectedPackageId(id)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* BOTTOM SECTION: REGULAR PACKAGES (uniform matching inset, width, height & crisp surface) */}
                    {regularPackages.length > 0 && (
                      <div className="rounded-[20px] border border-[#E5E7EB] bg-[#F8FAFC]/75 p-2.5 sm:rounded-[22px] sm:p-3.5 dark:border-zinc-800 dark:bg-zinc-900/55">
                        {(specialPackages.length > 0 ||
                          product.packages.some((p) => isVipCardKind(resolvePackageKind(p, product.category)))) && (
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-bold tracking-wide text-[#475569] uppercase dark:text-zinc-300">
                              {isKm ? 'កញ្ចប់ធម្មតា' : 'Regular Packages'}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                              {product.packages.some((p) => isVipCardKind(resolvePackageKind(p, product.category))) && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[#92400E] dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                                  <Crown className="h-3 w-3 shrink-0 fill-current text-[#D97706]" aria-hidden="true" />
                                  <span>{isKm ? 'សញ្ញា = កាត VIP / សមាជិក' : '= VIP Membership Card'}</span>
                                </span>
                              )}
                              <span className="text-[#64748B] dark:text-zinc-400">
                                {isKm ? `${regularPackages.length} កញ្ចប់` : `${regularPackages.length} packs`}
                              </span>
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-4">
                          {regularPackages.map((pkg) => {
                            const active = pkg.id === selectedPackage.id;
                            const hasAnyIcon = regularPackages.some(
                              (p) =>
                                isVipCardKind(resolvePackageKind(p, product.category)) ||
                                resolvePackageKind(p, product.category) === 'diamond' ||
                                Boolean(p.iconUrl),
                            );
                            return (
                              <RedIceShatterCard
                                key={pkg.id}
                                pkg={pkg}
                                tone="white"
                                snowEnabled={false}
                                showSnowCap={false}
                                reserveIconSlot={hasAnyIcon}
                                requireShatter={false}
                                shattered={true}
                                productDiscountPercent={product.discountPercent}
                                active={active}
                                isKm={isKm}
                                onShatterAndSelect={(id) => setSelectedPackageId(id)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 2. Account Details:
                  - Games/Roblox/TikTok: Verify ID + required customer Telegram @username
                  - Telegram products: Single Telegram @username + Verify (no duplicate box)
                  - Pro Apps & other non-verified items: Single required Gmail or Telegram @username (buy directly, no Verify) */}
              <div className="space-y-3 border-t border-[#E5E7EB] pt-5 dark:border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-zinc-100">2. {t.topup.enterAccount}</h2>
                  {showVerifyButton && (
                    <button
                      type="button"
                      data-testid="verify-id-btn"
                      disabled={verifying}
                      onClick={() => {
                        void handleVerifyAccount();
                      }}
                      className="btn-hd-secondary inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#1E3A8A] whitespace-nowrap disabled:opacity-60 dark:text-blue-200"
                    >
                      {verifying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0052CC] dark:text-[#60A5FA]" />
                      ) : (
                        <SearchCheck className="h-3.5 w-3.5 text-[#0052CC] dark:text-[#60A5FA]" />
                      )}
                      <span>{verifying ? (isKm ? 'កំពុងឆែក...' : 'Checking...') : t.topup.verifyIdBtn}</span>
                    </button>
                  )}
                </div>

                {supportsNameVerify && (
                  <>
                    <div className={effectiveNeedsServerId ? 'grid gap-3 sm:grid-cols-3' : 'grid gap-3'}>
                      <div className={effectiveNeedsServerId ? 'sm:col-span-2' : ''}>
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="player-id-input"
                            className="block text-xs font-semibold text-[#334155] dark:text-zinc-300"
                          >
                            {isBoost && boostGuide
                              ? isKm
                                ? boostGuide.labelKm
                                : boostGuide.labelEn
                              : isRoblox &&
                                  (!product.playerIdLabel.trim() ||
                                    product.playerIdLabel.trim() === 'Player ID')
                                ? 'Roblox Username'
                                : product.playerIdLabel}
                          </label>
                          {isBoost && boostGuide && (
                            <button
                              type="button"
                              data-testid="boost-guide-toggle"
                              onClick={() => setShowBoostGuide((prev) => !prev)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-bold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/65"
                            >
                              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{isKm ? 'របៀបដាក់លីង' : 'How to paste link'}</span>
                            </button>
                          )}
                        </div>

                        {/* Interactive red guide box explaining exact link format (incl. Bot Channel / Channel for Telegram) */}
                        {isBoost && boostGuide && showBoostGuide && (
                          <div
                            data-testid="boost-guide-box"
                            className="mb-2.5 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B] shadow-xs dark:border-red-500/35 dark:bg-[#221317] dark:text-red-200"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-bold text-[#B91C1C] dark:text-red-300">
                                <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400" />
                                <span>{isKm ? boostGuide.guideTitleKm : boostGuide.guideTitleEn}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowBoostGuide(false)}
                                aria-label={isKm ? 'បិទ' : 'Close'}
                                className="cursor-pointer rounded-md p-0.5 text-[#B91C1C] hover:bg-[#FEE2E2] dark:text-red-300 dark:hover:bg-red-500/20"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <ol className="mt-2 list-decimal space-y-1 pl-4 leading-relaxed text-[#7F1D1D] dark:text-red-200/90">
                              {(isKm ? boostGuide.stepsKm : boostGuide.stepsEn).map((stepLine, idx) => (
                                <li key={idx}>{stepLine}</li>
                              ))}
                            </ol>
                            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                              <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-2 text-[11px] text-[#166534] dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200">
                                <div className="mb-1 font-bold">
                                  {isKm ? '✅ ឧទាហរណ៍ត្រឹមត្រូវ៖' : '✅ Valid examples:'}
                                </div>
                                <div className="space-y-0.5 font-mono break-all">
                                  {boostGuide.goodExamples.map((ex) => (
                                    <div key={ex}>{ex}</div>
                                  ))}
                                </div>
                              </div>
                              <div className="rounded-xl border border-[#FCA5A5] bg-white px-2.5 py-2 text-[11px] text-[#991B1B] dark:border-red-500/35 dark:bg-[#191117] dark:text-red-200">
                                <div className="mb-1 font-bold">
                                  {isKm ? '❌ ឧទាហរណ៍ខុស៖' : '❌ Wrong examples:'}
                                </div>
                                <div className="space-y-0.5 font-mono break-all">
                                  {boostGuide.badExamples.map((ex) => (
                                    <div key={ex}>{ex}</div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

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
                          placeholder={
                            isBoost && boostGuide
                              ? isKm
                                ? boostGuide.placeholderKm
                                : boostGuide.placeholderEn
                              : isRoblox &&
                                  (!product.playerIdPlaceholder.trim() ||
                                    product.playerIdPlaceholder.trim() === '123456789')
                                ? isKm
                                  ? 'ឧ. Builderman'
                                  : 'e.g. Builderman'
                                : product.playerIdPlaceholder
                          }
                          className={`min-h-[46px] w-full rounded-2xl border px-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-[#1b1b26] ${
                            isBoost && boostLinkCheck && !boostLinkCheck.valid
                              ? 'border-[#DC2626] bg-[#FFF5F5] focus:border-[#DC2626] focus:ring-[#DC2626]/20 dark:border-red-500/70 dark:bg-red-950/30'
                              : isBoost && boostLinkCheck?.valid
                                ? 'border-[#10B981] bg-[#F0FDF4] focus:border-[#10B981] focus:ring-[#10B981]/20 dark:border-emerald-500/70 dark:bg-emerald-950/30'
                                : 'border-[#E2E8F0] bg-[#FFFFFF] focus:border-[#0052CC] focus:ring-[#0052CC]/20 dark:border-white/15 dark:bg-[#191922] dark:focus:border-[#0066FF] dark:focus:ring-[#0066FF]/25'
                          }`}
                        />

                        {/* Real-time strict Boost link feedback for ALL boost platforms */}
                        {isBoost && boostGuide && boostLinkCheck && !boostLinkCheck.valid && (
                          <div
                            role="alert"
                            data-testid={isTelegramBoost ? 'telegram-channel-error' : 'boost-link-error'}
                            className="mt-2 flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#991B1B] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200"
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400" />
                            <div className="space-y-0.5 leading-relaxed">
                              <div>{isKm ? boostLinkCheck.errorKm : boostLinkCheck.errorEn}</div>
                              <div className="font-mono text-[11px] font-medium text-[#B91C1C] dark:text-red-300">
                                {isKm ? 'ឧទាហរណ៍ត្រឹមត្រូវ៖ ' : 'Valid example: '}
                                {boostGuide.goodExamples[0]}
                              </div>
                            </div>
                          </div>
                        )}
                        {isBoost && boostLinkCheck?.valid && (
                          <div
                            data-testid={isTelegramBoost ? 'telegram-channel-valid' : 'boost-link-valid'}
                            className="mt-2 flex items-center gap-2 rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-3 py-2 text-xs font-semibold text-[#166534] dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200"
                          >
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
                            <span className="break-all">
                              {isKm ? 'លីងត្រឹមត្រូវ៖ ' : 'Valid link: '}
                              <span className="font-mono">{boostLinkCheck.normalized}</span>
                            </span>
                          </div>
                        )}

                        {formErrors.playerIdError && !(isBoost && boostLinkCheck && !boostLinkCheck.valid) && (
                          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] dark:text-red-400">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{formErrors.playerIdError}</span>
                          </p>
                        )}
                      </div>

                      {effectiveNeedsServerId && (
                        <div>
                          <label
                            htmlFor="server-id-input"
                            className="mb-1.5 block text-xs font-semibold text-[#334155] dark:text-zinc-300"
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
                            className="min-h-[46px] w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-white/15 dark:bg-[#191922] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-[#0066FF] dark:focus:bg-[#1b1b26] dark:focus:ring-[#0066FF]/25"
                          />
                          {formErrors.serverIdError && (
                            <p className="mt-1 text-xs font-medium text-[#B91C1C] dark:text-red-400">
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
                              ? 'border-[#BCE7D5] bg-[#F1FBF6] text-[#0E7250] dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-200'
                              : 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1] dark:border-sky-500/35 dark:bg-sky-950/35 dark:text-sky-200'
                            : 'border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span className="inline-flex items-center gap-2">
                            {verifyResult.ok && verifyResult.avatarUrl && (
                              <SafeAvatar
                                src={verifyResult.avatarUrl}
                                telegramHandle={isTelegramProduct ? playerId : null}
                                alt=""
                                className="h-7 w-7 rounded-full border border-white/80 object-cover shadow-xs dark:border-white/20"
                                fallback={null}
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
                                    : 'bg-[#FEE2E2] text-[#991B1B] dark:bg-red-500/25 dark:text-red-200'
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
                  <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF]/75 p-3.5 dark:border-sky-500/30 dark:bg-sky-950/25">
                    <label
                      htmlFor="customer-telegram-input"
                      className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0C4A6E] dark:text-sky-200"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {supportsNameVerify ? (
                          <TelegramLogoSvg className="h-4 w-4" />
                        ) : (
                          <Mail className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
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
                      <span className="text-[10px] font-semibold text-[#0284C7] dark:text-sky-400">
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
                      className="min-h-[44px] w-full rounded-xl border border-[#7DD3FC] bg-white px-3.5 font-mono text-sm text-[#0C4A6E] placeholder:font-sans placeholder:text-[#649CB8] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 dark:border-sky-500/35 dark:bg-[#191922] dark:text-sky-100 dark:placeholder:text-zinc-500 dark:focus:border-sky-400"
                    />
                    {formErrors.telegramError && (
                      <p className="mt-1 text-xs font-semibold text-[#B91C1C] dark:text-red-400">
                        {formErrors.telegramError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Quantity & Promo Code */}
              {isProApp ? (
                <div className="space-y-3 border-t border-[#DBEAFE] pt-3.5 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0B3B8C] sm:text-sm dark:text-sky-200">
                      {t.topup.quantity}
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border-2 border-[#1D63ED] bg-white text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] active:scale-95 dark:border-sky-400 dark:bg-[#141C2E] dark:text-sky-200 dark:hover:bg-[#1D2D4D]"
                      >
                        <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                      <span className="flex h-8 min-w-[44px] items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-2 font-display text-sm font-black text-[#0B3B8C] tabular-nums dark:border-zinc-700 dark:bg-[#191922] dark:text-white">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        aria-label="Increase quantity"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border-2 border-[#1D63ED] bg-white text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] active:scale-95 dark:border-sky-400 dark:bg-[#141C2E] dark:text-sky-200 dark:hover:bg-[#1D2D4D]"
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <label htmlFor="promo-code-input" className="sr-only">
                      {t.topup.promoLabel}
                    </label>
                    <input
                      id="promo-code-input"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder={isKm ? 'កូដបញ្ចុះតម្លៃ (COUPON)' : 'COUPON CODE'}
                      className="min-h-[40px] min-w-0 flex-1 rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] px-3 font-mono text-xs font-bold tracking-wider uppercase text-[#0F172A] placeholder:font-sans placeholder:tracking-wider placeholder:text-[#94A3B8] focus:border-[#1D63ED] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/20 dark:border-zinc-700 dark:bg-[#191922] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#60A5FA] dark:focus:bg-[#191922]"
                    />
                    <button
                      type="button"
                      onClick={() => setAppliedPromoInput(promoInput)}
                      className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[#1D63ED] px-4 text-xs font-extrabold text-white whitespace-nowrap transition-colors hover:bg-[#1D4ED8] active:scale-[0.98]"
                    >
                      <Tag className="h-3.5 w-3.5" />
                      <span>{t.topup.applyPromo}</span>
                    </button>
                  </div>
                  {pricing.promoError && (
                    <p className="text-xs font-medium text-[#B91C1C] dark:text-red-400">{pricing.promoError}</p>
                  )}
                  {pricing.appliedCode && !pricing.promoError && (
                    <p className="text-xs font-semibold text-[#0D7A56] dark:text-emerald-400">
                      {t.topup.savedText(pricing.appliedCode, formatUsd(pricing.discountUsd))}
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 border-t border-[#E5E7EB] pt-5 sm:grid-cols-2 dark:border-zinc-800">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#334155] dark:text-zinc-300">
                      {t.topup.quantity}
                    </span>
                    <div className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-1 dark:border-white/15 dark:bg-[#191922]">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A] dark:text-zinc-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center font-display text-base font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        aria-label="Increase quantity"
                        className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A] dark:text-zinc-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="promo-code-input"
                      className="mb-1.5 block text-xs font-semibold text-[#334155] dark:text-zinc-300"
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
                        className="min-h-[46px] min-w-0 flex-1 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 font-mono text-xs uppercase text-[#0F172A] placeholder:font-sans placeholder:normal-case placeholder:text-[#94A3B8] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-white/15 dark:bg-[#191922] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-[#0066FF] dark:focus:bg-[#1b1b26] dark:focus:ring-[#0066FF]/25"
                      />
                      <button
                        type="button"
                        onClick={() => setAppliedPromoInput(promoInput)}
                        className="btn-hd-secondary inline-flex min-h-[46px] shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold text-[#1E3A8A] whitespace-nowrap dark:text-blue-200"
                      >
                        <Tag className="h-3.5 w-3.5" />
                        <span>{t.topup.applyPromo}</span>
                      </button>
                    </div>
                    {pricing.promoError && (
                      <p className="mt-1 text-xs font-medium text-[#B91C1C] dark:text-red-400">{pricing.promoError}</p>
                    )}
                    {pricing.appliedCode && !pricing.promoError && (
                      <p className="mt-1 text-xs font-medium text-[#0D7A56] dark:text-emerald-400">
                        {t.topup.savedText(pricing.appliedCode, formatUsd(pricing.discountUsd))}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Mobile/Tablet summary & submit button */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F1F5F9] p-4 lg:hidden dark:border-blue-500/25 dark:bg-[#111827]">
                <div className="flex items-center justify-between text-xs text-[#475569] dark:text-zinc-400">
                  <span>{t.topup.subtotal} ({quantity}×)</span>
                  <span className="font-display font-semibold tabular-nums">
                    {formatUsd(pricing.subtotalUsd)}
                  </span>
                </div>
                {pricing.discountUsd > 0 && (
                  <div className="mt-1 flex items-center justify-between text-xs text-[#0D7A56] dark:text-emerald-400">
                    <span>{t.topup.discount} ({pricing.appliedCode})</span>
                    <span className="font-display font-semibold tabular-nums">
                      -{formatUsd(pricing.discountUsd)}
                    </span>
                  </div>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-[#E5E7EB] pt-2.5 dark:border-zinc-800">
                  <span className="text-sm font-semibold text-[#0F172A] dark:text-zinc-100">{t.topup.total}</span>
                  <span
                    data-testid="checkout-total-mobile"
                    className="font-display text-2xl font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]"
                  >
                    {formatUsd(pricing.totalUsd)}
                  </span>
                </div>
                {pricing.totalUsd > 0 && (
                  <div className="mt-2 flex items-center justify-between rounded-xl border border-[#F59E0B]/45 bg-[#FEFCE8] px-3 py-1.5 text-[11px] font-bold text-[#854D0E] dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-300">
                    <span className="inline-flex items-center gap-1">
                      <Coins className="h-3.5 w-3.5 text-[#D97706] dark:text-amber-400" />
                      <span>
                        {isKm
                          ? `ទទួល Cashback ${Math.round(vipCashbackRate * 100)}%`
                          : `Earn ${Math.round(vipCashbackRate * 100)}% Cashback`}
                      </span>
                    </span>
                    <span className="font-display tabular-nums text-[#B45309] dark:text-amber-300">
                      +{formatUsd(Math.max(0.01, Math.round(pricing.totalUsd * vipCashbackRate * 100) / 100))}
                    </span>
                  </div>
                )}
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
          <div className="space-y-4 rounded-[28px] border border-[#E5E7EB] bg-white p-5 sm:p-7 lg:col-span-7 dark:border-zinc-800 dark:bg-[#14141b]">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-zinc-100">
              {t.topup.selectMethod}
            </h2>

            {/* Unified ABA KHQR Bank Option (matches reference) */}
            <div className="space-y-3">
              {BANK_METHODS.map((pm) => {
                const active = paymentMethod !== 'wallet';
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod('aba')}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#0B63CE] bg-[#F4F8FF] shadow-[0_6px_16px_-10px_rgba(11,99,206,0.35)] dark:border-[#38BDF8] dark:bg-[#102033]'
                        : 'border-[#E6EBF2] bg-white hover:border-[#93C5FD] dark:border-white/10 dark:bg-[#191922] dark:hover:border-sky-500/45'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <AbaKhqrCombinedLogo className="h-11 w-11" />
                      <div>
                        <div className="text-sm font-extrabold text-[#0B57D0] dark:text-sky-300">{pm.name}</div>
                        <div className="text-xs text-[#64748B] dark:text-zinc-400">
                          {isKm ? pm.noteKm : pm.noteEn}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? 'border-[#0B63CE] bg-[#0B63CE] text-white'
                          : 'border-[#CBD5E1] bg-white dark:border-zinc-600 dark:bg-[#14141b]'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Wallet payment option */}
            <div
              className={`rounded-2xl border p-4 transition-all ${
                paymentMethod === 'wallet'
                  ? 'border-[#1D63ED] bg-[#F0F6FF] shadow-[0_6px_18px_-12px_rgba(29,99,237,0.45)] dark:border-[#3B82F6] dark:bg-[#142038]'
                  : 'border-[#E6EBF2] bg-white hover:border-[#93C5FD] dark:border-white/10 dark:bg-[#191922] dark:hover:border-blue-500/45'
              }`}
            >
              <button
                type="button"
                onClick={() => (user ? setPaymentMethod('wallet') : onOpenLogin())}
                className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <RealWalletLogo className="h-11 w-11" />
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-extrabold ${
                        paymentMethod === 'wallet'
                          ? 'text-[#1D63ED] dark:text-[#60A5FA]'
                          : 'text-[#1D4ED8] dark:text-[#93C5FD]'
                      }`}
                    >
                      {t.topup.walletOptionName}
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-zinc-400">
                      {user
                        ? `${t.topup.walletBalanceLabel}: ${formatUsd(walletBalance)}`
                        : t.auth.subtitle}
                    </div>
                  </div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    paymentMethod === 'wallet' && user
                      ? 'border-[#1D63ED] bg-[#1D63ED] text-white'
                      : 'border-[#CBD5E1] bg-white dark:border-zinc-600 dark:bg-[#14141b]'
                  }`}
                >
                  {paymentMethod === 'wallet' && user && <Check className="h-3 w-3" />}
                </span>
              </button>

              {user && paymentMethod === 'wallet' && !walletEnough && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-2 text-xs text-[#9B1C1C] dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200">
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
          </div>

          {/* Right column: Clean payment summary (QR appears ONLY after clicking Pay!) */}
          <div className="flex flex-col justify-between rounded-[28px] border border-[#E5E7EB] bg-gradient-to-b from-[#F8FAFC] to-[#DBEAFE] p-6 lg:col-span-5 dark:border-zinc-800 dark:from-[#111827] dark:to-[#14141b]">
            <div className="space-y-4">
              {paymentMethod === 'wallet' && user ? (
                <div className="rounded-[24px] border border-[#E5E7EB] bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#191922]">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC] dark:bg-blue-500/20 dark:text-[#60A5FA]">
                    <Wallet className="h-7 w-7" />
                  </div>
                  <div className="mt-3 text-xs font-medium text-[#64748B] dark:text-zinc-400">
                    {t.topup.walletOptionName}
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
                    {formatUsd(pricing.totalUsd)}
                  </div>
                  <div className="mt-2 text-xs text-[#475569] dark:text-zinc-400">
                    {t.topup.walletBalanceLabel}:{' '}
                    <span className="font-display font-bold tabular-nums text-[#0F172A] dark:text-zinc-100">
                      {formatUsd(walletBalance)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center rounded-[24px] border border-[#E5E7EB] bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#191922]">
                  <img
                    src={MASCOT_SCOOTER_URL}
                    alt=""
                    aria-hidden="true"
                    className="animate-mascot-bob h-24 w-auto object-contain drop-shadow-[0_10px_18px_rgba(15, 23, 42,0.16)]"
                  />
                  <div className="mt-3">
                    <AbaKhqrCombinedLogo className="h-12 w-12" />
                  </div>
                  <div className="mt-3 font-display text-3xl font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
                    {formatUsd(pricing.totalUsd)}
                  </div>
                  <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-[#475569] dark:text-zinc-400">
                    {t.topup.scanPrompt}
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs text-[#334155] dark:border-white/10 dark:bg-[#191922] dark:text-zinc-300">
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0 dark:text-zinc-400">{t.topup.itemLabel}</span>
                  <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">{product.title}</span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0 dark:text-zinc-400">{t.topup.packageLabel}</span>
                  <span className="truncate font-semibold text-[#0F172A] dark:text-zinc-100">
                    {selectedPackage.label} × {quantity}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0 dark:text-zinc-400">{t.topup.accountLabel}</span>
                  <span className="truncate font-mono font-semibold text-[#0F172A] dark:text-zinc-100">
                    {playerId.trim()}
                    {effectiveNeedsServerId && serverId.trim() ? ` (${serverId.trim()})` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="shrink-0 dark:text-zinc-400">Telegram</span>
                  <span className="truncate font-mono font-semibold text-[#0284C7] dark:text-sky-400">
                    {telegramUsername.trim()}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-[#E5E7EB] pt-2 dark:border-zinc-800">
                  <span className="text-sm font-semibold text-[#0F172A] dark:text-zinc-100">{t.topup.total}</span>
                  <span className="font-display text-xl font-bold tabular-nums text-[#0052CC] dark:text-[#60A5FA]">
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

      {/* STEP 3: UNIFIED RECEIPT (shared across all services) */}
      {step === 'receipt' && createdOrder && (
        <OrderReceiptView
          order={createdOrder}
          liveStatus={liveReceiptStatus}
          isKm={isKm}
          onOpenHistory={onOpenHistory}
          onBack={onBack}
        />
      )}
    </section>
  );
};
