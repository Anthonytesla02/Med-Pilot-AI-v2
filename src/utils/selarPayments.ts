import crypto from 'crypto';
import type {
  CreditPack,
  CreditTransaction,
  PricingResponse,
  SelarPaymentMode,
  SelarPaymentOrder,
  SelarPaymentStatus,
} from '../types/medpilot';

export const DEFAULT_CREDIT_PACKS: ReadonlyArray<CreditPack> = [
  {
    id: 'e9704383-2471-43b5-9c48-3a83a4c65c26',
    code: 'basic',
    name: 'Basic',
    price: 10,
    pricePesewas: 1000,
    currency: 'GHS',
    credits: 5,
  },
  {
    id: '8523374d-051f-4048-a583-c6e2424da137',
    code: 'standard',
    name: 'Standard',
    price: 50,
    pricePesewas: 5000,
    currency: 'GHS',
    credits: 50,
  },
  {
    id: 'ba61dbac-e615-4f0e-adfb-d06cd888673f',
    code: 'premium',
    name: 'Premium',
    price: 100,
    pricePesewas: 10000,
    currency: 'GHS',
    credits: 300,
  },
];

export const DEFAULT_CREDIT_COSTS: PricingResponse['costs'] = {
  chatRequest: 1,
  caseGeneration: 5,
  caseUnlock: 5,
  caseGrading: 0,
};

export type PackCode = 'basic' | 'standard' | 'premium';

export interface SelarEnvConfig {
  mode: SelarPaymentMode;
  liveConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookSecret: string;
  productUrls: Record<PackCode, string>;
  productIds: Record<PackCode, string>;
  missingRequirements: string[];
}

export interface StoredSelarOrderRecord extends SelarPaymentOrder {
  idempotencyKey?: string;
}

export interface ProcessedSelarReceiptRecord {
  clientReference: string;
  selarOrderId: string;
  userId: string;
  userEmail: string;
  packCode: string;
  creditsAwarded: number;
  settledAt: string;
}

export interface SelarPaymentStoreState {
  orders: Record<string, StoredSelarOrderRecord>;
  idempotencyIndex: Record<string, string>;
  emailAliases: Record<string, string>;
  processedSelarReceipts: Record<string, ProcessedSelarReceiptRecord>;
}

export function createEmptySelarStore(): SelarPaymentStoreState {
  return {
    orders: {},
    idempotencyIndex: {},
    emailAliases: {},
    processedSelarReceipts: {},
  };
}

export function normalizeSelarStore(raw: unknown): SelarPaymentStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptySelarStore();
  }
  const obj = raw as Record<string, unknown>;
  return {
    orders:
      obj.orders && typeof obj.orders === 'object' && !Array.isArray(obj.orders)
        ? (obj.orders as Record<string, StoredSelarOrderRecord>)
        : {},
    idempotencyIndex:
      obj.idempotencyIndex &&
      typeof obj.idempotencyIndex === 'object' &&
      !Array.isArray(obj.idempotencyIndex)
        ? (obj.idempotencyIndex as Record<string, string>)
        : {},
    emailAliases:
      obj.emailAliases && typeof obj.emailAliases === 'object' && !Array.isArray(obj.emailAliases)
        ? (obj.emailAliases as Record<string, string>)
        : {},
    processedSelarReceipts:
      obj.processedSelarReceipts &&
      typeof obj.processedSelarReceipts === 'object' &&
      !Array.isArray(obj.processedSelarReceipts)
        ? (obj.processedSelarReceipts as Record<string, ProcessedSelarReceiptRecord>)
        : {},
  };
}

/**
 * Validates that a configured product checkout URL points strictly to a hosted Selar HTTPS page.
 */
export function canonicalizeSelarHost(hostname: string): string {
  const lower = hostname.trim().toLowerCase();
  if (lower === 'selar.co' || lower === 'www.selar.co') {
    return 'selar.com';
  }
  return lower;
}

export function validateSelarProductUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const isSelarHost =
      host === 'selar.co' ||
      host === 'www.selar.co' ||
      host.endsWith('.selar.co') ||
      host === 'selar.com' ||
      host === 'www.selar.com' ||
      host.endsWith('.selar.com');
    if (!isSelarHost) return '';
    if (!parsed.pathname || parsed.pathname === '/') return '';
    const canonicalHost = canonicalizeSelarHost(host);
    return `https://${canonicalHost}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

export function extractSelarProductSlug(urlString?: string | null): string {
  const valid = validateSelarProductUrl(urlString);
  if (!valid) return '';
  try {
    const parsed = new URL(valid);
    const segments = parsed.pathname.split('/').filter(Boolean);
    return segments.length > 0 ? segments[segments.length - 1].toLowerCase() : '';
  } catch {
    return '';
  }
}

export function resolveSelarEnvConfig(
  env: Record<string, string | undefined>,
): SelarEnvConfig {
  const basicUrl = validateSelarProductUrl(env.SELAR_BASIC_URL);
  const standardUrl = validateSelarProductUrl(env.SELAR_STANDARD_URL);
  const premiumUrl = validateSelarProductUrl(env.SELAR_PREMIUM_URL);
  const webhookSecret = (env.SELAR_WEBHOOK_SECRET || '').trim();

  const productIds: Record<PackCode, string> = {
    basic: (env.SELAR_BASIC_PRODUCT_ID || '').trim(),
    standard: (env.SELAR_STANDARD_PRODUCT_ID || '').trim(),
    premium: (env.SELAR_PREMIUM_PRODUCT_ID || '').trim(),
  };

  const missingRequirements: string[] = [];
  if (!basicUrl) missingRequirements.push('SELAR_BASIC_URL');
  if (!standardUrl) missingRequirements.push('SELAR_STANDARD_URL');
  if (!premiumUrl) missingRequirements.push('SELAR_PREMIUM_URL');

  // Selar Free Plan supports hosted product URLs + thank-you redirect + receipt verification
  // without requiring custom outbound webhooks. Webhook secret activates automated webhook settlement when present.
  const liveConfigured = Boolean(basicUrl && standardUrl && premiumUrl);
  const requestedMode = (env.SELAR_MODE || '').trim().toLowerCase();

  // Fail-safe: live mode activates once all 3 Selar HTTPS product links are set and SELAR_MODE="live".
  const mode: SelarPaymentMode =
    requestedMode === 'live' && liveConfigured ? 'live' : 'test';

  return {
    mode,
    liveConfigured,
    webhookSecretConfigured: Boolean(webhookSecret),
    webhookSecret,
    productUrls: {
      basic: basicUrl,
      standard: standardUrl,
      premium: premiumUrl,
    },
    productIds,
    missingRequirements,
  };
}

/**
 * Resolves a credit pack strictly from the authoritative server catalog.
 */
export function resolveAuthoritativePack(
  input: { packId?: unknown; packCode?: unknown },
  catalog: ReadonlyArray<CreditPack> = DEFAULT_CREDIT_PACKS,
): CreditPack | null {
  const id = typeof input.packId === 'string' ? input.packId.trim() : '';
  const code = typeof input.packCode === 'string' ? input.packCode.trim().toLowerCase() : '';

  if (id) {
    const byId = catalog.find((p) => p.id === id || p.code.toLowerCase() === id.toLowerCase());
    if (byId) return byId;
  }
  if (code) {
    const byCode = catalog.find((p) => p.code.toLowerCase() === code || p.id === code);
    if (byCode) return byCode;
  }
  return null;
}

export function generateSelarClientReference(prefix = 'MP'): string {
  const safePrefix = prefix.replace(/[^A-Za-z0-9]/g, '').slice(0, 4) || 'MP';
  const timePart = Date.now().toString(36).toUpperCase();
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${safePrefix}-${timePart}-${randPart}`.slice(0, 32);
}

