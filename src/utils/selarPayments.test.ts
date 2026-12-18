import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  DEFAULT_CREDIT_PACKS,
  applyVerifiedSelarSettlement,
  buildSelarCheckoutUrl,
  buildSelarGmailAppsScript,
  computeUserVerifiedPurchasedCredits,
  createEmptySelarStore,
  evaluateSelarSettlement,
  findMatchingPendingOrderForWebhook,
  findReusableSelarOrder,
  listAllSelarOrdersForAdmin,
  matchSelarPack,
  parseSelarGmailReceipt,
  parseSelarWebhookPayload,
  resolveAuthoritativePack,
  resolveSelarEnvConfig,
  submitSelarReceiptClaim,
  tryClaimUnassignedVerifiedSelarOrder,
  validateSelarProductUrl,
  verifySelarWebhookAuth,
  type StoredSelarOrderRecord,
} from './selarPayments';

function makeOrder(overrides: Partial<StoredSelarOrderRecord> = {}): StoredSelarOrderRecord {
  const now = '2026-06-01T12:00:00.000Z';
  return {
    clientReference: 'MP-TEST-001',
    userId: 'user-1',
    userEmail: 'student@medpilot.app',
    packId: DEFAULT_CREDIT_PACKS[1].id,
    packCode: 'standard',
    packName: 'Standard',
    credits: 50,
    amountGhs: 50,
    amountPesewas: 5000,
    paidAmountPesewas: null,
    currency: 'GHS',
    status: 'initiated',
    mode: 'live',
    provider: 'selar',
    selarOrderId: null,
    selarTransactionRef: null,
    failureReason: null,
    creditsAwarded: false,
    creditedAt: null,
    checkoutUrl: 'https://selar.co/medpilot-standard?add_to_cart=1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('DEFAULT_CREDIT_PACKS uses Basic 10 GHS, Standard 50 GHS, and Premium 100 GHS', () => {
  const basic = resolveAuthoritativePack({ packCode: 'basic' });
  const standard = resolveAuthoritativePack({ packCode: 'standard' });
  const premium = resolveAuthoritativePack({ packCode: 'premium' });
  assert.equal(basic?.price, 10);
  assert.equal(basic?.pricePesewas, 1000);
  assert.equal(basic?.credits, 5);

  assert.equal(standard?.price, 50);
  assert.equal(standard?.pricePesewas, 5000);
  assert.equal(standard?.credits, 50);

  assert.equal(premium?.price, 100);
  assert.equal(premium?.pricePesewas, 10000);
  assert.equal(premium?.credits, 300);
});

test('resolveSelarEnvConfig supports Selar Free Plan live mode without requiring custom webhook secret', () => {
  const freePlanLive = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.co/mp-basic',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.co/mp-premium',
  });
  assert.equal(freePlanLive.mode, 'live');
  assert.equal(freePlanLive.liveConfigured, true);
  assert.equal(freePlanLive.webhookSecretConfigured, false);
  assert.deepEqual(freePlanLive.missingRequirements, []);

  const unsafeDomain = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://evil.example.com/mp-basic',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.co/mp-premium',
  });
  assert.equal(unsafeDomain.mode, 'test');
  assert.equal(unsafeDomain.liveConfigured, false);
  assert.equal(validateSelarProductUrl('http://selar.co/mp-basic'), '');

  const liveWithWebhook = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.co/mp-basic/',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.com/mp-premium',
    SELAR_WEBHOOK_SECRET: 'sec_live_123',
  });
  assert.equal(liveWithWebhook.mode, 'live');
  assert.equal(liveWithWebhook.webhookSecretConfigured, true);
  assert.equal(liveWithWebhook.productUrls.basic, 'https://selar.com/mp-basic');
});

