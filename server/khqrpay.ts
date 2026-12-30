import fs from 'fs';
import path from 'path';
import type express from 'express';
import KHQRPay, { KHQRPayError, webhooks, type Payment, type Usage } from 'khqrpay';
import { trimEntriesPreservingProtected } from './orderSecurity.ts';

export type KhqrOrderFulfillmentStatus =
  | 'unpaid'
  | 'scanned'
  | 'paid'
  | 'expired'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'held';

export interface KhqrManualReviewRecord {
  id: string;
  eventId: string;
  paymentId: string;
  referenceId: string;
  reason:
    | 'missing_order'
    | 'payment_id_mismatch'
    | 'amount_mismatch'
    | 'currency_mismatch'
    | 'second_payment'
    | 'order_not_payable';
  detail: string;
  createdAtIso: string;
  livemode: boolean;
  late?: boolean;
  monitoringGap?: boolean;
}

export interface KhqrOrderRecord {
  referenceId: string;
  paymentId: string;
  attemptKey: string;
  expectedAmount: string;
  expectedCurrency: 'USD' | 'KHR';
  status: KhqrOrderFulfillmentStatus;
  livemode: boolean;
  paidPaymentId?: string;
  paidAmount?: string;
  paidCurrency?: string;
  paidAtIso?: string;
  late?: boolean;
  monitoringGap?: boolean;
  expiresAtIso?: string;
  qrString?: string;
  checkoutUrl?: string;
  conversionRate?: number | null;
  settlementAmount?: string;
  settlementCurrency?: string;
  productTitle?: string;
  packageLabel?: string;
  playerId?: string;
  serverId?: string;
  telegramUsername?: string;
  verifiedName?: string;
  buyerName?: string;
  buyerEmail?: string;
  orderKind?: 'wallet_deposit' | 'topup';
  quantity?: number;
  fulfillmentQueued?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface KhqrWebhookPaymentPayload {
  id: string;
  status: 'pending' | 'scanned' | 'paid' | 'expired' | 'failed';
  amount: string;
  currency: 'USD' | 'KHR';
  requested_amount?: string | null;
  requested_currency?: 'USD' | 'KHR' | null;
  settlement_amount?: string;
  settlement_currency?: 'USD' | 'KHR';
  conversion_rate?: number | null;
  reference_id?: string | null;
  metadata?: Record<string, unknown> | null;
  approved_at?: string | null;
  late?: boolean;
  monitoring_gap?: boolean;
}

export interface KhqrWebhookEventPayload {
  id: string;
  type: 'payment.completed' | 'payment.scanned' | 'payment.expired' | 'payment.failed' | string;
  livemode: boolean;
  created: string;
  test?: boolean;
  data: {
    payment: KhqrWebhookPaymentPayload;
  };
}

export interface KhqrOrderStore {
  hasEvent(eventId: string): boolean;
  getOrderByReference(referenceId: string): KhqrOrderRecord | undefined;
  getOrderByPaymentId(paymentId: string): KhqrOrderRecord | undefined;
  saveOrder(order: KhqrOrderRecord): void;
  listOrders(): KhqrOrderRecord[];
  listManualReviews(): KhqrManualReviewRecord[];
  /**
   * Atomically record a processed webhook event ID together with any updated order
   * and/or manual review record. Throws on storage failure so the handler answers 5xx.
   */
  commitWebhookTransaction(tx: {
    eventId: string;
    order?: KhqrOrderRecord;
    manualReview?: KhqrManualReviewRecord;
  }): Promise<void>;
}

/**
 * Exact decimal comparison helper (converts USD to integer cents, KHR to integer riel)
 * to avoid floating-point rounding bugs when verifying paid totals.
 */
export function toMinorUnits(amount: string | number, currency: 'USD' | 'KHR'): bigint | null {
  const str = String(amount ?? '').trim();
  if (!str) return null;
  if (currency === 'KHR') {
    if (!/^\d+$/.test(str)) return null;
    return BigInt(str);
  }
  const match = str.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const dollars = BigInt(match[1]);
  const cents = BigInt((match[2] ?? '').padEnd(2, '0'));
  return dollars * 100n + cents;
}

export function formatKhqrAmount(amount: number | string, currency: 'USD' | 'KHR'): string | null {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (currency === 'KHR') {
    const rounded = Math.round(num);
    if (rounded < 1) return null;
    return String(rounded);
  }
  const cents = Math.round(num * 100);
  if (cents < 1) return null;
  return (cents / 100).toFixed(2);
}

export function buildKhqrImageUrl(qrString: string): string {
  return `https://khqrpay.dev/api/render/khqr/${encodeURIComponent(qrString)}.svg`;
}

export function getKhqrRuntimeConfig(): {
  secretKey: string;
  webhookSecret: string;
  mode: 'live' | 'test' | 'unconfigured';
  configured: boolean;
  webhookSecretConfigured: boolean;
  expectedLivemode: boolean;
} {
  const secretKey = process.env.KHQRPAY_SECRET_KEY?.trim() ?? '';
  const webhookSecret = process.env.KHQRPAY_WEBHOOK_SECRET?.trim() ?? '';
  const explicitMode = process.env.KHQRPAY_MODE?.trim().toLowerCase();

  let mode: 'live' | 'test' | 'unconfigured' = 'unconfigured';
  if (secretKey.startsWith('kp_live_')) {
    mode = 'live';
  } else if (secretKey.startsWith('kp_test_')) {
    mode = 'test';
  } else if (secretKey) {
    mode = explicitMode === 'test' ? 'test' : 'live';
  }

  // Requirement 7: in production require livemode === true; only in isolated test mode require false
  const isProd = process.env.NODE_ENV === 'production';
  const expectedLivemode = isProd ? true : mode !== 'test';

  return {
    secretKey,
    webhookSecret,
    mode,
    configured: Boolean(secretKey),
    webhookSecretConfigured: Boolean(webhookSecret),
    expectedLivemode,
  };
}

export function createKhqrClient(secretKey?: string): KHQRPay | null {
  const key = (secretKey ?? process.env.KHQRPAY_SECRET_KEY ?? '').trim();
  if (!key) return null;
  return new KHQRPay(key);
}

const RETRYABLE_CODES = new Set([
  'temporarily_unavailable',
  'payment_provider_error',
  'internal_error',
]);

export interface CreateOrderPaymentInput {
  referenceId: string;
  attemptNumber?: number;
  amount: number | string;
  currency?: 'USD' | 'KHR';
  metadata?: Record<string, string | number | boolean>;
  productTitle?: string;
  packageLabel?: string;
  playerId?: string;
  serverId?: string;
  telegramUsername?: string;
  verifiedName?: string;
  buyerName?: string;
  buyerEmail?: string;
  orderKind?: 'wallet_deposit' | 'topup';
  quantity?: number;
}

export interface CreateOrderPaymentResult {
  payment: Payment;
  qrImageUrl: string;
  orderRecord: KhqrOrderRecord;
}

/**
 * Server-side function (Deliverable 1):
 * Creates a KHQRPay payment for an order using an Idempotency-Key per checkout attempt,
 * saves the payment mapping BEFORE returning checkout_url / qr_string / expires_at,
 * and branches cleanly on KHQRPay error codes (never exposing secret keys).
 */
export async function createOrderKhqrPayment(
  input: CreateOrderPaymentInput,
  store: KhqrOrderStore,
  options?: { client?: KHQRPay },
): Promise<CreateOrderPaymentResult> {
  const client = options?.client ?? createKhqrClient();
  if (!client) {
    throw new Error('khqrpay_not_configured');
  }

  const referenceId = String(input.referenceId ?? '').trim().slice(0, 255);
  if (!referenceId) {
    throw new Error('invalid_reference_id');
  }

  const currency: 'USD' | 'KHR' =
    String(input.currency ?? 'USD').toUpperCase() === 'KHR' ? 'KHR' : 'USD';
  const formattedAmount = formatKhqrAmount(input.amount, currency);
  if (!formattedAmount) {
    throw new Error('invalid_amount');
  }

  const attemptNum = Math.max(1, Math.floor(Number(input.attemptNumber ?? 1)));
  const idempotencyKey = `${referenceId}-attempt-${attemptNum}`.slice(0, 255);

  const safeMetadata: Record<string, string | number | boolean> = {};
  if (input.metadata && typeof input.metadata === 'object') {
    let count = 0;
    for (const [k, v] of Object.entries(input.metadata)) {
      if (count >= 40) break;
      const cleanKey = String(k).slice(0, 64);
      if (typeof v === 'string') safeMetadata[cleanKey] = v.slice(0, 120);
      else if (typeof v === 'number' && Number.isFinite(v)) safeMetadata[cleanKey] = v;
      else if (typeof v === 'boolean') safeMetadata[cleanKey] = v;
      count += 1;
    }
  }

  let payment: Payment | null = null;
  let lastError: unknown;

  // Retry once on transient 500/502/503 with the SAME Idempotency-Key (per Requirement 10)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      payment = await client.payments.create(
        {
          amount: formattedAmount,
          currency,
          reference_id: referenceId,
          metadata: Object.keys(safeMetadata).length > 0 ? safeMetadata : undefined,
        },
        { idempotencyKey },
      );
      break;
    } catch (err) {
      lastError = err;
      if (err instanceof KHQRPayError) {
        // Long Retry-After (> 60s) means hour/day limit: fail fast instead of sleeping
        if (err.code === 'rate_limited') {
          throw err;
        }
        if (RETRYABLE_CODES.has(err.code) && attempt === 0) {
          const waitSec = Math.min(3, Math.max(1, err.retryAfter ?? 1));
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          continue;
        }
        throw err;
      }
      throw err;
    }
  }

  if (!payment) {
    throw lastError ?? new Error('payment_create_failed');
  }

  const nowIso = new Date().toISOString();
  const orderRecord: KhqrOrderRecord = {
    referenceId,
    paymentId: payment.id,
    attemptKey: idempotencyKey,
    expectedAmount: formattedAmount,
    expectedCurrency: currency,
    status: 'unpaid',
    livemode: Boolean(payment.livemode),
    expiresAtIso: payment.expires_at,
    qrString: payment.qr_string,
    checkoutUrl: payment.checkout_url,
    conversionRate: payment.conversion_rate ?? null,
    settlementAmount: payment.settlement_amount ?? payment.amount,
    settlementCurrency: payment.settlement_currency ?? payment.currency,
    productTitle: input.productTitle,
    packageLabel: input.packageLabel,
    playerId: input.playerId,
    serverId: input.serverId,
    telegramUsername: input.telegramUsername,
    verifiedName: input.verifiedName,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    orderKind: input.orderKind,
    quantity: input.quantity ?? 1,
    fulfillmentQueued: false,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.saveOrder(orderRecord);

  return {
    payment,
    qrImageUrl: buildKhqrImageUrl(payment.qr_string),
    orderRecord,
  };
}

