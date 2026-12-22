import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWalletDeduction,
  applyWalletDeposit,
  calculatePriceBreakdown,
  canPayWithWallet,
  checkAccountFormat,
  computeClaimableCashback,
  computeNextCheckInStreak,
  computeReferralMilestone,
  computeVipStatus,
  countByStock,
  DEFAULT_SPIN_PRIZES,
  detectBoostPlatform,
  filterProducts,
  formatCountdown,
  formatUsd,
  generateOrderId,
  generateReferralCode,
  getEffectiveDiscountPercent,
  getFlashSaleEndTimestamp,
  getIceBorderTier,
  getLocalDayKey,
  getOrderDeliveryMeta,
  getStartingPrice,
  isBoostProduct,
  isTelegramBoostProduct,
  maskOrderTarget,
  normalizeTelegramUsername,
  validateBoostLink,
  validateTelegramChannelLink,
  validateTopUpForm,
  type ProductItem,
} from './storeLogic';

const sampleProducts: ProductItem[] = [
  {
    id: 'mlbb',
    slug: 'mobile-legends',
    title: 'Mobile Legends',
    subtitle: 'បញ្ចូលពេជ្រ Bang Bang',
    publisher: 'Moonton',
    category: 'games',
    stockStatus: 'in_stock',
    deliveryNote: 'ចូលភ្លាម 1–3 នាទី',
    needsServerId: true,
    playerIdLabel: 'Player ID',
    playerIdPlaceholder: '123456789',
    serverIdPlaceholder: '2045',
    currencyUnit: 'Diamonds',
    artworkVariant: 'moba',
    packages: [
      { id: 'p1', label: '86 Diamonds', priceUsd: 1.5 },
      { id: 'p2', label: '172 Diamonds', priceUsd: 2.9 },
    ],
  },
  {
    id: 'ff',
    slug: 'free-fire',
    title: 'Free Fire',
    subtitle: 'ពេជ្រ Garena',
    publisher: 'Garena',
    category: 'games',
    stockStatus: 'out_of_stock',
    deliveryNote: 'អស់ស្តុបបណ្តោះអាសន្ន',
    needsServerId: false,
    playerIdLabel: 'Player ID',
    playerIdPlaceholder: '987654321',
    currencyUnit: 'Diamonds',
    artworkVariant: 'royale',
    packages: [{ id: 'p3', label: '100 Diamonds', priceUsd: 1.0 }],
  },
  {
    id: 'steam',
    slug: 'steam-card',
    title: 'Steam Gift Card',
    subtitle: 'កាតកាដូឌីជីថល',
    publisher: 'Valve',
    category: 'giftcards',
    stockStatus: 'in_stock',
    deliveryNote: 'ផ្ញើកូដភ្លាមៗ',
    needsServerId: false,
    playerIdLabel: 'អ៊ីមែលទទួលកូដ',
    playerIdPlaceholder: 'name@example.com',
    currencyUnit: 'USD Code',
    artworkVariant: 'giftcard',
    packages: [{ id: 'p4', label: '$10 Steam Wallet', priceUsd: 10.0 }],
  },
];

test('countByStock returns accurate counts', () => {
  assert.deepEqual(countByStock(sampleProducts), {
    all: 3,
    inStock: 2,
    outOfStock: 1,
  });
});

test('filterProducts filters by stock status, category, and search query', () => {
  const inStockOnly = filterProducts(sampleProducts, {
    stockFilter: 'in_stock',
    categoryFilter: 'all',
    query: '',
  });
  assert.equal(inStockOnly.length, 2);

  const outOfStockOnly = filterProducts(sampleProducts, {
    stockFilter: 'out_of_stock',
    categoryFilter: 'all',
    query: '',
  });
  assert.deepEqual(
    outOfStockOnly.map((item) => item.id),
    ['ff'],
  );

  const searchMatch = filterProducts(sampleProducts, {
    stockFilter: 'all',
    categoryFilter: 'giftcards',
    query: 'valve',
  });
  assert.deepEqual(
    searchMatch.map((item) => item.id),
    ['steam'],
  );
});

test('getStartingPrice picks lowest package price', () => {
  assert.equal(getStartingPrice(sampleProducts[0]), 1.5);
  assert.equal(formatUsd(getStartingPrice(sampleProducts[0])), '$1.50');
});

