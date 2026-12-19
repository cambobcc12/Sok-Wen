import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import type express from 'express';
import {
  canSafelyCancelExpiredPayment,
  createKhqrWebhookHandler,
  type KhqrManualReviewRecord,
  type KhqrOrderRecord,
  type KhqrOrderStore,
} from './khqrpay.ts';

const TEST_SECRET = 'whsec_test_secret_with-dash_and_underscore_98765';

function signPayload(raw: string, secret: string, timestampSeconds: number): string {
  const hmac = crypto.createHmac('sha256', secret).update(`${timestampSeconds}.${raw}`).digest('hex');
  return `t=${timestampSeconds},v1=${hmac}`;
}

class MemoryKhqrStore implements KhqrOrderStore {
  events = new Set<string>();
  orders = new Map<string, KhqrOrderRecord>();
  reviews: KhqrManualReviewRecord[] = [];
  failCommit = false;

  hasEvent(eventId: string): boolean {
    return this.events.has(eventId);
  }
  getOrderByReference(referenceId: string): KhqrOrderRecord | undefined {
    return this.orders.get(referenceId);
  }
  getOrderByPaymentId(paymentId: string): KhqrOrderRecord | undefined {
    for (const o of this.orders.values()) {
      if (o.paymentId === paymentId) return o;
    }
    return undefined;
  }
  saveOrder(order: KhqrOrderRecord): void {
    this.orders.set(order.referenceId, order);
  }
  listOrders(): KhqrOrderRecord[] {
    return Array.from(this.orders.values());
  }
  listManualReviews(): KhqrManualReviewRecord[] {
    return [...this.reviews];
  }
  async commitWebhookTransaction(tx: {
    eventId: string;
    order?: KhqrOrderRecord;
    manualReview?: KhqrManualReviewRecord;
  }): Promise<void> {
    if (this.failCommit) {
      throw new Error('simulated_db_failure');
    }
    this.events.add(tx.eventId);
    if (tx.order) this.orders.set(tx.order.referenceId, tx.order);
    if (tx.manualReview) this.reviews.push(tx.manualReview);
  }
}

function makeOrder(overrides?: Partial<KhqrOrderRecord>): KhqrOrderRecord {
  const now = new Date().toISOString();
  return {
    referenceId: 'SK-2048',
    paymentId: 'pay_live_001',
    attemptKey: 'SK-2048-attempt-1',
    expectedAmount: '16.88',
    expectedCurrency: 'USD',
    status: 'unpaid',
    livemode: true,
    createdAtIso: now,
    updatedAtIso: now,
    ...overrides,
  };
}

async function invokeWebhook(
  handler: express.RequestHandler,
  rawBody: Buffer | string,
  signatureHeader?: string,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  let statusCode = 200;
  let body: Record<string, unknown> = {};
  const headers: Record<string, string> = {};
  if (signatureHeader !== undefined) {
    headers['x-khqrpay-signature'] = signatureHeader;
  }

  const req = {
    body: Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8'),
    get: (name: string) => headers[name.toLowerCase()],
  } as unknown as express.Request;

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      body = payload;
      return this;
    },
    sendStatus(code: number) {
      statusCode = code;
      return this;
    },
  } as unknown as express.Response;

  await handler(req, res, () => {});
  // Flush setImmediate background fulfillment hooks
  await new Promise((r) => setImmediate(r));
  return { statusCode, body };
}

function makeEventPayload(overrides?: {
  id?: string;
  type?: string;
  livemode?: boolean;
  test?: boolean;
  payment?: Record<string, unknown>;
}): string {
  const nowIso = new Date().toISOString();
  return JSON.stringify({
    id: overrides?.id ?? 'evt_001',
    type: overrides?.type ?? 'payment.completed',
    livemode: overrides?.livemode ?? true,
    ...(overrides?.test ? { test: true } : {}),
    created: nowIso,
    data: {
      payment: {
        id: 'pay_live_001',
        status: 'paid',
        amount: '16.88',
        currency: 'USD',
        requested_amount: '16.88',
        requested_currency: 'USD',
        settlement_amount: '16.88',
        settlement_currency: 'USD',
        conversion_rate: null,
        reference_id: 'SK-2048',
        metadata: {},
        approved_at: nowIso,
        ...(overrides?.payment ?? {}),
      },
    },
  });
}

test('1. valid signature fulfills unpaid matching order once', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const paidCalls: string[] = [];
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
    onOrderPaid: (order) => {
      paidCalls.push(order.referenceId);
    },
  });

  const raw = makeEventPayload({ id: 'evt_valid_1' });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const res = await invokeWebhook(handler, raw, sig);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.fulfilled, true);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'paid');
  assert.deepEqual(paidCalls, ['SK-2048']);
});

