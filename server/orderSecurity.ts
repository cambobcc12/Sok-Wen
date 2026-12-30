import crypto from 'crypto';

/**
 * Pure, dependency-free anti-spam & purchase security primitives for Sakura TopUp.
 * Safe to unit-test with `node:test` without spinning up Express or touching disk.
 */

export interface RateCheckResult {
  allowed: boolean;
  retryAfterSec: number;
  banned?: boolean;
  remaining: number;
}

export interface SlidingWindowOptions {
  maxRequests: number;
  windowMs: number;
  /** Optional temporary ban triggered once a key hits `banThreshold` rejected bursts */
  banThreshold?: number;
  banDurationMs?: number;
  /** Maximum distinct keys retained after pruning expired entries */
  maxKeys?: number;
}

/**
 * Sliding-window rate limiter with expiry-first pruning (immune to IP-churn eviction)
 * and optional progressive temporary ban on repeated abuse.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly strikes = new Map<string, { count: number; lastAt: number }>();
  private readonly bannedUntil = new Map<string, number>();

  check(key: string, opts: SlidingWindowOptions, nowMs = Date.now()): RateCheckResult {
    const cleanKey = String(key || 'unknown').slice(0, 180);
    const maxKeys = opts.maxKeys ?? 5000;

    const banExp = this.bannedUntil.get(cleanKey);
    if (banExp && banExp > nowMs) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((banExp - nowMs) / 1000)),
        banned: true,
        remaining: 0,
      };
    }
    if (banExp && banExp <= nowMs) {
      this.bannedUntil.delete(cleanKey);
    }

    const existing = (this.hits.get(cleanKey) ?? []).filter((t) => nowMs - t < opts.windowMs);
    if (existing.length >= opts.maxRequests) {
      this.hits.set(cleanKey, existing);
      const oldestInWindow = existing[0] ?? nowMs;
      let retryAfterSec = Math.max(1, Math.ceil((opts.windowMs - (nowMs - oldestInWindow)) / 1000));
      let banned = false;

      if (opts.banThreshold && opts.banDurationMs) {
        const prev = this.strikes.get(cleanKey);
        const strikeCount =
          prev && nowMs - prev.lastAt < opts.windowMs * 2 ? prev.count + 1 : 1;
        this.strikes.set(cleanKey, { count: strikeCount, lastAt: nowMs });
        if (strikeCount >= opts.banThreshold) {
          this.bannedUntil.set(cleanKey, nowMs + opts.banDurationMs);
          this.strikes.delete(cleanKey);
          retryAfterSec = Math.max(1, Math.ceil(opts.banDurationMs / 1000));
          banned = true;
        }
      }

      return { allowed: false, retryAfterSec, banned, remaining: 0 };
    }

    existing.push(nowMs);
    this.hits.set(cleanKey, existing);

    if (this.hits.size > maxKeys) {
      this.prune(opts.windowMs, maxKeys, nowMs);
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, opts.maxRequests - existing.length),
    };
  }

  activeBanCount(nowMs = Date.now()): number {
    let count = 0;
    for (const [k, exp] of this.bannedUntil.entries()) {
      if (exp > nowMs) count += 1;
      else this.bannedUntil.delete(k);
    }
    return count;
  }

  private prune(windowMs: number, maxKeys: number, nowMs: number): void {
    // 1. Always evict expired windows first so active abusers can never flush themselves out
    for (const [k, arr] of this.hits.entries()) {
      const fresh = arr.filter((t) => nowMs - t < windowMs);
      if (fresh.length === 0) this.hits.delete(k);
      else this.hits.set(k, fresh);
    }
    for (const [k, exp] of this.bannedUntil.entries()) {
      if (exp <= nowMs) this.bannedUntil.delete(k);
    }
    for (const [k, st] of this.strikes.entries()) {
      if (nowMs - st.lastAt > windowMs * 3) this.strikes.delete(k);
    }
    // 2. If still over capacity, drop oldest non-banned keys first
    if (this.hits.size > maxKeys) {
      const excess = this.hits.size - maxKeys;
      let removed = 0;
      for (const k of this.hits.keys()) {
        if (removed >= excess) break;
        if (!this.bannedUntil.has(k)) {
          this.hits.delete(k);
          removed += 1;
        }
      }
    }
  }
}

/**
 * Blocks rapid duplicate order spam (same player/account + product + package within cooldown).
 */
export class DuplicateOrderGuard {
  private readonly seen = new Map<string, number>();