test('buildSelarCheckoutUrl canonicalizes selar.co -> selar.com and supports lite checkout without add_to_cart', () => {
  const url = buildSelarCheckoutUrl({
    productUrl: 'https://selar.co/medpilot-standard',
    customerEmail: 'ama.mensah@pharmacy.edu.gh',
    customerName: 'Ama Mensah',
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://selar.com');
  assert.equal(parsed.pathname, '/medpilot-standard');
  assert.equal(parsed.searchParams.get('add_to_cart'), '1');
  assert.equal(parsed.searchParams.get('email'), 'ama.mensah@pharmacy.edu.gh');
  assert.equal(parsed.searchParams.get('fullname'), 'Ama Mensah');

  const liteUrl = buildSelarCheckoutUrl({
    productUrl: 'https://selar.co/medpilot-standard',
    customerEmail: 'ama.mensah@pharmacy.edu.gh',
    customerName: 'Ama Mensah',
    includeAddToCart: false,
  });
  const liteParsed = new URL(liteUrl);
  assert.equal(liteParsed.origin, 'https://selar.com');
  assert.equal(liteParsed.searchParams.has('add_to_cart'), false);
  assert.equal(liteParsed.searchParams.get('email'), 'ama.mensah@pharmacy.edu.gh');
});

test('verifySelarWebhookAuth validates HMAC-SHA256 raw bodies and header secret fail-closed', () => {
  const secret = 'selar_super_secret_987';
  const payload = JSON.stringify({ event: 'new_sale', data: { id: 'ORD-1' } });
  const validHmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: secret,
      rawBody: Buffer.from(payload, 'utf8'),
      headers: { 'x-selar-signature': `sha256=${validHmac}` },
    }).authorized,
    true,
  );

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: secret,
      rawBody: Buffer.from(payload, 'utf8'),
      headers: { 'x-selar-signature': 'tampered' },
    }).authorized,
    false,
  );

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: secret,
      rawBody: Buffer.from(payload, 'utf8'),
      headers: { 'x-selar-webhook-secret': secret },
    }).authorized,
    true,
  );

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: secret,
      rawBody: Buffer.from(payload, 'utf8'),
      headers: { authorization: `Bearer ${secret}` },
    }).authorized,
    true,
  );

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: secret,
      rawBody: Buffer.from(payload, 'utf8'),
      headers: {},
    }).authorized,
    false,
  );

  assert.equal(
    verifySelarWebhookAuth({
      webhookSecret: '',
      rawBody: Buffer.from(payload, 'utf8'),
      headers: { 'x-selar-webhook-secret': 'anything' },
    }).authorized,
    false,
  );
});

test('parseSelarWebhookPayload and matchSelarPack parse Selar sale webhooks accurately', () => {
  const cfg = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.co/mp-basic',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.co/mp-premium',
    SELAR_WEBHOOK_SECRET: 'sec_123',
  });

  const parsed = parseSelarWebhookPayload({
    event: 'new_sale',
    data: {
      order_id: 'SLR-998877',
      transaction_reference: 'TX-4455',
      payment: { status: 'successful', amount_paid: 50, currency: 'GHS' },
      customer: { email: 'STUDENT@MedPilot.app', fullname: 'Kwame Boateng' },
      product: { id: 'prod_1', name: 'Med Pilot AI Standard Pack', slug: 'mp-standard' },
    },
  });

  assert.equal(parsed.providerStatus, 'paid');
  assert.equal(parsed.selarOrderId, 'SLR-998877');
  assert.equal(parsed.buyerEmail, 'student@medpilot.app');
  assert.equal(parsed.amountMajor, 50);
  assert.equal(parsed.currency, 'GHS');

  const pack = matchSelarPack(parsed, cfg);
  assert.equal(pack?.code, 'standard');
  assert.equal(pack?.credits, 50);
});

