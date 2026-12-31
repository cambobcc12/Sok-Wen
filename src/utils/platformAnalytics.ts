import type { OrderStatus, ProductCategory, ProductItem } from './storeLogic';

export type ThemeMode = 'system' | 'light' | 'dark';
export type MallCategoryFilter = 'all' | 'deals' | ProductCategory;
export type PackageVisualKind =
  | 'monthly_vip'
  | 'weekly_vip'
  | 'level_up'
  | 'vip_card'
  | 'diamond'
  | 'default';

export function classifyPackageKind(label: string, bonus?: string): PackageVisualKind {
  const text = `${label || ''} ${bonus || ''}`.toLowerCase();
  if (/level[\s-]*up|lvl[\s-]*up|ឡើងកម្រិត/.test(text)) {
    return 'level_up';
  }
  if (/monthly|30\s*days?|30d|1\s*month|ប្រចាំខែ|១\s*ខែ|មួយខែ/.test(text)) {
    // Exclude plain Pro app subscriptions unless they mention membership/card/vip/pass/diamond
    if (/membership|member|vip|card|pass|កាត|សមាជិក|diamond|ពេជ្រ/.test(text)) {
      return 'monthly_vip';
    }
  }
  if (/weekly|7\s*days?|7d|lite|ប្រចាំសប្តាហ៍|សប្តាហ៍|starlight|diamond\s*pass|booyah\s*pass|elite\s*pass/.test(text)) {
    return 'weekly_vip';
  }
  if (/\bvip\b|membership|member\s*card|pass|កាត|សមាជិក/.test(text)) {
    return 'vip_card';
  }
  if (/diamond|ពេជ្រ|\bgems?\b|\buc\b|\bcp\b|robux|token/.test(text)) {
    return 'diamond';
  }
  return 'default';
}

export function isVipCardKind(kind: PackageVisualKind): boolean {
  return (
    kind === 'monthly_vip' ||
    kind === 'weekly_vip' ||
    kind === 'level_up' ||
    kind === 'vip_card'
  );
}

export function resolvePackageKind(
  pkg: {
    label: string;
    bonus?: string;
    isVipCard?: boolean;
  },
  category?: ProductCategory,
): PackageVisualKind {
  const autoKind = classifyPackageKind(pkg.label, pkg.bonus);
  if (category === 'pro_apps') {
    if (pkg.isVipCard === true) {
      return isVipCardKind(autoKind) ? autoKind : 'vip_card';
    }
    // Never auto-show diamond icons on Pro App packages (e.g., "tokens", "credits", "gems").
    return 'default';
  }
  if (pkg.isVipCard === false) {
    return autoKind === 'diamond' ? 'diamond' : 'default';
  }
  if (pkg.isVipCard === true) {
    return isVipCardKind(autoKind) ? autoKind : 'vip_card';
  }
  return autoKind;
}

export function getPackageBadgeLabel(kind: PackageVisualKind, isKm: boolean): string | null {
  switch (kind) {
    case 'monthly_vip':
      return isKm ? 'កាត VIP 30ថ្ងៃ' : 'VIP 30D Card';
    case 'weekly_vip':
      return isKm ? 'កាត VIP 7ថ្ងៃ' : 'VIP 7D Card';
    case 'level_up':
      return isKm ? 'កាត Level Up' : 'Level Up Pass';
    case 'vip_card':
      return isKm ? 'កាត VIP' : 'VIP Card';
    default:
      return null;
  }
}

export interface AnalyticsOrderInput {
  id: string;
  productId?: string;
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  telegramUsername?: string;
  buyerName?: string;
  quantity: number;
  totalUsd: number;
  paymentMethod: string;
  createdAt: string;
  status: OrderStatus;
}


export interface TopProductMetric {
  key: string;
  title: string;
  ordersCount: number;
  unitsSold: number;
  revenueUsd: number;
  sharePercent: number;
}

export interface AdminAnalyticsSummary {
  totalOrdersCount: number;
  totalRevenueUsd: number;
  todayOrdersCount: number;
  todayRevenueUsd: number;
  completedCount: number;
  activePendingCount: number;
  averageOrderUsd: number;
  completionRatePercent: number;
  topProducts: TopProductMetric[];
}

export function resolveThemePreference(raw: string | null | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'light';
}

export function isDarkResolved(mode: ThemeMode, systemPrefersDark: boolean): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return systemPrefersDark;
}

export function countMallCategories(products: ProductItem[]): Record<MallCategoryFilter, number> {
  const counts: Record<MallCategoryFilter, number> = {
    all: products.length,
    deals: 0,
    games: 0,
    pro_apps: 0,
    boost: 0,
    giftcards: 0,
    membership: 0,
  };
  for (const product of products) {
    if ((product.discountPercent ?? 0) > 0) {
      counts.deals += 1;
    }
    if (product.category in counts) {
      counts[product.category] += 1;
    }
  }
  return counts;
}