test('calculatePriceBreakdown applies valid promos and enforces minimum spend', () => {
  const valid10 = calculatePriceBreakdown(5.0, 2, 'sakura10');
  assert.equal(valid10.subtotalUsd, 10.0);
  assert.equal(valid10.discountUsd, 1.0);
  assert.equal(valid10.totalUsd, 9.0);
  assert.equal(valid10.appliedCode, 'SAKURA10');
  assert.equal(valid10.promoError, null);

  const underMin = calculatePriceBreakdown(4.0, 1, 'PINK20');
  assert.equal(underMin.discountUsd, 0);
  assert.equal(underMin.appliedCode, null);
  assert.ok(underMin.promoError);

  const invalid = calculatePriceBreakdown(5.0, 1, 'NOPE99');
  assert.equal(invalid.totalUsd, 5.0);
  assert.ok(invalid.promoError);
});

test('validateTopUpForm enforces Player ID and optional Server ID', () => {
  assert.equal(
    validateTopUpForm({ playerId: '12', serverId: '', needsServerId: true }).valid,
    false,
  );
  assert.equal(
    validateTopUpForm({ playerId: '123456', serverId: '', needsServerId: true }).valid,
    false,
  );
  assert.equal(
    validateTopUpForm({ playerId: '123456', serverId: '2045', needsServerId: true }).valid,
    true,
  );
  assert.equal(
    validateTopUpForm({ playerId: '123456', needsServerId: false }).valid,
    true,
  );
});

test('generateOrderId produces deterministic SK-XXXX format', () => {
  assert.match(generateOrderId(42), /^SK-\d{4}$/);
  assert.equal(generateOrderId(42), 'SK-1042');
});

test('wallet helpers enforce deposit bounds and non-negative deductions', () => {
  assert.equal(applyWalletDeposit(5, 10), 15);
  assert.equal(applyWalletDeposit(0, 9999), 5000);
  assert.equal(canPayWithWallet(10, 4.2), true);
  assert.equal(canPayWithWallet(3, 4.2), false);
  assert.equal(applyWalletDeduction(10, 4.2), 5.8);
  assert.equal(applyWalletDeduction(3, 4.2), null);
});

test('getIceBorderTier selects red ice for >= 15% and white ice below 15%', () => {
  assert.equal(getIceBorderTier(20), 'red');
  assert.equal(getIceBorderTier(15), 'red');
  assert.equal(getIceBorderTier(14), 'white');
  assert.equal(getIceBorderTier(0), 'white');
  assert.equal(getIceBorderTier(undefined), 'white');
});

test('getEffectiveDiscountPercent honors explicit value or calculates from original price', () => {
  assert.equal(getEffectiveDiscountPercent(8, 10, 22), 22);
  assert.equal(getEffectiveDiscountPercent(8, 10), 20);
  assert.equal(getEffectiveDiscountPercent(5, undefined), 0);
});

test('checkAccountFormat validates standard IDs and boost URLs honestly', () => {
  const validGame = checkAccountFormat({
    billingMode: 'standard',
    playerId: '123456789',
    serverId: '2045',
    needsServerId: true,
  });
  assert.equal(validGame.ok, true);
  assert.equal(validGame.displayLabel, '123456789 (2045)');

  const invalidBoost = checkAccountFormat({
    billingMode: 'boost_link',
    playerId: 'abc',
    needsServerId: false,
  });
  assert.equal(invalidBoost.ok, false);

  const validBoost = checkAccountFormat({
    billingMode: 'boost_link',
    playerId: '@sakura_kh',
    needsServerId: false,
  });
  assert.equal(validBoost.ok, true);
});

test('countByStock and filterProducts hide locked and deleted items from storefront', () => {
  const mixed: ProductItem[] = [
    ...sampleProducts,
    { ...sampleProducts[0], id: 'locked_item', locked: true },
    { ...sampleProducts[2], id: 'deleted_item', deleted: true },
  ];

  assert.deepEqual(countByStock(mixed), {
    all: 3,
    inStock: 2,
    outOfStock: 1,
  });
  assert.deepEqual(countByStock(mixed, true), {
    all: 4,
    inStock: 3,
    outOfStock: 1,
  });

  const storefront = filterProducts(mixed, {
    stockFilter: 'all',
    categoryFilter: 'all',
    query: '',
  });
  assert.equal(storefront.some((p) => p.id === 'locked_item'), false);
  assert.equal(storefront.some((p) => p.id === 'deleted_item'), false);

  const adminList = filterProducts(mixed, {
    stockFilter: 'all',
    categoryFilter: 'all',
    query: '',
    includeLocked: true,
  });
  assert.equal(adminList.some((p) => p.id === 'locked_item'), true);
  assert.equal(adminList.some((p) => p.id === 'deleted_item'), false);
});