test('2. tampered body returns 400 and does not fulfill', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const original = makeEventPayload();
  const sig = signPayload(original, TEST_SECRET, Math.floor(Date.now() / 1000));
  const tampered = original.replace('16.88', '0.01');
  const res = await invokeWebhook(handler, tampered, sig);

  assert.equal(res.statusCode, 400);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('3. missing signature header returns 400', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const res = await invokeWebhook(handler, makeEventPayload(), undefined);
  assert.equal(res.statusCode, 400);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('4. malformed signature header returns 400 without crashing', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const res = await invokeWebhook(handler, makeEventPayload(), 'not_a_valid_header');
  assert.equal(res.statusCode, 400);
});

test('5. unset or empty signing secret refuses every event with 400', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const raw = makeEventPayload();
  const sig = signPayload(raw, '', Math.floor(Date.now() / 1000));

  for (const emptySecret of ['', '   ']) {
    const handler = createKhqrWebhookHandler({
      store,
      getWebhookSecret: () => emptySecret,
      expectedLivemode: () => true,
    });
    const res = await invokeWebhook(handler, raw, sig);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('6. old timestamp (> 5 minutes past) returns 400', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload();
  const oldTs = Math.floor(Date.now() / 1000) - 305;
  const sig = signPayload(raw, TEST_SECRET, oldTs);
  const res = await invokeWebhook(handler, raw, sig);
  assert.equal(res.statusCode, 400);
});

test('7. timestamp more than 5 minutes ahead returns 400', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload();
  const futureTs = Math.floor(Date.now() / 1000) + 305;
  const sig = signPayload(raw, TEST_SECRET, futureTs);
  const res = await invokeWebhook(handler, raw, sig);
  assert.equal(res.statusCode, 400);
});

test('8. duplicate event id returns 200 without fulfilling twice', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  let count = 0;
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
    onOrderPaid: () => {
      count += 1;
    },
  });

  const raw = makeEventPayload({ id: 'evt_dup_1' });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const first = await invokeWebhook(handler, raw, sig);
  const second = await invokeWebhook(handler, raw, sig);

  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(second.body.duplicate, true);
  assert.equal(count, 1);
});

test('9. storage failure returns 500 so live delivery retries', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  store.failCommit = true;
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload({ id: 'evt_fail_1' });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const res = await invokeWebhook(handler, raw, sig);
  assert.equal(res.statusCode, 500);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('10. wrong mode (livemode false in production) returns 200 and fulfills nothing', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload({ id: 'evt_wrong_mode', livemode: false });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const res = await invokeWebhook(handler, raw, sig);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ignored, true);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('11. dashboard test event (test: true) returns 200 and fulfills nothing', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => false,
  });

  const raw = makeEventPayload({ id: 'evt_test_ping', livemode: false, test: true });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const res = await invokeWebhook(handler, raw, sig);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ignored, true);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'unpaid');
});

test('12. mismatched amount or payment id is flagged for manual review', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder({ referenceId: 'SK-AMT', paymentId: 'pay_amt_1', expectedAmount: '16.88' }));
  store.saveOrder(makeOrder({ referenceId: 'SK-PID', paymentId: 'pay_expected' }));
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const now = Math.floor(Date.now() / 1000);
  const badAmt = makeEventPayload({
    id: 'evt_bad_amt',
    payment: { id: 'pay_amt_1', reference_id: 'SK-AMT', amount: '1.00', requested_amount: '1.00' },
  });
  const r1 = await invokeWebhook(handler, badAmt, signPayload(badAmt, TEST_SECRET, now));
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.body.reviewFlagged, true);
  assert.equal(store.getOrderByReference('SK-AMT')?.status, 'unpaid');
  assert.equal(store.listManualReviews()[0]?.reason, 'amount_mismatch');

  const badPid = makeEventPayload({
    id: 'evt_bad_pid',
    payment: { id: 'pay_other_999', reference_id: 'SK-PID' },
  });
  const r2 = await invokeWebhook(handler, badPid, signPayload(badPid, TEST_SECRET, now));
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.body.reviewFlagged, true);
  assert.equal(store.getOrderByReference('SK-PID')?.status, 'unpaid');
  assert.equal(store.listManualReviews().some((r) => r.reason === 'payment_id_mismatch'), true);
});

test('13. second payment on already-paid order flags manual review', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder({ status: 'paid', paidPaymentId: 'pay_live_001' }));
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload({
    id: 'evt_second_pay',
    payment: { id: 'pay_live_002', reference_id: 'SK-2048' },
  });
  const sig = signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000));
  const res = await invokeWebhook(handler, raw, sig);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.reviewFlagged, true);
  assert.equal(store.getOrderByReference('SK-2048')?.paidPaymentId, 'pay_live_001');
  assert.equal(store.listManualReviews()[0]?.reason, 'second_payment');
});

