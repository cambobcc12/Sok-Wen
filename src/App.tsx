import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  CirclePlus,
  Clock,
  Crown,
  Download,
  Gift,
  Heart,
  LogIn,
  Menu,
  PackageSearch,
  Pin,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CATALOG_PRODUCTS,
  DEFAULT_SITE_CONFIG,
  MASCOT_RECEIPT_URL,
  MASCOT_SCOOTER_URL,
  MASCOT_WALLET_URL,
} from './data/catalog';
import { BUNDLED_IMAGES, resolveAssetUrl, resolveBannerImageUrl } from './utils/assetUrls';
import { isAuthorizedAdminEmail } from './config/admins';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { COPY, type Locale } from './lib/i18n';
import {
  applyWalletDeduction,
  applyWalletDeposit,
  computeVipStatus,
  DEFAULT_BANK_LOGOS,
  DEFAULT_PROMO_CODES,
  filterProducts,
  formatUsd,
  getIceBorderTier,
  getStartingPrice,
  type BankLogoItem,
  type CustomTelegramGift,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethodId,
  type ProductItem,
  type PromoBanner,
  type PromoCodeRule,
  normalizeSystemNotice,
  DEFAULT_SYSTEM_NOTICE,
  type SiteConfig,
  type SystemNotice,
  type UserProfileData,
  type WalletTransaction,
} from './utils/storeLogic';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthModal, type MemberLoginPayload } from './components/AuthModal';
import {
  HeaderAccountDropdown,
  HeaderThemeDropdown,
} from './components/HeaderDropdowns';
import { WalletTopUpPageView } from './components/WalletTopUpPageView';
import { computeBadgeDocId, computeRewardCoins } from './utils/authHelpers';
import {
  AbaRealLogo,
  FlagCambodia,
  FlagUK,
  KhqrRealLogo,
  SakuraAnimatedBrandLockup,
  SakuraLogoMark,
  SakuraWordmark,
  TelegramLogoSvg,
  TenantBrandLockup,
  VerifiedBadge,
} from './components/BrandLogo';
import { SafeAvatar } from './components/SafeAvatar';
import { OrderHistoryDrawer } from './components/OrderHistoryDrawer';
import { ProductArtwork } from './components/ProductArtwork';
import { ProfilePageView } from './components/ProfilePageView';
import { PromoCarousel } from './components/PromoCarousel';
import { SeamlessMarquee } from './components/SeamlessMarquee';
import { TopUpPageView } from './components/TopUpPageView';
import { GiftCardViewer } from './components/GiftCardViewer';
import { DuckSplashLoader } from './components/DuckSplashLoader';
import { TelegramMarketView } from './components/TelegramMarketView';
import { FlashSaleCountdown } from './components/FlashSaleCountdown';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { SnowIceButton } from './components/SnowIceButton';
import { LuckySpinModal } from './components/LuckySpinModal';
import { CouponCenterSection } from './components/CouponCenterSection';
import { CommunityTrustSection } from './components/CommunityTrustSection';
import { LivePurchaseTicker } from './components/LivePurchaseTicker';
import { RichStoreFooter } from './components/RichStoreFooter';
import { MasterStoreHubView } from './components/MasterStoreHubView';
import { TenantAdminDrawer } from './components/TenantAdminDrawer';
import {
  STORE_TEMPLATES,
  WORDMARK_ANIMATIONS,
  createPreviewTenantStore,
  isPlatformDefaultHost,
  isTenantOwnerEmail,
  type StoreTemplateId,
  type TenantStoreConfig,
  type WordmarkAnimationId,
} from './utils/tenantStores';
import {
  resolveStoreSlugByHostname,
  subscribeTenantStoreBySlug,
} from './utils/tenantStoresRepo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SystemNoticeModal } from './components/SystemNoticeModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useAppUpdate } from './hooks/useAppUpdate';
import {
  IconHeartPlump,
  IconLuckyWheel,
  IconReorderBadge,
  IconShoppingBag,
  IconTrackParcel,
  IconVipCrown,
} from './components/DuolingoIcons';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SideMenuDrawer } from './components/SideMenuDrawer';
import { MallHighlightStrip } from './components/MallHighlightStrip';
import { FaqGuideSection } from './components/FaqGuideSection';
import { AnnouncementsView } from './components/AnnouncementsView';
import {
  countMallCategories,
  filterMallProducts,
  isDarkResolved,
  isTelegramServiceProduct,
  pinTelegramProductsFirst,
  resolveThemePreference,
  type MallCategoryFilter,
  type ThemeMode,
} from './utils/platformAnalytics';
import {
  buildCommunityPurchaseFields,
  computeBuyerKey,
} from './utils/communityLogic';
import {
  mergeUserBadgeAndAvatar,
  type ServerBadgeOverlay,
} from './utils/authHelpers';

const STORAGE_LOCALE_KEY = 'sakura_topup_locale_v1';
const STORAGE_THEME_KEY = 'sakura_theme_mode_v1';
const STORAGE_ORDERS_KEY = 'sakura_topup_orders_v1';

const STORAGE_NOTIFY_KEY = 'sakura_topup_restock_alerts_v1';
const STORAGE_FB_USER_KEY = 'sakura_topup_fb_user_v1';
const STORAGE_TG_USER_KEY = 'sakura_topup_tg_user_v1';
const STORAGE_TG_TX_KEY = 'sakura_topup_tg_tx_v1';
const STORAGE_PRODUCTS_KEY = 'sakura_topup_products_v4';
const STORAGE_LEGACY_PRODUCTS_KEY = 'sakura_topup_products_v3';
const STORAGE_DELETED_IDS_KEY = 'sakura_topup_deleted_ids_v1';
const STORAGE_SITE_CONFIG_KEY = 'sakura_topup_site_config_v2';
const STORAGE_REF_CODE_KEY = 'sakura_ref_code_v1';
const STORAGE_CASHBACK_CLAIMED_KEY = 'sakura_cashback_claimed_v1';
const STORAGE_WISHLIST_KEY = 'sakura_wishlist_v1';
const STORAGE_CLAIMED_COUPONS_KEY = 'sakura_claimed_coupons_v1';

type AppView = 'store' | 'topup' | 'profile' | 'wallet_topup' | 'admin' | 'telegram_market' | 'announcements' | 'store_hub';

function buildEnBanners(kmBanners: PromoBanner[]): PromoBanner[] {
  return kmBanners.map((b, idx) => {
    if (idx === 0) {
      return {
        ...b,
        kicker: 'Weekly Featured Deal',
        headline: 'Top Up Games & Pro Apps — Save Up to 20%',
        description:
          'Use code PINK20 on orders from $10 or SAKURA10 for 10% off instantly. Delivered in 1–3 minutes.',
        ctaLabel: 'Top Up Now',
      };
    }
    if (idx === 1) {
      return {
        ...b,
        kicker: 'Fast & Safe Checkout',
        headline: 'Pay Easily with ABA and KHQR Bakong',
        description:
          'Games, Pro Apps, and TikTok Boost with instant receipts via ABA QR, KHQR Bakong, or Sakura Wallet.',
        ctaLabel: 'Explore Catalog',
      };
    }
    return b;
  });
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const VALID_ARTWORK_VARIANTS = new Set<ProductItem['artworkVariant']>([
  'moba',
  'royale',
  'rpg',
  'giftcard',
  'valorant',
  'roblox',
  'steam',
  'starlight',
  'music',
  'pro_apps',
  'boost',
  'telegram',
]);

const VALID_CATEGORIES = new Set<ProductItem['category']>([
  'games',
  'pro_apps',
  'boost',
  'giftcards',
  'membership',
]);

function sanitizeProductId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `item_${Date.now()}`;
}

function serializeProductForFirestore(
  product: ProductItem,
  options?: { sortOrder?: number; forceDeleted?: boolean },
): Record<string, unknown> {
  const id = sanitizeProductId(product.id);
  const category = VALID_CATEGORIES.has(product.category) ? product.category : 'games';
  const artworkVariant = VALID_ARTWORK_VARIANTS.has(product.artworkVariant)
    ? product.artworkVariant
    : 'moba';

  const cleanPackages = (Array.isArray(product.packages) ? product.packages : [])
    .slice(0, 40)
    .map((pkg, idx) => {
      const out: Record<string, unknown> = {
        id: String(pkg.id || `pkg_${idx + 1}`).slice(0, 64),
        label: String(pkg.label || 'Package').slice(0, 120),
        priceUsd: Math.max(0, Number(pkg.priceUsd) || 0),
      };
      if (pkg.bonus) out.bonus = String(pkg.bonus).slice(0, 80);
      if (typeof pkg.originalPriceUsd === 'number' && Number.isFinite(pkg.originalPriceUsd)) {
        out.originalPriceUsd = Math.max(0, pkg.originalPriceUsd);
      }
      if (typeof pkg.discountPercent === 'number' && Number.isFinite(pkg.discountPercent)) {
        out.discountPercent = Math.min(95, Math.max(0, Math.round(pkg.discountPercent)));
      }
      if (typeof pkg.months === 'number' && Number.isFinite(pkg.months)) {
        out.months = Math.min(36, Math.max(1, Math.round(pkg.months)));
      }
      if (pkg.popular === true) out.popular = true;
      if (pkg.specialDiscount === true) out.specialDiscount = true;
      if (typeof pkg.isVipCard === 'boolean') out.isVipCard = pkg.isVipCard;
      if (typeof pkg.iconUrl === 'string' && pkg.iconUrl.trim().length > 0) {
        const iconTrim = pkg.iconUrl.trim();
        const isSafeIcon =
          iconTrim.length <= 120000 &&
          (iconTrim.startsWith('/assets/') ||
            iconTrim.startsWith('https://') ||
            /^data:image\/(png|webp|jpeg);base64,/.test(iconTrim));
        if (isSafeIcon) out.iconUrl = iconTrim;
      }
      return out;
    });

  const payload: Record<string, unknown> = {
    id,
    slug: String(product.slug || id).slice(0, 128),
    title: String(product.title || 'Untitled').slice(0, 120),
    subtitle: String(product.subtitle || '').slice(0, 200),
    publisher: String(product.publisher || 'Sakura').slice(0, 80),
    category,
    stockStatus: product.stockStatus === 'out_of_stock' ? 'out_of_stock' : 'in_stock',
    locked: Boolean(product.locked),
    deleted: Boolean(options?.forceDeleted ?? product.deleted),
    deliveryNote: String(product.deliveryNote || '').slice(0, 120),
    needsServerId: Boolean(product.needsServerId),
    playerIdLabel: String(product.playerIdLabel || 'Player ID').slice(0, 80),
    playerIdPlaceholder: String(product.playerIdPlaceholder || '').slice(0, 120),
    currencyUnit: String(product.currencyUnit || 'Credits').slice(0, 60),
    artworkVariant,
    packages: cleanPackages,
    updatedAt: serverTimestamp(),
  };

  if (product.serverIdPlaceholder) {
    payload.serverIdPlaceholder = String(product.serverIdPlaceholder).slice(0, 60);
  }
  if (
    product.billingMode === 'standard' ||
    product.billingMode === 'monthly' ||
    product.billingMode === 'fixed_yearly' ||
    product.billingMode === 'boost_link'
  ) {
    payload.billingMode = product.billingMode;
  }
  if (typeof product.discountPercent === 'number' && Number.isFinite(product.discountPercent)) {
    payload.discountPercent = Math.min(95, Math.max(0, Math.round(product.discountPercent)));
  }
  if (product.imageUrl && product.imageUrl.length <= 350000) {
    payload.imageUrl = product.imageUrl;
  }
  if (product.discountTag) {
    payload.discountTag = String(product.discountTag).slice(0, 20);
  }
  if (product.demoDeliveryEmail) {
    payload.demoDeliveryEmail = String(product.demoDeliveryEmail).slice(0, 160);
  }
  if (product.demoDeliveryPassword) {
    payload.demoDeliveryPassword = String(product.demoDeliveryPassword).slice(0, 120);
  }
  if (typeof options?.sortOrder === 'number' && Number.isFinite(options.sortOrder)) {
    payload.sortOrder = options.sortOrder;
  }

  return payload;
}