test('normalizeTelegramUsername accepts handles and t.me URLs and rejects invalid values', () => {
  assert.equal(normalizeTelegramUsername('@sakura_kh'), '@sakura_kh');
  assert.equal(normalizeTelegramUsername('sakura_kh'), '@sakura_kh');
  assert.equal(normalizeTelegramUsername('https://t.me/sakura_kh?start=1'), '@sakura_kh');
  assert.equal(normalizeTelegramUsername('ab'), null);
  assert.equal(normalizeTelegramUsername('bad handle!'), null);
});

test('getOrderDeliveryMeta maps order status to truck progress percentages', () => {
  assert.equal(getOrderDeliveryMeta('pending').percent, 14);
  assert.equal(getOrderDeliveryMeta('confirmed').percent, 14);
  assert.equal(getOrderDeliveryMeta('checking').percent, 50);
  assert.equal(getOrderDeliveryMeta('completed').percent, 100);
});

test('isTelegramBoostProduct detects Telegram channel boost services accurately', () => {
  assert.equal(
    isTelegramBoostProduct({
      id: 'tg-boost-members',
      slug: 'telegram-channel-boost',
      title: 'Telegram Channel Members',
      category: 'boost',
      billingMode: 'boost_link',
    }),
    true,
  );
  assert.equal(
    isTelegramBoostProduct({
      id: 'telegram',
      slug: 'telegram-stars-premium',
      title: 'Telegram Stars & Premium',
      category: 'pro_apps',
      billingMode: 'standard',
    }),
    false,
  );
  assert.equal(
    isTelegramBoostProduct({
      id: 'tiktok-boost',
      slug: 'tiktok-boost',
      title: 'TikTok Boost',
      category: 'boost',
      billingMode: 'boost_link',
    }),
    false,
  );
});

test('validateTelegramChannelLink strictly accepts valid Telegram channel links and rejects mistakes', () => {
  const pub = validateTelegramChannelLink('https://t.me/sakura_channel');
  assert.equal(pub.valid, true);
  assert.equal(pub.normalized, 'https://t.me/sakura_channel');
  assert.equal(pub.isInvite, false);

  const shortUrl = validateTelegramChannelLink('t.me/my_group_kh');
  assert.equal(shortUrl.valid, true);
  assert.equal(shortUrl.normalized, 'https://t.me/my_group_kh');

  const handle = validateTelegramChannelLink('@sakura_shop');
  assert.equal(handle.valid, true);
  assert.equal(handle.normalized, 'https://t.me/sakura_shop');

  const invite = validateTelegramChannelLink('https://t.me/+AbCdEfGhIjKlMn');
  assert.equal(invite.valid, true);
  assert.equal(invite.isInvite, true);

  assert.equal(validateTelegramChannelLink('https://tiktok.com/@someone').valid, false);
  assert.equal(validateTelegramChannelLink('https://facebook.com/mypage').valid, false);
  assert.equal(validateTelegramChannelLink('https://t.me/my channel').valid, false);
  assert.equal(validateTelegramChannelLink('https://t.me/').valid, false);
  assert.equal(validateTelegramChannelLink('https://t.me/ab').valid, false);
  assert.equal(validateTelegramChannelLink('https://t.me/bad_handle_').valid, false);
  assert.equal(validateTelegramChannelLink('012345678').valid, false);
  assert.equal(validateTelegramChannelLink('random text').valid, false);
  assert.match(validateTelegramChannelLink('https://tiktok.com/@x').errorKm ?? '', /ខុស/);
});

test('isBoostProduct matches boost category, billingMode, boost keyword, and Khmer ប៊ូស', () => {
  assert.equal(
    isBoostProduct({
      id: 'custom-kh-1',
      slug: 'custom-kh-1',
      title: 'ប៊ូស ឡាយ TikTok',
      category: 'games',
      billingMode: 'standard',
    }),
    true,
  );
  assert.equal(
    isBoostProduct({
      id: 'tg-sub-1',
      slug: 'tg-sub-1',
      title: 'Telegram ប៊ូសឆានែល',
      category: 'pro_apps',
      billingMode: 'standard',
    }),
    true,
  );
  assert.equal(
    isBoostProduct({
      id: 'mlbb',
      slug: 'mobile-legends',
      title: 'Mobile Legends',
      category: 'games',
      billingMode: 'standard',
    }),
    false,
  );
});