test('evaluateSelarSettlement blocks failed, cancelled, refunded, currency mismatch, underpayment, and replay', () => {
  const order = makeOrder();

  assert.equal(evaluateSelarSettlement({ order, providerStatus: 'failed' }).shouldCredit, false);
  assert.equal(evaluateSelarSettlement({ order, providerStatus: 'cancelled' }).shouldCredit, false);
  assert.equal(evaluateSelarSettlement({ order, providerStatus: 'refunded' }).shouldCredit, false);

  const underpaid = evaluateSelarSettlement({
    order,
    providerStatus: 'paid',
    paidAmountMajor: 10,
    currency: 'GHS',
  });
  assert.equal(underpaid.shouldCredit, false);
  assert.equal(underpaid.nextStatus, 'failed');

  const wrongCurrency = evaluateSelarSettlement({
    order,
    providerStatus: 'paid',
    paidAmountMajor: 50,
    currency: 'NGN',
  });
  assert.equal(wrongCurrency.shouldCredit, false);
  assert.equal(wrongCurrency.nextStatus, 'failed');

  const paidDecision = evaluateSelarSettlement({
    order,
    providerStatus: 'paid',
    paidAmountMajor: 50,
    currency: 'GHS',
  });
  assert.equal(paidDecision.shouldCredit, true);
  assert.equal(paidDecision.nextStatus, 'paid');

  // Settle once, then verify duplicate settlement & duplicate Selar order ID cannot credit twice
  let store = createEmptySelarStore();
  store.orders[order.clientReference] = order;
  const first = applyVerifiedSelarSettlement(store, order.clientReference, paidDecision, {
    selarOrderId: 'SLR-1001',
    nowIso: '2026-06-01T12:01:00.000Z',
  });
  store = first.store;
  assert.equal(first.creditsAdded, 50);
  assert.equal(computeUserVerifiedPurchasedCredits(store, 'user-1', 'student@medpilot.app'), 50);

  // Re-evaluating the same order returns 0 extra credits
  const repeat = evaluateSelarSettlement({
    order: store.orders[order.clientReference],
    providerStatus: 'paid',
    paidAmountMajor: 50,
    currency: 'GHS',
  });
  assert.equal(repeat.shouldCredit, false);
  assert.equal(repeat.alreadyCredited, true);

  // Attempting to reuse the same Selar order ID on another reference is blocked
  const order2 = makeOrder({ clientReference: 'MP-TEST-002' });
  store.orders[order2.clientReference] = order2;
  const second = applyVerifiedSelarSettlement(
    store,
    order2.clientReference,
    evaluateSelarSettlement({
      order: order2,
      providerStatus: 'paid',
      paidAmountMajor: 50,
      currency: 'GHS',
    }),
    { selarOrderId: 'SLR-1001' },
  );
  assert.equal(second.creditsAdded, 0);
  assert.equal(second.order.status, 'failed');
  assert.equal(computeUserVerifiedPurchasedCredits(second.store, 'user-1', 'student@medpilot.app'), 50);
});

test('submitSelarReceiptClaim records Free-Plan receipt claims with zero self-crediting and blocks duplicate receipts', () => {
  let store = createEmptySelarStore();
  const order1 = makeOrder({ clientReference: 'MP-FREE-001', status: 'initiated' });
  const order2 = makeOrder({ clientReference: 'MP-FREE-002', status: 'initiated', userId: 'user-2', userEmail: 'other@medpilot.app' });
  store.orders[order1.clientReference] = order1;
  store.orders[order2.clientReference] = order2;

  const claimed = submitSelarReceiptClaim(store, {
    clientReference: 'MP-FREE-001',
    selarOrderId: 'SLR-901234',
    receiptNote: 'Paid via MTN MoMo',
    nowIso: '2026-06-01T12:05:00.000Z',
  });
  store = claimed.store;

  // Claiming a receipt NEVER awards credits before Admin verification
  assert.equal(claimed.order.status, 'pending');
  assert.equal(claimed.order.creditsAwarded, false);
  assert.equal(computeUserVerifiedPurchasedCredits(store, 'user-1', 'student@medpilot.app'), 0);

  // Same receipt cannot be submitted on a second order
  assert.throws(() => {
    submitSelarReceiptClaim(store, {
      clientReference: 'MP-FREE-002',
      selarOrderId: 'slr-901234',
    });
  }, /already been used/i);

  const adminView = listAllSelarOrdersForAdmin(store);
  assert.equal(adminView.orders[0].clientReference, 'MP-FREE-001');
  assert.equal(adminView.pendingCount, 2);
  assert.equal(adminView.paidCount, 0);

  // Admin approves after confirming sale in Selar dashboard -> credits unlock
  const approveDecision = evaluateSelarSettlement({
    order: store.orders['MP-FREE-001'],
    providerStatus: 'paid',
    paidAmountMajor: 50,
    currency: 'GHS',
  });
  const settled = applyVerifiedSelarSettlement(store, 'MP-FREE-001', approveDecision, {
    selarOrderId: 'SLR-901234',
    verifiedBy: 'anthonyteslajnr@gmail.com',
  });
  assert.equal(settled.creditsAdded, 50);
  assert.equal(computeUserVerifiedPurchasedCredits(settled.store, 'user-1', 'student@medpilot.app'), 50);
  assert.equal(listAllSelarOrdersForAdmin(settled.store).totalRevenueGhs, 50);
});