/**
 * Builds a Selar hosted product checkout URL with cart auto-add and customer pre-fill
 * so the buyer email aligns with their Med Pilot AI account when the Selar webhook fires.
 */
export function buildSelarCheckoutUrl(params: {
  productUrl: string;
  customerEmail?: string | null;
  customerName?: string | null;
  includeAddToCart?: boolean;
}): string {
  const baseUrl = validateSelarProductUrl(params.productUrl);
  if (!baseUrl) {
    throw new Error('Selar product checkout URL is not configured or invalid.');
  }

  const url = new URL(baseUrl);
  if (params.includeAddToCart !== false) {
    url.searchParams.set('add_to_cart', '1');
  }

  const email = (params.customerEmail || '').trim();
  if (email) {
    url.searchParams.set('email', email);
  }

  const fullname = (params.customerName || '').trim();
  if (fullname) {
    url.searchParams.set('fullname', fullname.slice(0, 100));
  }

  return url.toString();
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies inbound Selar webhook requests fail-closed using either:
 * 1) HMAC-SHA256 signature header (x-signature / x-selar-signature / x-hub-signature-256 / x-hub-signature) over raw body
 * 2) Shared secret token via query param (?token=) or header (x-selar-webhook-secret / Bearer)
 */
export function verifySelarWebhookAuth(params: {
  webhookSecret: string;
  rawBody?: Buffer | string | null;
  headers: Record<string, string | string[] | undefined>;
  queryToken?: string | null;
}): { authorized: boolean; method: 'hmac' | 'token' | 'missing_secret' | 'rejected' } {
  const secret = (params.webhookSecret || '').trim();
  if (!secret) {
    return { authorized: false, method: 'missing_secret' };
  }

  const readHeader = (name: string): string => {
    const val = params.headers[name.toLowerCase()];
    if (Array.isArray(val)) return String(val[0] || '').trim();
    return String(val || '').trim();
  };

  // 1) Check HMAC-SHA256 signature headers if rawBody is available
  const sigHeader =
    readHeader('x-selar-signature') ||
    readHeader('x-signature') ||
    readHeader('x-hub-signature-256') ||
    readHeader('x-hub-signature');

  if (sigHeader && params.rawBody !== undefined && params.rawBody !== null) {
    const cleanSig = sigHeader.replace(/^sha256=/i, '').trim().toLowerCase();
    const rawBuf = Buffer.isBuffer(params.rawBody)
      ? params.rawBody
      : Buffer.from(String(params.rawBody), 'utf8');
    const expectedHmac = crypto
      .createHmac('sha256', secret)
      .update(rawBuf)
      .digest('hex')
      .toLowerCase();
    if (timingSafeEqualStr(cleanSig, expectedHmac)) {
      return { authorized: true, method: 'hmac' };
    }
  }

  // 2) Check explicit token header or webhook query ?token=...
  const authHeader = readHeader('authorization');
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
  const candidateTokens = [
    (params.queryToken || '').trim(),
    readHeader('x-selar-webhook-secret'),
    bearerMatch ? bearerMatch[1].trim() : '',
  ].filter(Boolean);

  for (const candidate of candidateTokens) {
    if (timingSafeEqualStr(candidate, secret)) {
      return { authorized: true, method: 'token' };
    }
  }

  return { authorized: false, method: 'rejected' };
}

export interface ParsedSelarWebhookEvent {
  eventType: string;
  selarOrderId: string;
  selarTransactionRef: string | null;
  providerStatus: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  buyerEmail: string;
  buyerName: string | null;
  productId: string | null;
  productName: string | null;
  productSlug: string | null;
  amountMajor: number | null;
  currency: string | null;
  clientReferenceHint: string | null;
  message: string | null;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function pickFirstString(sources: Record<string, unknown>[], keys: string[]): string {
  for (const src of sources) {
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    }
  }
  return '';
}

function pickFirstNumber(sources: Record<string, unknown>[], keys: string[]): number | null {
  for (const src of sources) {
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim()) {
        const cleaned = val.replace(/[^0-9.-]/g, '');
        if (cleaned) {
          const num = Number(cleaned);
          if (Number.isFinite(num)) return num;
        }
      }
    }
  }
  return null;
}

function classifySelarStatus(
  rawStatus: string,
  eventType: string,
): ParsedSelarWebhookEvent['providerStatus'] {
  const s = rawStatus.trim().toLowerCase();
  const ev = eventType.trim().toLowerCase();

  if (
    s.includes('refund') ||
    s.includes('chargeback') ||
    s.includes('disput') ||
    s.includes('revers') ||
    ev.includes('refund') ||
    ev.includes('dispute')
  ) {
    return 'refunded';
  }
  if (
    s === 'cancelled' ||
    s === 'canceled' ||
    s === 'abandoned' ||
    s === 'void' ||
    s === 'voided' ||
    ev.includes('cancel') ||
    ev.includes('abandon')
  ) {
    return 'cancelled';
  }
  if (
    s === 'failed' ||
    s === 'declined' ||
    s === 'unsuccessful' ||
    s === 'incomplete' ||
    s === 'rejected' ||
    s === 'error' ||
    s === 'expired' ||
    s === 'timeout' ||
    s === 'timed_out' ||
    ev.includes('fail')
  ) {
    return 'failed';
  }
  if (s === 'pending' || s === 'processing' || s === 'initiated' || s === 'awaiting') {
    return 'pending';
  }
  if (
    s === 'successful' ||
    s === 'success' ||
    s === 'completed' ||
    s === 'complete' ||
    s === 'paid' ||
    s === 'approved'
  ) {
    return 'paid';
  }
  if (
    !s &&
    (ev === 'new_sale' ||
      ev === 'sale.completed' ||
      ev === 'order.completed' ||
      ev === 'payment.success' ||
      ev === 'payment.successful')
  ) {
    return 'paid';
  }
  return 'pending';
}

