export type ProductCategory = 'games' | 'pro_apps' | 'boost' | 'giftcards' | 'membership';
export type StockStatus = 'in_stock' | 'out_of_stock';
export type StockFilter = 'all' | StockStatus;
export type CategoryFilter = 'all' | ProductCategory;
export type PaymentMethodId = 'aba' | 'khqr' | 'wallet';
export type AuthProviderType = 'google' | 'telegram';
export type BillingMode = 'standard' | 'monthly' | 'fixed_yearly' | 'boost_link';

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'purchase';
  method: PaymentMethodId;
  amountUsd: number;
  description: string;
  createdAt: string;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoUrl: string;
  provider: AuthProviderType;
  walletBalanceUsd: number;
}

export interface TopUpPackage {
  id: string;
  label: string;
  bonus?: string;
  priceUsd: number;
  originalPriceUsd?: number;
  discountPercent?: number;
  months?: number;
  popular?: boolean;
}

export type OrderStatus = 'confirmed' | 'pending' | 'checking' | 'completed';

export interface ProductItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  publisher: string;
  category: ProductCategory;
  stockStatus: StockStatus;
  locked?: boolean;
  deleted?: boolean;
  deliveryNote: string;
  needsServerId: boolean;
  playerIdLabel: string;
  playerIdPlaceholder: string;
  serverIdPlaceholder?: string;
  currencyUnit: string;
  billingMode?: BillingMode;
  discountPercent?: number;
  imageUrl?: string;
  artworkVariant:
    | 'moba'
    | 'royale'
    | 'rpg'
    | 'giftcard'
    | 'valorant'
    | 'roblox'
    | 'steam'
    | 'starlight'
    | 'music'
    | 'pro_apps'
    | 'boost'
    | 'telegram';
  discountTag?: string;
  demoDeliveryEmail?: string;
  demoDeliveryPassword?: string;
  packages: TopUpPackage[];
}

export interface PromoBanner {
  id: string;
  kicker: string;
  headline: string;
  description: string;
  promoCode: string;
  discountText: string;
  ctaLabel: string;
  targetProductId: string;
  imageUrl: string;
}

export interface PromoCodeRule {
  code: string;
  discountPercent: number;
  minUsd: number;
  label: string;
  active: boolean;
}

export interface SiteConfig {
  footerSafetyKm: string;
  footerSafetyEn: string;
  footerNoteKm: string;
  footerNoteEn: string;
  telegramUrl: string;
  telegramHandle: string;
  heroBanners: PromoBanner[];
  promoCodes?: PromoCodeRule[];
}

export interface OrderRecord {
  id: string;
  productId: string;
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  telegramUsername?: string;
  verifiedName?: string;
  buyerName?: string;
  monthsSelected?: number;
  quantity: number;
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  promoCode?: string;
  paymentMethod: PaymentMethodId;
  createdAt: string;
  updatedAt?: string;
  status: OrderStatus;
  deliveryEmail?: string;
  deliveryPassword?: string;
}

export function normalizeTelegramUsername(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    ?.trim();
  if (!cleaned || !/^[a-zA-Z0-9_]{3,32}$/.test(cleaned)) {
    return null;
  }
  return `@${cleaned}`;
}

export function getOrderDeliveryMeta(status: OrderStatus): {
  stepIndex: 0 | 1 | 2;
  percent: number;
  labelKm: string;
  labelEn: string;
  shortKm: string;
  shortEn: string;
} {
  if (status === 'completed') {
    return {
      stepIndex: 2,
      percent: 100,
      labelKm: 'ទំនិញរបស់អ្នករួចរាល់',
      labelEn: 'Your order is completed',
      shortKm: 'រួចរាល់',
      shortEn: 'Completed',
    };
  }
  if (status === 'checking') {
    return {
      stepIndex: 1,
      percent: 50,
      labelKm: 'ទំនិញរបស់អ្នកកំពុងត្រួតពិនិត្យ',
      labelEn: 'Your order is being checked',
      shortKm: 'កំពុងត្រួតពិនិត្យ',
      shortEn: 'Checking',
    };
  }
  return {
    stepIndex: 0,
    percent: 14,
    labelKm: 'បានទទួលការបញ្ជាទិញ · កំពុងរង់ចាំទិញ',
    labelEn: 'Order received · Waiting to process',
    shortKm: 'រង់ចាំទិញ',
    shortEn: 'Waiting',
  };
}

