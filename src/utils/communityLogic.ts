/**
 * Pure, framework-free helpers for public Reviews & Top Buyers (zero PII).
 * Validation limits stay strictly synchronized with firebase-blueprint.json
 * and firestore.rules.
 */

export const REVIEW_AUTHOR_MIN = 2;
export const REVIEW_AUTHOR_MAX = 40;
export const REVIEW_PRODUCT_MAX = 80;
export const REVIEW_COMMENT_MIN = 4;
export const REVIEW_COMMENT_MAX = 280;
export const REVIEW_RATING_MIN = 1;
export const REVIEW_RATING_MAX = 5;

export const PURCHASE_MASKED_BUYER_MIN = 2;
export const PURCHASE_MASKED_BUYER_MAX = 40;
export const PURCHASE_PRODUCT_MAX = 80;
export const PURCHASE_PACKAGE_MAX = 80;
export const PURCHASE_TOTAL_MIN = 0.05;
export const PURCHASE_TOTAL_MAX = 5000;
export const PURCHASE_POINTS_MAX = 50000;

export const SUSPICIOUS_URL_REGEX = /(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/|bit\.ly\/)/i;
export const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
export const BUYER_KEY_REGEX = /^b_[a-f0-9]{12,24}$/;

export interface CommunityReviewItem {
  id: string;
  author: string;
  productTitle: string;
  rating: number;
  comment: string;
  createdAtIso: string;
  isOwner?: boolean;
  ownerPhotoUrl?: string;
  source?: 'firestore' | 'server';
}

export interface CommunityPurchaseItem {
  id: string;
  buyerKey: string;
  maskedBuyer: string;
  productTitle: string;
  packageLabel: string;
  totalUsd: number;
  points: number;
  createdAtIso: string;
}

export interface LeaderboardRow {
  rank: number;
  buyerKey?: string;
  maskedBuyer: string;
  orderCount: number;
  totalUsd: number;
  points: number;
}

/** Round USD to 2 decimals safely. */
export function roundUsd(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/** Matches VIP points formula in storeLogic.ts: $1 spent = 10 points. */
export function computeOrderPoints(totalUsd: number): number {
  const safe = Number(totalUsd);
  if (!Number.isFinite(safe) || safe <= 0) return 0;
  return Math.min(PURCHASE_POINTS_MAX, Math.floor(safe * 10));
}

/**
 * Masks any buyer name, email, or @telegram handle into a short non-PII label.
 * Never returns an email address or full handle.
 */
export function maskBuyerLabel(raw?: string | null): string {
  const trimmed = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!trimmed || SUSPICIOUS_URL_REGEX.test(trimmed)) return 'Sa***';

  // Strip domain if an email accidentally enters
  let base = trimmed;
  if (EMAIL_REGEX.test(base) || (base.includes('@') && base.indexOf('@') > 0 && base.includes('.'))) {
    base = base.split('@')[0] || 'Sa';
  }

  base = base.replace(/\s+/g, ' ').slice(0, 40).trim();
  if (!base) return 'Sa***';

  if (base.startsWith('@')) {
    const body = base.slice(1).trim();
    if (!body) return 'Sa***';
    if (body.length <= 2) return `@${body[0]}***`.slice(0, PURCHASE_MASKED_BUYER_MAX);
    return `@${body.slice(0, 2)}***${body.slice(-1)}`.slice(0, PURCHASE_MASKED_BUYER_MAX);
  }

  if (base.length <= 2) return `${base[0]}***`.slice(0, PURCHASE_MASKED_BUYER_MAX);
  return `${base.slice(0, 2)}***${base.slice(-1)}`.slice(0, PURCHASE_MASKED_BUYER_MAX);
}