/**
 * Parses nested Selar webhooks (`{ event, data: { ... } }`), flattened Selar webhooks,
 * and Selar Zapier-style payloads cleanly.
 */
export function parseSelarWebhookPayload(raw: unknown): ParsedSelarWebhookEvent {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid Selar webhook JSON payload.');
  }

  const top = raw as Record<string, unknown>;
  const data = asObj(top.data ?? top.Data ?? top.payload);
  const root = Object.keys(data).length > 0 ? data : top;

  const customer = asObj(root.customer ?? root.buyer ?? top.customer ?? top.buyer);
  const payment = asObj(root.payment ?? top.payment);
  const productFromObj = asObj(root.product ?? top.product);
  const itemsArr = Array.isArray(root.items)
    ? root.items
    : Array.isArray(top.items)
    ? top.items
    : Array.isArray(root.products)
    ? root.products
    : [];
  const firstItem = itemsArr.length > 0 ? asObj(itemsArr[0]) : {};
  const meta = asObj(root.meta ?? root.metadata ?? top.meta ?? top.metadata);

  const eventType = pickFirstString([top, root], ['event', 'event_type', 'type']) || 'new_sale';

  const selarOrderId = pickFirstString(
    [root, top, payment],
    ['order_id', 'orderId', 'sale_id', 'saleId', 'id', 'reference', 'transaction_reference', 'transactionReference'],
  );
  if (!selarOrderId) {
    throw new Error('Selar webhook payload is missing an order ID or transaction reference.');
  }

  const selarTransactionRef =
    pickFirstString(
      [payment, root, top],
      ['transaction_reference', 'transactionReference', 'reference', 'tx_ref', 'txRef', 'payment_reference'],
    ) || selarOrderId;

  const buyerEmail = pickFirstString(
    [customer, root, top],
    ['email', 'buyer_email', 'buyerEmail', 'customer_email', 'customerEmail', 'payer_email'],
  ).toLowerCase();

  const buyerName =
    pickFirstString(
      [customer, root, top],
      ['fullname', 'full_name', 'fullName', 'name', 'buyer_name', 'customer_name'],
    ) || null;

  const productId =
    pickFirstString(
      [productFromObj, firstItem, root, top],
      ['id', 'product_id', 'productId', 'code'],
    ) || null;

  const productName =
    pickFirstString(
      [productFromObj, firstItem, root, top],
      ['name', 'title', 'product_name', 'productName'],
    ) || null;

  const productUrlOrSlug = pickFirstString(
    [productFromObj, firstItem, root, top],
    ['slug', 'product_slug', 'productSlug', 'url', 'product_url', 'productUrl', 'link'],
  );
  const productSlug = productUrlOrSlug
    ? productUrlOrSlug.startsWith('http')
      ? extractSelarProductSlug(productUrlOrSlug) || productUrlOrSlug.toLowerCase()
      : productUrlOrSlug.replace(/^\/+|\/+$/g, '').toLowerCase()
    : null;

  const rawStatus = pickFirstString(
    [payment, root, top],
    ['status', 'payment_status', 'paymentStatus', 'order_status', 'orderStatus'],
  );

  const amountMajor = pickFirstNumber(
    [payment, root, top, firstItem],
    [
      'amount_paid',
      'amountPaid',
      'amount',
      'total',
      'total_amount',
      'totalAmount',
      'price',
      'product_price',
      'productPrice',
    ],
  );

  const currencyRaw = pickFirstString(
    [payment, root, top, firstItem],
    ['currency', 'currency_code', 'currencyCode'],
  );
  const currency = currencyRaw ? currencyRaw.toUpperCase() : null;

  const clientReferenceHint =
    pickFirstString([meta, root, top], ['clientReference', 'client_reference', 'mp_ref']) || null;

  const message =
    pickFirstString([payment, root, top], ['message', 'reason', 'failure_reason', 'description']) ||
    null;

  return {
    eventType,
    selarOrderId,
    selarTransactionRef,
    providerStatus: classifySelarStatus(rawStatus, eventType),
    buyerEmail,
    buyerName,
    productId,
    productName,
    productSlug,
    amountMajor,
    currency,
    clientReferenceHint,
    message,
  };
}

/**
 * Resolves a Selar webhook sale strictly to one of Med Pilot AI's 3 authoritative packs.
 */
export function matchSelarPack(
  event: Pick<ParsedSelarWebhookEvent, 'productId' | 'productName' | 'productSlug' | 'amountMajor' | 'currency'>,
  cfg: SelarEnvConfig,
  catalog: ReadonlyArray<CreditPack> = DEFAULT_CREDIT_PACKS,
): CreditPack | null {
  const paidPesewas =
    event.amountMajor !== null &&
    Number.isFinite(event.amountMajor) &&
    (!event.currency || event.currency.toUpperCase() === 'GHS')
      ? Math.round(event.amountMajor * 100)
      : null;

  const isPriceCompatible = (candidate: CreditPack): boolean => {
    if (paidPesewas === null) return true;
    return paidPesewas >= candidate.pricePesewas;
  };

  // 1) Explicit SELAR_*_PRODUCT_ID match
  if (event.productId) {
    const cleanId = event.productId.trim();
    for (const code of ['basic', 'standard', 'premium'] as const) {
      if (cfg.productIds[code] && cfg.productIds[code] === cleanId) {
        const matched = catalog.find((p) => p.code === code) ?? null;
        if (matched && isPriceCompatible(matched)) return matched;
      }
    }
    const directPack = catalog.find((p) => p.id === cleanId || p.code === cleanId.toLowerCase());
    if (directPack && isPriceCompatible(directPack)) return directPack;
  }

  // 2) Product URL slug match against SELAR_*_URL
  if (event.productSlug) {
    const incomingSlug = event.productSlug.toLowerCase();
    for (const code of ['basic', 'standard', 'premium'] as const) {
      const configuredSlug = extractSelarProductSlug(cfg.productUrls[code]);
      if (configuredSlug && configuredSlug === incomingSlug) {
        const matched = catalog.find((p) => p.code === code) ?? null;
        if (matched && isPriceCompatible(matched)) return matched;
      }
    }
  }

  // 3) Product name / slug keyword match ("Basic", "Standard", "Premium")
  const textSignal = `${event.productName || ''} ${event.productSlug || ''}`.toLowerCase();
  if (textSignal.trim()) {
    const matchedByName = catalog.filter((pack) =>
      new RegExp(`\\b${pack.code}\\b`, 'i').test(textSignal),
    );
    if (matchedByName.length === 1 && isPriceCompatible(matchedByName[0])) {
      return matchedByName[0];
    }
  }

  // 4) Exact GHS amount match as final fallback if unambiguous
  if (paidPesewas !== null) {
    const byPrice = catalog.find((p) => p.pricePesewas === paidPesewas);
    if (byPrice) return byPrice;
  }

  return null;
}