export function filterMallProducts(
  products: ProductItem[],
  opts: {
    category: MallCategoryFilter;
    wishlistIds: string[];
    wishlistOnly: boolean;
  },
): ProductItem[] {
  return products.filter((product) => {
    if (opts.wishlistOnly && !opts.wishlistIds.includes(product.id)) {
      return false;
    }
    if (opts.category === 'all') return true;
    if (opts.category === 'deals') return (product.discountPercent ?? 0) > 0;
    return product.category === opts.category;
  });
}

export function isTelegramServiceProduct(product: Pick<ProductItem, 'id' | 'slug' | 'title' | 'artworkVariant'>): boolean {
  if (product.artworkVariant === 'telegram') return true;
  const hay = `${product.id} ${product.slug} ${product.title}`.toLowerCase();
  return /\btelegram\b|\btg\b/.test(hay);
}

/** Stably moves Telegram products (Stars, Premium, Boost, etc.) to the top while preserving relative order. */
export function pinTelegramProductsFirst<T extends Pick<ProductItem, 'id' | 'slug' | 'title' | 'artworkVariant'>>(
  products: T[],
): T[] {
  const pinned: T[] = [];
  const rest: T[] = [];
  for (const item of products) {
    if (isTelegramServiceProduct(item)) {
      pinned.push(item);
    } else {
      rest.push(item);
    }
  }
  return [...pinned, ...rest];
}

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseOrderDateKey(createdAt: string): string | null {
  if (!createdAt) return null;
  const isoMatch = createdAt.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalDateKey(parsed);
}

export function computeAdminAnalytics(
  orders: AnalyticsOrderInput[],
  now: Date = new Date(),
): AdminAnalyticsSummary {

  const todayKey = getLocalDateKey(now);
  let totalRevenueUsd = 0;
  let todayOrdersCount = 0;
  let todayRevenueUsd = 0;
  let completedCount = 0;
  let activePendingCount = 0;

  const productMap = new Map<
    string,
    { key: string; title: string; ordersCount: number; unitsSold: number; revenueUsd: number }
  >();

  for (const order of orders) {
    const amt = Number.isFinite(order.totalUsd) ? Math.max(0, order.totalUsd) : 0;
    const qty = Number.isFinite(order.quantity) ? Math.max(1, order.quantity) : 1;
    totalRevenueUsd += amt;

    if (order.status === 'completed') {
      completedCount += 1;
    } else {
      activePendingCount += 1;
    }

    const orderDateKey = parseOrderDateKey(order.createdAt);
    if (orderDateKey === todayKey) {
      todayOrdersCount += 1;
      todayRevenueUsd += amt;
    }

    const key = (order.productId || order.productTitle || 'other').trim().toLowerCase();
    const title = (order.productTitle || order.productId || 'Unknown').trim();
    const existing = productMap.get(key);
    if (existing) {
      existing.ordersCount += 1;
      existing.unitsSold += qty;
      existing.revenueUsd += amt;
    } else {
      productMap.set(key, { key, title, ordersCount: 1, unitsSold: qty, revenueUsd: amt });
    }
  }

  const totalOrdersCount = orders.length;
  const averageOrderUsd = totalOrdersCount > 0 ? totalRevenueUsd / totalOrdersCount : 0;
  const completionRatePercent =
    totalOrdersCount > 0 ? Math.round((completedCount / totalOrdersCount) * 100) : 0;

  const sorted = Array.from(productMap.values())
    .sort((a, b) => b.revenueUsd - a.revenueUsd || b.ordersCount - a.ordersCount)
    .slice(0, 5);

  const maxRev = sorted.length > 0 ? Math.max(sorted[0].revenueUsd, 0.01) : 1;
  const topProducts: TopProductMetric[] = sorted.map((item) => ({
    ...item,
    revenueUsd: Math.round(item.revenueUsd * 100) / 100,
    sharePercent: Math.round((item.revenueUsd / maxRev) * 100),
  }));

  return {
    totalOrdersCount,
    totalRevenueUsd: Math.round(totalRevenueUsd * 100) / 100,
    todayOrdersCount,
    todayRevenueUsd: Math.round(todayRevenueUsd * 100) / 100,
    completedCount,
    activePendingCount,
    averageOrderUsd: Math.round(averageOrderUsd * 100) / 100,
    completionRatePercent,
    topProducts,
  };
}

/** Escape a CSV field and neutralize spreadsheet formula injection (=, +, -, @). */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function ordersToCsv(orders: AnalyticsOrderInput[]): string {

  const headers = [
    'Order ID',
    'Date',
    'Buyer',
    'Product',
    'Package',
    'Quantity',
    'Player ID',
    'Server ID',
    'Telegram',
    'Payment Method',
    'Total USD',
    'Status',
  ];

  const rows = orders.map((order) => [
    order.id,
    order.createdAt,
    order.buyerName ?? '',
    order.productTitle,
    order.packageLabel,
    order.quantity,
    order.playerId,
    order.serverId ?? '',
    order.telegramUsername ?? '',
    order.paymentMethod,
    (Number.isFinite(order.totalUsd) ? order.totalUsd : 0).toFixed(2),
    order.status,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