test('14. cancelled or refunded order flags manual review without fulfilling', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder({ referenceId: 'SK-CAN', paymentId: 'pay_can', status: 'cancelled' }));
  store.saveOrder(makeOrder({ referenceId: 'SK-REF', paymentId: 'pay_ref', status: 'refunded' }));
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const now = Math.floor(Date.now() / 1000);
  const rawCan = makeEventPayload({
    id: 'evt_can',
    payment: { id: 'pay_can', reference_id: 'SK-CAN' },
  });
  const rCan = await invokeWebhook(handler, rawCan, signPayload(rawCan, TEST_SECRET, now));
  assert.equal(rCan.statusCode, 200);
  assert.equal(rCan.body.reviewFlagged, true);
  assert.equal(store.getOrderByReference('SK-CAN')?.status, 'cancelled');

  const rawRef = makeEventPayload({
    id: 'evt_ref',
    payment: { id: 'pay_ref', reference_id: 'SK-REF' },
  });
  const rRef = await invokeWebhook(handler, rawRef, signPayload(rawRef, TEST_SECRET, now));
  assert.equal(rRef.statusCode, 200);
  assert.equal(rRef.body.reviewFlagged, true);
  assert.equal(store.getOrderByReference('SK-REF')?.status, 'refunded');
});

test('15. late payment.completed after payment.expired fulfills matching order', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const now = Math.floor(Date.now() / 1000);
  const expiredRaw = makeEventPayload({
    id: 'evt_exp_first',
    type: 'payment.expired',
    payment: { id: 'pay_live_001', status: 'expired', reference_id: 'SK-2048' },
  });
  await invokeWebhook(handler, expiredRaw, signPayload(expiredRaw, TEST_SECRET, now));
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'expired');

  const lateRaw = makeEventPayload({
    id: 'evt_late_paid',
    type: 'payment.completed',
    payment: { id: 'pay_live_001', status: 'paid', reference_id: 'SK-2048', late: true },
  });
  const lateRes = await invokeWebhook(handler, lateRaw, signPayload(lateRaw, TEST_SECRET, now));
  assert.equal(lateRes.statusCode, 200);
  assert.equal(lateRes.body.fulfilled, true);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'paid');
  assert.equal(store.getOrderByReference('SK-2048')?.late, true);
});

test('16. payment.expired arriving after payment.completed leaves order paid', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(makeOrder());
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const now = Math.floor(Date.now() / 1000);
  const paidRaw = makeEventPayload({
    id: 'evt_paid_first',
    type: 'payment.completed',
    payment: { id: 'pay_live_001', status: 'paid', reference_id: 'SK-2048' },
  });
  await invokeWebhook(handler, paidRaw, signPayload(paidRaw, TEST_SECRET, now));
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'paid');

  const expRaw = makeEventPayload({
    id: 'evt_exp_after',
    type: 'payment.expired',
    payment: { id: 'pay_live_001', status: 'expired', reference_id: 'SK-2048' },
  });
  const expRes = await invokeWebhook(handler, expRaw, signPayload(expRaw, TEST_SECRET, now));
  assert.equal(expRes.statusCode, 200);
  assert.equal(store.getOrderByReference('SK-2048')?.status, 'paid');
});

test('converted payment compares requested_amount & requested_currency accurately', async () => {
  const store = new MemoryKhqrStore();
  store.saveOrder(
    makeOrder({ referenceId: 'SK-KHR', paymentId: 'pay_conv', expectedAmount: '5.00', expectedCurrency: 'USD' }),
  );
  const handler = createKhqrWebhookHandler({
    store,
    getWebhookSecret: () => TEST_SECRET,
    expectedLivemode: () => true,
  });

  const raw = makeEventPayload({
    id: 'evt_conv_1',
    payment: {
      id: 'pay_conv',
      reference_id: 'SK-KHR',
      amount: '20000',
      currency: 'KHR',
      requested_amount: '5.00',
      requested_currency: 'USD',
      settlement_amount: '20000',
      settlement_currency: 'KHR',
      conversion_rate: 4000,
    },
  });
  const res = await invokeWebhook(handler, raw, signPayload(raw, TEST_SECRET, Math.floor(Date.now() / 1000)));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.fulfilled, true);
  assert.equal(store.getOrderByReference('SK-KHR')?.status, 'paid');
});

test('canSafelyCancelExpiredPayment enforces 70 minute wait and no monitoring_gap', () => {
  const expiresAt = new Date('2026-12-19T10:00:00.000Z').toISOString();
  assert.equal(
    canSafelyCancelExpiredPayment(
      { status: 'expired', expires_at: expiresAt, monitoring_gap: false },
      Date.parse('2026-12-19T11:09:59.000Z'),
    ),
    false,
  );
  assert.equal(
    canSafelyCancelExpiredPayment(
      { status: 'expired', expires_at: expiresAt, monitoring_gap: false },
      Date.parse('2026-12-19T11:10:00.000Z'),
    ),
    true,
  );
  assert.equal(
    canSafelyCancelExpiredPayment(
      { status: 'expired', expires_at: expiresAt, monitoring_gap: true },
      Date.parse('2026-12-19T12:00:00.000Z'),
    ),
    false,
  );
});