export interface SettlementDecision {
  nextStatus: SelarPaymentStatus;
  shouldCredit: boolean;
  alreadyCredited: boolean;
  verifiedAmountPesewas: number | null;
  reason: string;
}

/**
 * Pure fail-safe settlement evaluator:
 * - Never credits if order already credited (idempotent).
 * - Never resurrects a failed/cancelled/expired order to award credits.
 * - Never credits on pending/failed/cancelled/refunded statuses.
 * - Enforces GHS currency match and paid amount >= expected pack price.
 */
export function evaluateSelarSettlement(input: {
  order: StoredSelarOrderRecord;
  providerStatus: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  paidAmountMajor?: number | null;
  currency?: string | null;
  failureReason?: string | null;
}): SettlementDecision {
  const { order, providerStatus } = input;

  if (order.creditsAwarded || (order.status === 'paid' && order.creditedAt)) {
    return {
      nextStatus: 'paid',
      shouldCredit: false,
      alreadyCredited: true,
      verifiedAmountPesewas: order.paidAmountPesewas ?? order.amountPesewas,
      reason: 'Payment already verified and credits were previously added.',
    };
  }

  if (order.status === 'failed' || order.status === 'cancelled' || order.status === 'expired') {
    return {
      nextStatus: order.status,
      shouldCredit: false,
      alreadyCredited: false,
      verifiedAmountPesewas: order.paidAmountPesewas ?? 0,
      reason:
        order.failureReason ||
        `Order is already ${order.status}; no credits can be added.`,
    };
  }

  if (providerStatus === 'cancelled') {
    return {
      nextStatus: 'cancelled',
      shouldCredit: false,
      alreadyCredited: false,
      verifiedAmountPesewas: 0,
      reason: input.failureReason || 'Payment was cancelled before completion. No credits added.',
    };
  }

  if (providerStatus === 'failed' || providerStatus === 'refunded') {
    return {
      nextStatus: 'failed',
      shouldCredit: false,
      alreadyCredited: false,
      verifiedAmountPesewas: 0,
      reason:
        input.failureReason ||
        (providerStatus === 'refunded'
          ? 'Payment was refunded or disputed and cannot award credits.'
          : 'Payment failed at Selar checkout. No credits were added.'),
    };
  }

  if (providerStatus === 'paid') {
    if (input.currency && input.currency.trim().toUpperCase() !== order.currency.toUpperCase()) {
      return {
        nextStatus: 'failed',
        shouldCredit: false,
        alreadyCredited: false,
        verifiedAmountPesewas: 0,
        reason: `Unexpected payment currency (${input.currency}); expected ${order.currency}. No credits added.`,
      };
    }

    const paidPesewas =
      typeof input.paidAmountMajor === 'number' && Number.isFinite(input.paidAmountMajor)
        ? Math.round(input.paidAmountMajor * 100)
        : null;

    if (paidPesewas === null || paidPesewas < order.amountPesewas) {
      return {
        nextStatus: 'failed',
        shouldCredit: false,
        alreadyCredited: false,
        verifiedAmountPesewas: paidPesewas ?? 0,
        reason: `Verified payment amount (${
          paidPesewas !== null ? `${order.currency} ${(paidPesewas / 100).toFixed(2)}` : 'missing'
        }) was below expected ${order.currency} ${order.amountGhs.toFixed(2)}. No credits added.`,
      };
    }

    return {
      nextStatus: 'paid',
      shouldCredit: true,
      alreadyCredited: false,
      verifiedAmountPesewas: paidPesewas,
      reason: `Verified Selar payment of ${order.currency} ${(paidPesewas / 100).toFixed(2)}.`,
    };
  }

  return {
    nextStatus: 'pending',
    shouldCredit: false,
    alreadyCredited: false,
    verifiedAmountPesewas: null,
    reason: input.failureReason || 'Waiting for Selar webhook payment confirmation.',
  };
}

export function applyVerifiedSelarSettlement(
  store: SelarPaymentStoreState,
  clientReference: string,
  decision: SettlementDecision,
  meta?: {
    selarOrderId?: string | null;
    selarTransactionRef?: string | null;
    verifiedBy?: string | null;
    nowIso?: string;
  },
): {
  store: SelarPaymentStoreState;
  order: StoredSelarOrderRecord;
  creditsAdded: number;
} {
  const existing = store.orders[clientReference];
  if (!existing) {
    throw new Error(`Payment order "${clientReference}" was not found.`);
  }

  const selarOrderId = (meta?.selarOrderId || existing.selarOrderId || '').trim() || null;

  // Enforce global anti-replay by Selar Order ID so one Selar purchase can never credit twice
  if (
    decision.shouldCredit &&
    selarOrderId &&
    store.processedSelarReceipts[selarOrderId] &&
    store.processedSelarReceipts[selarOrderId].clientReference !== clientReference
  ) {
    const blockedOrder: StoredSelarOrderRecord = {
      ...existing,
      status: 'failed',
      failureReason: `Duplicate Selar order ID (${selarOrderId}) was already credited to another reference.`,
      updatedAt: meta?.nowIso || new Date().toISOString(),
    };
    return {
      store: {
        ...store,
        orders: { ...store.orders, [clientReference]: blockedOrder },
      },
      order: blockedOrder,
      creditsAdded: 0,
    };
  }

  const nowIso = meta?.nowIso || new Date().toISOString();
  const canAwardNow =
    decision.shouldCredit &&
    decision.nextStatus === 'paid' &&
    !existing.creditsAwarded &&
    !existing.creditedAt;

  const updatedOrder: StoredSelarOrderRecord = {
    ...existing,
    status: decision.nextStatus,
    paidAmountPesewas:
      decision.verifiedAmountPesewas !== null
        ? decision.verifiedAmountPesewas
        : existing.paidAmountPesewas ?? null,
    selarOrderId,
    selarTransactionRef:
      meta?.selarTransactionRef || existing.selarTransactionRef || selarOrderId || null,
    verifiedBy: meta?.verifiedBy || existing.verifiedBy || null,
    failureReason:
      decision.nextStatus === 'paid'
        ? null
        : decision.nextStatus === 'pending'
        ? existing.failureReason || null
        : decision.reason,
    creditsAwarded: canAwardNow ? true : existing.creditsAwarded,
    creditedAt: canAwardNow ? nowIso : existing.creditedAt ?? null,
    updatedAt: nowIso,
  };

  const nextReceipts = { ...store.processedSelarReceipts };
  if (canAwardNow && selarOrderId) {
    nextReceipts[selarOrderId] = {
      clientReference,
      selarOrderId,
      userId: updatedOrder.userId,
      userEmail: updatedOrder.userEmail,
      packCode: updatedOrder.packCode,
      creditsAwarded: updatedOrder.credits,
      settledAt: nowIso,
    };
  }

  return {
    store: {
      ...store,
      orders: {
        ...store.orders,
        [clientReference]: updatedOrder,
      },
      processedSelarReceipts: nextReceipts,
    },
    order: updatedOrder,
    creditsAdded: canAwardNow ? existing.credits : 0,
  };
}