/**
 * Requirement 8 helper: returns true ONLY when it is safe to perform an irreversible
 * action (cancel, refund, release one-off stock) on an expired payment:
 * >= 70 minutes past expires_at, status still expired, and no monitoring_gap.
 */
export function canSafelyCancelExpiredPayment(
  payment: { status: string; expires_at?: string | null; monitoring_gap?: boolean },
  nowMs = Date.now(),
): boolean {
  if (payment.status !== 'expired') return false;
  if (payment.monitoring_gap === true) return false;
  if (!payment.expires_at) return false;
  const expiresMs = Date.parse(payment.expires_at);
  if (!Number.isFinite(expiresMs)) return false;
  const SEVENTY_MINUTES_MS = 70 * 60 * 1000;
  return nowMs - expiresMs >= SEVENTY_MINUTES_MS;
}

export async function retrieveKhqrPayment(
  paymentId: string,
  client?: KHQRPay,
): Promise<Payment | null> {
  const sdk = client ?? createKhqrClient();
  if (!sdk) return null;
  return await sdk.payments.retrieve(paymentId);
}

export async function retrieveKhqrUsage(client?: KHQRPay): Promise<Usage | null> {
  const sdk = client ?? createKhqrClient();
  if (!sdk) return null;
  return await sdk.usage.retrieve();
}

