import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPackageKind,
  computeAdminAnalytics,
  countMallCategories,
  escapeCsvCell,
  filterMallProducts,
  getPackageBadgeLabel,
  isDarkResolved,
  isTelegramServiceProduct,
  isVipCardKind,
  ordersToCsv,
  pinTelegramProductsFirst,
  resolvePackageKind,
  resolveThemePreference,
} from './platformAnalytics';

import type { OrderRecord, ProductItem } from './storeLogic';

const mockProducts: ProductItem[] = [
  {
    id: 'mlbb',
    slug: 'mlbb',
    title: 'Mobile Legends',
    subtitle: 'Diamonds',
    publisher: 'Moonton',
    category: 'games',
    stockStatus: 'in_stock',
    deliveryNote: 'Fast',
    needsServerId: true,
    playerIdLabel: 'ID',
    playerIdPlaceholder: '12345',
    currencyUnit: 'Diamonds',
    discountPercent: 18,
    artworkVariant: 'moba',
    packages: [{ id: 'p1', label: '86', priceUsd: 1.5 }],
  },
  {
    id: 'capcut',
    slug: 'capcut',
    title: 'CapCut Pro',
    subtitle: 'Pro app',
    publisher: 'ByteDance',
    category: 'pro_apps',
    stockStatus: 'in_stock',
    deliveryNote: 'Fast',
    needsServerId: false,
    playerIdLabel: 'Email',
    playerIdPlaceholder: 'a@b.com',
    currencyUnit: 'Month',
    discountPercent: 0,
    artworkVariant: 'pro_apps',
    packages: [{ id: 'p2', label: '1 Month', priceUsd: 3.5 }],
  },
  {
    id: 'steam',
    slug: 'steam',
    title: 'Steam Card',
    subtitle: 'Gift Card',
    publisher: 'Valve',
    category: 'giftcards',
    stockStatus: 'in_stock',
    deliveryNote: 'Fast',
    needsServerId: false,
    playerIdLabel: 'Email',
    playerIdPlaceholder: 'a@b.com',
    currencyUnit: 'USD',
    discountPercent: 10,
    artworkVariant: 'giftcard',
    packages: [{ id: 'p3', label: '$10', priceUsd: 10 }],
  },
];

const mockOrders: OrderRecord[] = [
  {
    id: 'SK-1001',
    productId: 'mlbb',
    productTitle: 'Mobile Legends',
    packageLabel: '257 Diamonds',
    playerId: '123456',
    serverId: '2024',
    telegramUsername: '@alice',
    quantity: 2,
    subtotalUsd: 9.0,
    discountUsd: 0,
    totalUsd: 9.0,
    paymentMethod: 'khqr',
    createdAt: '2026-12-23T05:00:00.000Z',
    status: 'completed',
  },
  {
    id: 'SK-1002',
    productId: 'capcut',
    productTitle: 'CapCut Pro',
    packageLabel: '1 Month',
    playerId: 'user@mail.com',
    telegramUsername: '@bob',
    quantity: 1,
    subtotalUsd: 3.5,
    discountUsd: 0,
    totalUsd: 3.5,
    paymentMethod: 'aba',
    createdAt: '2026-12-22T10:00:00.000Z',
    status: 'pending',
  },
  {
    id: 'SK-1003',
    productId: 'mlbb',
    productTitle: 'Mobile Legends',
    packageLabel: '86 Diamonds',
    playerId: '999999',
    telegramUsername: '@charlie',
    quantity: 1,
    subtotalUsd: 1.5,
    discountUsd: 0,
    totalUsd: 1.5,
    paymentMethod: 'wallet',
    createdAt: '2026-12-23T06:00:00.000Z',
    status: 'completed',
  },
];

test('resolveThemePreference defaults to light and honors valid modes', () => {
  assert.equal(resolveThemePreference(null), 'light');
  assert.equal(resolveThemePreference('weird'), 'light');
  assert.equal(resolveThemePreference('dark'), 'dark');
  assert.equal(resolveThemePreference('system'), 'system');
  assert.equal(isDarkResolved('system', true), true);
  assert.equal(isDarkResolved('system', false), false);
  assert.equal(isDarkResolved('dark', false), true);
  assert.equal(isDarkResolved('light', true), false);
});

test('countMallCategories and filterMallProducts group and filter accurately', () => {
  const counts = countMallCategories(mockProducts);
  assert.equal(counts.all, 3);
  assert.equal(counts.deals, 2);
  assert.equal(counts.games, 1);
  assert.equal(counts.pro_apps, 1);
  assert.equal(counts.giftcards, 1);
  assert.equal(counts.boost, 0);

  const dealsOnly = filterMallProducts(mockProducts, {
    category: 'deals',
    wishlistIds: [],
    wishlistOnly: false,
  });
  assert.deepEqual(dealsOnly.map((p) => p.id), ['mlbb', 'steam']);

  const likedGames = filterMallProducts(mockProducts, {
    category: 'games',
    wishlistIds: ['mlbb', 'capcut'],
    wishlistOnly: true,
  });
  assert.deepEqual(likedGames.map((p) => p.id), ['mlbb']);
});