export const PROMO_CODES: Record<string, { discountRate: number; label: string; minUsd: number }> = {
  SAKURA10: { discountRate: 0.1, label: 'បញ្ចុះតម្លៃ 10%', minUsd: 1 },
  PINK20: { discountRate: 0.2, label: 'បញ្ចុះតម្លៃ 20%', minUsd: 10 },
  MLBB5: { discountRate: 0.05, label: 'បញ្ចុះតម្លៃ 5%', minUsd: 0.5 },
};

export const DEFAULT_PROMO_CODES: PromoCodeRule[] = [
  { code: 'SAKURA10', discountPercent: 10, minUsd: 1, label: 'បញ្ចុះតម្លៃ 10%', active: true },
  { code: 'PINK20', discountPercent: 20, minUsd: 10, label: 'បញ្ចុះតម្លៃ 20%', active: true },
  { code: 'MLBB5', discountPercent: 5, minUsd: 0.5, label: 'បញ្ចុះតម្លៃ 5%', active: true },
];

/**
 * Red Ice Border for high discounts (>= 15%), White/Pearl Ice Border otherwise.
 */
export function getIceBorderTier(discountPercent?: number): 'red' | 'white' {
  const safe = Number(discountPercent ?? 0);
  return safe >= 15 ? 'red' : 'white';
}

export function getEffectiveDiscountPercent(
  priceUsd: number,
  originalPriceUsd?: number,
  explicitDiscount?: number,
): number {
  if (typeof explicitDiscount === 'number' && explicitDiscount > 0) {
    return Math.round(explicitDiscount);
  }
  if (originalPriceUsd && originalPriceUsd > priceUsd) {
    return Math.round(((originalPriceUsd - priceUsd) / originalPriceUsd) * 100);
  }
  return 0;
}

/**
 * Honest format check for Game IDs & Boost links.
 * Live cross-game nickname lookup requires a paid merchant API key on a backend server.
 */
export function checkAccountFormat(input: {
  billingMode?: BillingMode;
  playerId: string;
  serverId?: string;
  needsServerId: boolean;
}): { ok: boolean; displayLabel: string; messageKm: string; messageEn: string } {
  const cleanId = input.playerId.trim();
  const cleanServer = (input.serverId ?? '').trim();

  if (input.billingMode === 'boost_link') {
    const looksLikeUrl =
      /^https?:\/\/.+/i.test(cleanId) || cleanId.includes('tiktok.com') || cleanId.startsWith('@');
    if (!looksLikeUrl || cleanId.length < 4) {
      return {
        ok: false,
        displayLabel: '',
        messageKm: 'សូមបញ្ចូល Link ឬ @username ឲ្យបានត្រឹមត្រូវ។',
        messageEn: 'Please enter a valid profile URL or @username.',
      };
    }
    return {
      ok: true,
      displayLabel: cleanId.slice(0, 40),
      messageKm: 'ទម្រង់ Link ត្រឹមត្រូវ (Preview Check)',
      messageEn: 'Link format valid (Preview Check)',
    };
  }

  if (cleanId.length < 4) {
    return {
      ok: false,
      displayLabel: '',
      messageKm: 'សូមបញ្ចូល ID គណនីឲ្យបានយ៉ាងតិច 4 តួអក្សរ។',
      messageEn: 'Account ID must be at least 4 characters.',
    };
  }
  if (input.needsServerId && cleanServer.length < 2) {
    return {
      ok: false,
      displayLabel: '',
      messageKm: 'សូមបញ្ចូល Server / Zone ID។',
      messageEn: 'Please enter a Server / Zone ID.',
    };
  }

  return {
    ok: true,
    displayLabel: cleanServer ? `${cleanId} (${cleanServer})` : cleanId,
    messageKm: 'ទម្រង់ ID ត្រឹមត្រូវ · សម្រាប់ឆែកឈ្មោះពិត ត្រូវភ្ជាប់ Merchant API Key',
    messageEn: 'ID format valid · Live nickname lookup requires a Merchant API Key',
  };
}