test('findReusableSelarOrder & findMatchingPendingOrderForWebhook prevent duplicate checkouts and link email buyers', () => {
  let store = createEmptySelarStore();
  const recentOrder = makeOrder({ createdAt: new Date('2026-06-01T12:00:00.000Z').toISOString() });
  store.orders[recentOrder.clientReference] = recentOrder;
  store.idempotencyIndex['user-1:idem-abc'] = recentOrder.clientReference;
  store.emailAliases['student@medpilot.app'] = 'user-1';

  const reused = findReusableSelarOrder(store, {
    userId: 'user-1',
    packCode: 'standard',
    nowMs: Date.parse('2026-06-01T12:00:45.000Z'),
  });
  assert.equal(reused?.clientReference, 'MP-TEST-001');

  const matched = findMatchingPendingOrderForWebhook(store, {
    buyerEmail: 'student@medpilot.app',
    packCode: 'standard',
    nowMs: Date.parse('2026-06-01T12:05:00.000Z'),
  });
  assert.equal(matched?.clientReference, 'MP-TEST-001');
});

test('parseSelarGmailReceipt extracts Selar sale details from plain text & HTML receipts cleanly', () => {
  const cfg = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.com/6569tr9961',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.co/mp-premium',
    SELAR_WEBHOOK_SECRET: 'sec_gmail_123',
  });

  const plainParsed = parseSelarGmailReceipt({
    messageId: 'msg_001',
    subject: 'You made a sale! New Sale: Med Pilot Basic Pack',
    from: 'Selar <receipts@selar.co>',
    textBody: [
      'Great news! You just made a sale.',
      'Product: Med Pilot AI Basic Pack',
      'Order ID: SELAR-883322',
      'Customer Name: Anthony Tesla',
      'Customer Email: BUYBESTTRAFFIC@gmail.com',
      'Amount Paid: GH₵10.00',
    ].join('\n'),
  });

  assert.equal(plainParsed.isSelarSaleReceipt, true);
  assert.equal(plainParsed.providerStatus, 'paid');
  assert.equal(plainParsed.selarOrderId, 'SELAR-883322');
  assert.equal(plainParsed.buyerEmail, 'buybesttraffic@gmail.com');
  assert.equal(plainParsed.buyerName, 'Anthony Tesla');
  assert.equal(plainParsed.amountMajor, 10);
  assert.equal(plainParsed.currency, 'GHS');

  const pack = matchSelarPack(plainParsed, cfg);
  assert.equal(pack?.code, 'basic');
  assert.equal(pack?.credits, 5);

  const htmlParsed = parseSelarGmailReceipt({
    messageId: 'msg_002',
    subject: 'New Sale: Standard',
    from: 'receipts@selar.com',
    htmlBody: `
      <p>Order #: <strong>#SLR-445500</strong></p>
      <p>Buyer Email: kwame.boateng@knust.edu.gh</p>
      <p>Amount: <b>GHS 50.00</b></p>
      <a href="https://selar.co/mp-standard">View Product</a>
    `,
  });

  assert.equal(htmlParsed.isSelarSaleReceipt, true);
  assert.equal(htmlParsed.selarOrderId, 'SLR-445500');
  assert.equal(htmlParsed.buyerEmail, 'kwame.boateng@knust.edu.gh');
  assert.equal(htmlParsed.productSlug, 'mp-standard');
  assert.equal(htmlParsed.amountMajor, 50);
  assert.equal(matchSelarPack(htmlParsed, cfg)?.code, 'standard');

  const nonSale = parseSelarGmailReceipt({
    messageId: 'msg_003',
    subject: 'Your weekly Selar payout has been processed',
    from: 'support@selar.co',
    textBody: 'Your payout of GHS 100.00 is on the way.',
  });
  assert.equal(nonSale.isSelarSaleReceipt, false);

  const refundMail = parseSelarGmailReceipt({
    messageId: 'msg_004',
    subject: 'Refund processed for Order #SLR-999111',
    from: 'receipts@selar.co',
    textBody: 'Customer Email: buyer@example.com\nAmount: GHS 50.00',
  });
  assert.equal(refundMail.providerStatus, 'refunded');
});

