import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { PaymentVerificationSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type { PaymentVerificationResult } from '../types/medpilot';

const MAX_AUTO_POLL_ATTEMPTS = 22;

export function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const reference =
    searchParams.get('clientReference') ||
    searchParams.get('reference') ||
    searchParams.get('trxref') ||
    searchParams.get('order_id') ||
    '';
  const checkoutEmailParam = (searchParams.get('email') || '').trim();
  const cancelledParam =
    searchParams.get('cancelled') === '1' || searchParams.get('cancelled') === 'true';
  const receiptParam =
    searchParams.get('receipt') === '1' || searchParams.get('receipt') === 'true';
  const { refreshProfile, profile } = useAuth();

  const checkoutEmailDiffers = Boolean(
    checkoutEmailParam &&
      profile?.email &&
      checkoutEmailParam.toLowerCase() !== profile.email.toLowerCase(),
  );

  const [result, setResult] = useState<PaymentVerificationResult | null>(null);
  const [autoSyncActive, setAutoSyncActive] = useState(false);
  const [showManualReceiptForm, setShowManualReceiptForm] = useState(receiptParam);
  const [pollAttempt, setPollAttempt] = useState(0);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const pollAttemptsRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [receiptInput, setReceiptInput] = useState('');
  const [receiptNoteInput, setReceiptNoteInput] = useState('');
  const [claimPackCode, setClaimPackCode] = useState<'basic' | 'standard' | 'premium'>('basic');
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);
  const [noOrderFallback, setNoOrderFallback] = useState(false);

  const verifyOrder = useCallback(
    async (silent = false, options?: { cancelled?: boolean; resetPollWindow?: boolean }) => {
      if (options?.resetPollWindow) {
        pollAttemptsRef.current = 0;
        setPollAttempt(0);
        setPollTimedOut(false);
      }
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const [verifyOutcome, configOutcome] = await Promise.allSettled([
          medPilotApi.verifySelarPayment(reference, {
            cancelled: options?.cancelled ?? cancelledParam,
          }),
          silent ? Promise.resolve(null) : medPilotApi.getSelarConfig(),
        ]);

        if (configOutcome.status === 'fulfilled' && configOutcome.value) {
          setAutoSyncActive(Boolean(configOutcome.value.webhookSecretConfigured));
        }

        if (verifyOutcome.status === 'fulfilled') {
          const res = verifyOutcome.value;
          setNoOrderFallback(false);
          setResult(res);
          if (typeof res.webhookSecretConfigured === 'boolean') {
            setAutoSyncActive(res.webhookSecretConfigured);
          }
          if (res.status === 'paid') {
            await refreshProfile();
          }
        } else {
          const err = verifyOutcome.reason;
          const statusCode = err instanceof MedPilotApiError ? err.status : undefined;
          if (statusCode === 404) {
            setNoOrderFallback(true);
          } else if (!silent) {
            setError({
              message: err instanceof Error ? err.message : 'Unable to verify payment.',
              isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
            });
          }
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [reference, cancelledParam, refreshProfile],
  );

  useEffect(() => {
    void verifyOrder(false, { resetPollWindow: true });
  }, [verifyOrder]);

  useEffect(() => {
    if (checkoutEmailDiffers) {
      setShowManualReceiptForm(true);
    }
  }, [checkoutEmailDiffers]);

  // Auto-poll every 4s up to 22 attempts (~88 seconds) without resetting on each response
  const orderMode = result?.order?.mode;
  const orderReceiptSubmittedAt = result?.order?.receiptSubmittedAt;
  const resultStatus = result?.status;
  const isUnsettledLive =
    noOrderFallback ||
    (orderMode === 'live' &&
      !orderReceiptSubmittedAt &&
      (resultStatus === 'initiated' || resultStatus === 'pending'));
  const shouldPoll = autoSyncActive && isUnsettledLive && !pollTimedOut;

  useEffect(() => {
    if (!shouldPoll) return;

    const timer = window.setInterval(() => {
      pollAttemptsRef.current += 1;
      setPollAttempt(pollAttemptsRef.current);
      if (pollAttemptsRef.current >= MAX_AUTO_POLL_ATTEMPTS) {
        window.clearInterval(timer);
        setPollTimedOut(true);
        setShowManualReceiptForm(true);
        return;
      }
      void verifyOrder(true);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [shouldPoll, verifyOrder]);

  const handleTestOutcome = async (outcome: 'paid' | 'failed' | 'cancelled') => {
    const targetRef = result?.order?.clientReference || reference;
    if (!targetRef || acting) return;
    setActing(true);
    setError(null);
    try {
      const res = await medPilotApi.completeSelarTestPayment({
        clientReference: targetRef,
        outcome,
      });
      setResult(res);
      if (res.status === 'paid') {
        await refreshProfile();
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Test payment action failed.',
        isConfigMissing: false,
      });
    } finally {
      setActing(false);
    }
  };

  const handleSubmitReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (acting) return;

    const targetRef = result?.order?.clientReference || reference || undefined;
    const cleanReceipt = receiptInput.trim();
    if (cleanReceipt.length < 4) {
      setReceiptError('Enter your valid Selar Receipt / Order ID (at least 4 characters).');
      return;
    }

    setActing(true);
    setReceiptError(null);
    setError(null);
    try {
      const res = await medPilotApi.submitSelarReceipt({
        ...(targetRef ? { clientReference: targetRef } : { packCode: claimPackCode }),
        ...(noOrderFallback ? { packCode: claimPackCode } : {}),
        selarOrderId: cleanReceipt,
        ...(receiptNoteInput.trim() ? { receiptNote: receiptNoteInput.trim() } : {}),
      });
      setNoOrderFallback(false);
      setResult(res);
      if (res.status === 'paid') {
        await refreshProfile();
      }
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : 'Unable to submit Selar receipt. Please try again.',
      );
    } finally {
      setActing(false);
    }
  };

  const handleCancelLiveOrder = async () => {
    const targetRef = result?.order?.clientReference || reference;
    if (!targetRef || acting) return;
    setActing(true);
    setReceiptError(null);
    setError(null);
    try {
      const res = await medPilotApi.verifySelarPayment(targetRef, { cancelled: true });
      setResult(res);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setActing(false);
    }
  };

  const order = result?.order;
  const status = result?.status;
  const isTestPending =
    order?.mode === 'test' && (status === 'pending' || status === 'initiated');
  const isLiveReceiptForm =
    noOrderFallback ||
    (order?.mode === 'live' &&
      (status === 'initiated' || status === 'pending') &&
      !order.receiptSubmittedAt);
  const isReceiptAwaitingReview =
    order?.mode === 'live' && status === 'pending' && Boolean(order.receiptSubmittedAt);
  const isSuccess = status === 'paid';
  const isCancelled = status === 'cancelled';
  const isFailed = status === 'failed' || status === 'expired';
  const isLivePending = !isTestPending && (status === 'pending' || status === 'initiated');

  return (
    <AuthenticatedShell pageTitle="Selar Payment">
      <div className="max-w-xl mx-auto space-y-5">
        {error && (
          <BackendStatusBanner
            title="Payment Verification Status"
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={() => void verifyOrder(false)}
          />
        )}

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
          {loading ? (
            <div className="space-y-4 text-center">
              <PaymentVerificationSkeleton />
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {reference ? `Verifying Selar order: ${reference}` : 'Checking your latest Selar order...'}
              </p>
            </div>
          ) : !result && !noOrderFallback && error ? (
            <div className="text-center space-y-4">
              <XCircle className="w-10 h-10 text-amber-600 mx-auto" aria-hidden="true" />
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Unable to Load Selar Order
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Click Check Again or return to Credit Packs to review your payment.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void verifyOrder(false)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Check Again</span>
                </button>
                <Link
                  to="/pricing"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center"
                >
                  Go to Credit Packs
                </Link>
              </div>
            </div>
          ) : isTestPending && order ? (
            <div data-testid="selar-test-terminal" className="space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    Selar Test Sandbox Terminal
                  </p>
                  <h2 className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">
                    Simulate Selar Payment Outcome
                  </h2>
                </div>
                <ShieldCheck className="w-6 h-6 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
              </div>

              <dl className="grid grid-cols-2 gap-4 text-sm bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Reference</dt>
                  <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {order.clientReference}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Amount Due</dt>
                  <dd className="mt-0.5 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {order.currency} {Number(order.amountGhs || 0).toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Credit Pack</dt>
                  <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                    {order.packName} (+{order.credits} credits)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Account Email</dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-700 dark:text-slate-300 truncate">
                    {order.userEmail || profile?.email}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5">
                <button
                  type="button"
                  data-testid="test-approve-payment"
                  disabled={acting}
                  onClick={() => void handleTestOutcome('paid')}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {acting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Approve Test Payment (+{order.credits} Credits)</span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="test-fail-payment"
                    disabled={acting}
                    onClick={() => void handleTestOutcome('failed')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Simulate Failed Payment</span>
                  </button>

                  <button
                    type="button"
                    data-testid="test-cancel-payment"
                    disabled={acting}
                    onClick={() => void handleTestOutcome('cancelled')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Cancel Payment</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Failed and cancelled simulations enforce strict server-side rules: zero credits are added and the order cannot be replayed later to claim credits.
              </p>
            </div>
          ) : isLiveReceiptForm ? (
            <div data-testid="selar-receipt-claim-form" className="space-y-6">
              {autoSyncActive ? (
                <div className="text-center space-y-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div
                    className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
                      pollTimedOut
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                        : 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800'
                    }`}
                  >
                    {pollTimedOut ? (
                      <Clock className="w-6 h-6 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                    ) : (
                      <Loader2 className="w-6 h-6 text-teal-700 dark:text-teal-400 animate-spin" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <p
                      className={`text-xs font-medium ${
                        pollTimedOut
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {pollTimedOut
                        ? 'Auto-Check Paused After 90 Seconds'
                        : `Automatic Gmail Receipt Sync Active · Check ${Math.min(
                            pollAttempt + 1,
                            MAX_AUTO_POLL_ATTEMPTS,
                          )} of ${MAX_AUTO_POLL_ATTEMPTS}`}
                    </p>
                    <h2
                      data-testid="payment-result-heading"
                      className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white"
                    >
                      {pollTimedOut
                        ? 'Still Waiting for Selar Email Confirmation'
                        : 'Confirming Your Selar Payment Automatically'}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      {pollTimedOut
                        ? 'We have not received the automatic Gmail receipt sync for this purchase yet. Submit your Selar Receipt / Order ID below, or run your 1-minute Gmail trigger and click Check Status Now.'
                        : 'Once your Selar payment completes, our automated Gmail receipt sync unlocks your credits within ~60 seconds.'}
                    </p>
                  </div>

                  {checkoutEmailDiffers && (
                    <div
                      role="status"
                      className="text-left rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-100"
                    >
                      You checked out on Selar using{' '}
                      <span className="font-mono font-semibold">{checkoutEmailParam}</span>, which
                      differs from your Med Pilot AI account (
                      <span className="font-mono font-semibold">{profile?.email}</span>). Enter your
                      Selar Receipt / Order ID below to link and claim those credits directly to this
                      account.
                    </div>
                  )}

                  <div className="flex flex-wrap justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void verifyOrder(false, { resetPollWindow: true })}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>Check Status Now</span>
                    </button>
                    <Link
                      to="/pricing"
                      className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center"
                    >
                      Back to Credit Packs
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      Step 2 of 2 · Confirm Selar Payment
                    </p>
                    <h2
                      data-testid="payment-result-heading"
                      className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white"
                    >
                      Submit Your Selar Receipt ID
                    </h2>
                  </div>
                  <Receipt className="w-6 h-6 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                </div>
              )}

              {autoSyncActive && !showManualReceiptForm && !pollTimedOut ? (
                <div className="text-center space-y-2 pt-1">
                  <button
                    type="button"
                    data-testid="toggle-manual-receipt"
                    onClick={() => setShowManualReceiptForm(true)}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Already have your Selar Order / Receipt ID or used another email? Enter it now
                  </button>
                </div>
              ) : (
                <>

              {order ? (
                <dl className="grid grid-cols-2 gap-4 text-sm bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Order Reference</dt>
                    <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {order.clientReference}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Amount Paid</dt>
                    <dd className="mt-0.5 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {order.currency} {Number(order.amountGhs || 0).toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Credit Pack</dt>
                    <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                      {order.packName} (+{order.credits} credits)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Account Email</dt>
                    <dd className="mt-0.5 font-mono text-xs text-slate-700 dark:text-slate-300 truncate">
                      {order.userEmail || profile?.email}
                    </dd>
                  </div>
                </dl>
              ) : (
                <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div>
                    <label
                      htmlFor="claim-pack-select"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      Purchased Credit Pack *
                    </label>
                    <select
                      id="claim-pack-select"
                      value={claimPackCode}
                      onChange={(e) =>
                        setClaimPackCode(e.target.value as 'basic' | 'standard' | 'premium')
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="basic">Basic — GHS 10.00 (5 credits)</option>
                      <option value="standard">Standard — GHS 50.00 (50 credits)</option>
                      <option value="premium">Premium — GHS 100.00 (300 credits)</option>
                    </select>
                  </div>
                  {profile?.email && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Crediting account: <span className="font-mono font-medium">{profile.email}</span>
                    </p>
                  )}
                </div>
              )}

              {order?.checkoutUrl && /^https?:\/\//i.test(order.checkoutUrl) && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/20 px-4 py-3 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-slate-700 dark:text-slate-300">
                      Haven&apos;t paid on Selar yet?
                    </span>
                    <a
                      href={order.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                    >
                      Open Selar.com Checkout Portal →
                    </a>
                  </div>
                  {order.fallbackCheckoutUrl && /^https?:\/\//i.test(order.fallbackCheckoutUrl) && (
                    <div className="pt-2 border-t border-teal-200/70 dark:border-teal-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-400">
                        Selar stalled on slow mobile or Safari?
                      </span>
                      <a
                        href={order.fallbackCheckoutUrl}
                        data-testid="callback-lite-selar-link"
                        className="font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                      >
                        Open Lite Selar Page (This Tab) →
                      </a>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmitReceipt} className="space-y-4">
                <div>
                  <label
                    htmlFor="selar-receipt-id"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Selar Receipt / Order ID *
                  </label>
                  <input
                    id="selar-receipt-id"
                    data-testid="selar-receipt-input"
                    type="text"
                    required
                    value={receiptInput}
                    onChange={(e) => setReceiptInput(e.target.value)}
                    placeholder="e.g. SLR-849201 or Order ID from your Selar email"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Find this on your Selar payment confirmation screen or receipt email.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="selar-receipt-note"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    Payment Name or Mobile Money Number (Optional)
                  </label>
                  <input
                    id="selar-receipt-note"
                    type="text"
                    value={receiptNoteInput}
                    onChange={(e) => setReceiptNoteInput(e.target.value)}
                    placeholder="e.g. Kwame Boateng · 024 XXX XXXX"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                {receiptError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
                  >
                    {receiptError}
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    data-testid="submit-selar-receipt"
                    disabled={acting}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {acting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>Submit Selar Receipt for Verification</span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {order && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => void handleCancelLiveOrder()}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold cursor-pointer"
                      >
                        I Didn&apos;t Complete Payment
                      </button>
                    )}
                    <Link
                      to="/pricing"
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center ${
                        !order ? 'sm:col-span-2' : ''
                      }`}
                    >
                      Back to Credit Packs
                    </Link>
                  </div>
                </div>
              </form>
                </>
              )}
            </div>
          ) : result ? (
            <div className="text-center space-y-5">
              {isSuccess ? (
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" aria-hidden="true" />
              ) : isLivePending ? (
                <Clock className="w-12 h-12 text-amber-600 mx-auto" aria-hidden="true" />
              ) : isCancelled ? (
                <XCircle className="w-12 h-12 text-slate-500 mx-auto" aria-hidden="true" />
              ) : (
                <XCircle className="w-12 h-12 text-red-600 mx-auto" aria-hidden="true" />
              )}

              <div>
                <h2
                  data-testid="payment-result-heading"
                  className="font-display font-bold text-2xl text-slate-900 dark:text-white"
                >
                  {isSuccess
                    ? 'Payment Confirmed'
                    : isReceiptAwaitingReview
                    ? 'Receipt Submitted — Pending Verification'
                    : isLivePending
                    ? 'Awaiting Selar Confirmation'
                    : isCancelled
                    ? 'Payment Cancelled'
                    : 'Payment Failed'}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {isReceiptAwaitingReview
                    ? 'We received your Selar receipt ID. Your credits unlock automatically as soon as your payment is verified.'
                    : result.message ||
                      (isSuccess
                        ? 'Your Selar payment has been verified and your credits are ready.'
                        : isLivePending
                        ? 'Waiting for Selar confirmation for your checkout.'
                        : 'No credits were added to your account.')}
                </p>
              </div>

              {order && (
                <dl className="grid grid-cols-2 gap-3 text-left text-xs bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      {order.selarOrderId ? 'Selar Receipt ID' : 'Reference'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                      {order.selarOrderId || order.clientReference}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Credits Added</dt>
                    <dd
                      data-testid="payment-credits-added"
                      className={`mt-0.5 font-mono font-bold tabular-nums ${
                        isSuccess
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isSuccess
                        ? result.alreadyCredited
                          ? `+${order.credits} (already credited)`
                          : `+${result.creditsAdded || order.credits} Credits`
                        : '0 Credits'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 dark:text-white tabular-nums">
                      {order.currency} {Number(order.amountGhs || 0).toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Wallet Balance</dt>
                    <dd
                      data-testid="payment-wallet-balance"
                      className="mt-0.5 font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums"
                    >
                      {profile?.credits ?? result.credits?.balance ?? 0} credits
                    </dd>
                  </div>
                </dl>
              )}

              <div className="pt-2 flex flex-wrap justify-center gap-3">
                {isLivePending && (
                  <button
                    type="button"
                    onClick={() => void verifyOrder(false)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Check Status Again</span>
                  </button>
                )}

                {(isFailed || isCancelled) && (
                  <Link
                    to="/pricing"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center"
                  >
                    Try Another Payment
                  </Link>
                )}

                {isSuccess && (
                  <Link
                    to="/chat"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center"
                  >
                    Continue Studying
                  </Link>
                )}

                <Link
                  to="/pricing"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center"
                >
                  Back to Credit Packs
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </AuthenticatedShell>
  );
}