export function filterProducts(
  products: ProductItem[],
  options: {
    stockFilter: StockFilter;
    categoryFilter: CategoryFilter;
    query: string;
    includeLocked?: boolean;
  },
): ProductItem[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return products.filter((item) => {
    if (item.deleted) return false;
    if (!options.includeLocked && item.locked) return false;
    if (options.stockFilter !== 'all' && item.stockStatus !== options.stockFilter) {
      return false;
    }
    if (options.categoryFilter !== 'all' && item.category !== options.categoryFilter) {
      return false;
    }
    if (normalizedQuery.length > 0) {
      const haystack = `${item.title} ${item.subtitle} ${item.publisher} ${item.currencyUnit}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

export function getStartingPrice(item: ProductItem): number {
  if (item.packages.length === 0) return 0;
  return Math.min(...item.packages.map((pkg) => pkg.priceUsd));
}

export function countByStock(products: ProductItem[], includeLocked = false): {
  all: number;
  inStock: number;
  outOfStock: number;
} {
  let inStock = 0;
  let outOfStock = 0;
  for (const item of products) {
    if (item.deleted) continue;
    if (!includeLocked && item.locked) continue;
    if (item.stockStatus === 'in_stock') {
      inStock += 1;
    } else {
      outOfStock += 1;
    }
  }
  return {
    all: inStock + outOfStock,
    inStock,
    outOfStock,
  };
}

export interface PriceBreakdown {
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  appliedCode: string | null;
  promoError: string | null;
}

export function calculatePriceBreakdown(
  unitPriceUsd: number,
  quantity: number,
  rawPromoCode: string,
  customPromoCodes?: PromoCodeRule[],
): PriceBreakdown {
  const safeQty = Math.max(1, Math.min(20, Math.floor(quantity || 1)));
  const safeUnit = Math.max(0, unitPriceUsd);
  const subtotalUsd = roundMoney(safeUnit * safeQty);
  const normalized = rawPromoCode.trim().toUpperCase();

  if (!normalized) {
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: null,
    };
  }

  let promo: { discountRate: number; label: string; minUsd: number } | undefined;
  let hintCodes: string[] = [];

  if (Array.isArray(customPromoCodes)) {
    const activeList = customPromoCodes.filter((p) => p.active);
    hintCodes = activeList.slice(0, 3).map((p) => p.code.trim().toUpperCase());
    const found = activeList.find((p) => p.code.trim().toUpperCase() === normalized);
    if (found) {
      const pct = Math.max(1, Math.min(90, Number(found.discountPercent) || 0));
      promo = {
        discountRate: pct / 100,
        label: found.label || `បញ្ចុះតម្លៃ ${pct}%`,
        minUsd: Math.max(0, Number(found.minUsd) || 0),
      };
    }
  } else {
    hintCodes = ['SAKURA10', 'PINK20'];
    promo = PROMO_CODES[normalized];
  }

  if (!promo) {
    const hintText = hintCodes.length > 0 ? ` សូមសាកល្បង ${hintCodes.join(' ឬ ')}។` : '';
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: `កូដបញ្ចុះតម្លៃមិនត្រឹមត្រូវ ឬត្រូវបានបិទ។${hintText}`,
    };
  }

  if (subtotalUsd < promo.minUsd) {
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: `កូដ ${normalized} ត្រូវការការទិញចាប់ពី $${promo.minUsd.toFixed(2)} ឡើងទៅ។`,
    };
  }

  const discountUsd = roundMoney(subtotalUsd * promo.discountRate);
  const totalUsd = roundMoney(Math.max(0, subtotalUsd - discountUsd));

  return {
    subtotalUsd,
    discountUsd,
    totalUsd,
    appliedCode: normalized,
    promoError: null,
  };
}

export function validateTopUpForm(input: {
  playerId: string;
  serverId?: string;
  needsServerId: boolean;
}): { valid: boolean; playerIdError: string | null; serverIdError: string | null } {
  const cleanId = input.playerId.trim();
  const cleanServer = (input.serverId ?? '').trim();

  let playerIdError: string | null = null;
  let serverIdError: string | null = null;

  if (cleanId.length < 4) {
    playerIdError = 'សូមបញ្ចូល ID គណនីឲ្យបានយ៉ាងតិច 4 តួអក្សរ។';
  }
  if (input.needsServerId && cleanServer.length < 2) {
    serverIdError = 'សូមបញ្ចូល Server / Zone ID។';
  }

  return {
    valid: !playerIdError && !serverIdError,
    playerIdError,
    serverIdError,
  };
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function generateOrderId(seedNumber: number): string {
  const padded = String(1000 + (Math.abs(Math.floor(seedNumber)) % 9000));
  return `SK-${padded}`;
}

export function canPayWithWallet(balanceUsd: number, totalUsd: number): boolean {
  return roundMoney(balanceUsd) >= roundMoney(totalUsd) && totalUsd >= 0;
}

export function applyWalletDeposit(currentBalanceUsd: number, amountUsd: number): number {
  const safeCurrent = Math.max(0, currentBalanceUsd);
  const safeDeposit = Math.max(0, Math.min(5000, amountUsd));
  return roundMoney(Math.min(100000, safeCurrent + safeDeposit));
}

export function applyWalletDeduction(currentBalanceUsd: number, amountUsd: number): number | null {
  if (!canPayWithWallet(currentBalanceUsd, amountUsd)) {
    return null;
  }
  return roundMoney(currentBalanceUsd - amountUsd);
}