  static fingerprint(input: {
    playerId: string;
    productTitle?: string;
    productId?: string;
    packageLabel?: string;
    quantity?: number;
  }): string {
    const clean = (s: string | undefined) =>
      String(s ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
    return [
      clean(input.playerId),
      clean(input.productId || input.productTitle),
      clean(input.packageLabel),
      String(Math.max(1, Math.floor(Number(input.quantity ?? 1)))),
    ].join('|');
  }

  checkAndMark(
    fingerprint: string,
    cooldownMs: number,
    nowMs = Date.now(),
  ): { duplicate: boolean; retryAfterSec: number } {
    const key = fingerprint.slice(0, 260);
    const prev = this.seen.get(key);
    if (prev && nowMs - prev < cooldownMs) {
      return {
        duplicate: true,
        retryAfterSec: Math.max(1, Math.ceil((cooldownMs - (nowMs - prev)) / 1000)),
      };
    }
    this.seen.set(key, nowMs);
    if (this.seen.size > 4000) {
      for (const [k, ts] of this.seen.entries()) {
        if (nowMs - ts >= cooldownMs) this.seen.delete(k);
      }
    }
    return { duplicate: false, retryAfterSec: 0 };
  }
}

export interface SecurityEvent {
  atIso: string;
  route: string;
  reason: string;
  ipHash: string;
}

/**
 * Capped in-memory security event log (hashes IPs, stores zero PII or secrets).
 */
export class SecurityEventLog {
  private readonly events: SecurityEvent[] = [];
  private totalBlocked = 0;
  private readonly reasonCounts = new Map<string, number>();
  private readonly maxEvents: number;

  constructor(maxEvents = 120) {
    this.maxEvents = maxEvents;
  }

  static hashIp(ip: string): string {
    return crypto
      .createHash('sha256')
      .update(String(ip || 'unknown'))
      .digest('hex')
      .slice(0, 10);
  }

  record(route: string, reason: string, ip: string, nowMs = Date.now()): void {
    this.totalBlocked += 1;
    this.reasonCounts.set(reason, (this.reasonCounts.get(reason) ?? 0) + 1);
    this.events.push({
      atIso: new Date(nowMs).toISOString(),
      route: String(route).slice(0, 80),
      reason: String(reason).slice(0, 64),
      ipHash: SecurityEventLog.hashIp(ip),
    });
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }
  }

  snapshot() {
    const byReason: Record<string, number> = {};
    for (const [k, v] of this.reasonCounts.entries()) {
      byReason[k] = v;
    }
    return {
      totalBlocked: this.totalBlocked,
      byReason,
      recentEvents: [...this.events].reverse().slice(0, 40),
    };
  }
}

/**
 * Strips control, zero-width, and Unicode bidi override chars that spoof Telegram/UI text.
 */
export function sanitizeOrderText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Detects silent bot submissions that fill invisible honeypot form fields.
 */
export function hasHoneypotTrap(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false;
  for (const field of ['website', 'hp', '_gotcha', 'company_url']) {
    const v = body[field];
    if (typeof v === 'string' && v.trim().length > 0) return true;
  }
  return false;
}

/**
 * Validates Origin header against request Host / X-Forwarded-Host / APP_URL to stop
 * cross-site request forgery on state-changing API routes while preserving preview iframes.
 */