test('detectBoostPlatform routes each boost product to the right platform', () => {
  assert.equal(
    detectBoostPlatform({ id: 'tg-1', slug: 'telegram-boost', title: 'Telegram ប៊ូស' }),
    'telegram',
  );
  assert.equal(
    detectBoostPlatform({ id: 'tt-1', slug: 'tiktok-boost', title: 'ប៊ូស TikTok' }),
    'tiktok',
  );
  assert.equal(
    detectBoostPlatform({ id: 'fb-1', slug: 'fb-like', title: 'Facebook Boost' }),
    'facebook',
  );
  assert.equal(
    detectBoostPlatform({ id: 'yt-1', slug: 'youtube-views', title: 'ប៊ូស YouTube' }),
    'youtube',
  );
  assert.equal(
    detectBoostPlatform({ id: 'ig-1', slug: 'instagram-follow', title: 'Instagram Boost' }),
    'instagram',
  );
  assert.equal(
    detectBoostPlatform({ id: 'other-1', slug: 'social-boost', title: 'ប៊ូសសេវាកម្មទូទៅ' }),
    'other',
  );
});

test('validateBoostLink enforces platform-specific URLs and rejects cross-platform mistakes', () => {
  // Telegram
  assert.equal(validateBoostLink('https://t.me/my_bot', 'telegram').valid, true);
  assert.equal(validateBoostLink('https://www.tiktok.com/@x', 'telegram').valid, false);

  // TikTok
  assert.equal(validateBoostLink('https://www.tiktok.com/@sakura_kh/video/712345', 'tiktok').valid, true);
  assert.equal(validateBoostLink('https://vt.tiktok.com/ZS1234/', 'tiktok').valid, true);
  assert.equal(validateBoostLink('https://t.me/sakura_channel', 'tiktok').valid, false);
  assert.equal(validateBoostLink('12345678', 'tiktok').valid, false);
  assert.equal(validateBoostLink('@sakura_kh', 'tiktok').valid, false);
  assert.equal(validateBoostLink('https://www.tiktok.com/', 'tiktok').valid, false);

  // Facebook
  assert.equal(validateBoostLink('https://www.facebook.com/sakurashop', 'facebook').valid, true);
  assert.equal(validateBoostLink('https://fb.watch/abc123/', 'facebook').valid, true);
  assert.equal(validateBoostLink('https://t.me/sakura', 'facebook').valid, false);

  // YouTube
  assert.equal(validateBoostLink('https://youtu.be/abc123XYZ', 'youtube').valid, true);
  assert.equal(validateBoostLink('https://www.youtube.com/watch?v=abc123', 'youtube').valid, true);
  assert.equal(validateBoostLink('https://tiktok.com/@x', 'youtube').valid, false);

  // Instagram
  assert.equal(validateBoostLink('https://www.instagram.com/sakura_kh', 'instagram').valid, true);
  assert.equal(validateBoostLink('https://facebook.com/sakura_kh', 'instagram').valid, false);

  // Other
  assert.equal(validateBoostLink('https://example.com/profile/123', 'other').valid, true);
  assert.equal(validateBoostLink('not a url', 'other').valid, false);
  assert.equal(validateBoostLink('012345678', 'other').valid, false);
});

test('computeVipStatus assigns Bronze (1%), Silver (2%), Gold (3%) tiers and progress', () => {
  const bronze = computeVipStatus([{ totalUsd: 10 }]);
  assert.equal(bronze.tier, 'bronze');
  assert.equal(bronze.cashbackRate, 0.01);
  assert.equal(bronze.points, 100);
  assert.equal(bronze.progressPercent, 40);
  assert.equal(bronze.nextTierSpentUsd, 25);

  const silver = computeVipStatus([{ totalUsd: 30 }, { totalUsd: 20 }]);
  assert.equal(silver.tier, 'silver');
  assert.equal(silver.cashbackRate, 0.02);
  assert.equal(silver.totalSpentUsd, 50);
  assert.equal(silver.points, 500);

  const gold = computeVipStatus([{ totalUsd: 120 }]);
  assert.equal(gold.tier, 'gold');
  assert.equal(gold.cashbackRate, 0.03);
  assert.equal(gold.progressPercent, 100);
  assert.equal(gold.nextTierSpentUsd, null);
  assert.equal(gold.estimatedLifetimeCashbackUsd, 3.6);
});

test('computeClaimableCashback excludes already-claimed order IDs', () => {
  const orders = [
    { id: 'SK-1001', totalUsd: 10 },
    { id: 'SK-1002', totalUsd: 20 },
  ];
  const first = computeClaimableCashback(orders, []);
  assert.equal(first.cashbackRate, 0.02); // $30 total -> Silver 2%
  assert.equal(first.claimableUsd, 0.6);
  assert.deepEqual(first.unclaimedOrderIds, ['SK-1001', 'SK-1002']);

  const partial = computeClaimableCashback(orders, ['SK-1001']);
  assert.equal(partial.claimableUsd, 0.4);
  assert.equal(partial.alreadyClaimedUsd, 0.2);
  assert.deepEqual(partial.unclaimedOrderIds, ['SK-1002']);
});