test('tryClaimUnassignedVerifiedSelarOrder lets a signed-in buyer claim their Gmail-synced cross-email purchase once', () => {
  let store = createEmptySelarStore();
  const gmailVerifiedOrder = makeOrder({
    clientReference: 'MPGM-100',
    userId: 'email:buybesttraffic@gmail.com',
    userEmail: 'buybesttraffic@gmail.com',
    packCode: 'basic',
    packName: 'Basic',
    credits: 5,
    amountGhs: 10,
    amountPesewas: 1000,
    selarOrderId: 'SELAR-883322',
    verifiedBy: 'gmail-auto-sync',
  });
  store.orders[gmailVerifiedOrder.clientReference] = gmailVerifiedOrder;
  const settled = applyVerifiedSelarSettlement(
    store,
    'MPGM-100',
    evaluateSelarSettlement({
      order: gmailVerifiedOrder,
      providerStatus: 'paid',
      paidAmountMajor: 10,
      currency: 'GHS',
    }),
    { selarOrderId: 'SELAR-883322', verifiedBy: 'gmail-auto-sync' },
  );
  store = settled.store;

  const claimed = tryClaimUnassignedVerifiedSelarOrder(store, {
    selarOrderId: 'selar-883322',
    claimingUserId: 'uid-anthony',
    claimingUserEmail: 'anthonyteslajnr@gmail.com',
  });
  assert.equal(claimed.status, 'claimed');
  if (claimed.status === 'claimed') {
    assert.equal(
      computeUserVerifiedPurchasedCredits(claimed.store, 'uid-anthony', 'anthonyteslajnr@gmail.com'),
      5,
    );
    // Another user cannot steal the now-owned order
    const thiefAttempt = tryClaimUnassignedVerifiedSelarOrder(claimed.store, {
      selarOrderId: 'SELAR-883322',
      claimingUserId: 'uid-attacker',
      claimingUserEmail: 'attacker@example.com',
    });
    assert.equal(thiefAttempt.status, 'conflict');
  }
});

test('buildSelarGmailAppsScript emits valid JS with zero `*` tokens, sanitizes preview hosts, and handles locks/retries/idle safely', async () => {
  const vm = await import('node:vm');
  const fromPreview = buildSelarGmailAppsScript(
    'https://ais-dev-kvey4ccttobctzd4xncdmx-68265783693.europe-west2.run.app/api/payments/selar/gmail-sync',
  );
  assert.doesNotThrow(() => new vm.Script(fromPreview));
  assert.equal(fromPreview.includes('*'), false);
  assert.match(fromPreview, /https:\/\/med-pilot-ai\.ai\.studio\/api\/payments\/selar\/gmail-sync/);
  assert.equal(fromPreview.includes('ais-dev-'), false);
  assert.match(fromPreview, /PASTE_YOUR_SELAR_WEBHOOK_SECRET_HERE/);
  assert.match(fromPreview, /syncSelarReceiptsToMedPilot/);
  assert.match(fromPreview, /LockService\.getScriptLock/);
  assert.match(fromPreview, /withGmailRetry_/);
  assert.match(fromPreview, /MAX_RUNTIME_MS = 240000/);
  assert.equal(fromPreview.includes('payaza'), false);

  // Execute the generated Apps Script inside node:vm with mocked Google services
  let labelLookups = 0;
  let searchAttempts = 0;
  let lockReleased = false;
  let labeledCount = 0;

  const sandbox: Record<string, unknown> = {
    Logger: { log: () => {} },
    Utilities: { sleep: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k === 'SELAR_WEBHOOK_SECRET' ? 'sec_live_test' : null),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {
          lockReleased = true;
        },
      }),
    },
    GmailApp: {
      getUserLabelByName: () => {
        labelLookups += 1;
        return { name: 'MedPilot-Synced' };
      },
      createLabel: () => ({ name: 'MedPilot-Synced' }),
      search: () => {
        searchAttempts += 1;
        if (searchAttempts === 1) {
          throw new Error("We're sorry, a server error occurred. Please wait a bit and try again.");
        }
        return [];
      },
    },
    UrlFetchApp: {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({ received: true }),
      }),
    },
  };

  vm.runInNewContext(fromPreview + '\nsyncSelarReceiptsToMedPilot();', sandbox);
  assert.equal(searchAttempts, 2);
  assert.equal(labelLookups, 0); // Idle run skips label RPC completely
  assert.equal(lockReleased, true);

  // Also test active thread sync labels thread and releases lock
  lockReleased = false;
  let fetchCalled = 0;
  sandbox.GmailApp = {
    getUserLabelByName: () => {
      labelLookups += 1;
      return { name: 'MedPilot-Synced' };
    },
    createLabel: () => ({ name: 'MedPilot-Synced' }),
    search: () => [
      {
        getMessages: () => [
          {
            getId: () => 'msg-1',
            getPlainBody: () => 'Amount Paid: GHS 10.00',
            getBody: () => '<p>Amount Paid: GHS 10.00</p>',
            getSubject: () => 'You made a sale!',
            getFrom: () => 'receipts@selar.com',
            getTo: () => 'merchant@gmail.com',
            getDate: () => new Date('2026-12-13T12:00:00Z'),
          },
        ],
        addLabel: () => {
          labeledCount += 1;
        },
      },
    ],
  };
  sandbox.UrlFetchApp = {
    fetch: () => {
      fetchCalled += 1;
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({ received: true, creditsAdded: 5 }),
      };
    },
  };
  vm.runInNewContext(fromPreview + '\nsyncSelarReceiptsToMedPilot();', sandbox);
  assert.equal(fetchCalled, 1);
  assert.equal(labeledCount, 1);
  assert.equal(labelLookups, 1);
  assert.equal(lockReleased, true);
});