export function isAllowedSameOriginRequest(params: {
  origin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  appUrl?: string | null;
  isProduction: boolean;
}): boolean {
  const rawOrigin = String(params.origin ?? '').trim();
  // Requests without an Origin header are same-origin navigations or direct API clients
  if (!rawOrigin) return true;

  let originHost = '';
  try {
    originHost = new URL(rawOrigin).host.toLowerCase();
  } catch {
    return false;
  }
  if (!originHost) return false;

  const allowedHosts = new Set<string>();
  const addHost = (raw: string | null | undefined) => {
    const first = String(raw ?? '').split(',')[0]?.trim().toLowerCase();
    if (first) allowedHosts.add(first);
  };
  addHost(params.host);
  addHost(params.forwardedHost);
  if (params.appUrl) {
    try {
      allowedHosts.add(new URL(params.appUrl.trim()).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }

  if (allowedHosts.has(originHost)) return true;

  if (!params.isProduction) {
    const originHostname = originHost.split(':')[0];
    if (originHostname === 'localhost' || originHostname === '127.0.0.1') {
      return true;
    }
  }

  return false;
}

export interface OrderPricingCheckResult {
  ok: boolean;
  reason?: string;
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  quantity: number;
}

function roundUsd(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Strict server-side sanity verification for order pricing payloads.
 * Blocks negative/zero/NaN totals, absurd quantities, and unbacked huge discounts.
 */
export function validateOrderPricing(input: {
  subtotalUsd?: unknown;
  discountUsd?: unknown;
  totalUsd?: unknown;
  quantity?: unknown;
  promoCode?: unknown;
  minTotalUsd?: number;
}): OrderPricingCheckResult {
  const minTotal = input.minTotalUsd ?? 0.05;
  const rawQty = Number(input.quantity ?? 1);
  if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 20) {
    return { ok: false, reason: 'invalid_quantity', subtotalUsd: 0, discountUsd: 0, totalUsd: 0, quantity: 0 };
  }

  const rawTotal = Number(input.totalUsd);
  const rawSubtotal = input.subtotalUsd !== undefined ? Number(input.subtotalUsd) : rawTotal;
  const rawDiscount = input.discountUsd !== undefined ? Number(input.discountUsd) : 0;

  if (
    !Number.isFinite(rawSubtotal) ||
    !Number.isFinite(rawDiscount) ||
    !Number.isFinite(rawTotal) ||
    rawSubtotal < minTotal ||
    rawSubtotal > 5000 ||
    rawDiscount < 0 ||
    rawDiscount >= rawSubtotal ||
    rawTotal < minTotal ||
    rawTotal > 5000
  ) {
    return { ok: false, reason: 'invalid_amount_bounds', subtotalUsd: 0, discountUsd: 0, totalUsd: 0, quantity: rawQty };
  }

  if (Math.abs(rawTotal - (rawSubtotal - rawDiscount)) > 0.05) {
    return { ok: false, reason: 'amount_math_mismatch', subtotalUsd: 0, discountUsd: 0, totalUsd: 0, quantity: rawQty };
  }

  const hasPromo = typeof input.promoCode === 'string' && input.promoCode.trim().length > 0;
  // Without a promo code, discountUsd must be essentially zero
  if (!hasPromo && rawDiscount > 0.05) {
    return { ok: false, reason: 'discount_without_promo', subtotalUsd: 0, discountUsd: 0, totalUsd: 0, quantity: rawQty };
  }
  // Even with a promo code, never allow > 90% off
  if (rawDiscount > rawSubtotal * 0.901) {
    return { ok: false, reason: 'excessive_discount', subtotalUsd: 0, discountUsd: 0, totalUsd: 0, quantity: rawQty };
  }

  return {
    ok: true,
    subtotalUsd: roundUsd(rawSubtotal),
    discountUsd: roundUsd(rawDiscount),
    totalUsd: roundUsd(rawTotal),
    quantity: rawQty,
  };
}

/**
 * Flags obvious spam or phishing URLs injected into customer reviews or order fields.
 */
export function containsSpamUrl(text: string): boolean {
  return /(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/|bit\.ly\/|tinyurl\.com\/|discord\.gg\/)/i.test(
    text,
  );
}

export function isSuspiciousReviewContent(author: string, comment: string): {
  suspicious: boolean;
  reason?: string;
} {
  const cleanAuthor = sanitizeOrderText(author, 40);
  const cleanComment = sanitizeOrderText(comment, 280);
  if (cleanAuthor.length < 2 || cleanComment.length < 4) {
    return { suspicious: true, reason: 'too_short' };
  }
  if (containsSpamUrl(cleanComment) || containsSpamUrl(cleanAuthor)) {
    return { suspicious: true, reason: 'contains_url' };
  }
  // Block single-character flooding like "aaaaaaaaaaaa" or "1111111111"
  if (/(.)\1{9,}/.test(cleanComment)) {
    return { suspicious: true, reason: 'repeated_chars' };
  }
  return { suspicious: false };
}

/**
 * Trims a map to `maxEntries` while NEVER evicting protected entries (paid / completed orders)
 * ahead of disposable pending/unpaid/expired spam entries.
 */
export function trimEntriesPreservingProtected<T>(
  entries: Array<[string, T]>,
  maxEntries: number,
  isProtected: (value: T) => boolean,
): Array<[string, T]> {
  if (entries.length <= maxEntries) return entries;
  const protectedEntries: Array<[string, T]> = [];
  const disposableEntries: Array<[string, T]> = [];

  for (const pair of entries) {
    if (isProtected(pair[1])) {
      protectedEntries.push(pair);
    } else {
      disposableEntries.push(pair);
    }
  }

  // Keep all newest protected orders up to maxEntries; fill remaining budget with newest disposable entries
  const keptProtected = protectedEntries.slice(-maxEntries);
  const disposableBudget = Math.max(0, maxEntries - keptProtected.length);
  const keptDisposable = disposableBudget > 0 ? disposableEntries.slice(-disposableBudget) : [];

  const keepKeys = new Set<string>([
    ...keptProtected.map(([k]) => k),
    ...keptDisposable.map(([k]) => k),
  ]);

  return entries.filter(([k]) => keepKeys.has(k));
}

/**
 * Strips IPv6-mapped IPv4 prefixes (e.g. ::ffff:1.2.3.4) and control characters from client IPs.
 */
export function sanitizeClientIp(raw: unknown): string {
  const cleaned = String(raw ?? 'unknown')
    .replace(/^::ffff:/i, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 64);
  return cleaned || 'unknown';
}

/**
 * Detects dangerous prototype-pollution keys anywhere in an untrusted JSON payload.
 * Also guards against excessively deep nesting (DoS via JSON recursion).
 */
export function hasPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 8) return true;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasPrototypePollutionKey(item, depth + 1)) return true;
    }
    return false;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return true;
    }
    if (hasPrototypePollutionKey(obj[key], depth + 1)) return true;
  }
  return false;
}