const ACTIVE_ORDER_REUSE_WINDOW_MS = 2 * 60 * 1000;

export function findReusableSelarOrder(
  store: SelarPaymentStoreState,
  input: {
    userId: string;
    packCode: string;
    idempotencyKey?: string;
    nowMs?: number;
  },
): StoredSelarOrderRecord | null {
  const cleanIdem = input.idempotencyKey?.trim();
  if (cleanIdem) {
    const mappedRef = store.idempotencyIndex[`${input.userId}:${cleanIdem}`];
    if (mappedRef && store.orders[mappedRef]) {
      return store.orders[mappedRef];
    }
  }

  const nowMs = input.nowMs ?? Date.now();
  const candidates = Object.values(store.orders)
    .filter(
      (o) =>
        o.userId === input.userId &&
        o.packCode === input.packCode &&
        (o.status === 'initiated' || o.status === 'pending'),
    )
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

  for (const candidate of candidates) {
    const createdMs = Date.parse(candidate.createdAt) || 0;
    if (nowMs - createdMs <= ACTIVE_ORDER_REUSE_WINDOW_MS) {
      return candidate;
    }
  }

  return null;
}

/**
 * Matches an incoming Selar webhook event to an existing pending/initiated order for the same buyer email + pack.
 */
const WEBHOOK_EMAIL_MATCH_WINDOW_MS = 24 * 60 * 60 * 1000;

export function findMatchingPendingOrderForWebhook(
  store: SelarPaymentStoreState,
  input: {
    clientReferenceHint?: string | null;
    buyerEmail?: string | null;
    packCode?: string | null;
    selarOrderId?: string | null;
    nowMs?: number;
  },
): StoredSelarOrderRecord | null {
  if (input.clientReferenceHint && store.orders[input.clientReferenceHint]) {
    return store.orders[input.clientReferenceHint];
  }

  // If the student already submitted their Selar Order/Receipt ID before the 1-minute Gmail trigger ran,
  // match that exact unsettled pending order so Gmail Sync unlocks it cleanly.
  const cleanOrderId = normalizeSelarReceiptId(input.selarOrderId).toLowerCase();
  if (cleanOrderId) {
    const byReceipt = Object.values(store.orders)
      .filter((o) => {
        if (o.status !== 'initiated' && o.status !== 'pending') return false;
        if (input.packCode && o.packCode !== input.packCode) return false;
        const existingId = (o.selarOrderId || '').trim().toLowerCase();
        const existingTx = (o.selarTransactionRef || '').trim().toLowerCase();
        return existingId === cleanOrderId || existingTx === cleanOrderId;
      })
      .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    if (byReceipt[0]) return byReceipt[0];
  }

  const cleanEmail = (input.buyerEmail || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const nowMs = input.nowMs ?? Date.now();
  const aliasedUserId = store.emailAliases[cleanEmail];
  const candidates = Object.values(store.orders)
    .filter((o) => {
      const sameUser =
        (o.userEmail && o.userEmail.toLowerCase() === cleanEmail) ||
        (aliasedUserId && o.userId === aliasedUserId);
      if (!sameUser) return false;
      if (input.packCode && o.packCode !== input.packCode) return false;
      if (o.status !== 'initiated' && o.status !== 'pending') return false;
      const createdMs = Date.parse(o.createdAt) || 0;
      return createdMs > 0 && nowMs - createdMs <= WEBHOOK_EMAIL_MATCH_WINDOW_MS;
    })
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

  return candidates[0] ?? null;
}

export function normalizeSelarReceiptId(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 64);
}

/**
 * Checks whether a Selar Receipt / Order ID is already claimed or settled by another order
 * so one Selar payment can never be submitted or credited multiple times.
 */
export function findConflictingSelarReceiptOwner(
  store: SelarPaymentStoreState,
  receiptId: string,
  excludeClientReference?: string,
): string | null {
  const cleanNormalized = receiptId.trim().toLowerCase();
  if (!cleanNormalized) return null;

  for (const [settledId, receipt] of Object.entries(store.processedSelarReceipts)) {
    if (
      settledId.trim().toLowerCase() === cleanNormalized &&
      receipt.clientReference !== excludeClientReference
    ) {
      return receipt.clientReference;
    }
  }

  for (const order of Object.values(store.orders)) {
    if (order.clientReference === excludeClientReference) continue;
    if (order.status === 'failed' || order.status === 'cancelled' || order.status === 'expired') {
      continue;
    }
    const existingId = (order.selarOrderId || '').trim().toLowerCase();
    const existingTxRef = (order.selarTransactionRef || '').trim().toLowerCase();
    if ((existingId && existingId === cleanNormalized) || (existingTxRef && existingTxRef === cleanNormalized)) {
      return order.clientReference;
    }
  }

  return null;
}

/**
 * Records a buyer's Selar receipt claim on an initiated/pending order without awarding credits yet.
 * Credits are only granted once the webhook or an authenticated Admin verifies the Selar receipt.
 */