test('parseSelarGmailReceipt skips asset links to extract product slug and findMatchingPendingOrderForWebhook matches by receipt ID', () => {
  const cfg = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.com/6569tr9961',
    SELAR_STANDARD_URL: 'https://selar.co/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.co/mp-premium',
  });

  const htmlWithLogoAndFooterLinks = parseSelarGmailReceipt({
    messageId: 'msg_logo_01',
    subject: 'You made a sale!',
    from: 'receipts@selar.co',
    merchantEmail: 'anthonyteslajnr@gmail.com',
    textBody:
      'You made a sale on Selar. Order ID: SLR-778899. Customer Email: anthonyteslajnr@gmail.com. Amount Paid: GHS 10.00',
    htmlBody: `
      <img src="https://selar.co/assets/logo.png" />
      <a href="https://selar.co/me/orders/SLR-778899">View Order</a>
      <a href="https://selar.com/6569tr9961">Product Page</a>
    `,
  });

  assert.equal(htmlWithLogoAndFooterLinks.isSelarSaleReceipt, true);
  assert.equal(htmlWithLogoAndFooterLinks.productSlug, '6569tr9961');
  assert.equal(htmlWithLogoAndFooterLinks.buyerEmail, 'anthonyteslajnr@gmail.com');
  assert.equal(matchSelarPack(htmlWithLogoAndFooterLinks, cfg)?.code, 'basic');

  const store = createEmptySelarStore();
  store.orders['MP-PEND-1'] = makeOrder({
    clientReference: 'MP-PEND-1',
    packCode: 'basic',
    status: 'pending',
    userEmail: 'student@medpilot.app',
    selarOrderId: 'SLR-778899',
    selarTransactionRef: 'SLR-778899',
    receiptSubmittedAt: '2026-12-02T19:00:00.000Z',
  });

  const matchedByReceipt = findMatchingPendingOrderForWebhook(store, {
    buyerEmail: 'othercheckout@gmail.com',
    packCode: 'basic',
    selarOrderId: 'slr-778899',
  });
  assert.equal(matchedByReceipt?.clientReference, 'MP-PEND-1');
});