/**
 * Detects high-confidence cyber-attack probes (SQLi, XSS, path traversal, SSRF,
 * scanner paths, and command injection) without false-positiving normal Khmer/English text.
 */
export function detectAttackPattern(rawInput: string, opts?: { checkScannerPath?: boolean }): string | null {
  const raw = String(rawInput ?? '').slice(0, 4000);
  if (!raw) return null;

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const sample = `${raw}\n${decoded}`;

  if (/\0|%00/.test(sample)) {
    return 'null_byte_probe';
  }
  if (opts?.checkScannerPath) {
    if (/(?:^|\/)(?:\.env|\.git|\.htaccess|\.htpasswd|wp-admin|wp-login\.php|phpmyadmin|xmlrpc\.php|actuator|cgi-bin|shell\.php|config\.php)(?:[/?#]|$)/i.test(sample)) {
      return 'scanner_probe';
    }
  }
  if (/(?:\.\.\/|\.\.\\|\/etc\/passwd|\/etc\/shadow|windows\\system32|boot\.ini)/i.test(sample)) {
    return 'path_traversal';
  }
  if (/(?:169\.254\.169\.254|metadata\.google\.internal|file:\/\/\/|gopher:\/\/)/i.test(sample)) {
    return 'ssrf_probe';
  }
  if (/(?:<\s*script\b|javascript\s*:|vbscript\s*:|\bon(?:error|load|click|mouseover|focus)\s*=|<\s*iframe\b|document\.cookie)/i.test(sample)) {
    return 'xss_probe';
  }
  if (/(?:\bunion\s+(?:all\s+)?select\b|;\s*drop\s+table\b|;\s*delete\s+from\b|'\s*or\s+['"]?1['"]?\s*=\s*['"]?1\b|\bwaitfor\s+delay\b|\bsleep\s*\(\s*\d+\s*\)|\bxp_cmdshell\b)/i.test(sample)) {
    return 'sql_injection';
  }
  if (/(?:;\s*(?:cat|ls|id|whoami|curl|wget|bash|sh|nc)\s+|`[^`]*(?:cat|id|whoami|curl|wget|sh)[^`]*`|\$\(\s*(?:cat|id|whoami|curl|wget|bash|sh)\b)/i.test(sample)) {
    return 'cmd_injection';
  }
  return null;
}

/**
 * Classifies whether a payment/order record is strictly a Sakura Wallet deposit
 * (as opposed to a game/app/boost Top-Up purchase).
 */
export function isWalletDepositDraft(input: {
  referenceId?: string | null;
  orderKind?: string | null;
  productTitle?: string | null;
}): boolean {
  if (input.orderKind === 'wallet_deposit') return true;
  const ref = String(input.referenceId ?? '').trim().toUpperCase();
  if (ref.startsWith('WAL-')) return true;
  const title = String(input.productTitle ?? '').trim().toLowerCase();
  if (title === 'sakura wallet deposit' || title === 'wallet deposit') return true;
  return false;
}

/**
 * Deduplicates and rate-limits outgoing Telegram admin security alerts so attackers
 * cannot spam or exhaust Telegram Bot API quotas by triggering repeated blocks.
 */
export class TelegramSecurityAlertCooldown {
  private readonly lastByKey = new Map<string, number>();
  private readonly sentTimestamps: number[] = [];

  shouldSend(
    key: string,
    opts?: { cooldownMs?: number; maxPerMinute?: number },
    nowMs = Date.now(),
  ): boolean {
    const cooldownMs = opts?.cooldownMs ?? 90 * 1000;
    const maxPerMinute = opts?.maxPerMinute ?? 12;

    const cleanKey = key.slice(0, 180);
    const prev = this.lastByKey.get(cleanKey);
    if (prev && nowMs - prev < cooldownMs) {
      return false;
    }

    while (this.sentTimestamps.length > 0 && nowMs - this.sentTimestamps[0] >= 60 * 1000) {
      this.sentTimestamps.shift();
    }
    if (this.sentTimestamps.length >= maxPerMinute) {
      return false;
    }

    this.lastByKey.set(cleanKey, nowMs);
    this.sentTimestamps.push(nowMs);

    if (this.lastByKey.size > 1000) {
      for (const [k, ts] of this.lastByKey.entries()) {
        if (nowMs - ts >= cooldownMs) this.lastByKey.delete(k);
      }
    }
    return true;
  }
}