export async function simulateKhqrPaymentStatus(
  paymentId: string,
  status: 'scanned' | 'paid' | 'expired' | 'failed',
  client?: KHQRPay,
): Promise<Payment> {
  const sdk = client ?? createKhqrClient();
  if (!sdk) throw new Error('khqrpay_not_configured');
  return await sdk.payments.simulate(paymentId, status);
}

export interface KhqrWebhookHandlerDeps {
  store: KhqrOrderStore;
  getWebhookSecret: () => string;
  /** true in production; false only in isolated test/staging mode */
  expectedLivemode: () => boolean;
  /** Called in the background after the webhook transaction commits */
  onOrderPaid?: (order: KhqrOrderRecord, payment: KhqrWebhookPaymentPayload) => void | Promise<void>;
  /** Optional clock override for deterministic tests */
  nowMs?: () => number;
}

export function verifyKhqrWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined | null,
  webhookSecret: string | undefined | null,
  toleranceSeconds = 300,
): KhqrWebhookEventPayload {
  // Requirement 2: refuse every event if signing secret is unset or empty
  const secret = typeof webhookSecret === 'string' ? webhookSecret.trim() : '';
  if (!secret) {
    throw new Error('webhook_secret_unset');
  }
  if (!signatureHeader || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    throw new Error('missing_signature_header');
  }
  const event = webhooks.constructEvent(rawBody, signatureHeader, secret, {
    toleranceSec: toleranceSeconds,
  });
  return event as unknown as KhqrWebhookEventPayload;
}