test('computeAdminAnalytics calculates revenue, today stats, and top products', () => {
  const summary = computeAdminAnalytics(mockOrders, new Date('2026-12-23T12:00:00'));
  assert.equal(summary.totalOrdersCount, 3);
  assert.equal(summary.totalRevenueUsd, 14);
  assert.equal(summary.todayOrdersCount, 2);
  assert.equal(summary.todayRevenueUsd, 10.5);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.activePendingCount, 1);
  assert.equal(summary.completionRatePercent, 67);
  assert.equal(summary.topProducts[0].title, 'Mobile Legends');
  assert.equal(summary.topProducts[0].revenueUsd, 10.5);
  assert.equal(summary.topProducts[0].unitsSold, 3);
  assert.equal(summary.topProducts[0].sharePercent, 100);
});

test('escapeCsvCell and ordersToCsv neutralize formulas and quote properly', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  const csv = ordersToCsv([
    {
      ...mockOrders[0],
      buyerName: '=SUM(A1:A2)',
      productTitle: 'MLBB, Global',
    },
  ]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes("'=SUM(A1:A2)"));
  assert.ok(lines[1].includes('"MLBB, Global"'));
});

test('classifyPackageKind accurately separates VIP membership cards from diamonds', () => {
  assert.equal(classifyPackageKind('Weekly Membership', '450 ពេជ្រ'), 'weekly_vip');
  assert.equal(classifyPackageKind('Monthly Membership', '2600 Diamonds'), 'monthly_vip');
  assert.equal(classifyPackageKind('Level Up Pass', '800 Diamonds'), 'level_up');
  assert.equal(classifyPackageKind('កាត VIP Free Fire'), 'vip_card');
  assert.equal(classifyPackageKind('Weekly Diamond Pass'), 'weekly_vip');
  assert.equal(classifyPackageKind('100 Diamonds'), 'diamond');
  assert.equal(classifyPackageKind('310 ពេជ្រ'), 'diamond');
  assert.equal(classifyPackageKind('Canva Pro 1 Month'), 'default');

  assert.equal(isVipCardKind('weekly_vip'), true);
  assert.equal(isVipCardKind('monthly_vip'), true);
  assert.equal(isVipCardKind('level_up'), true);
  assert.equal(isVipCardKind('vip_card'), true);
  assert.equal(isVipCardKind('diamond'), false);
  assert.equal(isVipCardKind('default'), false);
  assert.equal(getPackageBadgeLabel('weekly_vip', true), 'កាត VIP 7ថ្ងៃ');
  assert.equal(getPackageBadgeLabel('monthly_vip', false), 'VIP 30D Card');
  assert.equal(getPackageBadgeLabel('diamond', true), null);

  // Explicit admin override wins over keyword heuristics
  assert.equal(
    resolvePackageKind({ label: 'កញ្ចប់ពិសេស FF', isVipCard: true }),
    'vip_card',
  );
  assert.equal(
    resolvePackageKind({ label: 'Weekly Membership', isVipCard: true }),
    'weekly_vip',
  );
  assert.equal(
    resolvePackageKind({ label: 'Weekly Membership', isVipCard: false }),
    'default',
  );
  assert.equal(
    resolvePackageKind({ label: '100 Diamonds', isVipCard: false }),
    'diamond',
  );
  // Pro Apps must never auto-show diamond icons even if text mentions tokens/diamonds
  assert.equal(
    resolvePackageKind({ label: '100 AI Tokens', bonus: 'Pro Plan' }, 'pro_apps'),
    'default',
  );
  assert.equal(
    resolvePackageKind({ label: '8 Months', bonus: '500 Credits / ពេជ្រ' }, 'pro_apps'),
    'default',
  );
  assert.equal(
    resolvePackageKind({ label: 'Monthly Membership', isVipCard: true }, 'pro_apps'),
    'monthly_vip',
  );
});

test('isTelegramServiceProduct and pinTelegramProductsFirst stably pin Telegram items to top', () => {
  const sample = [
    mockProducts[0], // mlbb
    mockProducts[1], // capcut
    {
      ...mockProducts[1],
      id: 'telegram',
      slug: 'telegram-stars-premium',
      title: 'Telegram Stars & Premium',
      artworkVariant: 'telegram' as const,
    },
    mockProducts[2], // steam
    {
      ...mockProducts[1],
      id: 'tg-boost-1',
      slug: 'tg-channel-boost',
      title: 'TG Channel Boost',
      artworkVariant: 'boost' as const,
    },
  ];
  assert.equal(isTelegramServiceProduct(sample[0]), false);
  assert.equal(isTelegramServiceProduct(sample[2]), true);
  assert.equal(isTelegramServiceProduct(sample[4]), true);

  const ordered = pinTelegramProductsFirst(sample);
  assert.deepEqual(
    ordered.map((p) => p.id),
    ['telegram', 'tg-boost-1', 'mlbb', 'capcut', 'steam'],
  );
});
