import test from 'node:test';
import assert from 'node:assert/strict';
import {
  containsSpamUrl,
  detectAttackPattern,
  DuplicateOrderGuard,
  hasHoneypotTrap,
  hasPrototypePollutionKey,
  isAllowedSameOriginRequest,
  isSuspiciousReviewContent,
  isWalletDepositDraft,
  sanitizeClientIp,
  sanitizeOrderText,
  SecurityEventLog,
  SlidingWindowLimiter,
  TelegramSecurityAlertCooldown,
  trimEntriesPreservingProtected,
  validateOrderPricing,
} from './orderSecurity.ts';

test('SlidingWindowLimiter blocks bursts and triggers progressive ban', () => {
  const limiter = new SlidingWindowLimiter();
  const opts = { maxRequests: 2, windowMs: 10_000, banThreshold: 2, banDurationMs: 60_000 };

  assert.equal(limiter.check('ip:1', opts, 1000).allowed, true);
  assert.equal(limiter.check('ip:1', opts, 2000).allowed, true);

  const r3 = limiter.check('ip:1', opts, 3000);
  assert.equal(r3.allowed, false);
  assert.equal(r3.banned, false);

  const r4 = limiter.check('ip:1', opts, 4000);
  assert.equal(r4.allowed, false);
  assert.equal(r4.banned, true);
  assert.equal(limiter.activeBanCount(5000), 1);

  // Even after original window expires, temporary ban stays active
  const r5 = limiter.check('ip:1', opts, 20_000);
  assert.equal(r5.allowed, false);
  assert.equal(r5.banned, true);

  // After ban expires, key is allowed again
  assert.equal(limiter.check('ip:1', opts, 65_000).allowed, true);
});

test('SlidingWindowLimiter prunes expired keys before active abusers under IP churn', () => {
  const limiter = new SlidingWindowLimiter();
  const opts = { maxRequests: 1, windowMs: 1000, maxKeys: 5 };

  // Flood expired keys
  for (let i = 0; i < 6; i += 1) {
    limiter.check(`old:${i}`, opts, 0);
  }
  // Active key at t=2000 triggers prune of expired keys, keeps itself
  assert.equal(limiter.check('active:1', opts, 2000).allowed, true);
  assert.equal(limiter.check('active:1', opts, 2100).allowed, false);
});

test('DuplicateOrderGuard blocks identical orders during cooldown', () => {
  const guard = new DuplicateOrderGuard();
  const fp1 = DuplicateOrderGuard.fingerprint({
    playerId: '12345678',
    productId: 'free-fire',
    packageLabel: '520 Diamonds',
    quantity: 1,
  });
  const fp2 = DuplicateOrderGuard.fingerprint({
    playerId: ' 12345678 ',
    productId: 'FREE-FIRE',
    packageLabel: '520  diamonds',
    quantity: 1,
  });
  assert.equal(fp1, fp2);

  assert.equal(guard.checkAndMark(fp1, 60_000, 1000).duplicate, false);
  const blocked = guard.checkAndMark(fp2, 60_000, 10_000);
  assert.equal(blocked.duplicate, true);
  assert.ok(blocked.retryAfterSec >= 49);

  // Allowed again after cooldown
  assert.equal(guard.checkAndMark(fp2, 60_000, 62_000).duplicate, false);
});

test('isAllowedSameOriginRequest blocks cross-site POSTs and allows same-origin', () => {
  assert.equal(
    isAllowedSameOriginRequest({ origin: 'https://evil.example', host: 'sakura.app', isProduction: true }),
    false,
  );
  assert.equal(
    isAllowedSameOriginRequest({ origin: 'https://sakura.app', host: 'sakura.app', isProduction: true }),
    true,
  );
  assert.equal(
    isAllowedSameOriginRequest({
      origin: 'https://preview.run.app',
      host: 'localhost:3000',
      forwardedHost: 'preview.run.app',
      isProduction: true,
    }),
    true,
  );
  assert.equal(
    isAllowedSameOriginRequest({ origin: 'http://localhost:3000', host: '127.0.0.1:3000', isProduction: false }),
    true,
  );
  assert.equal(
    isAllowedSameOriginRequest({ origin: undefined, host: 'sakura.app', isProduction: true }),
    true,
  );
  assert.equal(
    isAllowedSameOriginRequest({ origin: 'not-a-url', host: 'sakura.app', isProduction: true }),
    false,
  );
});