test('generateReferralCode returns deterministic SKREF-XXXXXX format', () => {
  const a = generateReferralCode('user@example.com');
  const b = generateReferralCode('USER@example.com');
  const c = generateReferralCode('other@example.com');
  assert.match(a, /^SKREF-[A-Z0-9]{6}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('computeReferralMilestone awards $0.50 for every 10 referred friends', () => {
  const zero = computeReferralMilestone(0);
  assert.equal(zero.completedMilestones, 0);
  assert.equal(zero.earnedBonusUsd, 0);
  assert.equal(zero.progressInCurrentTier, 0);
  assert.equal(zero.remainingToNext, 10);
  assert.equal(zero.progressPercent, 0);

  const four = computeReferralMilestone(4);
  assert.equal(four.completedMilestones, 0);
  assert.equal(four.earnedBonusUsd, 0);
  assert.equal(four.progressInCurrentTier, 4);
  assert.equal(four.remainingToNext, 6);
  assert.equal(four.progressPercent, 40);

  const ten = computeReferralMilestone(10);
  assert.equal(ten.completedMilestones, 1);
  assert.equal(ten.earnedBonusUsd, 0.5);
  assert.equal(ten.progressInCurrentTier, 0);
  assert.equal(ten.remainingToNext, 10);
  assert.equal(ten.progressPercent, 0);

  const twentyThree = computeReferralMilestone(23);
  assert.equal(twentyThree.completedMilestones, 2);
  assert.equal(twentyThree.earnedBonusUsd, 1.0);
  assert.equal(twentyThree.progressInCurrentTier, 3);
  assert.equal(twentyThree.remainingToNext, 7);
  assert.equal(twentyThree.progressPercent, 30);

  const neg = computeReferralMilestone(-5);
  assert.equal(neg.referredCount, 0);
  assert.equal(neg.earnedBonusUsd, 0);
});

test('formatCountdown and getFlashSaleEndTimestamp produce valid ticking values', () => {
  const now = 1_700_000_000_000;
  const end = getFlashSaleEndTimestamp(now);
  assert.ok(end > now);
  assert.ok(end - now <= 6 * 60 * 60 * 1000);

  assert.deepEqual(formatCountdown((2 * 3600 + 5 * 60 + 9) * 1000), {
    hours: '02',
    minutes: '05',
    seconds: '09',
    expired: false,
  });
  assert.deepEqual(formatCountdown(-1000), {
    hours: '00',
    minutes: '00',
    seconds: '00',
    expired: true,
  });
});

test('maskOrderTarget hides sensitive PII across IDs, emails, handles, and URLs', () => {
  assert.equal(maskOrderTarget('123456789'), '12***89');
  assert.equal(maskOrderTarget('alice@gmail.com'), 'al***@gmail.com');
  assert.equal(maskOrderTarget('@sakura_kh'), '@sa***kh');
  assert.equal(maskOrderTarget('https://t.me/sakura_channel'), 't.me/sa***el');
  assert.equal(maskOrderTarget(''), '***');
});

test('computeNextCheckInStreak tracks daily check-in and resets after missed day', () => {
  const day1 = new Date(2026, 11, 20, 10, 0, 0);
  const day2 = new Date(2026, 11, 21, 10, 0, 0);
  const day4 = new Date(2026, 11, 23, 10, 0, 0);

  const first = computeNextCheckInStreak(null, 0, day1);
  assert.equal(first.alreadyCheckedIn, false);
  assert.equal(first.nextStreak, 1);

  const sameDay = computeNextCheckInStreak(getLocalDayKey(day1), 1, day1);
  assert.equal(sameDay.alreadyCheckedIn, true);
  assert.equal(sameDay.nextStreak, 1);

  const nextDay = computeNextCheckInStreak(getLocalDayKey(day1), 3, day2);
  assert.equal(nextDay.alreadyCheckedIn, false);
  assert.equal(nextDay.nextStreak, 4);

  const missed = computeNextCheckInStreak(getLocalDayKey(day1), 5, day4);
  assert.equal(missed.alreadyCheckedIn, false);
  assert.equal(missed.nextStreak, 1);

  const wrap = computeNextCheckInStreak(getLocalDayKey(day1), 7, day2);
  assert.equal(wrap.nextStreak, 1);
  assert.equal(DEFAULT_SPIN_PRIZES.length, 6);
});