export function submitSelarReceiptClaim(
  store: SelarPaymentStoreState,
  input: {
    clientReference: string;
    selarOrderId: string;
    receiptNote?: string | null;
    nowIso?: string;
  },
): { store: SelarPaymentStoreState; order: StoredSelarOrderRecord } {
  const existing = store.orders[input.clientReference];
  if (!existing) {
    throw new Error(`Payment order "${input.clientReference}" was not found.`);
  }
  if (existing.creditsAwarded || existing.status === 'paid') {
    throw new Error('This payment order is already verified and credited.');
  }
  if (existing.status === 'failed' || existing.status === 'cancelled' || existing.status === 'expired') {
    throw new Error(`This order is ${existing.status}. Start a new checkout to pay again.`);
  }

  const cleanReceipt = normalizeSelarReceiptId(input.selarOrderId);
  if (cleanReceipt.length < 4) {
    throw new Error('Enter a valid Selar Receipt / Order ID (at least 4 characters).');
  }

  const conflictRef = findConflictingSelarReceiptOwner(store, cleanReceipt, existing.clientReference);
  if (conflictRef) {
    throw new Error(`Selar Receipt ID "${cleanReceipt}" has already been used on another order.`);
  }

  const nowIso = input.nowIso || new Date().toISOString();
  const cleanNote =
    typeof input.receiptNote === 'string' && input.receiptNote.trim()
      ? input.receiptNote.trim().slice(0, 160)
      : existing.receiptNote ?? null;

  const updated: StoredSelarOrderRecord = {
    ...existing,
    status: 'pending',
    selarOrderId: cleanReceipt,
    selarTransactionRef: cleanReceipt,
    receiptNote: cleanNote,
    receiptSubmittedAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    store: {
      ...store,
      orders: {
        ...store.orders,
        [existing.clientReference]: updated,
      },
    },
    order: updated,
  };
}

export function listAllSelarOrdersForAdmin(
  store: SelarPaymentStoreState,
): {
  orders: SelarPaymentOrder[];
  pendingCount: number;
  paidCount: number;
  totalRevenueGhs: number;
} {
  const orders = Object.values(store.orders)
    .map(({ idempotencyKey: _omit, ...publicOrder }) => publicOrder)
    .sort((a, b) => {
      // Surface pending receipt claims at the top so admin sees them immediately
      const aPending = a.status === 'pending' && Boolean(a.receiptSubmittedAt) ? 1 : 0;
      const bPending = b.status === 'pending' && Boolean(b.receiptSubmittedAt) ? 1 : 0;
      if (aPending !== bPending) return bPending - aPending;
      return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    });

  let pendingCount = 0;
  let paidCount = 0;
  let totalRevenueGhs = 0;
  for (const order of orders) {
    if (order.status === 'pending' || order.status === 'initiated') {
      pendingCount += 1;
    } else if (order.status === 'paid' && order.creditsAwarded) {
      paidCount += 1;
      totalRevenueGhs += Number(order.amountGhs || 0);
    }
  }

  return {
    orders,
    pendingCount,
    paidCount,
    totalRevenueGhs: Number(totalRevenueGhs.toFixed(2)),
  };
}