test('parseSelarGmailReceipt fails closed on incomplete, abandoned, pending, or price-less emails', () => {
  const abandoned = parseSelarGmailReceipt({
    messageId: 'msg_ab_1',
    subject: 'Someone left something in your cart on Selar',
    from: 'receipts@selar.com',
    textBody: 'Customer Email: tsikeabigail@gmail.com\nProduct: Premium\nAmount: GHS 100.00',
  });
  assert.equal(abandoned.isSelarSaleReceipt, false);

  const pendingEmail = parseSelarGmailReceipt({
    messageId: 'msg_pend_1',
    subject: 'Order #SLR-555111 update',
    from: 'receipts@selar.com',
    textBody:
      'Awaiting payment confirmation for Customer Email: tsikeabigail@gmail.com. Order #SLR-555111. Amount: GHS 100.00',
  });
  assert.equal(pendingEmail.providerStatus, 'pending');
  assert.equal(pendingEmail.isSelarSaleReceipt, false);

  const incompleteEmail = parseSelarGmailReceipt({
    messageId: 'msg_inc_1',
    subject: 'Order #SLR-555222 notification',
    from: 'receipts@selar.com',
    textBody:
      'Transaction incomplete or unsuccessful. Customer Email: tsikeabigail@gmail.com. Amount: GHS 100.00',
  });
  assert.equal(incompleteEmail.providerStatus, 'failed');

  const noAmountPaidEmail = parseSelarGmailReceipt({
    messageId: 'msg_noprice_1',
    subject: 'You made a sale!',
    from: 'receipts@selar.com',
    textBody:
      'You made a sale on Selar. Order ID: SLR-555333. Customer Email: tsikeabigail@gmail.com',
  });
  assert.equal(noAmountPaidEmail.providerStatus, 'paid');
  assert.equal(noAmountPaidEmail.isSelarSaleReceipt, false);
});

test('matchSelarPack enforces price compatibility so cross-sell links never upgrade Basic to Premium', () => {
  const cfg = resolveSelarEnvConfig({
    SELAR_MODE: 'live',
    SELAR_BASIC_URL: 'https://selar.com/6569tr9961',
    SELAR_STANDARD_URL: 'https://selar.com/mp-standard',
    SELAR_PREMIUM_URL: 'https://selar.com/653459799c',
  });

  // Amount paid is GHS 10 (Basic), even if email HTML mentions Premium slug in footer/cross-sell
  const pack = matchSelarPack(
    {
      productId: null,
      productSlug: '653459799c',
      productName: 'Med Pilot AI Premium Pack',
      amountMajor: 10,
      currency: 'GHS',
    },
    cfg,
  );
  // Must NEVER match Premium (GHS 100 / 300 credits) for a GHS 10 payment
  assert.notEqual(pack?.code, 'premium');
  assert.equal(pack?.code, 'basic');
  assert.equal(pack?.credits, 5);
});

test('computeUserVerifiedPurchasedCredits excludes orders already synced to Lovable', () => {
  const store = createEmptySelarStore();
  store.orders['MP-LOCAL-ONLY'] = makeOrder({
    clientReference: 'MP-LOCAL-ONLY',
    packCode: 'standard',
    credits: 50,
    status: 'paid',
    creditsAwarded: true,
    creditedAt: '2026-12-01T10:00:00.000Z',
    syncedToUpstream: false,
  });
  store.orders['MP-ALREADY-SYNCED'] = makeOrder({
    clientReference: 'MP-ALREADY-SYNCED',
    packCode: 'premium',
    credits: 300,
    status: 'paid',
    creditsAwarded: true,
    creditedAt: '2026-12-01T11:00:00.000Z',
    syncedToUpstream: true,
  });

  assert.equal(
    computeUserVerifiedPurchasedCredits(store, 'user-1', 'student@medpilot.app'),
    50,
  );
});

test('findMatchingPendingOrderForWebhook ignores stale >24h pending orders on email fallback', () => {
  const store = createEmptySelarStore();
  store.orders['MP-STALE'] = makeOrder({
    clientReference: 'MP-STALE',
    packCode: 'premium',
    credits: 300,
    amountGhs: 100,
    amountPesewas: 10000,
    status: 'initiated',
    createdAt: '2026-12-01T10:00:00.000Z',
  });

  const matched = findMatchingPendingOrderForWebhook(store, {
    buyerEmail: 'student@medpilot.app',
    packCode: 'premium',
    nowMs: Date.parse('2026-12-03T12:00:00.000Z'),
  });
  assert.equal(matched, null);
});