/**
 * Deliverable 2: Express webhook handler meeting Requirements 1 through 8.
 * MUST be mounted with express.raw({ type: 'application/json' }) BEFORE express.json().
 */
export function createKhqrWebhookHandler(deps: KhqrWebhookHandlerDeps): express.RequestHandler {
  return async (req, res) => {
    // Requirement 1: require raw bytes untouched by JSON parser
    const rawBody = req.body;
    if (!Buffer.isBuffer(rawBody) && !(rawBody instanceof Uint8Array) && typeof rawBody !== 'string') {
      res.status(400).json({ error: 'raw_body_required' });
      return;
    }

    const secret = deps.getWebhookSecret();
    const signatureHeader = req.get('X-KHQRPay-Signature') ?? req.get('x-khqrpay-signature');

    // Requirements 2 & 3: constant-time HMAC check, refuse empty secret, reject >5m timestamp drift
    let event: KhqrWebhookEventPayload;
    try {
      const normalizedRaw =
        rawBody instanceof Uint8Array && !Buffer.isBuffer(rawBody)
          ? Buffer.from(rawBody)
          : rawBody;
      event = verifyKhqrWebhookSignature(normalizedRaw, signatureHeader, secret, 300);
    } catch {
      res.status(400).json({ error: 'invalid_signature' });
      return;
    }

    if (!event || typeof event.id !== 'string' || !event.id.trim() || !event.data?.payment) {
      res.status(400).json({ error: 'invalid_event_payload' });
      return;
    }

    // Requirement 7: require matching livemode and ignore dashboard test events (test: true)
    const expectedLive = deps.expectedLivemode();
    if (event.test === true || event.livemode !== expectedLive) {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const payment = event.data.payment;

    // Ignore payment-link events that do not belong to our orders
    if (typeof payment.reference_id === 'string' && payment.reference_id.startsWith('link:')) {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    // Requirement 5: deduplicate strictly on event.id (never on payment.id)
    if (deps.store.hasEvent(event.id)) {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    const nowIso = new Date((deps.nowMs ?? Date.now)()).toISOString();
    const refId = typeof payment.reference_id === 'string' ? payment.reference_id.trim() : '';
    const existingOrder =
      (refId ? deps.store.getOrderByReference(refId) : undefined) ??
      deps.store.getOrderByPaymentId(payment.id);

    let updatedOrder: KhqrOrderRecord | undefined;
    let manualReview: KhqrManualReviewRecord | undefined;
    let shouldTriggerFulfillment = false;

    const makeReview = (
      reason: KhqrManualReviewRecord['reason'],
      detail: string,
    ): KhqrManualReviewRecord => ({
      id: `REV-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      eventId: event.id,
      paymentId: payment.id,
      referenceId: refId || existingOrder?.referenceId || 'unknown',
      reason,
      detail,
      createdAtIso: nowIso,
      livemode: Boolean(event.livemode),
      late: payment.late,
      monitoringGap: payment.monitoring_gap,
    });

    if (event.type === 'payment.completed') {
      // Requirement 6: fulfill ONLY on payment.completed with paid status
      if (payment.status !== 'paid') {
        manualReview = makeReview('order_not_payable', `Unexpected status "${payment.status}" on payment.completed`);
      } else if (!existingOrder) {
        manualReview = makeReview('missing_order', `No order found for reference_id="${refId}" or payment_id="${payment.id}"`);
      } else if (existingOrder.status === 'paid') {
        // Already paid: same payment is idempotent; a DIFFERENT payment is a second payment -> review
        if (existingOrder.paidPaymentId && existingOrder.paidPaymentId !== payment.id) {
          manualReview = makeReview(
            'second_payment',
            `Order ${existingOrder.referenceId} already paid by ${existingOrder.paidPaymentId}; received second payment ${payment.id}`,
          );
        }
      } else if (
        existingOrder.status === 'cancelled' ||
        existingOrder.status === 'refunded' ||
        existingOrder.status === 'held'
      ) {
        manualReview = makeReview(
          'order_not_payable',
          `Order ${existingOrder.referenceId} is in state "${existingOrder.status}" when payment ${payment.id} completed`,
        );
      } else if (existingOrder.paymentId !== payment.id) {
        manualReview = makeReview(
          'payment_id_mismatch',
          `Expected payment_id "${existingOrder.paymentId}" for order ${existingOrder.referenceId}, got "${payment.id}"`,
        );
      } else {
        // Compare against requested_amount / requested_currency when converted (both present)
        const hasRequested =
          payment.requested_amount !== null &&
          payment.requested_amount !== undefined &&
          payment.requested_currency !== null &&
          payment.requested_currency !== undefined;
        const paidCurrency = (hasRequested ? payment.requested_currency : payment.currency) as
          | 'USD'
          | 'KHR';
        const paidAmountStr = String(hasRequested ? payment.requested_amount : payment.amount);

        if (paidCurrency !== existingOrder.expectedCurrency) {
          manualReview = makeReview(
            'currency_mismatch',
            `Expected currency ${existingOrder.expectedCurrency}, got ${paidCurrency}`,
          );
        } else {
          const expectedMinor = toMinorUnits(
            existingOrder.expectedAmount,
            existingOrder.expectedCurrency,
          );
          const actualMinor = toMinorUnits(paidAmountStr, paidCurrency);
          if (expectedMinor === null || actualMinor === null || expectedMinor !== actualMinor) {
            manualReview = makeReview(
              'amount_mismatch',
              `Expected ${existingOrder.expectedAmount} ${existingOrder.expectedCurrency}, got ${paidAmountStr} ${paidCurrency}`,
            );
          } else {
            // Exact match! Works for normal payments AND late payments after expired (Req 8)
            updatedOrder = {
              ...existingOrder,
              status: 'paid',
              paidPaymentId: payment.id,
              paidAmount: payment.amount,
              paidCurrency: payment.currency,
              paidAtIso: payment.approved_at ?? nowIso,
              late: Boolean(payment.late),
              monitoringGap: Boolean(payment.monitoring_gap),
              fulfillmentQueued: true,
              updatedAtIso: nowIso,
            };
            shouldTriggerFulfillment = true;
          }
        }
      }
    } else if (event.type === 'payment.scanned') {
      // Never fulfill on payment.scanned; only update display state if still unpaid
      if (existingOrder && existingOrder.status === 'unpaid') {
        updatedOrder = {
          ...existingOrder,
          status: 'scanned',
          updatedAtIso: nowIso,
        };
      }
    } else if (event.type === 'payment.expired') {
      // Requirement 8: NEVER let payment.expired undo an order already marked paid
      if (existingOrder && existingOrder.status !== 'paid') {
        updatedOrder = {
          ...existingOrder,
          status: 'expired',
          monitoringGap: payment.monitoring_gap ?? existingOrder.monitoringGap,
          updatedAtIso: nowIso,
        };
      }
    } else if (event.type === 'payment.failed') {
      if (existingOrder && existingOrder.status !== 'paid') {
        updatedOrder = {
          ...existingOrder,
          status: 'failed',
          monitoringGap: payment.monitoring_gap ?? existingOrder.monitoringGap,
          updatedAtIso: nowIso,
        };
      }
    }

    // Requirement 4: commit unique event id and payment data together before answering 2xx;
    // return 5xx on storage failure so live deliveries can retry.
    try {
      await deps.store.commitWebhookTransaction({
        eventId: event.id,
        order: updatedOrder,
        manualReview,
      });
    } catch (err) {
      console.error('KHQRPay webhook storage commit failed:', err);
      res.status(500).json({ error: 'storage_failure' });
      return;
    }

    // Respond 2xx immediately (within 10s), then run fulfillment side-effects in background
    res.status(200).json({
      received: true,
      fulfilled: shouldTriggerFulfillment,
      reviewFlagged: Boolean(manualReview),
    });

    if (shouldTriggerFulfillment && updatedOrder && deps.onOrderPaid) {
      const committed = updatedOrder;
      setImmediate(() => {
        Promise.resolve(deps.onOrderPaid?.(committed, payment)).catch((err) => {
          console.error('Background KHQRPay fulfillment hook failed:', err);
        });
      });
    }
  };
}

// ── File-backed atomic JSON store (production persistence in .data/khqr-orders.json) ──
interface PersistedKhqrState {
  processedEvents: string[];
  orders: Record<string, KhqrOrderRecord>;
  manualReviews: KhqrManualReviewRecord[];
}

export class FileKhqrOrderStore implements KhqrOrderStore {
  private readonly filePath: string;
  private processedEvents = new Set<string>();
  private orders = new Map<string, KhqrOrderRecord>();
  private manualReviews: KhqrManualReviewRecord[] = [];

  constructor(dataDir: string) {
    this.filePath = path.resolve(dataDir, 'khqr-orders.json');
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedKhqrState>;
      if (Array.isArray(parsed.processedEvents)) {
        for (const id of parsed.processedEvents) {
          if (typeof id === 'string') this.processedEvents.add(id);
        }
      }
      if (parsed.orders && typeof parsed.orders === 'object') {
        for (const [k, v] of Object.entries(parsed.orders)) {
          if (v && typeof v.referenceId === 'string' && typeof v.paymentId === 'string') {
            this.orders.set(k, v);
          }
        }
      }
      if (Array.isArray(parsed.manualReviews)) {
        this.manualReviews = parsed.manualReviews.slice(-200);
      }
    } catch (err) {
      console.error('Could not load khqr-orders.json:', err);
    }
  }

  private persistAtomic(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const protectedOrders = trimEntriesPreservingProtected(
      Array.from(this.orders.entries()),
      500,
      (ord) => ord.status === 'paid' || ord.status === 'held' || ord.status === 'refunded',
    );
    const payload: PersistedKhqrState = {
      processedEvents: Array.from(this.processedEvents).slice(-2000),
      orders: Object.fromEntries(protectedOrders),
      manualReviews: this.manualReviews.slice(-200),
    };
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  hasEvent(eventId: string): boolean {
    return this.processedEvents.has(eventId);
  }

  getOrderByReference(referenceId: string): KhqrOrderRecord | undefined {
    return this.orders.get(referenceId);
  }

  getOrderByPaymentId(paymentId: string): KhqrOrderRecord | undefined {
    for (const order of this.orders.values()) {
      if (order.paymentId === paymentId) return order;
    }
    return undefined;
  }

  saveOrder(order: KhqrOrderRecord): void {
    this.orders.set(order.referenceId, order);
    this.persistAtomic();
  }

  listOrders(): KhqrOrderRecord[] {
    return Array.from(this.orders.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso),
    );
  }

  listManualReviews(): KhqrManualReviewRecord[] {
    return [...this.manualReviews].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  async commitWebhookTransaction(tx: {
    eventId: string;
    order?: KhqrOrderRecord;
    manualReview?: KhqrManualReviewRecord;
  }): Promise<void> {
    if (this.processedEvents.has(tx.eventId)) {
      return;
    }
    const prevOrder = tx.order ? this.orders.get(tx.order.referenceId) : undefined;
    const prevReviewsLen = this.manualReviews.length;

    this.processedEvents.add(tx.eventId);
    if (tx.order) {
      this.orders.set(tx.order.referenceId, tx.order);
    }
    if (tx.manualReview) {
      this.manualReviews.push(tx.manualReview);
    }

    try {
      this.persistAtomic();
    } catch (err) {
      // Roll back in-memory mutations if atomic write failed
      this.processedEvents.delete(tx.eventId);
      if (tx.order) {
        if (prevOrder) this.orders.set(tx.order.referenceId, prevOrder);
        else this.orders.delete(tx.order.referenceId);
      }
      this.manualReviews.length = prevReviewsLen;
      throw err;
    }
  }
}