/** Pure deterministic FNV-1a double-hash fallback producing `b_<16 hex>` (no PII). */
export function computeBuyerKeySync(rawIdentity: string): string {
  const normalized = String(rawIdentity ?? '').trim().toLowerCase() || 'guest';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const hex = `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  return `b_${hex}`;
}

/**
 * Generates an irreversible `b_<16 hex>` buyer key using SHA-256 when Web Crypto
 * is available, falling back deterministically in non-secure contexts.
 */
export async function computeBuyerKey(rawIdentity: string): Promise<string> {
  const normalized = String(rawIdentity ?? '').trim().toLowerCase() || 'guest';
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(`sakura-lb-v1:${normalized}`);
      const digest = await crypto.subtle.digest('SHA-256', data);
      const hex = Array.from(new Uint8Array(digest).slice(0, 8), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      return `b_${hex}`;
    }
  } catch {
    // Fallback below
  }
  return computeBuyerKeySync(normalized);
}

/** Builds a strictly blueprint-compliant, zero-PII communityPurchases document payload. */
export function buildCommunityPurchaseFields(input: {
  orderId: string;
  buyerKey: string;
  buyerDisplayRaw?: string | null;
  productTitle?: string | null;
  packageLabel?: string | null;
  totalUsd: number;
}): {
  id: string;
  buyerKey: string;
  maskedBuyer: string;
  productTitle: string;
  packageLabel: string;
  totalUsd: number;
  points: number;
} | null {
  const cleanId = String(input.orderId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (cleanId.length < 6) return null;

  const totalUsd = roundUsd(Number(input.totalUsd));
  if (!Number.isFinite(totalUsd) || totalUsd < PURCHASE_TOTAL_MIN || totalUsd > PURCHASE_TOTAL_MAX) {
    return null;
  }

  const buyerKey = BUYER_KEY_REGEX.test(input.buyerKey)
    ? input.buyerKey
    : computeBuyerKeySync(input.buyerKey || input.buyerDisplayRaw || 'guest');

  const maskedBuyer = maskBuyerLabel(input.buyerDisplayRaw);
  const productTitle = (
    String(input.productTitle ?? 'Sakura TopUp')
      .replace(SUSPICIOUS_URL_REGEX, '')
      .trim() || 'Sakura TopUp'
  ).slice(0, PURCHASE_PRODUCT_MAX);
  const packageLabel = (
    String(input.packageLabel ?? 'TopUp')
      .replace(SUSPICIOUS_URL_REGEX, '')
      .trim() || 'TopUp'
  ).slice(0, PURCHASE_PACKAGE_MAX);
  const points = computeOrderPoints(totalUsd);

  return {
    id: cleanId,
    buyerKey,
    maskedBuyer,
    productTitle,
    packageLabel,
    totalUsd,
    points,
  };
}

/** Validates and clamps review submission fields to match firestore.rules exactly. */
export function sanitizeReviewDraft(input: {
  author: string;
  productTitle?: string;
  rating: number;
  comment: string;
}):
  | {
      ok: true;
      data: { author: string; productTitle: string; rating: number; comment: string };
    }
  | { ok: false; reason: 'invalid_length' | 'contains_url' } {
  const author = String(input.author ?? '').trim().slice(0, REVIEW_AUTHOR_MAX);
  const productTitle = (String(input.productTitle ?? 'Sakura TopUp').trim() || 'Sakura TopUp').slice(
    0,
    REVIEW_PRODUCT_MAX,
  );
  const comment = String(input.comment ?? '').trim().slice(0, REVIEW_COMMENT_MAX);
  const rawRating = Math.round(Number(input.rating));
  const rating = Math.max(
    REVIEW_RATING_MIN,
    Math.min(REVIEW_RATING_MAX, Number.isFinite(rawRating) ? rawRating : 5),
  );

  if (author.length < REVIEW_AUTHOR_MIN || comment.length < REVIEW_COMMENT_MIN) {
    return { ok: false, reason: 'invalid_length' };
  }
  if (SUSPICIOUS_URL_REGEX.test(`${author} ${comment}`)) {
    return { ok: false, reason: 'contains_url' };
  }
  return {
    ok: true,
    data: { author, productTitle, rating, comment },
  };
}

/** Merges Firestore durable reviews with legacy server backup reviews without duplicates. */
export function mergeReviews(
  firestoreReviews: ReadonlyArray<CommunityReviewItem>,
  serverReviews: ReadonlyArray<CommunityReviewItem>,
  maxCount = 100,
): CommunityReviewItem[] {
  const byId = new Map<string, CommunityReviewItem>();
  const fingerprints = new Set<string>();

  const pushUnique = (rev: CommunityReviewItem, source: 'firestore' | 'server') => {
    if (!rev?.id || !rev.author?.trim() || !rev.comment?.trim()) return;
    const cleanAuthor = rev.author.trim();
    const cleanComment = rev.comment.trim();
    const fp = `${cleanAuthor.toLowerCase()}::${cleanComment.toLowerCase()}`;
    if (byId.has(rev.id) || fingerprints.has(fp)) return;
    byId.set(rev.id, {
      ...rev,
      author: cleanAuthor,
      comment: cleanComment,
      productTitle: (rev.productTitle || 'Sakura TopUp').trim(),
      rating: Math.max(1, Math.min(5, Math.round(Number(rev.rating) || 5))),
      createdAtIso: rev.createdAtIso || new Date().toISOString(),
      isOwner: source === 'firestore' && rev.isOwner === true ? true : undefined,
      ownerPhotoUrl:
        source === 'firestore' && rev.isOwner === true && typeof rev.ownerPhotoUrl === 'string'
          ? rev.ownerPhotoUrl.trim()
          : undefined,
      source,
    });
    fingerprints.add(fp);
  };

  for (const r of firestoreReviews) pushUnique(r, 'firestore');
  for (const r of serverReviews) pushUnique(r, 'server');

  return Array.from(byId.values())
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
    .slice(0, maxCount);
}

/** Computes 1-decimal average star rating. */
export function computeAverageRating(reviews: ReadonlyArray<Pick<CommunityReviewItem, 'rating'>>): number {
  if (reviews.length === 0) return 0;
  const sum = reviews.reduce((acc, r) => acc + Math.max(1, Math.min(5, Number(r.rating) || 5)), 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

/**
 * Aggregates durable Firestore `communityPurchases` (grouped by irreversible `buyerKey`)
 * and merges optional server-only API leaderboard rows (e.g., Telegram/guest orders not yet in Firestore).
 * Ranked highest points -> highest USD -> highest order count.
 */
export function aggregateTopBuyers(
  firestorePurchases: ReadonlyArray<CommunityPurchaseItem>,
  serverLeaderboard: ReadonlyArray<{
    maskedBuyer: string;
    orderCount: number;
    totalUsd: number;
    points?: number;
  }> = [],
  limitRows = 100,
): LeaderboardRow[] {
  const buckets = new Map<
    string,
    { buyerKey?: string; maskedBuyer: string; orderCount: number; totalUsd: number; points: number }
  >();
  const seenOrderIds = new Set<string>();
  const firestoreMaskedLabels = new Set<string>();

  for (const p of firestorePurchases) {
    if (!p?.id || seenOrderIds.has(p.id)) continue;
    seenOrderIds.add(p.id);
    const totalUsd = roundUsd(Math.max(0, Number(p.totalUsd) || 0));
    if (totalUsd <= 0) continue;
    const key = p.buyerKey || maskBuyerLabel(p.maskedBuyer).toLowerCase();
    const masked = maskBuyerLabel(p.maskedBuyer);
    firestoreMaskedLabels.add(masked.toLowerCase());
    const existing = buckets.get(key) ?? {
      buyerKey: p.buyerKey,
      maskedBuyer: masked,
      orderCount: 0,
      totalUsd: 0,
      points: 0,
    };
    existing.orderCount += 1;
    existing.totalUsd = roundUsd(existing.totalUsd + totalUsd);
    existing.points = computeOrderPoints(existing.totalUsd);
    buckets.set(key, existing);
  }

  for (const row of serverLeaderboard) {
    const masked = maskBuyerLabel(row.maskedBuyer);
    // Avoid double-counting buyers whose orders already live in Firestore
    if (firestoreMaskedLabels.has(masked.toLowerCase())) continue;
    const totalUsd = roundUsd(Math.max(0, Number(row.totalUsd) || 0));
    const orderCount = Math.max(1, Math.round(Number(row.orderCount) || 1));
    if (totalUsd <= 0) continue;
    const key = `srv_${masked.toLowerCase()}`;
    const existing = buckets.get(key);
    if (existing) {
      if (totalUsd > existing.totalUsd) {
        existing.totalUsd = totalUsd;
        existing.orderCount = Math.max(existing.orderCount, orderCount);
        existing.points = computeOrderPoints(existing.totalUsd);
      }
    } else {
      buckets.set(key, {
        maskedBuyer: masked,
        orderCount,
        totalUsd,
        points:
          typeof row.points === 'number' && Number.isFinite(row.points)
            ? Math.max(0, Math.round(row.points))
            : computeOrderPoints(totalUsd),
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.points - a.points || b.totalUsd - a.totalUsd || b.orderCount - a.orderCount)
    .slice(0, limitRows)
    .map((entry, idx) => ({
      rank: idx + 1,
      buyerKey: entry.buyerKey,
      maskedBuyer: entry.maskedBuyer,
      orderCount: entry.orderCount,
      totalUsd: entry.totalUsd,
      points: entry.points,
    }));
}