function serializeSiteConfigForFirestore(config: SiteConfig): Record<string, unknown> {
  const cleanBanners = (Array.isArray(config.heroBanners) ? config.heroBanners : [])
    .slice(0, 10)
    .map((b, idx) => ({
      id: String(b.id || `banner_${idx + 1}`).slice(0, 64),
      kicker: String(b.kicker || '').slice(0, 120),
      headline: String(b.headline || '').slice(0, 160),
      description: String(b.description || '').slice(0, 320),
      promoCode: String(b.promoCode || '').slice(0, 32),
      discountText: String(b.discountText || '').slice(0, 60),
      ctaLabel: String(b.ctaLabel || '').slice(0, 60),
      targetProductId: String(b.targetProductId || '').slice(0, 64),
      imageUrl: String(b.imageUrl || '').slice(0, 350000),
    }));

  const cleanPromoCodes = (
    Array.isArray(config.promoCodes) ? config.promoCodes : DEFAULT_PROMO_CODES
  )
    .slice(0, 30)
    .map((p) => {
      const code = String(p.code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 24);
      const pct = Math.max(1, Math.min(90, Math.round(Number(p.discountPercent) || 0)));
      const minUsd = Math.max(0, Math.min(10000, Number(p.minUsd) || 0));
      return {
        code,
        discountPercent: pct,
        minUsd,
        label: String(p.label || `បញ្ចុះតម្លៃ ${pct}%`).slice(0, 80),
        active: Boolean(p.active),
      };
    })
    .filter((p) => p.code.length >= 2);

  const cleanSafeMediaUrl = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim().slice(0, 600);
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/api/telegram/')) return trimmed;
    if (trimmed.startsWith('https://')) return trimmed;
    return undefined;
  };

  const cleanSafeHex = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : undefined;
  };

  const cleanCustomGifts = (
    Array.isArray(config.customTelegramGifts) ? config.customTelegramGifts : []
  )
    .slice(0, 50)
    .map((g, idx) => {
      const id = String(g.id || `tg_gift_${idx + 1}`).slice(0, 80);
      const priceUsd = Number(g.priceUsd);
      const item: Record<string, unknown> = {
        id,
        inputCode: String(g.inputCode || id).slice(0, 200),
        kind: g.kind === 'nft_gift' ? 'nft_gift' : 'star_gift',
        title: String(g.title || 'Telegram Gift').slice(0, 120),
        emoji: String(g.emoji || '🎁').slice(0, 16),
        priceUsd:
          Number.isFinite(priceUsd) && priceUsd >= 0
            ? Math.min(100000, Math.round(priceUsd * 100) / 100)
            : 0,
        active: Boolean(g.active),
      };
      if (typeof g.stars === 'number' && Number.isFinite(g.stars)) {
        item.stars = Math.max(0, Math.round(g.stars));
      }
      const animUrl = cleanSafeMediaUrl(g.animationUrl);
      if (animUrl) item.animationUrl = animUrl;
      if (
        g.animationFormat === 'tgs' ||
        g.animationFormat === 'webm' ||
        g.animationFormat === 'image'
      ) {
        item.animationFormat = g.animationFormat;
      }
      const thumbUrl = cleanSafeMediaUrl(g.thumbUrl);
      if (thumbUrl) item.thumbUrl = thumbUrl;
      const sourceUrl = cleanSafeMediaUrl(g.sourceUrl);
      if (sourceUrl) item.sourceUrl = sourceUrl;
      if (typeof g.attributes === 'string' && g.attributes.trim()) {
        item.attributes = g.attributes.trim().slice(0, 300);
      }
      const centerColor = cleanSafeHex(g.backdropCenterColor);
      if (centerColor) item.backdropCenterColor = centerColor;
      const edgeColor = cleanSafeHex(g.backdropEdgeColor);
      if (edgeColor) item.backdropEdgeColor = edgeColor;
      const patternColor = cleanSafeHex(g.backdropPatternColor);
      if (patternColor) item.backdropPatternColor = patternColor;
      const textColor = cleanSafeHex(g.backdropTextColor);
      if (textColor) item.backdropTextColor = textColor;
      const patternUrl = cleanSafeMediaUrl(g.backdropPatternUrl);
      if (patternUrl) item.backdropPatternUrl = patternUrl;
      return item;
    });

  const cleanFacebookUrl = (() => {
    const raw = String(config.facebookUrl || '').trim().slice(0, 200);
    if (!raw) return '';
    return /^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.com|fb\.watch)\//i.test(raw) ? raw : '';
  })();

  const cleanBankLogos = (
    Array.isArray(config.bankLogos) && config.bankLogos.length > 0
      ? config.bankLogos
      : DEFAULT_BANK_LOGOS
  )
    .slice(0, 24)
    .map((b, idx) => {
      const safeId = String(b.id || `bank_${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 48) || `bank_${idx + 1}`;
      const rawUrl = String(b.imageUrl || '').trim();
      const safeImageUrl =
        rawUrl.startsWith('https://') ||
        rawUrl.startsWith('/') ||
        /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(rawUrl)
          ? rawUrl.slice(0, 45000)
          : '';
      return {
        id: safeId,
        name: String(b.name || 'Bank').trim().slice(0, 60) || 'Bank',
        imageUrl: safeImageUrl,
        active: b.active !== false,
      };
    });

  return {
    footerSafetyKm: String(config.footerSafetyKm || '').slice(0, 600),
    footerSafetyEn: String(config.footerSafetyEn || '').slice(0, 600),
    footerNoteKm: String(config.footerNoteKm || '').slice(0, 200),
    footerNoteEn: String(config.footerNoteEn || '').slice(0, 200),
    telegramUrl: String(config.telegramUrl || '').slice(0, 200),
    telegramHandle: String(config.telegramHandle || '').slice(0, 64),
    facebookUrl: cleanFacebookUrl,
    bankLogos: cleanBankLogos,
    heroBanners: cleanBanners,
    promoCodes: cleanPromoCodes,
    customTelegramGifts: cleanCustomGifts,
    christmasSnowEnabled: config.christmasSnowEnabled !== false,
    ...(config.systemNotice
      ? {
          systemNotice: normalizeSystemNotice(config.systemNotice, config.telegramUrl),
        }
      : {}),
    updatedAt: serverTimestamp(),
  };
}

function mergeCatalogWithOverrides(
  defaults: ProductItem[],
  cloudDocs: Array<ProductItem & { sortOrder?: number }>,
  deletedIds?: Set<string>,
): ProductItem[] {
  const defaultIds = new Set(defaults.map((p) => p.id));
  const cloudById = new Map<string, ProductItem & { sortOrder?: number }>();
  for (const item of cloudDocs) {
    cloudById.set(item.id, item);
  }

  const mergedDefaults: ProductItem[] = [];
  for (const base of defaults) {
    if (deletedIds?.has(base.id)) continue;
    const override = cloudById.get(base.id);
    if (!override) {
      mergedDefaults.push(base);
    } else if (!override.deleted) {
      mergedDefaults.push({ ...base, ...override });
    }
  }

  const customItems = cloudDocs
    .filter(
      (item) =>
        !defaultIds.has(item.id) &&
        !item.deleted &&
        !deletedIds?.has(item.id) &&
        item.id !== 'pubg',
    )
    .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999));

  return [...customItems, ...mergedDefaults];
}

export default function App() {
  const pwaInstall = usePWAInstall();
  const appUpdate = useAppUpdate();
  const [dismissedNoticeRev, setDismissedNoticeRev] = useState<string>(() => {
    try {
      return window.localStorage.getItem('sakura_seen_notice_rev_v1') || '';
    } catch {
      return '';
    }
  });
  const [dismissedSwUpdate, setDismissedSwUpdate] = useState(false);
  const [locale, setLocale] = useState<Locale>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_LOCALE_KEY);
      return saved === 'en' ? 'en' : 'km';
    } catch {
      return 'km';
    }
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      return resolveThemePreference(window.localStorage.getItem(STORAGE_THEME_KEY));
    } catch {
      return 'light';
    }
  });
  const t = COPY[locale];

  const [deepLinkPostId, setDeepLinkPostId] = useState<string | null>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('post')?.trim() ?? '';
      return /^[a-zA-Z0-9_-]{6,64}$/.test(param) ? param : null;
    } catch {
      return null;
    }
  });
  const [view, setView] = useState<AppView>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('post')?.trim() ?? '';
      return /^[a-zA-Z0-9_-]{6,64}$/.test(param) ? 'announcements' : 'store';
    } catch {
      return 'store';
    }
  });
  const [sharedGiftId] = useState<string | null>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('gift')?.trim() ?? '';
      return /^[a-zA-Z0-9_-]{8,64}$/.test(param) ? param : null;
    } catch {
      return null;
    }
  });
  const [profileInitialTab, setProfileInitialTab] = useState<'overview' | 'deposit'>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [activePromoCode, setActivePromoCode] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [spinOpen, setSpinOpen] = useState(false);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [mallCategory, setMallCategory] = useState<MallCategoryFilter>('all');
  const [wishlistOnly, setWishlistOnly] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_WISHLIST_KEY, []),
  );
  const [claimedCoupons, setClaimedCoupons] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_CLAIMED_COUPONS_KEY, []),
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [reorderPreset, setReorderPreset] = useState<{
    packageLabel: string;
    playerId: string;
    serverId?: string;
    quantity: number;
  } | null>(null);
  const [referredByCode] = useState<string | null>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() ?? '';
      if (/^SKREF-[A-Z0-9]{4,12}$/.test(fromUrl)) {
        window.localStorage.setItem(STORAGE_REF_CODE_KEY, fromUrl);
        return fromUrl;
      }
      const saved = window.localStorage.getItem(STORAGE_REF_CODE_KEY);
      return saved && /^SKREF-[A-Z0-9]{4,12}$/.test(saved) ? saved : null;
    } catch {
      return null;
    }
  });
  const [claimedCashbackIds, setClaimedCashbackIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_CASHBACK_CLAIMED_KEY, []),
  );

  const [firebaseUser, setFirebaseUser] = useState<UserProfileData | null>(() =>
    safeReadJson<UserProfileData | null>(STORAGE_FB_USER_KEY, null),
  );
  const [telegramUser, setTelegramUser] = useState<UserProfileData | null>(() =>
    safeReadJson<UserProfileData | null>(STORAGE_TG_USER_KEY, null),
  );
  const [telegramSessionToken, setTelegramSessionToken] = useState<string | null>(null);
  const [memberCookieReady, setMemberCookieReady] = useState<boolean>(false);
  const [sessionRestored, setSessionRestored] = useState<boolean>(false);
  const [serverBadgeOverlay, setServerBadgeOverlay] = useState<ServerBadgeOverlay | null>(null);
  const [cloudBadgeRole, setCloudBadgeRole] = useState<'admin' | 'verified' | null>(null);
  const activeUser = useMemo<UserProfileData | null>(() => {
    const applyCloudBadge = (u: UserProfileData): UserProfileData =>
      cloudBadgeRole ? { ...u, verifiedRole: cloudBadgeRole } : u;
    if (firebaseUser) {
      return applyCloudBadge(mergeUserBadgeAndAvatar(firebaseUser, telegramUser, serverBadgeOverlay));
    }
    if (telegramUser) {
      return applyCloudBadge(mergeUserBadgeAndAvatar(telegramUser, null, serverBadgeOverlay));
    }
    return null;
  }, [firebaseUser, telegramUser, serverBadgeOverlay, cloudBadgeRole]);

  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(() =>
    safeReadJson<OrderRecord[]>(STORAGE_ORDERS_KEY, []),
  );
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const orders = firebaseUser ? cloudOrders : localOrders;

  const [localTx, setLocalTx] = useState<WalletTransaction[]>(() =>
    safeReadJson<WalletTransaction[]>(STORAGE_TG_TX_KEY, []),
  );
  const [cloudTx, setCloudTx] = useState<WalletTransaction[]>([]);
  const transactions = firebaseUser ? cloudTx : localTx;

  const [products, setProducts] = useState<ProductItem[]>(() => {
    const cached = safeReadJson<ProductItem[] | null>(STORAGE_PRODUCTS_KEY, null);
    if (Array.isArray(cached) && cached.length > 0) {
      const deletedSet = new Set(safeReadJson<string[]>(STORAGE_DELETED_IDS_KEY, []));
      return cached.filter((item) => !item.deleted && !deletedSet.has(item.id));
    }
    // Render bundled catalog immediately on first visit instead of flashing 0 items, then sync live Firestore prices
    const deletedSet = new Set(safeReadJson<string[]>(STORAGE_DELETED_IDS_KEY, []));
    return CATALOG_PRODUCTS.filter((item) => !deletedSet.has(item.id));
  });
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => {
    const cached = safeReadJson<SiteConfig>(STORAGE_SITE_CONFIG_KEY, DEFAULT_SITE_CONFIG);
    return {
      ...cached,
      heroBanners: Array.isArray(cached.heroBanners)
        ? cached.heroBanners.map((b) => ({
            ...b,
            imageUrl: resolveBannerImageUrl(b.id, b.imageUrl),
          }))
        : DEFAULT_SITE_CONFIG.heroBanners,
    };
  });
  const [savingAdmin, setSavingAdmin] = useState(false);

  const [restockAlerts, setRestockAlerts] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_NOTIFY_KEY, []),
  );

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const splashMounted = false;
  const splashVisible = false;

  useEffect(() => {
    const maxTimer = window.setTimeout(() => {
      setCatalogLoaded(true);
    }, 2500);
    return () => {
      window.clearTimeout(maxTimer);
    };
  }, []);

  const isAdmin = Boolean(
    firebaseUser &&
      auth.currentUser?.emailVerified &&
      isAuthorizedAdminEmail(firebaseUser.email),
  );

  // Multi-Store Factory state: active client storefront from ?store=<slug>
  const [activeStoreSlug, setActiveStoreSlug] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('store')?.trim().toLowerCase() ?? '';
    } catch {
      return '';
    }
  });
  const [activeTenantStore, setActiveTenantStore] = useState<TenantStoreConfig | null>(null);
  const [tenantDrawerOpen, setTenantDrawerOpen] = useState(false);
  const [previewTemplateId, setPreviewTemplateId] = useState<StoreTemplateId | null>(null);
  const [previewWordmarkAnim, setPreviewWordmarkAnim] = useState<WordmarkAnimationId | undefined>(undefined);
  const [hubCreateTemplateId, setHubCreateTemplateId] = useState<StoreTemplateId | null>(null);

  const displayedTenantStore = useMemo<TenantStoreConfig | null>(() => {
    if (isAdmin && previewTemplateId) {
      return createPreviewTenantStore(previewTemplateId, previewWordmarkAnim);
    }
    return activeTenantStore;
  }, [isAdmin, previewTemplateId, previewWordmarkAnim, activeTenantStore]);

  // Auto-resolve client storefront when visited via its own Custom Domain (no ?store= needed!)
  useEffect(() => {
    if (activeStoreSlug) return;
    if (typeof window === 'undefined') return;
    const host = window.location.hostname;
    if (isPlatformDefaultHost(host)) return;
    let cancelled = false;
    void resolveStoreSlugByHostname(host).then((resolvedSlug) => {
      if (!cancelled && resolvedSlug) {
        setActiveStoreSlug(resolvedSlug);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeStoreSlug]);

  useEffect(() => {
    if (!activeStoreSlug) {
      setActiveTenantStore(null);
      return;
    }
    const unsub = subscribeTenantStoreBySlug(activeStoreSlug, (found) => {
      setActiveTenantStore(found);
    });
    return () => unsub();
  }, [activeStoreSlug]);

  // Allow Super Owner to jump directly to /?hub=1
  useEffect(() => {
    if (!isAdmin) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('hub') === '1') {
        setView('store_hub');
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  const isTenantOwner = Boolean(
    activeTenantStore &&
      firebaseUser &&
      auth.currentUser?.emailVerified &&
      isTenantOwnerEmail(activeTenantStore, firebaseUser.email),
  );

  const openClientStoreSlug = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase();
    setActiveStoreSlug(clean);
    try {
      const url = new URL(window.location.href);
      if (clean) {
        url.searchParams.set('store', clean);
        url.searchParams.delete('hub');
      } else {
        url.searchParams.delete('store');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
    setView('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (activeTenantStore?.name) {
      document.title = `${activeTenantStore.name} — Top-Up`;
    }
  }, [activeTenantStore?.name]);

  // Persist locale, local orders, alerts, and telegram demo session
  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(STORAGE_LOCALE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, themeMode);
    } catch {
      // ignore
    }
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.classList.toggle(
        'dark',
        isDarkResolved(themeMode, Boolean(media?.matches)),
      );
    };
    apply();
    if (themeMode === 'system' && media?.addEventListener) {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [themeMode]);


  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(localOrders));
    } catch {
      // ignore
    }
  }, [localOrders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_NOTIFY_KEY, JSON.stringify(restockAlerts));
    } catch {
      // ignore
    }
  }, [restockAlerts]);

  useEffect(() => {
    try {
      if (firebaseUser) {
        window.localStorage.setItem(STORAGE_FB_USER_KEY, JSON.stringify(firebaseUser));
      } else {
        window.localStorage.removeItem(STORAGE_FB_USER_KEY);
      }
    } catch {
      // ignore
    }
  }, [firebaseUser]);

  useEffect(() => {
    try {
      if (telegramUser) {
        window.localStorage.setItem(STORAGE_TG_USER_KEY, JSON.stringify(telegramUser));
      } else {
        window.localStorage.removeItem(STORAGE_TG_USER_KEY);
      }
    } catch {
      // ignore
    }
  }, [telegramUser]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TG_TX_KEY, JSON.stringify(localTx));
    } catch {
      // ignore
    }
  }, [localTx]);

  useEffect(() => {
    if (!catalogLoaded) return;
    try {
      window.localStorage.removeItem(STORAGE_LEGACY_PRODUCTS_KEY);
      window.localStorage.setItem(STORAGE_PRODUCTS_KEY, JSON.stringify(products));
    } catch {
      // If inline base64 images exceed localStorage quota, cache metadata without giant data URIs
      try {
        const slim = products.map((p) =>
          p.imageUrl && p.imageUrl.startsWith('data:') && p.imageUrl.length > 40000
            ? { ...p, imageUrl: undefined }
            : p,
        );
        window.localStorage.setItem(STORAGE_PRODUCTS_KEY, JSON.stringify(slim));
      } catch {
        // ignore quota errors; Firestore is the source of truth
      }
    }
  }, [products, catalogLoaded]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SITE_CONFIG_KEY, JSON.stringify(siteConfig));
    } catch {
      // ignore quota errors; Firestore is the source of truth
    }
  }, [siteConfig]);

  // Load public catalog products (including locked/deleted overrides) & siteConfig from Firestore on boot
  useEffect(() => {
    let active = true;

    async function loadCloudCatalog() {
      try {
        const [productsSnap, configSnap] = await Promise.all([
          getDocs(query(collection(db, 'products'), limit(100))),
          getDoc(doc(db, 'siteConfig', 'main')),
        ]);

        if (!active) return;

        if (!productsSnap.empty) {
          const cloudDocs: Array<ProductItem & { sortOrder?: number }> = productsSnap.docs.map(
            (d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                slug: String(data.slug ?? d.id),
                title: String(data.title ?? ''),
                subtitle: String(data.subtitle ?? ''),
                publisher: String(data.publisher ?? 'Sakura'),
                category: VALID_CATEGORIES.has(data.category as ProductItem['category'])
                  ? (data.category as ProductItem['category'])
                  : 'games',
                stockStatus: data.stockStatus === 'out_of_stock' ? 'out_of_stock' : 'in_stock',
                locked: Boolean(data.locked),
                deleted: Boolean(data.deleted),
                deliveryNote: String(data.deliveryNote ?? ''),
                needsServerId: Boolean(data.needsServerId),
                playerIdLabel: String(data.playerIdLabel ?? 'Player ID'),
                playerIdPlaceholder: String(data.playerIdPlaceholder ?? ''),
                serverIdPlaceholder: data.serverIdPlaceholder
                  ? String(data.serverIdPlaceholder)
                  : undefined,
                currencyUnit: String(data.currencyUnit ?? 'Credits'),
                billingMode: data.billingMode as ProductItem['billingMode'],
                discountPercent:
                  typeof data.discountPercent === 'number' ? data.discountPercent : undefined,
                imageUrl: data.imageUrl ? resolveAssetUrl(String(data.imageUrl)) : undefined,
                artworkVariant: VALID_ARTWORK_VARIANTS.has(
                  data.artworkVariant as ProductItem['artworkVariant'],
                )
                  ? (data.artworkVariant as ProductItem['artworkVariant'])
                  : 'moba',
                discountTag: data.discountTag ? String(data.discountTag) : undefined,
                demoDeliveryEmail: data.demoDeliveryEmail
                  ? String(data.demoDeliveryEmail)
                  : undefined,
                demoDeliveryPassword: data.demoDeliveryPassword
                  ? String(data.demoDeliveryPassword)
                  : undefined,
                packages: Array.isArray(data.packages) ? data.packages : [],
                sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : undefined,
              };
            },
          );
          const deletedSet = new Set<string>();
          for (const item of cloudDocs) {
            if (item.deleted) deletedSet.add(item.id);
          }
          try {
            window.localStorage.setItem(
              STORAGE_DELETED_IDS_KEY,
              JSON.stringify(Array.from(deletedSet)),
            );
          } catch {
            // ignore
          }
          setProducts(mergeCatalogWithOverrides(CATALOG_PRODUCTS, cloudDocs, deletedSet));
        } else {
          // Firestore truly has no products yet — seed view with defaults
          try {
            window.localStorage.removeItem(STORAGE_DELETED_IDS_KEY);
          } catch {
            // ignore
          }
          setProducts(CATALOG_PRODUCTS);
        }

        if (configSnap.exists()) {
          const cfg = configSnap.data();
          setSiteConfig({
            footerSafetyKm: String(cfg.footerSafetyKm ?? DEFAULT_SITE_CONFIG.footerSafetyKm),
            footerSafetyEn: String(cfg.footerSafetyEn ?? DEFAULT_SITE_CONFIG.footerSafetyEn),
            footerNoteKm: String(cfg.footerNoteKm ?? DEFAULT_SITE_CONFIG.footerNoteKm),
            footerNoteEn: String(cfg.footerNoteEn ?? DEFAULT_SITE_CONFIG.footerNoteEn),
            telegramUrl: String(cfg.telegramUrl ?? DEFAULT_SITE_CONFIG.telegramUrl),
            telegramHandle: String(cfg.telegramHandle ?? DEFAULT_SITE_CONFIG.telegramHandle),
            facebookUrl:
              typeof cfg.facebookUrl === 'string'
                ? cfg.facebookUrl
                : DEFAULT_SITE_CONFIG.facebookUrl,
            bankLogos:
              Array.isArray(cfg.bankLogos) && cfg.bankLogos.length > 0
                ? (cfg.bankLogos as BankLogoItem[])
                : DEFAULT_BANK_LOGOS,
            heroBanners: Array.isArray(cfg.heroBanners)
              ? (cfg.heroBanners as PromoBanner[]).map((b) => ({
                  ...b,
                  imageUrl: resolveBannerImageUrl(b.id, b.imageUrl),
                }))
              : DEFAULT_SITE_CONFIG.heroBanners,
            promoCodes: Array.isArray(cfg.promoCodes)
              ? (cfg.promoCodes as PromoCodeRule[])
              : DEFAULT_SITE_CONFIG.promoCodes,
            customTelegramGifts: Array.isArray(cfg.customTelegramGifts)
              ? (cfg.customTelegramGifts as CustomTelegramGift[])
              : [],
            christmasSnowEnabled: cfg.christmasSnowEnabled !== false,
            systemNotice: cfg.systemNotice
              ? normalizeSystemNotice(cfg.systemNotice, String(cfg.telegramUrl ?? DEFAULT_SITE_CONFIG.telegramUrl))
              : DEFAULT_SITE_CONFIG.systemNotice,
          });
        }
      } catch (err) {
        console.error('Failed to load cloud catalog/config:', err);
        setProducts((prev) => (prev.length > 0 ? prev : CATALOG_PRODUCTS));
      } finally {
        if (active) setCatalogLoaded(true);
      }
    }

    void loadCloudCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Restore member session seamlessly via HttpOnly cookie (prevents re-login loop after reload/navigation)
  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'include',
        });
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          authenticated?: boolean;
          user?: {
            uid?: string;
            provider?: 'email' | 'phone' | 'telegram';
            displayName?: string;
            handle?: string;
            photoUrl?: string;
            walletBalanceUsd?: number;
            verifiedRole?: 'admin' | 'verified' | null;
          };
          transactions?: WalletTransaction[];
          orders?: OrderRecord[];
        };
        if (cancelled || !data.ok) return;
        if (!data.authenticated || !data.user) {
          setMemberCookieReady(false);
          setTelegramSessionToken(null);
          setTelegramUser(null);
          return;
        }
        setMemberCookieReady(true);
        const restoredProfile: UserProfileData = {
          uid: data.user.uid || data.user.handle || 'member',
          displayName: data.user.displayName || 'Sakura Member',
          email: data.user.handle || '',
          photoUrl: data.user.photoUrl || '',
          provider: data.user.provider || 'telegram',
          walletBalanceUsd:
            typeof data.user.walletBalanceUsd === 'number' && Number.isFinite(data.user.walletBalanceUsd)
              ? Math.max(0, data.user.walletBalanceUsd)
              : 0,
          verifiedRole: data.user.verifiedRole ?? null,
        };
        setTelegramUser(restoredProfile);
        if (Array.isArray(data.transactions)) setLocalTx(data.transactions);
        if (Array.isArray(data.orders)) setLocalOrders(data.orders);
      } catch {
        // Keep existing cached view on transient network hiccup
      } finally {
        if (!cancelled) setSessionRestored(true);
      }
    };
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load permanent Owner-assigned badge from Firestore verifiedBadges/{hash}
  // so badges survive Render restarts & page reloads forever.
  useEffect(() => {
    const handle = (firebaseUser?.email || telegramUser?.email || '').trim();
    const uidFallback = (telegramUser?.uid || '').trim();
    if (!handle && !uidFallback) {
      setCloudBadgeRole(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const candidates = [handle, uidFallback].filter(Boolean);
        for (const raw of candidates) {
          const badgeId = await computeBadgeDocId(raw);
          if (!badgeId) continue;
          const snap = await getDoc(doc(db, 'verifiedBadges', badgeId));
          if (cancelled) return;
          if (snap.exists()) {
            const r = snap.data()?.role;
            if (r === 'admin' || r === 'verified') {
              setCloudBadgeRole(r);
              return;
            }
          }
        }
        if (!cancelled) setCloudBadgeRole(null);
      } catch {
        // Non-blocking fallback to server badge overlay
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.email, telegramUser?.email, telegramUser?.uid]);

  // Anonymous live visitor heartbeat for Admin website stats (no PII)
  useEffect(() => {
    const KEY = 'sakura_visitor_id_v1';
    let visitorId = '';
    try {
      visitorId = window.sessionStorage.getItem(KEY) || '';
      if (!visitorId || visitorId.length < 8) {
        visitorId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/-/g, '')
            : `v${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
        window.sessionStorage.setItem(KEY, visitorId);
      }
    } catch {
      visitorId = `v${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
    }

    const ping = (isNewPageView: boolean) => {
      if (document.visibilityState === 'hidden' && !isNewPageView) return;
      void fetch('/api/analytics/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId, isNewPageView }),
      }).catch(() => {});
    };

    ping(true);
    const interval = window.setInterval(() => ping(false), 90_000);
    return () => {
      window.clearInterval(interval);
    };
  }, []);

  // Listen to Firebase Auth state & load user profile / orders / transactions
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setServerBadgeOverlay(null);
        setCloudOrders([]);
        setCloudTx([]);
        return;
      }

      const userPath = `users/${fbUser.uid}`;
      const ordersPath = `users/${fbUser.uid}/orders`;
      const txPath = `users/${fbUser.uid}/walletTransactions`;

      // Paint signed-in account IMMEDIATELY without waiting on Firestore round-trip
      const cachedSameUser = (() => {
        const c = safeReadJson<UserProfileData | null>(STORAGE_FB_USER_KEY, null);
        return c && c.uid === fbUser.uid ? c : null;
      })();
      setFirebaseUser(
        cachedSameUser ?? {
          uid: fbUser.uid,
          displayName: (fbUser.displayName ?? 'Sakura Member').slice(0, 100),
          email: (fbUser.email ?? '').slice(0, 200),
          photoUrl: (fbUser.photoURL ?? '').slice(0, 500),
          provider: 'google',
          walletBalanceUsd: 0,
        },
      );

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data();
          setFirebaseUser({
            uid: fbUser.uid,
            displayName: String(data.displayName ?? fbUser.displayName ?? 'Sakura Member'),
            email: String(data.email ?? fbUser.email ?? ''),
            photoUrl: String(data.photoUrl ?? fbUser.photoURL ?? ''),
            provider: 'google',
            walletBalanceUsd: Number(data.walletBalanceUsd ?? 0),
          });
        } else {
          const newProfile: UserProfileData = {
            uid: fbUser.uid,
            displayName: (fbUser.displayName ?? 'Sakura Member').slice(0, 100),
            email: (fbUser.email ?? '').slice(0, 200),
            photoUrl: (fbUser.photoURL ?? '').slice(0, 500),
            provider: 'google',
            walletBalanceUsd: 0,
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setFirebaseUser(newProfile);
        }
      } catch (err) {
        console.error('Failed to load or initialize user profile:', err);
        setFirebaseUser({
          uid: fbUser.uid,
          displayName: (fbUser.displayName ?? 'Sakura Member').slice(0, 100),
          email: (fbUser.email ?? '').slice(0, 200),
          photoUrl: (fbUser.photoURL ?? '').slice(0, 500),
          provider: 'google',
          walletBalanceUsd: 0,
        });
        return;
      }

      // Sync authoritative server-assigned badge & uploaded avatar for this Firebase account
      try {
        const idToken = await fbUser.getIdToken();
        const badgeRes = await fetch('/api/auth/my-badge', {
          method: 'GET',
          credentials: 'include',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (badgeRes.ok) {
          const badgeJson = (await badgeRes.json()) as {
            ok?: boolean;
            email?: string;
            verifiedRole?: 'admin' | 'verified' | null;
            photoUrl?: string;
            displayName?: string;
          };
          if (badgeJson.ok) {
            setServerBadgeOverlay({
              email: badgeJson.email || fbUser.email || '',
              verifiedRole: badgeJson.verifiedRole ?? null,
              photoUrl: badgeJson.photoUrl || '',
              displayName: badgeJson.displayName || '',
            });
          }
        }
      } catch {
        // Silent fallback keeps profile usable even on transient network hiccups
      }

      // Load recent orders (bounded, path-scoped to authenticated user)
      try {
        const ordersSnap = await getDocs(
          query(collection(db, ordersPath), orderBy('createdAt', 'desc'), limit(40)),
        );
        const loadedOrders: OrderRecord[] = ordersSnap.docs.map((d) => {
          const item = d.data();
          const ts = item.createdAt?.toDate ? item.createdAt.toDate() : null;
          return {
            id: String(item.id),
            productId: String(item.productId),
            productTitle: String(item.productTitle),
            packageLabel: String(item.packageLabel),
            playerId: String(item.playerId),
            serverId: item.serverId ? String(item.serverId) : undefined,
            telegramUsername: item.telegramUsername ? String(item.telegramUsername) : undefined,
            quantity: Number(item.quantity),
            subtotalUsd: Number(item.subtotalUsd),
            discountUsd: Number(item.discountUsd),
            totalUsd: Number(item.totalUsd),
            promoCode: item.promoCode ? String(item.promoCode) : undefined,
            paymentMethod: (item.paymentMethod === 'khqr' || item.paymentMethod === 'wallet'
              ? item.paymentMethod
              : 'aba') as PaymentMethodId,
            buyerName: item.buyerName ? String(item.buyerName) : undefined,
            verifiedName: item.verifiedName ? String(item.verifiedName) : undefined,
            monthsSelected:
              typeof item.monthsSelected === 'number' ? item.monthsSelected : undefined,
            status:
              item.status === 'pending' ||
              item.status === 'checking' ||
              item.status === 'completed'
                ? item.status
                : 'confirmed',
            createdAt: ts
              ? ts.toLocaleString('en-US', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })
              : 'Just now',
          };
        });
        const hydratedOrders = await (async () => {
          if (loadedOrders.length === 0) return loadedOrders;
          try {
            const ids = loadedOrders.slice(0, 40).map((o) => o.id).join(',');
            const res = await fetch(`/api/orders/status?ids=${encodeURIComponent(ids)}`);
            if (!res.ok) return loadedOrders;
            const payload = (await res.json()) as {
              ok?: boolean;
              statuses?: Record<string, { status: OrderStatus }>;
            };
            const map = payload.statuses ?? {};
            return loadedOrders.map((o) => (map[o.id]?.status ? { ...o, status: map[o.id].status } : o));
          } catch {
            return loadedOrders;
          }
        })();
        setCloudOrders(hydratedOrders);

        // One-time idempotent backfill: restore this user's existing orders into public zero-PII Top Buyers leaderboard
        void (async () => {
          const syncKey = `sakura_synced_cp_${fbUser.uid}`;
          let syncedIds: string[] = [];
          try {
            const raw = window.localStorage.getItem(syncKey);
            const parsed = raw ? (JSON.parse(raw) as unknown) : [];
            if (Array.isArray(parsed)) syncedIds = parsed.filter((v): v is string => typeof v === 'string');
          } catch {
            // ignore storage errors
          }
          const syncedSet = new Set(syncedIds);
          const pendingOrders = loadedOrders.filter((o) => !syncedSet.has(o.id)).slice(0, 25);
          if (pendingOrders.length === 0) return;

          const buyerKey = await computeBuyerKey(fbUser.uid);
          const fallbackLabel = fbUser.displayName || fbUser.email || 'Sakura';
          const newlySynced: string[] = [];

          for (const ord of pendingOrders) {
            const payload = buildCommunityPurchaseFields({
              orderId: ord.id,
              buyerKey,
              buyerDisplayRaw: ord.buyerName || ord.telegramUsername || fallbackLabel,
              productTitle: ord.productTitle,
              packageLabel: ord.packageLabel,
              totalUsd: ord.totalUsd,
            });
            if (!payload) {
              newlySynced.push(ord.id);
              continue;
            }
            try {
              const cpRef = doc(db, 'communityPurchases', payload.id);
              const existing = await getDoc(cpRef);
              if (!existing.exists()) {
                await setDoc(cpRef, { ...payload, createdAt: serverTimestamp() });
              }
              newlySynced.push(ord.id);
            } catch {
              // Non-blocking: retry next load if transient error or rule mismatch
            }
          }

          if (newlySynced.length > 0) {
            try {
              const merged = Array.from(new Set([...syncedIds, ...newlySynced])).slice(-200);
              window.localStorage.setItem(syncKey, JSON.stringify(merged));
            } catch {
              // ignore storage errors
            }
          }
        })();
      } catch (err) {
        console.error('Failed to list orders at', ordersPath, err);
        setCloudOrders([]);
      }

      // Load recent wallet transactions (bounded, path-scoped to authenticated user)
      try {
        const txSnap = await getDocs(
          query(collection(db, txPath), orderBy('createdAt', 'desc'), limit(40)),
        );
        const loadedTx: WalletTransaction[] = txSnap.docs.map((d) => {
          const item = d.data();
          const ts = item.createdAt?.toDate ? item.createdAt.toDate() : null;
          return {
            id: String(item.id),
            type: item.type === 'deposit' ? 'deposit' : 'purchase',
            method: (item.method === 'khqr' || item.method === 'wallet'
              ? item.method
              : 'aba') as PaymentMethodId,
            amountUsd: Number(item.amountUsd),
            description: String(item.description),
            createdAt: ts
              ? ts.toLocaleString('en-US', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })
              : 'Just now',
          };
        });
        setCloudTx(loadedTx);
      } catch (err) {
        console.error('Failed to list wallet transactions at', txPath, err);
        setCloudTx([]);
      }

      void userPath;
    });

    return unsubscribe;
  }, []);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((current) => (current === message ? null : current));
    }, 2800);
  };

  const handleDirectInstallApp = useCallback(async () => {
    if (pwaInstall.isInstalled) {
      showToast(
        locale === 'km'
          ? 'Sakura TopUp ត្រូវបានដំឡើងរួចហើយ!'
          : 'Sakura TopUp is already installed!'
      );
      return;
    }

    const outcome = await pwaInstall.install();
    if (outcome === 'accepted') {
      showToast(
        locale === 'km'
          ? 'បានដំឡើង Sakura TopUp រួចរាល់!'
          : 'Sakura TopUp installed successfully!'
      );
      return;
    }

    if (outcome === 'unavailable') {
      if (pwaInstall.isIOS) {
        showToast(
          locale === 'km'
            ? 'ចុចប៊ូតុង Share រួចជ្រើស Add to Home Screen'
            : 'Tap Share, then Add to Home Screen'
        );
      } else {
        showToast(
          locale === 'km'
            ? 'ចុចរូបតំណាងដំឡើង (⊕) លើរបារអាសយដ្ឋាន Browser'
            : 'Click the install icon (⊕) in your browser address bar'
        );
      }
    }
  }, [locale, pwaInstall]);

  const storefrontProducts = useMemo(
    () => products.filter((item) => !item.deleted && !item.locked && item.id !== 'love-gift-card'),
    [products],
  );

  const allGridProducts = storefrontProducts;

  const filteredProducts = useMemo(
    () =>
      filterProducts(allGridProducts, {
        stockFilter: 'all',
        categoryFilter: 'all',
        query: searchQuery,
      }),
    [allGridProducts, searchQuery],
  );

  const mallCounts = useMemo(() => countMallCategories(allGridProducts), [allGridProducts]);

  const displayedProducts = useMemo(
    () =>
      pinTelegramProductsFirst(
        filterMallProducts(filteredProducts, {
          category: mallCategory,
          wishlistIds,
          wishlistOnly,
        }),
      ),
    [filteredProducts, mallCategory, wishlistIds, wishlistOnly],
  );

  const showPinnedTelegramMarketCard = useMemo(() => {
    if (displayedTenantStore && !displayedTenantStore.showTgMarket) return false;
    if (wishlistOnly) return false;
    if (mallCategory !== 'all' && mallCategory !== 'pro_apps') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return /telegram|tg|gift|fragment|star|nft|username/.test(q);
  }, [displayedTenantStore, wishlistOnly, mallCategory, searchQuery]);

  const showAnnouncementsFeature = displayedTenantStore ? displayedTenantStore.showAnnouncements : true;
  const showReviewsFeature = displayedTenantStore ? displayedTenantStore.showReviews : true;
  const effectiveTelegramUrl =
    (displayedTenantStore?.telegramUrl?.trim() ? displayedTenantStore.telegramUrl : siteConfig.telegramUrl);
  const effectiveTelegramHandle =
    (displayedTenantStore?.telegramHandle?.trim() ? displayedTenantStore.telegramHandle : siteConfig.telegramHandle);

  const banners =
    locale === 'en' ? buildEnBanners(siteConfig.heroBanners) : siteConfig.heroBanners;
  const christmasSnowEnabled = displayedTenantStore
    ? displayedTenantStore.showSnow
    : siteConfig.christmasSnowEnabled !== false;

  const vipStatus = useMemo(() => computeVipStatus(orders), [orders]);

  const handleOpenProduct = (product: ProductItem, promoCode = '') => {
    if (product.locked || product.deleted) return;
    if (product.stockStatus === 'out_of_stock') {
      handleToggleRestockAlert(product);
      return;
    }
    setReorderPreset(null);
    setActivePromoCode(promoCode || claimedCoupons[0] || '');
    setSelectedProduct(product);
    setView('topup');
  };

  const handleToggleWishlist = (productId: string, title: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      try {
        window.localStorage.setItem(STORAGE_WISHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(
        exists
          ? locale === 'km'
            ? `បានដក «${title}» ចេញពីបញ្ជីចូលចិត្ត`
            : `Removed "${title}" from favorites`
          : locale === 'km'
            ? `បានរក្សាទុក «${title}» ក្នុងបញ្ជីចូលចិត្ត`
            : `Saved "${title}" to favorites`,
      );
      return next;
    });
  };

  const handleClaimCouponCode = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setActivePromoCode(code);
    setClaimedCoupons((prev) => {
      const next = [code, ...prev.filter((c) => c !== code)];
      try {
        window.localStorage.setItem(STORAGE_CLAIMED_COUPONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    showToast(
      locale === 'km'
        ? `បានទទួលកូប៉ុង ${code}! នឹងបញ្ចូលស្វ័យប្រវត្តិពេលទិញ។`
        : `Claimed ${code}! It will auto-apply at checkout.`,
    );
  };

  const handleReorder = (order: OrderRecord) => {
    const match = storefrontProducts.find(
      (p) =>
        p.id === order.productId ||
        p.title.trim().toLowerCase() === order.productTitle.trim().toLowerCase(),
    );
    if (!match) {
      showToast(
        locale === 'km'
          ? 'មិនអាចរកទំនិញនេះសម្រាប់ទិញឡើងវិញបានទេ។'
          : 'This product is currently unavailable for reorder.',
      );
      return;
    }
    if (match.stockStatus === 'out_of_stock') {
      handleToggleRestockAlert(match);
      return;
    }
    setActivePromoCode(order.promoCode ?? '');
    setReorderPreset({
      packageLabel: order.packageLabel,
      playerId: order.playerId,
      serverId: order.serverId,
      quantity: order.quantity,
    });
    setSelectedProduct(match);
    setView('topup');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(
      locale === 'km'
        ? `បានបំពេញកញ្ចប់ ${order.packageLabel} ឡើងវិញរួចរាល់!`
        : `Ready to reorder ${order.packageLabel}!`,
    );
  };

  const handleClaimPromo = (banner: PromoBanner) => {
    const target =
      storefrontProducts.find((item) => item.id === banner.targetProductId) ??
      storefrontProducts[0];
    if (target) handleOpenProduct(target, banner.promoCode);
  };

  const handleToggleRestockAlert = (product: ProductItem) => {
    setRestockAlerts((prev) => {
      if (prev.includes(product.id)) {
        showToast(t.toasts.alertRemoved(product.title));
        return prev.filter((id) => id !== product.id);
      }
      showToast(t.toasts.alertAdded(product.title));
      return [...prev, product.id];
    });
  };

  const handleMemberLogin = async (payload: MemberLoginPayload) => {
    const {
      provider,
      uid: serverUid,
      displayName,
      handle,
      photoUrl,
      sessionToken,
      verifiedRole,
      restored,
    } = payload;
    const prefix = provider === 'email' ? 'em' : provider === 'phone' ? 'ph' : 'tg';
    const safeUid =
      serverUid ||
      `${prefix}_${handle.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || Date.now()}`;
    const safePhoto =
      photoUrl &&
      (/^https:\/\//i.test(photoUrl) ||
        photoUrl.startsWith('/api/telegram/avatar/') ||
        photoUrl.startsWith('/api/auth/avatar/') ||
        photoUrl.startsWith('/assets/aistudio/'))
        ? photoUrl
        : '';
    const restoredBalance =
      typeof restored?.walletBalanceUsd === 'number' && Number.isFinite(restored.walletBalanceUsd)
        ? Math.max(0, restored.walletBalanceUsd)
        : 0;
    const profile: UserProfileData = {
      uid: safeUid,
      displayName,
      email: handle,
      photoUrl: safePhoto,
      provider,
      walletBalanceUsd: restoredBalance,
      verifiedRole: verifiedRole ?? null,
    };
    setTelegramSessionToken(sessionToken ?? null);
    setMemberCookieReady(true);
    setTelegramUser(profile);
    if (Array.isArray(restored?.transactions)) {
      setLocalTx(restored.transactions);
    }
    if (Array.isArray(restored?.orders)) {
      setLocalOrders(restored.orders as unknown as OrderRecord[]);
    }
    showToast(t.toasts.loginSuccess(displayName));
  };

  // Dedicated Google verification ONLY for authorized store admins
  const handleAdminGoogleLogin = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const email = cred.user.email?.trim().toLowerCase() || '';
    if (!cred.user.emailVerified || !isAuthorizedAdminEmail(email)) {
      await firebaseSignOut(auth);
      throw new Error('Unauthorized admin email');
    }
    showToast(
      locale === 'km'
        ? `ស្វាគមន៍ Admin (${cred.user.displayName || email})!`
        : `Welcome back, Admin!`,
    );
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await firebaseSignOut(auth);
    }
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setFirebaseUser(null);
    setTelegramUser(null);
    setTelegramSessionToken(null);
    setMemberCookieReady(false);
    setServerBadgeOverlay(null);
    try {
      window.localStorage.removeItem(STORAGE_FB_USER_KEY);
      window.localStorage.removeItem(STORAGE_TG_USER_KEY);
    } catch {
      // ignore
    }
    setLocalOrders([]);
    setLocalTx([]);
    setView('store');
    showToast(t.toasts.logoutSuccess);
  };

  const handleUpdateProfile = async (displayName: string, photoUrl: string) => {
    const cleanName = displayName.trim().slice(0, 80);
    const cleanPhoto = photoUrl.trim().slice(0, 500);
    if (cleanName.length < 2) {
      throw new Error(
        locale === 'km' ? 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច ២ តួអក្សរ។' : 'Please enter at least 2 characters.',
      );
    }

    if (firebaseUser && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          displayName: cleanName,
          photoUrl: cleanPhoto,
          updatedAt: serverTimestamp(),
        });
        setFirebaseUser({ ...firebaseUser, displayName: cleanName, photoUrl: cleanPhoto });
        showToast(locale === 'km' ? 'បានរក្សាទុកប្រូហ្វាលរួចរាល់!' : 'Profile updated!');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
        throw err;
      }
      return;
    }

    if (telegramUser) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (telegramSessionToken) {
        headers.Authorization = `Bearer ${telegramSessionToken}`;
      }
      const res = await fetch('/api/telegram/profile', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ displayName: cleanName, photoUrl: cleanPhoto }),
      });
      if (res.status === 401) {
        setTelegramSessionToken(null);
        setMemberCookieReady(false);
        setAuthModalOpen(true);
        throw new Error(
          locale === 'km'
            ? 'សម័យប្រើប្រាស់ផុតកំណត់ — សូមចូលគណនីម្តងទៀត។'
            : 'Session expired — please sign in again.',
        );
      }
      const data = (await res.json()) as {
        ok?: boolean;
        displayName?: string;
        photoUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error ||
            (locale === 'km' ? 'រក្សាទុកប្រូហ្វាលមិនបានជោគជ័យទេ។' : 'Failed to update profile.'),
        );
      }
      setTelegramUser({
        ...telegramUser,
        displayName: data.displayName ?? cleanName,
        photoUrl: data.photoUrl ?? cleanPhoto,
      });
      showToast(locale === 'km' ? 'បានរក្សាទុកប្រូហ្វាលរួចរាល់!' : 'Profile updated!');
    }
  };

  const handleDeposit = async (
    amountUsd: number,
    method: Exclude<PaymentMethodId, 'wallet'>,
    customDescription?: string,
    customSuccessToast?: string,
    paymentReference?: string,
  ): Promise<boolean> => {
    if (!activeUser) {
      setAuthModalOpen(true);
      return false;
    }

    const txId = `TX-${Date.now()}`;
    const desc = customDescription || t.profile.depositTxDesc(method);
    const nextBalance = applyWalletDeposit(activeUser.walletBalanceUsd, amountUsd);
    const nowLabel = new Date().toLocaleString(locale === 'km' ? 'km-KH' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    });

    if (firebaseUser) {
      // Wallet credits for Google accounts are strictly locked to verified Admins in Firestore rules
      if (!isAdmin) {
        showToast(
          locale === 'km'
            ? 'ដើម្បីសុវត្ថិភាព ប្រាក់បញ្ចូលកាបូបត្រូវបានបន្ថែមក្រោយការផ្ទៀងផ្ទាត់ KHQR ឬដោយ Admin ប៉ុណ្ណោះ។'
            : 'For security, wallet credits are added after verified KHQR or Admin confirmation.',
        );
        return false;
      }
      const path = `users/${firebaseUser.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', firebaseUser.uid), {
          walletBalanceUsd: nextBalance,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', firebaseUser.uid, 'walletTransactions', txId), {
          id: txId,
          ownerId: firebaseUser.uid,
          type: 'deposit',
          method,
          amountUsd,
          description: desc,
          createdAt: serverTimestamp(),
        });
        await batch.commit();

        setFirebaseUser({ ...firebaseUser, walletBalanceUsd: nextBalance });
        setCloudTx((prev) => [
          { id: txId, type: 'deposit', method, amountUsd, description: desc, createdAt: nowLabel },
          ...prev,
        ]);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
        return false;
      }
    } else if (telegramUser) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (telegramSessionToken) {
          headers.Authorization = `Bearer ${telegramSessionToken}`;
        }
        const res = await fetch('/api/telegram/deposit', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            id: txId,
            amountUsd,
            method,
            paymentReference,
            description: desc,
            createdAt: nowLabel,
          }),
        });
        if (res.status === 401) {
          setTelegramSessionToken(null);
          setMemberCookieReady(false);
          setAuthModalOpen(true);
          showToast(
            locale === 'km'
              ? 'សម័យប្រើប្រាស់ផុតកំណត់ — សូមចូលគណនីម្តងទៀត។'
              : 'Session expired — please sign in again.',
          );
          return false;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          walletBalanceUsd?: number;
          transaction?: WalletTransaction;
        };
        if (!res.ok || !data.ok) {
          showToast(
            data.code === 'payment_verification_required' || data.code === 'payment_not_confirmed'
              ? locale === 'km'
                ? 'សូមទូទាត់ KHQR ឱ្យជោគជ័យជាមុនសិន ឬទាក់ទង Admin ដើម្បីបញ្ចូលទឹកប្រាក់ដោយសុវត្ថិភាព។'
                : 'Please complete verified KHQR payment first or contact Admin to credit your wallet.'
              : locale === 'km'
                ? 'ដាក់ប្រាក់មិនបានសម្រេច។ សូមសាកម្តងទៀត។'
                : 'Could not save deposit. Please try again.',
          );
          return false;
        }
        setTelegramUser({
          ...telegramUser,
          walletBalanceUsd:
            typeof data.walletBalanceUsd === 'number' ? data.walletBalanceUsd : nextBalance,
        });
        setLocalTx((prev) => [
          data.transaction ?? {
            id: txId,
            type: 'deposit',
            method,
            amountUsd,
            description: desc,
            createdAt: nowLabel,
          },
          ...prev,
        ]);
      } catch {
        showToast(
          locale === 'km'
            ? 'មិនអាចភ្ជាប់ទៅ Server ដើម្បីរក្សាទុកទឹកប្រាក់បានទេ។'
            : 'Could not reach server to save deposit.',
        );
        return false;
      }
    }

    showToast(customSuccessToast || t.profile.depositSuccess(formatUsd(amountUsd)));
    return true;
  };

  const handleClaimCashback = async (amountUsd: number, orderIds: string[]) => {
    if (!activeUser) {
      setAuthModalOpen(true);
      return;
    }
    const existingSet = new Set(claimedCashbackIds);
    const freshIds = orderIds.filter((id) => !existingSet.has(id));
    if (freshIds.length === 0 || amountUsd <= 0) return;

    if (telegramUser && (telegramSessionToken || memberCookieReady)) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (telegramSessionToken) {
          headers.Authorization = `Bearer ${telegramSessionToken}`;
        }
        const res = await fetch('/api/telegram/claim-cashback', {
          method: 'POST',
          credentials: 'include',
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          walletBalanceUsd?: number;
          claimedUsd?: number;
          claimedOrderIds?: string[];
          transaction?: WalletTransaction;
        };
        if (!res.ok || !data.ok) {
          showToast(
            locale === 'km'
              ? 'ប្រាក់ត្រឡប់ VIP អាចបើកបានតែលើកុម្ម៉ង់ដែលបានបញ្ចប់ (Completed) ប៉ុណ្ណោះ។'
              : 'VIP cashback can only be claimed for completed orders.',
          );
          return;
        }
        if (typeof data.walletBalanceUsd === 'number') {
          setTelegramUser({ ...telegramUser, walletBalanceUsd: data.walletBalanceUsd });
        }
        if (data.transaction) {
          setLocalTx((prev) => [data.transaction as WalletTransaction, ...prev]);
        }
        const nextClaimed = Array.from(
          new Set([...claimedCashbackIds, ...(data.claimedOrderIds ?? freshIds)]),
        );
        setClaimedCashbackIds(nextClaimed);
        try {
          window.localStorage.setItem(STORAGE_CASHBACK_CLAIMED_KEY, JSON.stringify(nextClaimed));
        } catch {
          // ignore
        }
        showToast(
          locale === 'km'
            ? `បានបើកប្រាក់ត្រឡប់ VIP ${formatUsd(data.claimedUsd ?? amountUsd)} ចូលកាបូបរួចរាល់!`
            : `Claimed ${formatUsd(data.claimedUsd ?? amountUsd)} VIP cashback to your wallet!`,
        );
      } catch {
        showToast(locale === 'km' ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។' : 'Could not reach server.');
      }
      return;
    }

    const desc =
      locale === 'km'
        ? `ប្រាក់ត្រឡប់ VIP Cashback (${freshIds.length} កុម្ម៉ង់)`
        : `VIP Cashback Reward (${freshIds.length} order${freshIds.length > 1 ? 's' : ''})`;
    const toast =
      locale === 'km'
        ? `បានបើកប្រាក់ត្រឡប់ VIP ${formatUsd(amountUsd)} ចូលកាបូបរួចរាល់!`
        : `Claimed ${formatUsd(amountUsd)} VIP cashback to your wallet!`;

    const ok = await handleDeposit(amountUsd, 'aba', desc, toast);
    if (!ok) return;

    const nextClaimed = Array.from(new Set([...claimedCashbackIds, ...freshIds]));
    setClaimedCashbackIds(nextClaimed);
    try {
      window.localStorage.setItem(STORAGE_CASHBACK_CLAIMED_KEY, JSON.stringify(nextClaimed));
    } catch {
      // ignore
    }
  };

  const notifyTelegramNewOrder = async (order: OrderRecord) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (telegramSessionToken) {
        headers.Authorization = `Bearer ${telegramSessionToken}`;
      } else if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // proceed without token for non-wallet verified KHQR orders
        }
      }
      const resp = await fetch('/api/telegram/notify-order', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          id: order.id,
          productId: order.productId,
          productTitle: order.productTitle,
          packageLabel: order.packageLabel,
          playerId: order.playerId,
          serverId: order.serverId,
          telegramUsername: order.telegramUsername,
          verifiedName: order.verifiedName,
          buyerName: order.buyerName ?? activeUser?.displayName,
          quantity: order.quantity,
          subtotalUsd: order.subtotalUsd,
          discountUsd: order.discountUsd,
          totalUsd: order.totalUsd,
          promoCode: order.promoCode,
          paymentMethod: order.paymentMethod,
          createdAt: order.createdAt,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { sent?: boolean };
        if (data.sent) {
          showToast(
            locale === 'km'
              ? 'បានផ្ញើការបញ្ជាទិញទៅ Telegram រួចរាល់!'
              : 'Order notification sent to Telegram!',
          );
        }
      } else if (resp.status === 429) {
        showToast(
          locale === 'km'
            ? 'សូមរង់ចាំបន្តិចមុននឹងបញ្ជាទិញម្តងទៀត (ប្រព័ន្ធការពារ spam សកម្ម)។'
            : 'Please wait a moment before placing another order.',
        );
      }
    } catch {
      // Non-blocking: order remains saved even if Telegram bot isn't configured yet
    }
  };

  const handleSaveProduct = async (product: ProductItem, isNew: boolean): Promise<boolean> => {
    if (!isAdmin) return false;
    setSavingAdmin(true);
    try {
      const cleanId = sanitizeProductId(product.id);
      const normalized: ProductItem = {
        ...product,
        id: cleanId,
        deleted: false,
      };
      const sortOrder = isNew ? -Date.now() : undefined;
      await setDoc(
        doc(db, 'products', cleanId),
        serializeProductForFirestore(normalized, { sortOrder }),
      );
      try {
        const nextDeleted = safeReadJson<string[]>(STORAGE_DELETED_IDS_KEY, []).filter(
          (id) => id !== cleanId,
        );
        window.localStorage.setItem(STORAGE_DELETED_IDS_KEY, JSON.stringify(nextDeleted));
      } catch {
        // ignore
      }
      setProducts((prev) => {
        const exists = prev.some((item) => item.id === cleanId);
        if (exists) {
          return prev.map((item) => (item.id === cleanId ? normalized : item));
        }
        return [normalized, ...prev];
      });
      showToast(t.admin.savedToast);
      return true;
    } catch (err) {
      console.error('Failed to save product:', err);
      showToast(
        locale === 'km'
          ? 'រក្សាទុកទំនិញមិនបានសម្រេច។ សូមពិនិត្យសិទ្ធិ Admin ឬទំហំរូបភាព។'
          : 'Failed to save product. Please verify admin access or image size.',
      );
      return false;
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleToggleLockProduct = async (product: ProductItem): Promise<void> => {
    if (!isAdmin) return;
    setSavingAdmin(true);
    try {
      const nextLocked = !product.locked;
      const updated: ProductItem = { ...product, locked: nextLocked, deleted: false };
      await setDoc(doc(db, 'products', sanitizeProductId(product.id)), serializeProductForFirestore(updated));
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? updated : item)),
      );
      if (nextLocked && selectedProduct?.id === product.id && view === 'topup') {
        setSelectedProduct(null);
        setView('store');
      }
      showToast(
        nextLocked
          ? locale === 'km'
            ? `បានឡុកលាក់ «${product.title}» ពីទំព័រហាង`
            : `Locked and hidden "${product.title}" from storefront`
          : locale === 'km'
            ? `បានបើកបង្ហាញ «${product.title}» ឡើងវិញ`
            : `Unlocked "${product.title}" on storefront`,
      );
    } catch (err) {
      console.error('Failed to toggle product lock:', err);
      showToast(
        locale === 'km' ? 'មិនអាចប្តូរស្ថានភាពឡុកបានទេ។' : 'Could not update lock state.',
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleDeleteProduct = async (product: ProductItem): Promise<void> => {
    if (!isAdmin) return;
    setSavingAdmin(true);
    try {
      const cleanId = sanitizeProductId(product.id);
      // Persist tombstone so default catalog items stay permanently deleted across refreshes
      await setDoc(
        doc(db, 'products', cleanId),
        serializeProductForFirestore({ ...product, id: cleanId, deleted: true }, { forceDeleted: true }),
      );
      try {
        const prevDeleted = new Set(safeReadJson<string[]>(STORAGE_DELETED_IDS_KEY, []));
        prevDeleted.add(cleanId);
        window.localStorage.setItem(
          STORAGE_DELETED_IDS_KEY,
          JSON.stringify(Array.from(prevDeleted)),
        );
      } catch {
        // ignore
      }
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      if (selectedProduct?.id === product.id) {
        setSelectedProduct(null);
      }
      showToast(
        locale === 'km'
          ? `បានលុប «${product.title}» ចេញជាអចិន្ត្រៃយ៍`
          : `Deleted "${product.title}" permanently`,
      );
    } catch (err) {
      console.error('Failed to delete product:', err);
      showToast(
        locale === 'km' ? 'លុបទំនិញមិនបានសម្រេច។' : 'Failed to delete product.',
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleSaveSiteConfig = async (next: SiteConfig): Promise<boolean> => {
    if (!isAdmin) return false;
    setSavingAdmin(true);
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), serializeSiteConfigForFirestore(next));
      setSiteConfig(next);
      showToast(t.admin.savedToast);
      return true;
    } catch (err) {
      console.error('Failed to save siteConfig:', err);
      showToast(
        locale === 'km'
          ? 'រក្សាទុកការកំណត់មិនបានសម្រេច។ សូមពិនិត្យទំហំរូបភាព។'
          : 'Failed to save site settings. Please check image sizes.',
      );
      return false;
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleResetDefaults = async (): Promise<void> => {
    if (!isAdmin) return;
    setSavingAdmin(true);
    try {
      const snap = await getDocs(query(collection(db, 'products'), limit(100)));
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      batch.set(
        doc(db, 'siteConfig', 'main'),
        serializeSiteConfigForFirestore(DEFAULT_SITE_CONFIG),
      );
      await batch.commit();
      setProducts(CATALOG_PRODUCTS);
      setSiteConfig(DEFAULT_SITE_CONFIG);
      try {
        window.localStorage.removeItem(STORAGE_PRODUCTS_KEY);
        window.localStorage.removeItem(STORAGE_LEGACY_PRODUCTS_KEY);
        window.localStorage.removeItem(STORAGE_DELETED_IDS_KEY);
        window.localStorage.removeItem(STORAGE_SITE_CONFIG_KEY);
      } catch {
        // ignore
      }
      showToast(
        locale === 'km'
          ? 'បានកំណត់ទំនិញ និងការកំណត់ទៅដើមវិញ'
          : 'Catalog and settings reset to defaults',
      );
    } catch (err) {
      console.error('Failed to reset defaults:', err);
      showToast(
        locale === 'km' ? 'មិនអាចកំណត់ទៅដើមវិញបានទេ។' : 'Could not reset defaults.',
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleOrderComplete = async (order: OrderRecord) => {
    const isWalletPay = order.paymentMethod === 'wallet';
    const txId = `TX-${Date.now()}`;
    const txDesc = `${order.productTitle} · ${order.packageLabel}`;

    if (firebaseUser) {
      const path = `users/${firebaseUser.uid}/orders/${order.id}`;
      try {
        const batch = writeBatch(db);
        const orderPayload: Record<string, unknown> = {
          id: order.id,
          ownerId: firebaseUser.uid,
          productId: order.productId,
          productTitle: order.productTitle,
          packageLabel: order.packageLabel,
          playerId: order.playerId,
          quantity: order.quantity,
          subtotalUsd: order.subtotalUsd,
          discountUsd: order.discountUsd,
          totalUsd: order.totalUsd,
          paymentMethod: order.paymentMethod,
          status: 'confirmed',
          createdAt: serverTimestamp(),
        };
        if (order.serverId) orderPayload.serverId = order.serverId;
        if (order.telegramUsername) {
          orderPayload.telegramUsername = order.telegramUsername.slice(0, 64);
        }
        if (order.promoCode) orderPayload.promoCode = order.promoCode;
        if (order.buyerName) orderPayload.buyerName = order.buyerName.slice(0, 100);
        if (order.verifiedName) orderPayload.verifiedName = order.verifiedName.slice(0, 80);
        if (typeof order.monthsSelected === 'number') {
          orderPayload.monthsSelected = order.monthsSelected;
        }

        batch.set(doc(db, 'users', firebaseUser.uid, 'orders', order.id), orderPayload);

        // Atomically mirror non-PII summary into public Top Buyers leaderboard (same batch passes existsAfter + getAfter!)
        const buyerKey = await computeBuyerKey(firebaseUser.uid);
        const cpPayload = buildCommunityPurchaseFields({
          orderId: order.id,
          buyerKey,
          buyerDisplayRaw: order.buyerName || order.telegramUsername || firebaseUser.displayName,
          productTitle: order.productTitle,
          packageLabel: order.packageLabel,
          totalUsd: order.totalUsd,
        });
        if (cpPayload) {
          batch.set(doc(db, 'communityPurchases', cpPayload.id), {
            ...cpPayload,
            createdAt: serverTimestamp(),
          });
        }

        let nextBal = firebaseUser.walletBalanceUsd;
        if (isWalletPay) {
          const deducted = applyWalletDeduction(firebaseUser.walletBalanceUsd, order.totalUsd);
          if (deducted !== null) {
            nextBal = deducted;
            batch.update(doc(db, 'users', firebaseUser.uid), {
              walletBalanceUsd: nextBal,
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'users', firebaseUser.uid, 'walletTransactions', txId), {
              id: txId,
              ownerId: firebaseUser.uid,
              type: 'purchase',
              method: 'wallet',
              amountUsd: order.totalUsd,
              description: txDesc,
              createdAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();

        setCloudOrders((prev) => [order, ...prev]);
        if (isWalletPay) {
          setFirebaseUser({ ...firebaseUser, walletBalanceUsd: nextBal });
          setCloudTx((prev) => [
            {
              id: txId,
              type: 'purchase',
              method: 'wallet',
              amountUsd: order.totalUsd,
              description: txDesc,
              createdAt: order.createdAt,
            },
            ...prev,
          ]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      void notifyTelegramNewOrder(order);
      return;
    }

    // Member server-persisted flow (works with Bearer OR HttpOnly cookie)
    if (telegramUser && (telegramSessionToken || memberCookieReady)) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (telegramSessionToken) {
          headers.Authorization = `Bearer ${telegramSessionToken}`;
        }
        const res = await fetch('/api/telegram/order', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ order }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            walletBalanceUsd?: number;
            order?: OrderRecord;
            transaction?: WalletTransaction | null;
          };
          if (data.ok) {
            setLocalOrders((prev) => [data.order ?? order, ...prev.filter((o) => o.id !== order.id)]);
            if (typeof data.walletBalanceUsd === 'number') {
              setTelegramUser({ ...telegramUser, walletBalanceUsd: data.walletBalanceUsd });
            }
            if (data.transaction) {
              setLocalTx((prev) => [data.transaction as WalletTransaction, ...prev]);
            }
            void notifyTelegramNewOrder(order);
            return;
          }
        }
        // Fail closed on server rejection (4xx/429/402/409) instead of faking a local wallet deduction
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(
          res.status === 429
            ? locale === 'km'
              ? 'សូមរង់ចាំបន្តិចមុននឹងបញ្ជាទិញម្តងទៀត (ការពារ spam)។'
              : 'Too many orders. Please wait a moment.'
            : res.status === 409
              ? locale === 'km'
                ? 'កុម្ម៉ង់នេះត្រូវបានផ្ញើរួចហើយ។ សូមរង់ចាំបន្តិច។'
                : 'Duplicate order detected. Please wait a moment.'
              : res.status === 402
                ? locale === 'km'
                  ? 'សូមទូទាត់ KHQR ឱ្យជោគជ័យជាមុនសិន។'
                  : 'Verified KHQR payment required first.'
                : errPayload.error ||
                  (locale === 'km'
                    ? 'មិនអាចបង្កើតកុម្ម៉ង់បានទេ។ សូមពិនិត្យឡើងវិញ។'
                    : 'Could not place order. Please check and retry.'),
        );
        return;
      } catch {
        showToast(
          locale === 'km'
            ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។ សូមព្យាយាមម្តងទៀត។'
            : 'Could not reach server. Please try again.',
        );
        return;
      }
    }

    // Never fake a local-only wallet deduction when not backed by Firebase or server session cookie.
    if (isWalletPay) {
      showToast(
        locale === 'km'
          ? 'សម័យចូលគណនីកំពុងផ្ទៀងផ្ទាត់ ឬបានផុតកំណត់។ សូម Refresh ទំព័រ ឬចូលគណនីម្តងទៀតដើម្បីទូទាត់ដោយកាបូប។'
          : 'Session not verified yet or expired. Please refresh or sign in again to pay with Wallet.',
      );
      return;
    }

    setLocalOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    void notifyTelegramNewOrder(order);
  };

  const handleOrderStatusChange = useCallback(
    (orderId: string, nextStatus: OrderStatus) => {
      if (firebaseUser) {
        setCloudOrders((prev) =>
          prev.map((o) => (o.id === orderId && o.status !== nextStatus ? { ...o, status: nextStatus } : o)),
        );
      } else {
        setLocalOrders((prev) =>
          prev.map((o) => (o.id === orderId && o.status !== nextStatus ? { ...o, status: nextStatus } : o)),
        );
      }
    },
    [firebaseUser],
  );

  // Periodically sync live delivered/checking statuses from server so page reloads never revert to old status
  useEffect(() => {
    const activeList = firebaseUser ? cloudOrders : localOrders;
    const pendingIds = activeList
      .filter((o) => o.status !== 'completed')
      .slice(0, 40)
      .map((o) => o.id);
    if (pendingIds.length === 0) return;

    let cancelled = false;
    const syncStatuses = async () => {
      try {
        const res = await fetch(`/api/orders/status?ids=${encodeURIComponent(pendingIds.join(','))}`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          ok?: boolean;
          statuses?: Record<string, { status: OrderStatus }>;
        };
        const map = data.statuses ?? {};
        if (cancelled || Object.keys(map).length === 0) return;
        const applyMap = (prev: OrderRecord[]) => {
          let changed = false;
          const next = prev.map((o) => {
            const latest = map[o.id]?.status;
            if (latest && latest !== o.status) {
              changed = true;
              return { ...o, status: latest };
            }
            return o;
          });
          return changed ? next : prev;
        };
        if (firebaseUser) {
          setCloudOrders(applyMap);
        } else {
          setLocalOrders(applyMap);
        }
      } catch {
        // ignore transient network errors
      }
    };
    void syncStatuses();
    const interval = window.setInterval(() => {
      void syncStatuses();
    }, 12000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [firebaseUser, cloudOrders.length, localOrders.length]);

  const handleOpenProfile = (tab: 'overview' | 'deposit' = 'overview') => {
    if (!activeUser) {
      setAuthModalOpen(true);
      return;
    }
    if (tab === 'deposit') {
      setView('wallet_topup');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setProfileInitialTab('overview');
    setView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenWalletTopUp = () => {
    if (!activeUser) {
      setAuthModalOpen(true);
      return;
    }
    setView('wallet_topup');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAnnouncements = (postId?: string | null) => {
    setDeepLinkPostId(postId ?? null);
    setView('announcements');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goHome = () => {
    setDeepLinkPostId(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('post')) {
        url.searchParams.delete('post');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
    setView('store');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleClearOrders = () => {
    if (firebaseUser) return;
    setLocalOrders([]);
    showToast(t.toasts.historyCleared);
  };

  // Strictly isolated recipient view for shared Gift Card links (no store header/catalog/top-up nav!)
  if (sharedGiftId) {
    return <GiftCardViewer giftId={sharedGiftId} isKm={locale === 'km'} />;
  }

  return (
    <div
      id="top"
      data-store-theme={displayedTenantStore?.templateId || undefined}
      data-has-custom-bg={displayedTenantStore?.backgroundImageUrl ? 'true' : undefined}
      style={
        displayedTenantStore
          ? ({ ['--store-accent' as string]: displayedTenantStore.accentColor } as React.CSSProperties)
          : undefined
      }
      className="khqr-page-canvas relative min-h-screen overflow-x-clip pb-[76px] text-[#3C3C3C] transition-colors duration-200 sm:pb-0 dark:text-zinc-100"
    >
      {/* Super Owner-only live template preview bar */}
      {isAdmin && previewTemplateId && (
        <div
          data-testid="template-live-preview-bar"
          className="sticky top-0 z-50 border-b border-white/15 bg-[#0F172A]/95 px-3 py-2 text-white backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-extrabold text-[#93C5FD]">
                {locale === 'km' ? 'មើលសាកល្បង៖' : 'Preview:'}
              </span>
              {STORE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setPreviewTemplateId(tpl.id);
                    setPreviewWordmarkAnim(undefined);
                  }}
                  style={
                    previewTemplateId === tpl.id
                      ? { backgroundColor: tpl.accentColor, color: '#FFFFFF' }
                      : undefined
                  }
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    previewTemplateId === tpl.id
                      ? 'ring-2 ring-white/50'
                      : 'bg-white/10 text-white/85 hover:bg-white/20'
                  }`}
                >
                  {tpl.badgeEn}
                </button>
              ))}
              <select
                aria-label="Preview wordmark animation"
                value={previewWordmarkAnim ?? displayedTenantStore?.wordmarkAnim ?? 'white_shimmer'}
                onChange={(e) => setPreviewWordmarkAnim(e.target.value as WordmarkAnimationId)}
                className="rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white focus:outline-none"
              >
                {WORDMARK_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id} className="bg-[#0F172A] text-white">
                    {locale === 'km' ? a.labelKm : a.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const chosen = previewTemplateId;
                  setPreviewTemplateId(null);
                  setPreviewWordmarkAnim(undefined);
                  setHubCreateTemplateId(chosen);
                  setView('store_hub');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="cursor-pointer rounded-lg bg-[#059669] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#047857]"
              >
                {locale === 'km' ? 'ប្រើគំរូនេះបង្កើតហាង' : 'Use Template'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewTemplateId(null);
                  setPreviewWordmarkAnim(undefined);
                  setView('store_hub');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="cursor-pointer rounded-lg bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/25"
              >
                {locale === 'km' ? 'ត្រឡប់ក្រោយ' : 'Exit Preview'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-page responsive custom background layer for client stores (PC + iOS/Android safe) */}
      {displayedTenantStore?.backgroundImageUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <img
            src={displayedTenantStore.backgroundImageUrl}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div
            style={{
              backgroundColor: `rgba(15, 23, 42, ${displayedTenantStore.backgroundOverlayOpacity ?? 0.35})`,
            }}
            className="absolute inset-0"
          />
        </div>
      )}
      {splashMounted && <DuckSplashLoader visible={splashVisible} isKm={locale === 'km'} />}
      {/* Clean Pure-White / Dark Architectural Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white transition-colors duration-200 sm:bg-white/95 sm:backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0D111A] dark:sm:bg-[#0D111A]/95">
        <div className="mx-auto flex h-[56px] max-w-[1240px] items-center justify-between gap-2 px-3 sm:h-[68px] sm:gap-5 sm:px-6 lg:border-x lg:border-[#E5E7EB] dark:lg:border-[#1E293B]">
          {/* Zone 1: Animated HD Logo + Wordmark lockup (switches to client store logo & name on ?store=<slug> or preview) */}
          <button
            type="button"
            onClick={goHome}
            aria-label={displayedTenantStore?.name || 'SakuraTopup Home'}
            className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0066FF] sm:gap-2"
          >
            {displayedTenantStore ? (
              <TenantBrandLockup
                name={displayedTenantStore.name || displayedTenantStore.slug}
                logoUrl={displayedTenantStore.logoUrl}
                accentColor={displayedTenantStore.accentColor}
                secondaryColor={displayedTenantStore.secondaryColor}
                animation={displayedTenantStore.wordmarkAnim}
                onDark={displayedTenantStore.templateId === 'royal_arena'}
              />
            ) : (
              <SakuraAnimatedBrandLockup logoSize={36} wordmarkClassName="py-1 pr-0.5 text-[16.5px] sm:text-[21px]" />
            )}
          </button>

          {/* Zone 2: Clean typographic nav links (Desktop) */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 lg:flex"
          >
            <button
              type="button"
              onClick={goHome}
              className={`cursor-pointer py-1 text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                view === 'store'
                  ? 'border-b-2 border-[#0066FF] text-[#0052CC] dark:text-[#60A5FA]'
                  : 'text-[#6B6B6B] hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              {t.nav.home}
            </button>
            <a
              href="#promos"
              onClick={() => {
                if (view !== 'store') setView('store');
              }}
              className="py-1 text-[13px] font-bold text-[#6B6B6B] whitespace-nowrap shrink-0 transition-colors hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white"
            >
              {t.nav.promos}
            </a>
            <a
              href="#catalog"
              onClick={() => {
                if (view !== 'store') setView('store');
              }}
              className="py-1 text-[13px] font-bold text-[#6B6B6B] whitespace-nowrap shrink-0 transition-colors hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white"
            >
              {t.nav.catalog}
            </a>
            {showAnnouncementsFeature && (
              <button
                type="button"
                data-testid="header-announcements-btn"
                onClick={() => handleOpenAnnouncements(null)}
                className={`cursor-pointer py-1 text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  view === 'announcements'
                    ? 'border-b-2 border-[#0066FF] text-[#0052CC] dark:text-[#60A5FA]'
                    : 'text-[#6B6B6B] hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {locale === 'km' ? 'ផ្សព្វផ្សាយ' : 'News'}
              </button>
            )}
            <a
              href="#support"
              onClick={() => {
                if (view !== 'store') setView('store');
              }}
              className="py-1 text-[13px] font-bold text-[#6B6B6B] whitespace-nowrap shrink-0 transition-colors hover:text-[#2F2F2F] dark:text-zinc-400 dark:hover:text-white"
            >
              {t.nav.support}
            </a>
          </nav>

          {/* Zone 3: Compact actions (mobile: gift + install + circle profile/login + menu; desktop: language + install + login + menu) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Client Store Owner Settings button (only visible to assigned owner Gmail or Super Owner on a client store) */}
            {activeTenantStore && (isTenantOwner || isAdmin) && (
              <button
                type="button"
                data-testid="tenant-owner-manage-btn"
                onClick={() => setTenantDrawerOpen(true)}
                className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#0066FF] px-2.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-[#0052CC]"
              >
                <span>{locale === 'km' ? 'គ្រប់គ្រងហាង' : 'Manage'}</span>
              </button>
            )}
            {/* One-tap direct Install App icon (triggers native browser install prompt immediately) */}
            {!pwaInstall.isInstalled && pwaInstall.isInstallable && (
              <button
                type="button"
                data-testid="header-install-app-btn"
                title={locale === 'km' ? 'ដំឡើង App ភ្លាមៗ' : 'Install App'}
                aria-label={locale === 'km' ? 'ដំឡើង App ភ្លាមៗ' : 'Install App'}
                onClick={() => {
                  void handleDirectInstallApp();
                }}
                className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-[#0066FF] transition-colors hover:bg-[#0066FF] hover:text-white sm:h-[38px] sm:w-[38px] sm:rounded-[10px] dark:border-[#1E3A8A] dark:bg-[#111C2D] dark:text-[#60A5FA] dark:hover:bg-[#0066FF] dark:hover:text-white"
              >
                <Download className="h-[18px] w-[18px]" />
              </button>
            )}

            {/* Mobile quick coupons/gift shortcut */}
            <button
              type="button"
              aria-label={locale === 'km' ? 'កូប៉ុងបញ្ចុះតម្លៃ' : 'Coupons & Deals'}
              onClick={() => {
                if (view !== 'store') {
                  setView('store');
                  window.setTimeout(() => {
                    document.getElementById('coupons')?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                } else {
                  document.getElementById('coupons')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#525252] transition-colors hover:bg-[#F5F5F5] sm:hidden dark:text-zinc-300 dark:hover:bg-white/10"
            >
              <Gift className="h-[19px] w-[19px]" />
            </button>

            <div
              role="group"
              aria-label="Language switcher"
              className="hidden min-h-[38px] shrink-0 items-center rounded-2xl border-2 border-[#E5E5E5] bg-white p-0.5 sm:inline-flex dark:border-[#2E2E3E] dark:bg-[#1B1B24]"
            >
              <button
                type="button"
                data-testid={locale === 'km' ? 'lang-switcher' : undefined}
                aria-pressed={locale === 'en'}
                onClick={() => setLocale('en')}
                className={`cursor-pointer rounded-xl px-2.5 py-1 text-xs font-extrabold leading-none whitespace-nowrap transition-colors ${
                  locale === 'en'
                    ? 'bg-[#0066FF] text-white shadow-[0_2px_0_#0052CC]'
                    : 'text-[#6B6B6B] hover:text-[#2F2F2F]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                data-testid={locale === 'en' ? 'lang-switcher' : undefined}
                aria-pressed={locale === 'km'}
                onClick={() => setLocale('km')}
                className={`cursor-pointer rounded-xl px-2.5 py-1 text-xs font-extrabold leading-none whitespace-nowrap transition-colors ${
                  locale === 'km'
                    ? 'bg-[#0066FF] text-white shadow-[0_2px_0_#0052CC]'
                    : 'text-[#6B6B6B] hover:text-[#2F2F2F]'
                }`}
              >
                ខ្មែរ
              </button>
            </div>

            {/* Desktop Theme Dropdown (Light / Dark / System) */}
            <HeaderThemeDropdown
              themeMode={themeMode}
              isKm={locale === 'km'}
              onChange={setThemeMode}
            />

            {/* Signed-in Wallet + Coins quick pills (Desktop) + Account Dropdown */}
            {activeUser ? (
              <>
                <button
                  type="button"
                  data-testid="header-wallet-btn"
                  onClick={handleOpenWalletTopUp}
                  className={`hidden min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-extrabold whitespace-nowrap transition-colors sm:inline-flex ${
                    view === 'wallet_topup'
                      ? 'border-[#1D63ED] bg-[#1D63ED] text-white shadow-[0_6px_16px_-6px_rgba(29,99,237,0.65)]'
                      : 'border-[#1D63ED]/80 bg-white text-[#1D4ED8] shadow-[0_2px_6px_-2px_rgba(29,99,237,0.16)] hover:bg-[#EFF6FF] dark:border-[#3B82F6]/70 dark:bg-[#141C2E] dark:text-[#93C5FD] dark:hover:bg-[#1A2742]'
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5 shrink-0" />
                  <span className={view === 'wallet_topup' ? 'text-white/90' : 'text-[#64748B] dark:text-zinc-300'}>
                    Wallet
                  </span>
                  <span className="tabular-nums font-black">
                    {!firebaseUser && !sessionRestored ? '…' : formatUsd(activeUser.walletBalanceUsd)}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="header-coins-btn"
                  onClick={() => handleOpenProfile('overview')}
                  className="hidden min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#34D399] bg-white px-3.5 text-xs font-extrabold text-[#047857] whitespace-nowrap shadow-[0_2px_6px_-2px_rgba(16,185,129,0.14)] transition-colors hover:bg-[#ECFDF5] md:inline-flex dark:border-emerald-500/50 dark:bg-[#12221E] dark:text-[#6EE7B7] dark:hover:bg-[#17302A]"
                >
                  <CirclePlus className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-[#34D399]" />
                  <span className="text-[#64748B] dark:text-zinc-300">Coins</span>
                  <span className="tabular-nums font-black">{computeRewardCoins(orders)}</span>
                </button>

                <HeaderAccountDropdown
                  user={activeUser}
                  isAdmin={isAdmin}
                  isKm={locale === 'km'}
                  onBrowseProducts={() => {
                    if (view !== 'store') {
                      setView('store');
                      window.setTimeout(() => {
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }, 80);
                    } else {
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  onOpenHistory={() => setHistoryOpen(true)}
                  onOpenAccount={() => handleOpenProfile('overview')}
                  onOpenWalletTopUp={handleOpenWalletTopUp}
                  onOpenRedeem={() => {
                    if (view !== 'store') {
                      setView('store');
                      window.setTimeout(() => {
                        document.getElementById('coupons')?.scrollIntoView({ behavior: 'smooth' });
                      }, 80);
                    } else {
                      document.getElementById('coupons')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  onOpenCoins={() => handleOpenProfile('overview')}
                  onOpenAdmin={() => {
                    if (isAdmin) {
                      setView('admin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  onOpenStoreHub={() => {
                    if (isAdmin) {
                      setView('store_hub');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  onSignOut={() => {
                    void handleSignOut();
                  }}
                />
              </>
            ) : (
              <button
                type="button"
                data-testid="header-login-btn"
                aria-label={t.nav.login}
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#1D63ED] to-[#0052CC] text-white shadow-[0_4px_12px_-4px_rgba(29,99,237,0.55)] transition-transform hover:brightness-105 active:scale-95 sm:h-auto sm:min-h-[40px] sm:w-auto sm:gap-1.5 sm:rounded-full sm:bg-[#1D63ED] sm:from-[#1D63ED] sm:to-[#1D63ED] sm:px-4 sm:text-xs sm:font-extrabold sm:shadow-[0_6px_16px_-6px_rgba(29,99,237,0.55)]"
              >
                <User className="h-4.5 w-4.5 shrink-0 sm:hidden" />
                <LogIn className="hidden h-3.5 w-3.5 shrink-0 sm:inline-block" />
                <span className="hidden sm:inline">{t.nav.login}</span>
              </button>
            )}

            {/* 3-line Hamburger Menu button (opens full right-side menu drawer on mobile & desktop) */}
            <button
              type="button"
              data-testid="open-menu-drawer-btn"
              aria-label={locale === 'km' ? 'បើកម៉ឺនុយ' : 'Open menu'}
              aria-expanded={menuDrawerOpen}
              onClick={() => setMenuDrawerOpen(true)}
              className="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#2F2F2F] transition-colors hover:bg-[#F5F5F5] sm:h-[40px] sm:w-[40px] sm:rounded-2xl sm:border-2 sm:border-[#E5E5E5] sm:bg-white dark:text-zinc-100 dark:hover:bg-white/10 dark:sm:border-[#2E2E3E] dark:sm:bg-[#1B1B24]"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Dynamic Full-Page Router framed inside architectural dot-matrix + vertical hairline rails */}
      <main>
        {view !== 'store' && (
          <>
            <div className="khqr-main-rail mx-auto min-h-[70vh] max-w-[1240px]">
        {view === 'announcements' && (
          <AnnouncementsView
            isKm={locale === 'km'}
            user={activeUser}
            isAdmin={isAdmin}
            initialPostId={deepLinkPostId}
            onBack={goHome}
            onOpenLogin={() => setAuthModalOpen(true)}
            onToast={showToast}
            onClearInitialPost={() => setDeepLinkPostId(null)}
          />
        )}

        {view === 'telegram_market' && (
          <TelegramMarketView
            isKm={locale === 'km'}
            user={activeUser}
            customTelegramGifts={siteConfig.customTelegramGifts}
            onBack={goHome}
            onOrderComplete={handleOrderComplete}
            onOpenLogin={() => setAuthModalOpen(true)}
            onOpenDeposit={handleOpenWalletTopUp}
            onOpenHistory={() => setHistoryOpen(true)}
            onToast={showToast}
          />
        )}

        {view === 'topup' && selectedProduct && (
          <TopUpPageView
            product={selectedProduct}
            initialPromoCode={activePromoCode}
            reorderPreset={reorderPreset}
            vipCashbackRate={vipStatus.cashbackRate}
            promoCodes={siteConfig.promoCodes}
            snowEnabled={christmasSnowEnabled}
            user={activeUser}
            t={t}
            onBack={goHome}
            onOrderComplete={handleOrderComplete}
            onOrderStatusChange={handleOrderStatusChange}
            onOpenHistory={() => setHistoryOpen(true)}
            onOpenDeposit={handleOpenWalletTopUp}
            onOpenLogin={() => setAuthModalOpen(true)}
          />
        )}

        {view === 'wallet_topup' && activeUser && (
          <WalletTopUpPageView
            user={activeUser}
            transactions={transactions}
            orderCount={orders.length}
            vipRatePercent={Math.round(vipStatus.cashbackRate * 100)}
            t={t}
            onBack={goHome}
            onOpenProfile={() => handleOpenProfile('overview')}
            onDeposit={async (amt, method, paymentRef) => {
              await handleDeposit(amt, method, undefined, undefined, paymentRef);
            }}
          />
        )}

        {view === 'profile' && activeUser && (
          <ProfilePageView
            user={activeUser}
            orders={orders}
            transactions={transactions}
            claimedCashbackOrderIds={claimedCashbackIds}
            referredByCode={referredByCode}
            initialTab={profileInitialTab}
            isAdmin={isAdmin}
            snowEnabled={christmasSnowEnabled}
            t={t}
            onBack={goHome}
            onDeposit={async (amt, method, paymentRef) => {
              await handleDeposit(amt, method, undefined, undefined, paymentRef);
            }}
            onClaimCashback={handleClaimCashback}
            onReorder={handleReorder}
            onUpdateProfile={handleUpdateProfile}
            onSignOut={handleSignOut}
            onToast={showToast}
            onOpenAdmin={() => {
              if (isAdmin) {
                setView('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            onOpenStoreHub={() => {
              if (isAdmin) {
                setView('store_hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            onOpenSpin={() => setSpinOpen(true)}
            onOpenTracker={() => setTrackerOpen(true)}
            onOpenHistory={() => setHistoryOpen(true)}
            onOpenTelegramMarket={() => {
              setView('telegram_market');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenWalletTopUp={handleOpenWalletTopUp}
          />
        )}

        {view === 'store_hub' && isAdmin && (
          <MasterStoreHubView
            isKm={locale === 'km'}
            initialCreateTemplateId={hubCreateTemplateId}
            onClearInitialCreate={() => setHubCreateTemplateId(null)}
            onBack={() => {
              setPreviewTemplateId(null);
              setView('admin');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenStoreSlug={(slug) => {
              setPreviewTemplateId(null);
              openClientStoreSlug(slug);
            }}
            onPreviewTemplate={(tplId) => {
              setPreviewTemplateId(tplId);
              setPreviewWordmarkAnim(undefined);
              setView('store');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToast={showToast}
          />
        )}

        {view === 'admin' && isAdmin && firebaseUser && (
          <AdminPanelView
            products={products}
            siteConfig={siteConfig}
            orders={orders}
            adminEmail={firebaseUser.email}
            adminWalletBalanceUsd={firebaseUser.walletBalanceUsd}
            saving={savingAdmin}
            t={t}
            onBack={() => setView('profile')}
            onSaveProduct={handleSaveProduct}
            onToggleLockProduct={handleToggleLockProduct}
            onDeleteProduct={handleDeleteProduct}
            onSaveSiteConfig={handleSaveSiteConfig}
            onResetDefaults={handleResetDefaults}
            onOpenAnnouncements={() => handleOpenAnnouncements(null)}
            onOpenStoreHub={() => {
              if (isAdmin) {
                setView('store_hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            onAdminSetOwnWallet={async (amountUsd: number, mode: 'add' | 'set') => {
              const clampedInput = Math.min(10000, Math.max(0, Math.round(amountUsd * 100) / 100));
              const nextBalance =
                mode === 'set'
                  ? clampedInput
                  : Math.min(10000, Math.round((firebaseUser.walletBalanceUsd + clampedInput) * 100) / 100);
              const delta = Math.round((nextBalance - firebaseUser.walletBalanceUsd) * 100) / 100;
              const txId = `ADM-TEST-${Date.now()}`;
              const batch = writeBatch(db);
              batch.update(doc(db, 'users', firebaseUser.uid), {
                walletBalanceUsd: nextBalance,
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'users', firebaseUser.uid, 'walletTransactions', txId), {
                id: txId,
                ownerId: firebaseUser.uid,
                type: delta >= 0 ? 'deposit' : 'purchase',
                method: 'wallet',
                amountUsd: Math.abs(delta),
                description:
                  mode === 'set'
                    ? `[Admin Test] Set balance to $${nextBalance.toFixed(2)}`
                    : `[Admin Test] Added $${clampedInput.toFixed(2)} test credit`,
                createdAt: serverTimestamp(),
              });
              await batch.commit();
              setFirebaseUser({ ...firebaseUser, walletBalanceUsd: nextBalance });
              setCloudTx((prev) => [
                {
                  id: txId,
                  type: delta >= 0 ? 'deposit' : 'purchase',
                  method: 'wallet',
                  amountUsd: Math.abs(delta),
                  description:
                    mode === 'set'
                      ? `[Admin Test] Set balance to $${nextBalance.toFixed(2)}`
                      : `[Admin Test] Added $${clampedInput.toFixed(2)} test credit`,
                  createdAt: new Date().toLocaleString(locale === 'km' ? 'km-KH' : 'en-US'),
                },
                ...prev,
              ]);
              return nextBalance;
            }}
            onToast={showToast}
          />
        )}
            </div>
            <div aria-hidden="true" className="khqr-hatch-band relative w-full">
              <div className="pointer-events-none relative mx-auto h-full max-w-[1240px]">
                <span className="khqr-corner-node absolute -top-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -top-[4px] -right-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -right-[4px] hidden lg:block" />
              </div>
            </div>
          </>
        )}

        {view === 'store' && (
          <>
            <div className="khqr-main-rail mx-auto max-w-[1240px] pb-4 sm:pb-6">
            {/* 1. HD Discount Promotional Banner */}
            <PromoCarousel banners={banners} t={t} onClaimPromo={handleClaimPromo} />

            {/* 1.5 Slim Telegram / News Join Strip (below Hero, matching clean modern home layout) */}
            <MallHighlightStrip
              isKm={locale === 'km'}
              telegramUrl={siteConfig.telegramUrl}
              onOpenAnnouncements={() => handleOpenAnnouncements(null)}
            />

            {/* 1.75 Slim Flash Sale Strip */}
            <div className="mx-auto mt-2 max-w-[1360px] px-3 sm:mt-3 sm:px-6">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB]/60 bg-[#F8FAFC] px-3 py-1.5 sm:px-5 sm:py-2 dark:border-[#4A2236] dark:bg-[#1A131A]">
                <FlashSaleCountdown
                  isKm={locale === 'km'}
                  variant="compact"
                  className="!justify-start !border-0 !bg-transparent !p-0"
                />
                <a
                  href="#catalog"
                  className="shrink-0 text-[11px] font-extrabold text-[#0052CC] whitespace-nowrap hover:underline sm:text-xs dark:text-[#60A5FA]"
                >
                  {locale === 'km' ? 'មើលទំនិញ →' : 'Shop now →'}
                </a>
              </div>
            </div>


            </div>

            <div aria-hidden="true" className="khqr-hatch-band relative w-full">
              <div className="pointer-events-none relative mx-auto h-full max-w-[1240px]">
                <span className="khqr-corner-node absolute -top-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -top-[4px] -right-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -right-[4px] hidden lg:block" />
              </div>
            </div>

            <div className="khqr-main-rail mx-auto max-w-[1240px] pt-2 pb-6 sm:pt-4 sm:pb-10">
            {/* 2. Seamless Zero-Gap Horizontal Product Strip */}
            <SeamlessMarquee
              products={storefrontProducts}
              t={t}
              onSelectProduct={(p) => handleOpenProduct(p)}
            />

            {/* 3. Spacious Product Catalog Grid */}
            <section
              id="catalog"
              aria-labelledby="catalog-heading"
              className="mx-auto max-w-[1360px] px-2.5 py-4 sm:px-6 sm:py-10"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2
                    id="catalog-heading"
                    className="font-display text-lg font-bold leading-[1.35] tracking-tight text-[#0F172A] sm:text-2xl dark:text-white"
                  >
                    {t.catalog.heading}
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-[1.5] text-[#475569] sm:text-xs dark:text-zinc-400">
                    {t.catalog.subheading}
                  </p>
                </div>

                {/* Search input (shown on both mobile and desktop so the header stays clean with the full website name) */}
                <div className="relative block w-full sm:w-[260px]">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A4718B] dark:text-zinc-500"
                  />
                  <input
                    type="search"
                    data-testid="mobile-header-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label={t.catalog.searchPlaceholder}
                    placeholder={t.catalog.searchPlaceholder}
                    className="min-h-[38px] w-full rounded-xl border border-[#E2E8F0] bg-white pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0052CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/20 dark:border-[#2F2F3E] dark:bg-[#181821] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-[#60A5FA] dark:focus:bg-[#1C1C26]"
                  />
                </div>
              </div>

              {/* Flagship Mall Category Hub Rail (dynamically shows only populated categories) */}
              <div className="mt-4 flex flex-nowrap items-center justify-between gap-2 border-y border-[#EFEFEF] py-2.5 dark:border-[#242430]">
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'all' as MallCategoryFilter, label: locale === 'km' ? 'ទាំងអស់' : 'All', count: mallCounts.all },
                      { id: 'deals' as MallCategoryFilter, label: locale === 'km' ? 'ប្រូម៉ូសិន' : 'Deals', count: mallCounts.deals },
                      { id: 'games' as MallCategoryFilter, label: locale === 'km' ? 'ហ្គេម' : 'Games', count: mallCounts.games },
                      { id: 'pro_apps' as MallCategoryFilter, label: locale === 'km' ? 'កម្មវិធីប្រូ' : 'Pro Apps', count: mallCounts.pro_apps },
                      { id: 'boost' as MallCategoryFilter, label: locale === 'km' ? 'បូស' : 'Boost', count: mallCounts.boost },
                      { id: 'giftcards' as MallCategoryFilter, label: locale === 'km' ? 'កាតកាដូ' : 'Gift Cards', count: mallCounts.giftcards },
                      { id: 'membership' as MallCategoryFilter, label: locale === 'km' ? 'សមាជិក' : 'Membership', count: mallCounts.membership },
                    ]
                  )
                    .filter((item) => item.id === 'all' || item.count > 0)
                    .map((item) => {
                      const active = !wishlistOnly && mallCategory === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`mall-cat-${item.id}`}
                          aria-pressed={active}
                          onClick={() => {
                            setWishlistOnly(false);
                            setMallCategory(item.id);
                          }}
                          className={`inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold whitespace-nowrap transition-colors sm:min-h-[36px] sm:text-xs ${
                            active
                              ? 'bg-[#0066FF] text-white shadow-[0_2px_0_#0052CC]'
                              : 'bg-[#F5F5F5] text-[#5C5C5C] hover:bg-[#EBEBEB] hover:text-[#2F2F2F] dark:bg-[#1C1C26] dark:text-zinc-300 dark:hover:bg-[#272736] dark:hover:text-white'
                          }`}
                        >
                          {item.id === 'all' && <IconShoppingBag className="h-3.5 w-3.5 shrink-0" />}
                          <span>{item.label}</span>
                          <span className={`tabular-nums text-[10px] ${active ? 'text-white/90' : 'text-[#8A8A8A] dark:text-zinc-500'}`}>
                            {item.count}
                          </span>
                        </button>
                      );
                    })}

                  <button
                    type="button"
                    aria-pressed={wishlistOnly}
                    onClick={() => setWishlistOnly((v) => !v)}
                    className={`inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold whitespace-nowrap transition-colors sm:min-h-[36px] sm:text-xs ${
                      wishlistOnly
                        ? 'bg-[#0066FF] text-white shadow-[0_2px_0_#0052CC]'
                        : 'bg-[#F5F5F5] text-[#5C5C5C] hover:bg-[#EBEBEB] hover:text-[#2F2F2F] dark:bg-[#1C1C26] dark:text-zinc-300 dark:hover:bg-[#272736] dark:hover:text-white'
                    }`}
                  >
                    <IconHeartPlump className="h-3.5 w-3.5 shrink-0" />
                    <span>{locale === 'km' ? 'ចូលចិត្ត' : 'Favorites'}</span>
                    <span className={`tabular-nums text-[10px] ${wishlistOnly ? 'text-white/90' : 'text-[#8A8A8A] dark:text-zinc-500'}`}>
                      {wishlistIds.length}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setMenuDrawerOpen(true)}
                  className="hidden min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#6B6B6B] whitespace-nowrap transition-colors hover:bg-[#F5F5F5] hover:text-[#2F2F2F] sm:inline-flex dark:text-zinc-400 dark:hover:bg-[#1E1E29] dark:hover:text-white"
                >
                  <Menu className="h-4 w-4 shrink-0" />
                  <span>{locale === 'km' ? 'សេវាកម្មផ្សេងៗ' : 'More Services'}</span>
                </button>
              </div>

              {/* Compact 3-column mobile grid; full spacious grid preserved on tablet/desktop */}
              {!catalogLoaded && products.length === 0 ? (
                <div className="mt-3 grid grid-cols-3 gap-1.5 sm:mt-4 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      aria-hidden="true"
                      className="h-36 animate-pulse rounded-xl border border-[#EFEFEF] bg-zinc-100 sm:h-56 sm:rounded-2xl dark:border-[#242430] dark:bg-[#1B1B24]"
                    />
                  ))}
                </div>
              ) : displayedProducts.length === 0 && !showPinnedTelegramMarketCard ? (
                <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E5E5E5] bg-white px-6 py-10 text-center dark:border-[#2C2C3A] dark:bg-[#16161E]">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0052CC] dark:bg-[#111C2D] dark:text-[#60A5FA]">
                    <Search className="h-4 w-4" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[#2F2F2F] dark:text-zinc-100">
                    {t.catalog.emptyTitle}
                  </h3>
                  <p className="mt-1 text-xs text-[#6B6B6B] dark:text-zinc-400">{t.catalog.emptyDesc}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setMallCategory('all');
                      setWishlistOnly(false);
                    }}
                    className="btn-hd-secondary mt-4 inline-flex min-h-[36px] cursor-pointer items-center rounded-xl px-4 text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA]"
                  >
                    {t.catalog.showAll}
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {/* Pinned #1 Telegram Gift, Fragment & Username Market Card inside main services grid */}
                  {showPinnedTelegramMarketCard && (
                    <article
                      data-testid="product-card-tg-market-pinned"
                      className="group relative flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-[#BAE6FD] bg-white p-1.5 shadow-[0_4px_12px_-10px_rgba(2,132,199,0.28)] transition-[transform,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-[#38BDF8] sm:rounded-[12px] sm:p-2 dark:border-sky-500/40 dark:bg-[#141A24]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setView('telegram_market');
                          window.scrollTo({ top: 0, behavior: 'auto' });
                        }}
                        className="flex h-full w-full cursor-pointer flex-col text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                        aria-label="TG Gift & Fragment"
                      >
                        <div className="relative aspect-square w-full overflow-hidden rounded-[7px] bg-[#041B4E] sm:rounded-[8px]">
                          <img
                            src={BUNDLED_IMAGES.tgGiftFragmentCard}
                            alt="TG Gift & Fragment"
                            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
                          />
                          <span className="absolute top-0 right-0 inline-flex items-center gap-0.5 rounded-bl-[6px] bg-[#0284C7] px-1.5 py-0.5 font-cute text-[8.5px] font-extrabold text-white shadow-sm sm:px-2 sm:text-[9.5px]">
                            <Pin className="h-2 w-2 sm:h-2.5 sm:w-2.5" />
                            <span>{locale === 'km' ? 'ខ្ទាស់' : 'Pinned'}</span>
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col justify-between pt-1.5 sm:pt-2">
                          <h3 className="line-clamp-2 min-h-[2.3em] font-cute text-[10.5px] font-black leading-[1.2] text-[#0C4A6E] sm:text-[12.5px] dark:text-sky-100">
                            {locale === 'km' ? 'TG Gift & Fragment' : 'TG Gift & Fragment'}
                          </h3>
                          <div className="mt-1.5 flex w-full items-center justify-center rounded-[6px] bg-[#E0F2FE] px-2 py-1 font-cute text-[10px] font-extrabold text-[#0284C7] transition-colors group-hover:bg-[#0284C7] group-hover:text-white sm:mt-2 sm:py-1.5 sm:text-[11.5px] dark:bg-sky-500/20 dark:text-sky-300 dark:group-hover:bg-sky-500 dark:group-hover:text-white">
                            TopUp
                          </div>
                        </div>
                      </button>
                    </article>
                  )}

                  {displayedProducts.map((product) => {
                    const isOut = product.stockStatus === 'out_of_stock';
                    const minPrice = getStartingPrice(product);
                    const isNotified = restockAlerts.includes(product.id);
                    const isLiked = wishlistIds.includes(product.id);
                    const isTgItem = isTelegramServiceProduct(product);
                    const iceTier = getIceBorderTier(product.discountPercent);

                    return (
                      <article
                        key={product.id}
                        data-testid={`product-card-${product.id}`}
                        className={`group relative flex min-w-0 flex-col overflow-hidden rounded-[10px] border bg-white p-1.5 shadow-[0_4px_12px_-10px_rgba(15,23,42,0.14)] transition-[transform,border-color] duration-150 ease-out hover:-translate-y-0.5 sm:rounded-[12px] sm:p-2 dark:bg-[#171722] ${
                          isTgItem
                            ? 'border-[#BAE6FD] hover:border-[#38BDF8] dark:border-sky-500/40'
                            : iceTier === 'red'
                              ? 'border-[#BFDBFE] hover:border-[#0052CC] dark:border-blue-500/35'
                              : 'border-[#E6EBF0] hover:border-[#BFDBFE] dark:border-[#262634] dark:hover:border-blue-500/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleWishlist(product.id, product.title);
                          }}
                          aria-label={isLiked ? 'Remove from favorites' : 'Add to favorites'}
                          className={`absolute top-2.5 left-2.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border transition-transform duration-150 hover:scale-110 sm:top-3 sm:left-3 sm:h-6 sm:w-6 ${
                            isLiked
                              ? 'border-[#e11d48]/40 bg-white text-[#e11d48]'
                              : 'border-black/10 bg-white/95 text-[#64748b] hover:text-[#e11d48]'
                          }`}
                        >
                          <Heart className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${isLiked ? 'fill-[#e11d48]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProduct(product)}
                          className="flex h-full w-full cursor-pointer flex-col text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066FF]"
                          aria-label={product.title}
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-[7px] bg-zinc-50 sm:rounded-[8px] dark:bg-[#1E1E2B]">
                            <ProductArtwork product={product} muted={isOut} square />
                            {(product.discountPercent ?? 0) > 0 ? (
                              <span
                                className={`absolute top-0 right-0 rounded-bl-[6px] px-1.5 py-0.5 font-cute text-[8.5px] font-bold text-white sm:px-2 sm:text-[10px] ${
                                  iceTier === 'red' ? 'bg-[#FF5A2A]' : 'bg-[#0052CC]'
                                }`}
                              >
                                -{product.discountPercent}%
                              </span>
                            ) : isTgItem ? (
                              <span className="absolute top-0 right-0 inline-flex items-center gap-0.5 rounded-bl-[6px] bg-[#0284C7] px-1.5 py-0.5 font-cute text-[8.5px] font-extrabold text-white sm:px-2 sm:text-[9.5px]">
                                <Pin className="h-2 w-2" />
                                <span>{locale === 'km' ? 'ខ្ទាស់' : 'Pin'}</span>
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-1 flex-col justify-between pt-1.5 sm:pt-2">
                            <h3 className="line-clamp-2 min-h-[2.3em] font-cute text-[10.5px] font-black leading-[1.2] text-[#222222] break-words sm:text-[12.5px] sm:leading-[1.28] dark:text-zinc-100">
                              {product.title}
                            </h3>

                            <div
                              className={`mt-1.5 flex w-full items-center justify-center gap-1 rounded-[6px] px-1.5 py-1 font-cute text-[10px] font-extrabold tabular-nums transition-colors sm:mt-2 sm:py-1.5 sm:text-[11.5px] ${
                                isOut
                                  ? 'bg-rose-50 text-[#9B2C4A] dark:bg-rose-950/40 dark:text-rose-300'
                                  : isTgItem
                                    ? 'bg-[#E0F2FE] text-[#0284C7] group-hover:bg-[#0284C7] group-hover:text-white dark:bg-sky-500/20 dark:text-sky-300 dark:group-hover:bg-sky-500 dark:group-hover:text-white'
                                    : 'bg-[#EFF6FF] text-[#0052CC] group-hover:bg-[#0066FF] group-hover:text-white dark:bg-[#111C2D] dark:text-[#60A5FA] dark:group-hover:bg-[#0066FF] dark:group-hover:text-white'
                              }`}
                            >
                              {isOut ? (
                                <>
                                  {isNotified ? (
                                    <BellRing className="h-2.5 w-2.5 shrink-0" />
                                  ) : (
                                    <Bell className="h-2.5 w-2.5 shrink-0" />
                                  )}
                                  <span className="truncate">
                                    {isNotified ? t.catalog.notified : t.catalog.outOfStock}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>TopUp</span>
                                  <span className="hidden opacity-60 sm:inline">·</span>
                                  <span className="hidden sm:inline">{formatUsd(minPrice)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3.5 Coupon Center & Community Trust (Reviews + Top Buyers Leaderboard) */}
            <CouponCenterSection
              promoCodes={siteConfig.promoCodes ?? DEFAULT_PROMO_CODES}
              claimedCodes={claimedCoupons}
              isKm={locale === 'km'}
              onClaimCode={handleClaimCouponCode}
            />
            </div>

            <div aria-hidden="true" className="khqr-hatch-band relative w-full">
              <div className="pointer-events-none relative mx-auto h-full max-w-[1240px]">
                <span className="khqr-corner-node absolute -top-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -top-[4px] -right-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -right-[4px] hidden lg:block" />
              </div>
            </div>

            <div className="khqr-main-rail mx-auto max-w-[1240px] pt-4 pb-6 sm:pt-6 sm:pb-10">
            {showReviewsFeature && (
              <div className="pt-1">
                <CommunityTrustSection
                  isKm={locale === 'km'}
                  snowEnabled={christmasSnowEnabled}
                  defaultAuthor={activeUser?.displayName ?? ''}
                  productTitles={storefrontProducts.map((p) => p.title)}
                  isGoogleSignedIn={Boolean(activeUser)}
                  isOwner={isAdmin}
                  ownerPhotoUrl={activeUser?.photoUrl ?? ''}
                  onRequestSignIn={() => setAuthModalOpen(true)}
                  onToast={showToast}
                />
              </div>
            )}

            {/* 3.75 FAQ & Buying Guide Accordion */}
            <FaqGuideSection isKm={locale === 'km'} />
            </div>

            <div aria-hidden="true" className="khqr-hatch-band relative w-full">
              <div className="pointer-events-none relative mx-auto h-full max-w-[1240px]">
                <span className="khqr-corner-node absolute -top-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -top-[4px] -right-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -right-[4px] hidden lg:block" />
              </div>
            </div>

            {/* 4. Trust & Payment Support Section — crisp KHQR[Pay] hairline 3-column grid */}
            <div className="khqr-main-rail mx-auto max-w-[1240px]">
            <section
              id="support"
              aria-labelledby="support-heading"
              className="transition-colors duration-200"
            >
              <div className="px-4 py-10 sm:px-6 lg:py-14">
                <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                  <div>
                    <h2
                      id="support-heading"
                      className="font-display text-2xl font-bold leading-[1.35] text-[#0F172A] dark:text-white"
                    >
                      {t.support.heading}
                    </h2>
                    <p className="mt-1 text-sm text-[#475569] dark:text-zinc-400">{t.support.subheading}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <AbaRealLogo className="h-8" />
                    <KhqrRealLogo className="h-8" />
                  </div>
                </div>

                <div className="relative mt-6 border border-[#E5E7EB] bg-white sm:mt-8 dark:border-[#1E293B] dark:bg-[#0F141F]">
                  <span aria-hidden="true" className="khqr-corner-node pointer-events-none absolute -top-[4px] -left-[4px]" />
                  <span aria-hidden="true" className="khqr-corner-node pointer-events-none absolute -top-[4px] -right-[4px]" />
                  <span aria-hidden="true" className="khqr-corner-node pointer-events-none absolute -bottom-[4px] -left-[4px]" />
                  <span aria-hidden="true" className="khqr-corner-node pointer-events-none absolute -bottom-[4px] -right-[4px]" />
                  <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-[#1E293B]">
                    <div className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F8FAFC] sm:gap-4 sm:p-6 dark:hover:bg-[#141B29]">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-zinc-100">
                          {t.support.fastTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:mt-1.5 sm:text-sm dark:text-zinc-400">
                          {t.support.fastDesc}
                        </p>
                      </div>
                      <img
                        src={MASCOT_SCOOTER_URL}
                        alt=""
                        aria-hidden="true"
                        className="h-14 w-14 shrink-0 object-contain sm:h-18 sm:w-18"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F8FAFC] sm:gap-4 sm:p-6 dark:hover:bg-[#141B29]">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-zinc-100">
                          {t.support.safeTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:mt-1.5 sm:text-sm dark:text-zinc-400">
                          {t.support.safeDesc}
                        </p>
                      </div>
                      <img
                        src={MASCOT_WALLET_URL}
                        alt=""
                        aria-hidden="true"
                        className="h-14 w-14 shrink-0 object-contain sm:h-18 sm:w-18"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F8FAFC] sm:gap-4 sm:p-6 dark:hover:bg-[#141B29]">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-zinc-100">
                          {t.support.helpTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:mt-1.5 sm:text-sm dark:text-zinc-400">
                          {t.support.helpDesc}
                        </p>
                      </div>
                      <img
                        src={MASCOT_RECEIPT_URL}
                        alt=""
                        aria-hidden="true"
                        className="h-14 w-14 shrink-0 object-contain sm:h-18 sm:w-18"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
            </div>

            <div aria-hidden="true" className="khqr-hatch-band relative w-full">
              <div className="pointer-events-none relative mx-auto h-full max-w-[1240px]">
                <span className="khqr-corner-node absolute -top-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -top-[4px] -right-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -left-[4px] hidden lg:block" />
                <span className="khqr-corner-node absolute -bottom-[4px] -right-[4px] hidden lg:block" />
              </div>
            </div>

          </>
        )}
      </main>

      {/* Half-width crystalline Ice Divider Line above Footer */}
      {/* Rich LootBar-style Footer with Cambodian Banks, Download App & Follow Us */}
      <RichStoreFooter
        isKm={locale === 'km'}
        safetyText={locale === 'km' ? siteConfig.footerSafetyKm : siteConfig.footerSafetyEn}
        footerNote={locale === 'km' ? siteConfig.footerNoteKm : siteConfig.footerNoteEn}
        hoursText={t.support.hours}
        telegramHandle={effectiveTelegramHandle}
        telegramUrl={effectiveTelegramUrl}
        facebookUrl={siteConfig.facebookUrl}
        bankLogos={siteConfig.bankLogos}
        themeMode={themeMode}
        onSetThemeMode={setThemeMode}
        onGoHome={goHome}

        onOpenTracker={() => setTrackerOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenTelegramMarket={() => {
          setView('telegram_market');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenSpin={() => setSpinOpen(true)}
        onOpenProfile={() => handleOpenProfile('overview')}
        isAppInstalled={pwaInstall.isInstalled}
        onInstallApp={() => {
          void handleDirectInstallApp();
        }}
      />

      <OfflineIndicator isKm={locale === 'km'} />

      {(() => {
        const cloudNotice = siteConfig.systemNotice;
        const showCloudNotice =
          Boolean(cloudNotice?.enabled) &&
          Boolean((cloudNotice?.titleKm || cloudNotice?.titleEn || '').trim()) &&
          cloudNotice?.revision !== dismissedNoticeRev &&
          view !== 'admin';

        const swFallbackNotice: SystemNotice = {
          ...DEFAULT_SYSTEM_NOTICE,
          enabled: true,
          revision: appUpdate.latestBuildId || 'sw_update',
          type: 'update',
          titleKm: 'មានកំណែអាប់ដេត App ថ្មី!',
          titleEn: 'New App Update Available!',
          messageKm:
            'វេបសាយទើបតែបានអាប់ដេតកំណែថ្មីរួចរាល់ដោយស្វ័យប្រវត្តិ។ ចុចប៊ូតុងខាងក្រោមដើម្បីដំឡើងកំណែថ្មីភ្លាមៗ (គណនីរបស់អ្នកមិនបាត់ទេ)!',
          messageEn:
            'A new version of Sakura TopUp is live! Tap below to update right away (your account stays signed in).',
          showChannelBtn: false,
          showAdminBtn: false,
          showUpdateBtn: true,
          appVersion: appUpdate.latestBuildId ? appUpdate.latestBuildId.slice(0, 8) : (cloudNotice?.appVersion || 'New'),
        };

        const activeNotice =
          appUpdate.needRefresh && !dismissedSwUpdate && view !== 'admin'
            ? swFallbackNotice
            : showCloudNotice
              ? cloudNotice!
              : null;

        if (!activeNotice) return null;

        return (
          <SystemNoticeModal
            open
            notice={activeNotice}
            isKm={locale === 'km'}
            adminTelegramUrl={siteConfig.telegramUrl}
            adminTelegramHandle={siteConfig.telegramHandle}
            onClose={() => {
              if (showCloudNotice && cloudNotice?.revision) {
                setDismissedNoticeRev(cloudNotice.revision);
                try {
                  window.localStorage.setItem('sakura_seen_notice_rev_v1', cloudNotice.revision);
                } catch {
                  // ignore
                }
              } else {
                setDismissedSwUpdate(true);
              }
            }}
            onUpdateApp={async () => {
              if (cloudNotice?.revision) {
                setDismissedNoticeRev(cloudNotice.revision);
                try {
                  window.localStorage.setItem('sakura_seen_notice_rev_v1', cloudNotice.revision);
                } catch {
                  // ignore
                }
              }
              setDismissedSwUpdate(true);
              await appUpdate.applyUpdate();
            }}
          />
        );
      })()}

      {/* Auth Modal (Gmail / Phone / Telegram) */}
      <AuthModal
        open={authModalOpen}
        t={t}
        onClose={() => setAuthModalOpen(false)}
        onMemberLogin={handleMemberLogin}
        onAdminGoogleLogin={handleAdminGoogleLogin}
      />

      {/* Order History Drawer */}
      <OrderHistoryDrawer
        open={historyOpen}
        orders={orders}
        t={t}
        onClose={() => setHistoryOpen(false)}
        onClearOrders={handleClearOrders}
        onReorder={handleReorder}
        onOpenTracker={() => setTrackerOpen(true)}
        canClear={!firebaseUser}
      />

      {/* Public Order ID Tracker Modal */}
      <OrderTrackerModal
        open={trackerOpen}
        isKm={locale === 'km'}
        localOrders={orders}
        onClose={() => setTrackerOpen(false)}
        onReorder={handleReorder}
      />

      {/* Daily Check-in & Lucky Spin Modal */}
      <LuckySpinModal
        open={spinOpen}
        isKm={locale === 'km'}
        snowEnabled={christmasSnowEnabled}
        onClose={() => setSpinOpen(false)}
        onClaimPromoCode={handleClaimCouponCode}
        onToast={showToast}
      />

      {/* Client Store Owner Settings Drawer */}
      {activeTenantStore && (isTenantOwner || isAdmin) && (
        <TenantAdminDrawer
          key={`${activeTenantStore.slug}-${tenantDrawerOpen ? 'open' : 'closed'}`}
          open={tenantDrawerOpen}
          isKm={locale === 'km'}
          store={activeTenantStore}
          onClose={() => setTenantDrawerOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Right-Side Compact Menu Drawer (both mobile & desktop) */}
      <SideMenuDrawer
        open={menuDrawerOpen}
        isKm={locale === 'km'}
        locale={locale}
        user={activeUser}
        isAdmin={isAdmin}
        orderCount={orders.length}
        vipRatePercent={Math.round(vipStatus.cashbackRate * 100)}
        categoryCounts={mallCounts}
        telegramUrl={siteConfig.telegramUrl}
        onClose={() => setMenuDrawerOpen(false)}
        onSetLocale={setLocale}
        themeMode={themeMode}
        onSetThemeMode={setThemeMode}
        onGoHome={goHome}
        onSelectCategory={(category) => {
          setWishlistOnly(false);
          setMallCategory(category);
          if (view !== 'store') {
            setView('store');
            window.setTimeout(() => {
              document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            }, 80);
          } else {
            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
          }
        }}
        onOpenLogin={() => setAuthModalOpen(true)}
        onOpenProfile={(tab = 'overview') => handleOpenProfile(tab)}
        onOpenAdmin={() => {
          if (isAdmin) {
            setView('admin');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onOpenStoreHub={() => {
          if (isAdmin) {
            setView('store_hub');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onSignOut={() => {
          void handleSignOut();
        }}
        onOpenSpin={() => setSpinOpen(true)}
        onOpenTracker={() => setTrackerOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onQuickReorder={orders.length > 0 ? () => handleReorder(orders[0]) : undefined}
        onOpenTelegramMarket={() => {
          setView('telegram_market');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAnnouncements={() => handleOpenAnnouncements(null)}
        onScrollToSection={(id) => {
          if (view !== 'store') {
            setView('store');
            window.setTimeout(() => {
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
            }, 80);
          } else {
            document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
          }
        }}
      />

      {/* Sticky Frosted Mobile Bottom Navigation Dock */}
      <MobileBottomNav
        activeView={view}
        orderCount={orders.length}
        isSignedIn={Boolean(activeUser)}
        isKm={locale === 'km'}
        onHome={goHome}
        onOpenAnnouncements={showAnnouncementsFeature ? () => handleOpenAnnouncements(null) : goHome}
        onOpenTracker={() => setTrackerOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenProfileOrLogin={() => {
          if (activeUser) {
            handleOpenProfile('overview');
          } else {
            setAuthModalOpen(true);
          }
        }}
      />

      {/* Subtle Real Masked Live Purchase Ticker (only on storefront, hidden if 0 real orders) */}
      {view === 'store' && <LivePurchaseTicker isKm={locale === 'km'} />}

      {/* Transient feedback toast positioned clear of mobile bottom dock and top bar */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-3 bottom-[78px] z-[60] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-2xl border border-[#F0BDD3] bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-[0_12px_28px_-10px_rgba(15, 23, 42,0.45)] sm:right-6 sm:bottom-5 sm:max-w-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#60A5FA]" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