export function listUserSelarOrders(
  store: SelarPaymentStoreState,
  userId?: string | null,
  email?: string | null,
): SelarPaymentOrder[] {
  const cleanUserId = (userId || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  const aliasedId = cleanEmail ? store.emailAliases[cleanEmail] : undefined;

  return Object.values(store.orders)
    .filter((order) => {
      if (cleanUserId && order.userId === cleanUserId) return true;
      if (aliasedId && order.userId === aliasedId) return true;
      if (cleanEmail && order.userEmail && order.userEmail.toLowerCase() === cleanEmail) return true;
      return false;
    })
    .map(({ idempotencyKey: _omit, ...publicOrder }) => publicOrder)
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
}

export function computeUserVerifiedPurchasedCredits(
  store: SelarPaymentStoreState,
  userId?: string | null,
  email?: string | null,
): number {
  const orders = listUserSelarOrders(store, userId, email);
  return orders.reduce((sum, order) => {
    if (
      order.status === 'paid' &&
      order.creditsAwarded &&
      order.creditedAt &&
      !order.syncedToUpstream
    ) {
      return sum + Math.max(0, Math.floor(order.credits));
    }
    return sum;
  }, 0);
}

export function convertSelarOrdersToTransactions(
  orders: ReadonlyArray<SelarPaymentOrder>,
): CreditTransaction[] {
  return orders
    .filter((order) => order.status === 'paid' && order.creditsAwarded)
    .map((order) => ({
      id: `selar-${order.clientReference}`,
      amount: order.credits,
      type: order.mode === 'test' ? 'selar_test_purchase' : 'selar_purchase',
      description: `Selar ${order.mode === 'test' ? '(Test) ' : ''}${order.packName} Pack · ${order.currency} ${order.amountGhs.toFixed(2)} (${order.clientReference})`,
      created_at: order.creditedAt || order.updatedAt || order.createdAt,
    }));
}

export interface ParsedSelarGmailReceipt {
  isSelarSaleReceipt: boolean;
  ignoreReason: string | null;
  selarOrderId: string;
  gmailMessageKey: string | null;
  providerStatus: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  buyerEmail: string;
  buyerName: string | null;
  productId: string | null;
  productName: string | null;
  productSlug: string | null;
  amountMajor: number | null;
  currency: string | null;
}

function stripEmailHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\s*(br|p|div|tr|li|h[1-6]|td|th)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#8373;|&#x20b5;/gi, '₵')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractLabeledLineValue(text: string, labels: string[]): string {
  for (const label of labels) {
    const sameLinePattern = new RegExp(
      `(?:^|\\n)[ \\t]*(?:[*\\-•][ \\t]*)?${label}[ \\t]*[:#]?[ \\t]*([^\\r\\n]+)`,
      'i',
    );
    const sameMatch = sameLinePattern.exec(text);
    if (sameMatch?.[1]) {
      const val = sameMatch[1].trim();
      if (val && !/^[A-Za-z][A-Za-z0-9\s'/-]{1,40}:$/.test(val)) return val;
    }

    // Handle multi-line label/value blocks (e.g. Payaza emails: "Amount Paid:\\n₵12.00")
    const nextLinePattern = new RegExp(
      `(?:^|\\n)[ \\t]*(?:[*\\-•][ \\t]*)?${label}[ \\t]*[:#]?[ \\t]*(?:\\r?\\n[ \\t]*)+([^\\r\\n]+)`,
      'i',
    );
    const nextMatch = nextLinePattern.exec(text);
    if (nextMatch?.[1]) {
      const val = nextMatch[1].trim();
      if (val && !/^[A-Za-z][A-Za-z0-9\s'/-]{1,40}:$/.test(val)) return val;
    }
  }
  return '';
}

function extractMoneyFromText(raw: string): { amountMajor: number | null; currency: string | null } {
  const patterns: Array<{ regex: RegExp; currency: string }> = [
    { regex: /\b(?:GHS|GHC)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i, currency: 'GHS' },
    { regex: /GH₵\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i, currency: 'GHS' },
    { regex: /₵\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'GHS' },
    { regex: /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:GHS|GHC|Cedis?)\b/i, currency: 'GHS' },
    { regex: /\b(NGN|USD|GBP|EUR|KES|ZAR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i, currency: '$1' },
    { regex: /₦\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'NGN' },
    { regex: /\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'USD' },
    { regex: /£\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'GBP' },
    { regex: /€\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/, currency: 'EUR' },
  ];

  for (const item of patterns) {
    const m = item.regex.exec(raw);
    if (!m) continue;
    const isDynamicCode = item.currency === '$1';
    const numStr = isDynamicCode ? m[2] : m[1];
    const currencyCode = isDynamicCode ? m[1].toUpperCase() : item.currency;
    const parsed = Number(numStr.replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amountMajor: parsed, currency: currencyCode };
    }
  }
  return { amountMajor: null, currency: null };
}

/**
 * Pure parser for incoming Selar sale confirmation emails forwarded from Gmail Apps Script.
 */
export function parseSelarGmailReceipt(input: {
  messageId?: unknown;
  subject?: unknown;
  from?: unknown;
  textBody?: unknown;
  htmlBody?: unknown;
  merchantEmail?: string | null;
}): ParsedSelarGmailReceipt {
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const from = typeof input.from === 'string' ? input.from.trim() : '';
  const plainRaw = typeof input.textBody === 'string' ? input.textBody.trim() : '';
  const htmlRaw = typeof input.htmlBody === 'string' ? input.htmlBody.trim() : '';
  const htmlText = htmlRaw ? stripEmailHtmlToText(htmlRaw) : '';
  const combinedBody = [plainRaw, htmlText && htmlText !== plainRaw ? htmlText : '']
    .filter(Boolean)
    .join('\n')
    .trim();
  const fullText = `${subject}\n${combinedBody}`.trim();
  const normalizedFull = fullText.toLowerCase();

  const rawMsgId = typeof input.messageId === 'string' ? input.messageId.trim() : '';
  const cleanMsgId = rawMsgId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  const gmailMessageKey = cleanMsgId ? `gmail:${cleanMsgId}` : null;

  // Reject non-transactional or abandoned/incomplete notifications cleanly
  if (
    /\b(payout|withdrawal|password reset|verification code|otp|newsletter|digest|weekly summary|account setup|abandoned cart|complete your purchase|left something in your cart)\b/i.test(
      subject,
    )
  ) {
    return {
      isSelarSaleReceipt: false,
      ignoreReason: 'Non-sale Selar account notification ignored.',
      selarOrderId: '',
      gmailMessageKey,
      providerStatus: 'pending',
      buyerEmail: '',
      buyerName: null,
      productId: null,
      productName: null,
      productSlug: null,
      amountMajor: null,
      currency: null,
    };
  }

  // Fail-closed status classification: NEVER default to 'paid' unless explicit confirmed-sale signals exist
  const hasConfirmedSalePhrase =
    /\b(you made a sale|you just sold|new sale|order confirmation|payment confirmation|payment successful|payment received|paid successfully|amount paid|total paid|transaction successful)\b/i.test(
      normalizedFull,
    );
  const hasPendingSignal =
    /\b(awaiting payment|payment pending|order pending|pending confirmation|complete your payment|unfinished|complete payment)\b/i.test(
      normalizedFull,
    );

  let providerStatus: ParsedSelarGmailReceipt['providerStatus'] = 'pending';
  if (/\b(refund|refunded|chargeback|dispute|disputed|reversed|reversal)\b/i.test(normalizedFull)) {
    providerStatus = 'refunded';
  } else if (
    /\b(payment failed|transaction failed|declined|unsuccessful|incomplete|could not process|not completed|unable to complete|payment error|abandoned|expired|failed)\b/i.test(
      normalizedFull,
    )
  ) {
    providerStatus = 'failed';
  } else if (/\b(cancelled|canceled|voided)\b/i.test(normalizedFull)) {
    providerStatus = 'cancelled';
  } else if (hasConfirmedSalePhrase && !hasPendingSignal) {
    providerStatus = 'paid';
  }

  // Extract buyer email from labeled fields first, then fall back to non-system emails in body
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const labeledEmailField = extractLabeledLineValue(combinedBody, [
    'Customer Email',
    "Customer's Email",
    'Buyer Email',
    "Buyer's Email",
    'Payer Email',
    'Email Address',
    'Email',
  ]);
  const labeledEmailMatch = emailRegex.exec(labeledEmailField);
  emailRegex.lastIndex = 0;

  const merchantHeaderRaw = (input.merchantEmail || '').trim().toLowerCase();
  const merchantEmails = new Set(merchantHeaderRaw.match(emailRegex) || []);
  emailRegex.lastIndex = 0;

  const ignoredSenders = [
    'selar.co',
    'selar.com',
    'noreply@',
    'no-reply@',
    'support@',
    'receipts@',
    'hello@',
    'mailer-daemon@',
  ];

  let buyerEmail = labeledEmailMatch ? labeledEmailMatch[0].toLowerCase() : '';
  if (!buyerEmail) {
    const allEmails = (combinedBody.match(emailRegex) || [])
      .map((e) => e.toLowerCase())
      .filter((lower) => !ignoredSenders.some((frag) => lower.includes(frag)));
    const nonMerchantEmails = allEmails.filter((lower) => !merchantEmails.has(lower));
    buyerEmail = nonMerchantEmails[0] || allEmails[0] || '';
  }

  // Extract buyer name
  const rawName = extractLabeledLineValue(combinedBody, [
    'Customer Name',
    "Customer's Name",
    'Buyer Name',
    'Full Name',
    'Customer',
    'Buyer',
  ]);
  const buyerName =
    rawName && !rawName.includes('@') ? rawName.replace(/\s+/g, ' ').slice(0, 100) : null;

  // Extract product name & any selar.co / selar.com slug links inside the email (skipping asset/dashboard/merchant profile paths)
  let productName =
    extractLabeledLineValue(combinedBody, ['Product Name', 'Product', 'Course', 'Item']) || null;
  if (!productName) {
    const subjProduct =
      /(?:New Sale|You just sold|You sold|Order Confirmation)\s*[:-]\s*(.+)$/i.exec(subject);
    if (subjProduct?.[1]) {
      productName = subjProduct[1].trim();
    }
  }

  const ignoredSelarSlugs = new Set([
    'm',
    'me',
    'store',
    'cart',
    'pay',
    'product',
    'products',
    'affiliate',
    'login',
    'register',
    'dashboard',
    'transactions',
    'orders',
    'assets',
    'images',
    'img',
    'static',
    'css',
    'js',
    'privacy',
    'terms',
    'support',
    'help',
    'blog',
    'pricing',
    'checkout',
  ]);
  let productSlug: string | null = null;
  const slugSearchText = `${combinedBody} ${htmlRaw}`;
  const slugRegex = /https?:\/\/(?:www\.)?selar\.(?:co|com)\/([a-zA-Z0-9_-]+)/gi;
  let slugIter: RegExpExecArray | null;
  while ((slugIter = slugRegex.exec(slugSearchText)) !== null) {
    const candidateSlug = slugIter[1].toLowerCase();
    if (!ignoredSelarSlugs.has(candidateSlug)) {
      productSlug = candidateSlug;
      break;
    }
  }

  // Extract amount & currency (prefer labeled Amount Paid / Total / Price lines first)
  const amountLine = extractLabeledLineValue(combinedBody, [
    'Amount Paid',
    'Total Paid',
    'Amount',
    'Total',
    'Price',
  ]);
  const primaryMoney = amountLine ? extractMoneyFromText(amountLine) : { amountMajor: null, currency: null };
  const fallbackMoney =
    primaryMoney.amountMajor !== null ? primaryMoney : extractMoneyFromText(fullText);

  // Extract Selar Order / Receipt / Reference ID
  const labeledOrderLine = extractLabeledLineValue(combinedBody, [
    'Order ID',
    'Order Number',
    'Order No\\.?',
    'Order Reference',
    'Order\\s*#',
    'Receipt ID',
    'Receipt Number',
    'Receipt\\s*#',
    'Transaction Reference',
    'Transaction ID',
    'Reference',
    'Sale ID',
  ]);
  const orderTokenMatch =
    /#?([A-Za-z0-9][A-Za-z0-9_-]{3,47})/.exec(labeledOrderLine) ||
    /(?:Order|Receipt|Sale)\s*[:#\s]+\s*#?([A-Za-z0-9_-]{4,48})/i.exec(fullText);

  let selarOrderId = orderTokenMatch?.[1] ? orderTokenMatch[1].trim() : '';
  if (selarOrderId && !/\d/.test(selarOrderId) && selarOrderId.length < 8) {
    selarOrderId = '';
  }
  if (!selarOrderId && cleanMsgId) {
    selarOrderId = `GMAIL-${cleanMsgId}`;
  }

  const hasSaleSignal =
    hasConfirmedSalePhrase ||
    /(new order|payment receipt|customer email|order id)/i.test(fullText);

  // Paid receipts MUST have explicit buyer email AND explicit parsed payment amount
  const hasConfirmedPaidEvidence = Boolean(
    providerStatus === 'paid' &&
      buyerEmail &&
      fallbackMoney.amountMajor !== null &&
      fallbackMoney.amountMajor > 0,
  );

  const isSelarSaleReceipt = Boolean(
    hasSaleSignal &&
      selarOrderId &&
      (providerStatus === 'refunded' ||
        providerStatus === 'failed' ||
        providerStatus === 'cancelled' ||
        hasConfirmedPaidEvidence),
  );

  return {
    isSelarSaleReceipt,
    ignoreReason: isSelarSaleReceipt
      ? null
      : providerStatus === 'pending'
      ? 'Email did not show a confirmed completed Selar payment (pending/unconfirmed alert ignored).'
      : 'Email did not match a valid Selar purchase receipt with buyer & paid amount details.',
    selarOrderId,
    gmailMessageKey,
    providerStatus,
    buyerEmail,
    buyerName,
    productId: null,
    productName,
    productSlug,
    amountMajor: fallbackMoney.amountMajor,
    currency: fallbackMoney.currency,
  };
}

export { buildSelarGmailAppsScript, resolvePublicSelarGmailSyncUrl } from './selarGmailScript.ts';

/**
 * Safely links an already-verified Gmail-synced Selar order (initially keyed by an unregistered
 * checkout email `email:...`) to the signed-in Med Pilot AI user presenting its matching Selar Receipt ID.
 * Never duplicates credits and blocks claiming any order already owned by another registered account.
 */
export function tryClaimUnassignedVerifiedSelarOrder(
  store: SelarPaymentStoreState,
  input: {
    selarOrderId: string;
    claimingUserId: string;
    claimingUserEmail: string;
    nowIso?: string;
  },
):
  | { status: 'claimed'; store: SelarPaymentStoreState; order: StoredSelarOrderRecord }
  | { status: 'already_owned'; order: StoredSelarOrderRecord }
  | { status: 'conflict' }
  | { status: 'not_found' } {
  const cleanNormalized = normalizeSelarReceiptId(input.selarOrderId).toLowerCase();
  if (!cleanNormalized) return { status: 'not_found' };

  const matchedOrder = Object.values(store.orders).find(
    (o) =>
      o.status === 'paid' &&
      o.creditsAwarded &&
      ((o.selarOrderId || '').trim().toLowerCase() === cleanNormalized ||
        (o.selarTransactionRef || '').trim().toLowerCase() === cleanNormalized),
  );
  if (!matchedOrder) {
    return { status: 'not_found' };
  }

  const alreadyMine =
    matchedOrder.userId === input.claimingUserId ||
    (input.claimingUserEmail &&
      matchedOrder.userEmail &&
      matchedOrder.userEmail.toLowerCase() === input.claimingUserEmail.toLowerCase());

  if (alreadyMine) {
    return { status: 'already_owned', order: matchedOrder };
  }

  // Block if already owned by another registered Med Pilot account (not an unregistered email:... placeholder)
  if (matchedOrder.userId && !matchedOrder.userId.startsWith('email:')) {
    return { status: 'conflict' };
  }

  const nowIso = input.nowIso || new Date().toISOString();
  const claimedOrder: StoredSelarOrderRecord = {
    ...matchedOrder,
    userId: input.claimingUserId,
    userEmail: input.claimingUserEmail || matchedOrder.userEmail,
    receiptNote:
      matchedOrder.receiptNote ||
      (matchedOrder.userEmail &&
      matchedOrder.userEmail.toLowerCase() !== (input.claimingUserEmail || '').toLowerCase()
        ? `Selar checkout email: ${matchedOrder.userEmail}`
        : null),
    verifiedBy: matchedOrder.verifiedBy
      ? `${matchedOrder.verifiedBy}+receipt-claim`
      : 'gmail-auto-sync+receipt-claim',
    updatedAt: nowIso,
  };

  const nextReceipts = { ...store.processedSelarReceipts };
  for (const [key, rec] of Object.entries(nextReceipts)) {
    if (rec.clientReference === matchedOrder.clientReference) {
      nextReceipts[key] = {
        ...rec,
        userId: input.claimingUserId,
        userEmail: input.claimingUserEmail || rec.userEmail,
      };
    }
  }

  return {
    status: 'claimed',
    store: {
      ...store,
      orders: {
        ...store.orders,
        [claimedOrder.clientReference]: claimedOrder,
      },
      processedSelarReceipts: nextReceipts,
    },
    order: claimedOrder,
  };
}