test('validateOrderPricing blocks zero/negative/tampered discounts/bad qty', () => {
  assert.equal(validateOrderPricing({ totalUsd: 0, subtotalUsd: 0, quantity: 1 }).ok, false);
  assert.equal(validateOrderPricing({ totalUsd: 0.01, subtotalUsd: 0.01, quantity: 1 }).ok, false);
  assert.equal(validateOrderPricing({ totalUsd: -5, subtotalUsd: 5, quantity: 1 }).ok, false);
  assert.equal(validateOrderPricing({ totalUsd: 5, subtotalUsd: 5, quantity: 0 }).ok, false);
  assert.equal(validateOrderPricing({ totalUsd: 5, subtotalUsd: 5, quantity: 21 }).ok, false);
  assert.equal(validateOrderPricing({ totalUsd: 5, subtotalUsd: 5, quantity: 1.5 }).ok, false);
  // Discount without promo code
  assert.equal(
    validateOrderPricing({ subtotalUsd: 10, discountUsd: 5, totalUsd: 5, quantity: 1 }).ok,
    false,
  );
  // Excessive discount even with promo code (> 90%)
  assert.equal(
    validateOrderPricing({
      subtotalUsd: 100,
      discountUsd: 99,
      totalUsd: 1,
      quantity: 1,
      promoCode: 'FAKE99',
    }).ok,
    false,
  );
  // Mismatched math
  assert.equal(
    validateOrderPricing({
      subtotalUsd: 10,
      discountUsd: 1,
      totalUsd: 5,
      quantity: 1,
      promoCode: 'SAKURA10',
    }).ok,
    false,
  );
  // Legitimate order with promo code
  const ok = validateOrderPricing({
    subtotalUsd: 10,
    discountUsd: 1,
    totalUsd: 9,
    quantity: 1,
    promoCode: 'SAKURA10',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.totalUsd, 9);
});

test('sanitizeOrderText, hasHoneypotTrap, and spam review filters work', () => {
  assert.equal(sanitizeOrderText('  hi\u202E\u0000  world  ', 40), 'hi world');
  assert.equal(hasHoneypotTrap({ website: 'https://bot.spam' }), true);
  assert.equal(hasHoneypotTrap({ website: '   ' }), false);
  assert.equal(containsSpamUrl('visit https://scam.xyz'), true);
  assert.equal(containsSpamUrl('join t.me/free_gems'), true);
  assert.equal(isSuspiciousReviewContent('Dara', 'Fast delivery thanks!').suspicious, false);
  assert.equal(isSuspiciousReviewContent('Bot', 'buy cheap at https://evil.com').suspicious, true);
  assert.equal(isSuspiciousReviewContent('Bot', 'aaaaaaaaaaaaaa').suspicious, true);
});

test('trimEntriesPreservingProtected never lets unpaid spam evict paid orders', () => {
  const entries: Array<[string, { status: string }]> = [
    ['PAID-1', { status: 'paid' }],
    ['PAID-2', { status: 'completed' }],
    ['SPAM-1', { status: 'unpaid' }],
    ['SPAM-2', { status: 'unpaid' }],
    ['SPAM-3', { status: 'expired' }],
    ['SPAM-4', { status: 'unpaid' }],
  ];
  const kept = trimEntriesPreservingProtected(
    entries,
    3,
    (v) => v.status === 'paid' || v.status === 'completed',
  );
  const ids = kept.map(([k]) => k);
  assert.ok(ids.includes('PAID-1'));
  assert.ok(ids.includes('PAID-2'));
  assert.ok(ids.includes('SPAM-4'));
  assert.equal(ids.length, 3);
});

test('SecurityEventLog hashes IP and caps event history', () => {
  const log = new SecurityEventLog(3);
  for (let i = 0; i < 5; i += 1) {
    log.record('/api/telegram/notify-order', 'rate_limited', '203.0.113.10', 1000 + i);
  }
  const snap = log.snapshot();
  assert.equal(snap.totalBlocked, 5);
  assert.equal(snap.byReason.rate_limited, 5);
  assert.equal(snap.recentEvents.length, 3);
  assert.ok(!JSON.stringify(snap).includes('203.0.113.10'));
});

test('sanitizeClientIp strips IPv6-mapped prefix and control characters', () => {
  assert.equal(sanitizeClientIp('::ffff:203.0.113.42'), '203.0.113.42');
  assert.equal(sanitizeClientIp('  198.51.100.5\n\t '), '198.51.100.5');
  assert.equal(sanitizeClientIp(''), 'unknown');
});

test('hasPrototypePollutionKey detects dangerous keys and deep nesting', () => {
  const polluted = JSON.parse('{"__proto__":{"isAdmin":true}}') as unknown;
  assert.equal(hasPrototypePollutionKey(polluted), true);
  assert.equal(hasPrototypePollutionKey({ safe: { nested: { constructor: {} } } }), true);
  assert.equal(hasPrototypePollutionKey({ name: 'Sakura', amount: 10 }), false);
});

test('detectAttackPattern catches high-confidence probes without false positives', () => {
  assert.equal(detectAttackPattern('/.env', { checkScannerPath: true }), 'scanner_probe');
  assert.equal(detectAttackPattern('/wp-admin/index.php', { checkScannerPath: true }), 'scanner_probe');
  assert.equal(detectAttackPattern('/api/orders?id=../../etc/passwd'), 'path_traversal');
  assert.equal(detectAttackPattern('<script>alert(1)</script>'), 'xss_probe');
  assert.equal(detectAttackPattern("' UNION SELECT * FROM users --"), 'sql_injection');
  assert.equal(detectAttackPattern('http://169.254.169.254/latest/meta-data/'), 'ssrf_probe');
  assert.equal(detectAttackPattern('Dara Sok · សួស្តី'), null);
  assert.equal(detectAttackPattern('swen93562@gmail.com'), null);
  assert.equal(detectAttackPattern('Mobile Legends: Bang Bang (86 Diamonds)'), null);
});

test('isWalletDepositDraft strictly separates wallet deposits from game Top-Up orders', () => {
  assert.equal(isWalletDepositDraft({ orderKind: 'wallet_deposit' }), true);
  assert.equal(isWalletDepositDraft({ referenceId: 'WAL-173555555-123' }), true);
  assert.equal(isWalletDepositDraft({ productTitle: 'Sakura Wallet Deposit' }), true);
  assert.equal(
    isWalletDepositDraft({ referenceId: 'SK-1234', orderKind: 'topup', productTitle: 'Mobile Legends' }),
    false,
  );
});

test('TelegramSecurityAlertCooldown prevents alert floods while allowing distinct incidents', () => {
  const cd = new TelegramSecurityAlertCooldown();
  assert.equal(cd.shouldSend('xss_probe|/api/reviews|1.2.3.4', { cooldownMs: 60_000, maxPerMinute: 3 }, 1000), true);
  // Same alert within cooldown is suppressed
  assert.equal(cd.shouldSend('xss_probe|/api/reviews|1.2.3.4', { cooldownMs: 60_000, maxPerMinute: 3 }, 5000), false);
  // Different IP gets through up to per-minute cap
  assert.equal(cd.shouldSend('xss_probe|/api/reviews|5.6.7.8', { cooldownMs: 60_000, maxPerMinute: 3 }, 6000), true);
  assert.equal(cd.shouldSend('sql_injection|/api/test|9.9.9.9', { cooldownMs: 60_000, maxPerMinute: 3 }, 7000), true);
  assert.equal(cd.shouldSend('scanner_probe|/.env|8.8.8.8', { cooldownMs: 60_000, maxPerMinute: 3 }, 8000), false);
  // After cooldown expires, same alert can fire again
  assert.equal(cd.shouldSend('xss_probe|/api/reviews|1.2.3.4', { cooldownMs: 60_000, maxPerMinute: 3 }, 70_000), true);
});

