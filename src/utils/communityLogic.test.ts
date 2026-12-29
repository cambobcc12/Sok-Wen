import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateTopBuyers,
  buildCommunityPurchaseFields,
  computeAverageRating,
  computeBuyerKey,
  computeBuyerKeySync,
  computeOrderPoints,
  maskBuyerLabel,
  mergeReviews,
  sanitizeReviewDraft,
} from './communityLogic.ts';

test('maskBuyerLabel masks names, handles, and strips emails/URLs', () => {
  assert.equal(maskBuyerLabel(''), 'Sa***');
  assert.equal(maskBuyerLabel('Dara'), 'Da***a');
  assert.equal(maskBuyerLabel('Al'), 'A***');
  assert.equal(maskBuyerLabel('@zonenas'), '@zo***s');
  assert.equal(maskBuyerLabel('swen93562@gmail.com'), 'sw***2');
  assert.equal(maskBuyerLabel('https://evil.test'), 'Sa***');
  assert.ok(!maskBuyerLabel('someone@gmail.com').includes('@gmail.com'));
});

test('computeOrderPoints uses $1 = 10 points and clamps bounds', () => {
  assert.equal(computeOrderPoints(0), 0);
  assert.equal(computeOrderPoints(-5), 0);
  assert.equal(computeOrderPoints(1.99), 19);
  assert.equal(computeOrderPoints(10), 100);
  assert.equal(computeOrderPoints(25.5), 255);
  assert.equal(computeOrderPoints(99999), 50000);
});

test('computeBuyerKey produces deterministic irreversible hex key', async () => {
  const k1 = await computeBuyerKey('uid-abc-123');
  const k2 = await computeBuyerKey('UID-ABC-123');
  const k3 = await computeBuyerKey('uid-xyz-789');
  assert.match(k1, /^b_[a-f0-9]{16}$/);
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.match(computeBuyerKeySync('uid-abc-123'), /^b_[a-f0-9]{16}$/);
});

test('buildCommunityPurchaseFields enforces blueprint rules and zero PII', () => {
  const ok = buildCommunityPurchaseFields({
    orderId: 'SK-123456-ABCD',
    buyerKey: 'b_0123456789abcdef',
    buyerDisplayRaw: 'swen93562@gmail.com',
    productTitle: 'Mobile Legends',
    packageLabel: '257 Diamonds',
    totalUsd: 4.5,
  });
  assert.ok(ok);
  assert.equal(ok.id, 'SK-123456-ABCD');
  assert.equal(ok.maskedBuyer, 'sw***2');
  assert.equal(ok.points, 45);
  assert.equal(ok.totalUsd, 4.5);

  assert.equal(
    buildCommunityPurchaseFields({
      orderId: 'short',
      buyerKey: 'b_0123456789abcdef',
      buyerDisplayRaw: 'Dara',
      productTitle: 'MLBB',
      packageLabel: '86',
      totalUsd: 2,
    }),
    null,
  );
  assert.equal(
    buildCommunityPurchaseFields({
      orderId: 'SK-999999-XXXX',
      buyerKey: 'b_0123456789abcdef',
      buyerDisplayRaw: 'Dara',
      productTitle: 'MLBB',
      packageLabel: '86',
      totalUsd: 0.01,
    }),
    null,
  );
});

test('sanitizeReviewDraft blocks short inputs and URLs', () => {
  const good = sanitizeReviewDraft({
    author: 'Sokha',
    productTitle: 'PUBG Mobile',
    rating: 5,
    comment: 'លឿនខ្លាំងណាស់ ពេញចិត្ត!',
  });
  assert.equal(good.ok, true);

  assert.deepEqual(
    sanitizeReviewDraft({ author: 'A', rating: 5, comment: 'nice service' }),
    { ok: false, reason: 'invalid_length' },
  );
  assert.deepEqual(
    sanitizeReviewDraft({ author: 'Sokha', rating: 5, comment: 'visit https://scam.example' }),
    { ok: false, reason: 'contains_url' },
  );
});

test('mergeReviews deduplicates by id and fingerprint and keeps newest first', () => {
  const merged = mergeReviews(
    [
      {
        id: 'RV-1',
        author: 'Sokha',
        productTitle: 'MLBB',
        rating: 5,
        comment: 'Great service!',
        createdAtIso: '2026-12-28T10:00:00.000Z',
      },
    ],
    [
      {
        id: 'RV-2',
        author: 'sokha',
        productTitle: 'MLBB',
        rating: 5,
        comment: 'great service!',
        createdAtIso: '2026-12-28T09:00:00.000Z',
      },
      {
        id: 'RV-3',
        author: 'Dara',
        productTitle: 'Free Fire',
        rating: 4,
        comment: 'Fast top-up',
        createdAtIso: '2026-12-28T11:00:00.000Z',
      },
    ],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'RV-3');
  assert.equal(merged[1].id, 'RV-1');
  assert.equal(computeAverageRating(merged), 4.5);
});

test('aggregateTopBuyers sums Firestore orders, computes points, avoids double counting server rows, and ranks descending', () => {
  const rows = aggregateTopBuyers(
    [
      {
        id: 'SK-100001',
        buyerKey: 'b_1111111111111111',
        maskedBuyer: 'Da***a',
        productTitle: 'MLBB',
        packageLabel: '514 Diamonds',
        totalUsd: 10,
        points: 100,
        createdAtIso: '2026-12-28T01:00:00.000Z',
      },
      {
        id: 'SK-100002',
        buyerKey: 'b_1111111111111111',
        maskedBuyer: 'Da***a',
        productTitle: 'MLBB',
        packageLabel: '257 Diamonds',
        totalUsd: 5.5,
        points: 55,
        createdAtIso: '2026-12-28T02:00:00.000Z',
      },
      // duplicate order ID ignored
      {
        id: 'SK-100002',
        buyerKey: 'b_1111111111111111',
        maskedBuyer: 'Da***a',
        productTitle: 'MLBB',
        packageLabel: '257 Diamonds',
        totalUsd: 5.5,
        points: 55,
        createdAtIso: '2026-12-28T02:00:00.000Z',
      },
      {
        id: 'SK-100003',
        buyerKey: 'b_2222222222222222',
        maskedBuyer: 'Bo***y',
        productTitle: 'PUBG',
        packageLabel: '660 UC',
        totalUsd: 25,
        points: 250,
        createdAtIso: '2026-12-28T03:00:00.000Z',
      },
    ],
    [
      // Same masked label as Firestore buyer — skipped to avoid double count
      { maskedBuyer: 'Da***a', orderCount: 1, totalUsd: 10 },
      // Distinct server-only buyer — preserved
      { maskedBuyer: '@tg***1', orderCount: 3, totalUsd: 12 },
    ],
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].maskedBuyer, 'Bo***y');
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].points, 250);
  assert.equal(rows[1].maskedBuyer, 'Da***a');
  assert.equal(rows[1].orderCount, 2);
  assert.equal(rows[1].totalUsd, 15.5);
  assert.equal(rows[1].points, 155);
  assert.equal(rows[2].maskedBuyer, '@tg***1');
  assert.equal(rows[2].points, 120);
});
