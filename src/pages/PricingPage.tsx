import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { PricingGridSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type {
  CreditPack,
  PricingResponse,
  SelarConfigResponse,
  SelarPaymentOrder,
} from '../types/medpilot';

function createCheckoutSessionKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getPackAudienceLabel(code: string): string {
  if (code === 'basic') return 'Quick clinical revision';
  if (code === 'premium') return 'Full exam mastery';
  return 'Regular pharmacy practice';
}

function getPackHighlights(pack: CreditPack): string[] {
  const chats = pack.credits;
  const caseUnlocks = Math.floor(pack.credits / 5);
  return [
    `${chats} STG AI chat messages (1 credit per new message)`,
    caseUnlocks >= 1
      ? `Unlock ${caseUnlocks} clinical case ${caseUnlocks === 1 ? 'study' : 'studies'} (5 credits each)`
      : 'Top-up credits for AI chat & case unlocks',
    'Credits never expire with instant receipt tracking',
  ];
}

function renderOrderStatus(order: SelarPaymentOrder) {
  const { status } = order;
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Paid</span>
      </span>
    );
  }
  if (status === 'pending' && order.receiptSubmittedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Pending Verification</span>
      </span>
    );
  }
  if (status === 'pending' || status === 'initiated') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{order.mode === 'live' ? 'Awaiting Receipt' : 'Pending'}</span>
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Failed</span>
    </span>
  );
}

export function PricingPage() {
  const { session, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [pricing, setPricing] = useState<PricingResponse | null>(null);
  const [selarConfig, setSelarConfig] = useState<SelarConfigResponse | null>(null);
  const [orders, setOrders] = useState<SelarPaymentOrder[]>([]);
  const [verifiedPurchasedCredits, setVerifiedPurchasedCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  // Selar Checkout Modal state
  const [selectedPack, setSelectedPack] = useState<CreditPack | null>(null);
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState('');
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [cancellingPrepared, setCancellingPrepared] = useState(false);
  const [preparedLiveCheckout, setPreparedLiveCheckout] = useState<{
    clientReference: string;
    checkoutUrl: string;
    fallbackCheckoutUrl?: string | null;
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const fetchPlansAndConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const configPromise = medPilotApi.getSelarConfig();
      const pricingPromise = medPilotApi.listPricing();

      const configRes = await configPromise.catch(() => null);
      if (configRes) {
        setSelarConfig(configRes);
        setPricing({
          packs: configRes.packs,
          costs: configRes.costs,
          creditsExpire: false,
          paymentsEnabled: true,
        });
        setLoading(false);
      }

      const pricingRes = await pricingPromise.catch((err) => {
        if (!configRes) throw err;
        return null;
      });

      if (pricingRes) {
        setPricing(pricingRes);
      }
    } catch (err) {
      if (err instanceof MedPilotApiError) {
        setError({ message: err.message, isConfigMissing: err.isConfigMissing });
      } else {
        setError({
          message: 'Failed to retrieve credit packs from the server.',
          isConfigMissing: false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUserOrders = useCallback(async () => {
    if (!session) {
      setOrders([]);
      setVerifiedPurchasedCredits(0);
      return;
    }
    setLoadingOrders(true);
    try {
      const res = await medPilotApi.listSelarOrders();
      setOrders(res.orders || []);
      setVerifiedPurchasedCredits(
        res.totalVerifiedSelarCredits ?? res.verifiedPurchasedCredits ?? 0,
      );
    } catch {
      // Non-blocking if temporary fetch error occurs
    } finally {
      setLoadingOrders(false);
    }
  }, [session]);

  useEffect(() => {
    void fetchPlansAndConfig();
  }, [fetchPlansAndConfig]);

  useEffect(() => {
    void fetchUserOrders();
  }, [fetchUserOrders]);

  const packs = useMemo(
    () => (pricing?.packs?.length ? pricing.packs : selarConfig?.packs ?? []),
    [pricing, selarConfig],
  );

  const openCheckoutModal = (pack: CreditPack) => {
    setCheckoutError(null);
    setPreparedLiveCheckout(null);
    setBannerFeedback(null);
    if (!session) {
      navigate('/auth?mode=signup', { state: { from: '/pricing' } });
      return;
    }
    setSelectedPack(pack);
    setCheckoutIdempotencyKey(createCheckoutSessionKey());
  };

  const closeCheckoutModal = () => {
    if (submittingCheckout || cancellingPrepared) return;
    setSelectedPack(null);
    setPreparedLiveCheckout(null);
    setCheckoutError(null);
  };

  const handleCancelPreparedCheckout = async () => {
    if (!preparedLiveCheckout || cancellingPrepared) return;
    setCancellingPrepared(true);
    setCheckoutError(null);
    const targetRef = preparedLiveCheckout.clientReference;
    try {
      await medPilotApi.verifySelarPayment(targetRef, { cancelled: true });
      await fetchUserOrders();
      setSelectedPack(null);
      setPreparedLiveCheckout(null);
      setBannerFeedback({
        type: 'info',
        message: `Checkout ${targetRef} cancelled. No credits were added.`,
      });
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to cancel checkout right now.',
      );
    } finally {
      setCancellingPrepared(false);
    }
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPack || submittingCheckout) return;

    setSubmittingCheckout(true);
    setCheckoutError(null);
    try {
      const res = await medPilotApi.initiateSelarPayment({
        packId: selectedPack.id,
        packCode: selectedPack.code,
        idempotencyKey: checkoutIdempotencyKey,
      });

      if (res.reusedExisting) {
        setBannerFeedback({
          type: 'info',
          message: `Resuming your active checkout ${res.clientReference} to prevent duplicate charges.`,
        });
      }

      if (res.mode === 'live' && /^https?:\/\//i.test(res.checkoutUrl)) {
        setPreparedLiveCheckout({
          clientReference: res.clientReference,
          checkoutUrl: res.checkoutUrl,
          fallbackCheckoutUrl:
            res.fallbackCheckoutUrl ?? res.order?.fallbackCheckoutUrl ?? null,
        });
      } else {
        setSelectedPack(null);
        navigate(
          `/payment-callback?clientReference=${encodeURIComponent(res.clientReference)}${
            res.mode === 'test' ? '&mode=test' : ''
          }`,
        );
      }
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to start Selar checkout.',
      );
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const handleReverifyOrder = async (order: SelarPaymentOrder) => {
    if (order.mode === 'test' && (order.status === 'pending' || order.status === 'initiated')) {
      navigate(
        `/payment-callback?clientReference=${encodeURIComponent(order.clientReference)}&mode=test`,
      );
      return;
    }

    if (
      order.mode === 'live' &&
      !order.receiptSubmittedAt &&
      (order.status === 'initiated' || order.status === 'pending')
    ) {
      navigate(`/payment-callback?clientReference=${encodeURIComponent(order.clientReference)}`);
      return;
    }

    setVerifyingRef(order.clientReference);
    setBannerFeedback(null);
    try {
      const res = await medPilotApi.verifySelarPayment(order.clientReference);
      await Promise.all([fetchUserOrders(), refreshProfile()]);
      setBannerFeedback({
        type: res.status === 'paid' ? 'success' : res.status === 'pending' || res.status === 'initiated' ? 'info' : 'error',
        message:
          res.message ||
          (res.status === 'paid'
            ? `Order ${order.clientReference} confirmed.`
            : `Order ${order.clientReference} status: ${res.status}.`),
      });
    } catch (err) {
      setBannerFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to check order status.',
      });
    } finally {
      setVerifyingRef(null);
    }
  };

  const isTestMode = (selarConfig?.mode ?? 'test') === 'test';
  const costs = pricing?.costs ?? selarConfig?.costs;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display font-bold text-lg text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <BrandMark className="w-8 h-8" />
            <span>Med Pilot AI</span>
          </Link>

          <nav
            aria-label="Primary Billing Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <Link to="/" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Home
            </Link>
            <Link to="/modules" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Courses
            </Link>
            <Link to="/tests" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Tests
            </Link>
            <Link to="/profile" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Profile
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
            <Link
              to={session ? '/chat' : '/auth?mode=signin'}
              className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              {session ? 'Back to App' : 'Log In'}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        {/* Hero & Wallet Summary */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7">
            <div>
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                Pay with MTN MoMo, Telecel Cash, Bank Card, or Transfer
              </p>
              <h1 className="mt-2 font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight text-slate-900 dark:text-white text-balance">
                Buy credits for Med Pilot AI
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Pick a credit pack below, pay safely in Ghana Cedis on Selar, and your credits are added right after your payment is confirmed.
              </p>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>Verified Selar receipt delivery</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>Zero credits added on failed or cancelled orders</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>10 free starter credits for new accounts</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {session ? 'Your Credit Wallet' : 'Checkout Mode'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    isTestMode
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isTestMode ? 'Selar Test Mode' : 'Selar Live Active'}</span>
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-2.5">
                <Coins className="w-6 h-6 text-teal-700 dark:text-teal-400 self-center" aria-hidden="true" />
                <span
                  data-testid="pricing-wallet-balance"
                  className="font-mono font-bold text-4xl text-slate-900 dark:text-white tabular-nums"
                >
                  {session ? profile?.credits ?? 0 : 10}
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  {session ? 'available credits' : 'free credits on signup'}
                </span>
              </div>

              {session && verifiedPurchasedCredits > 0 && (
                <p className="mt-1.5 text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  Includes +{verifiedPurchasedCredits} Selar verified credits
                </p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Supported Selar Payment Methods
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                MTN Mobile Money · Telecel Cash · Visa &amp; Mastercard · Bank Transfer
              </p>
              {isTestMode && (
                <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
                  Test mode is currently active so approved, failed, and cancelled checkouts can be verified safely before live Selar billing.
                </p>
              )}
            </div>
          </div>
        </section>

        {bannerFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              bannerFeedback.type === 'success'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                : bannerFeedback.type === 'error'
                ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {bannerFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : bannerFeedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
              ) : (
                <Clock className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
              )}
              <span>{bannerFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerFeedback(null)}
              aria-label="Dismiss message"
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Credit Packs Grid */}
        <section aria-labelledby="packs-heading" className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">Step 01</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">Pick a credit pack below</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tap the button on the pack you want.</p>
            </div>
            <div>
              <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">Step 02</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">Pay on Selar</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Use MTN MoMo, Telecel Cash, or Bank Card.</p>
            </div>
            <div>
              <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">Step 03</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">Get your credits</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Added after confirmation, or enter your Receipt ID.</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="packs-heading" className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                Choose a Credit Pack
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                One-time payment in Ghana Cedis · Credits never expire
              </p>
            </div>
            <Link
              to="/profile"
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              View Profile &amp; Credit History
            </Link>
          </div>

          {loading ? (
            <PricingGridSkeleton />
          ) : error ? (
            <BackendStatusBanner
              title="Unable to Load Live Pricing"
              message={error.message}
              isConfigMissing={error.isConfigMissing}
              onRetry={fetchPlansAndConfig}
            />
          ) : packs.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
              No active credit packs are currently available.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {packs.map((pack) => {
                const isFeatured = pack.code === 'standard';
                const packPrice = Number(pack.price || 0);
                const unitCost = (packPrice / Math.max(1, Number(pack.credits || 1))).toFixed(2);
                const highlights = getPackHighlights(pack);

                return (
                  <article
                    key={pack.id}
                    data-testid={`credit-pack-${pack.code}`}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border flex flex-col justify-between overflow-hidden transition-shadow ${
                      isFeatured
                        ? 'border-teal-700 dark:border-teal-500 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div
                        className={`h-1.5 w-full ${
                          isFeatured ? 'bg-teal-700 dark:bg-teal-500' : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                      <div className="p-6">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {getPackAudienceLabel(pack.code)}
                          </p>
                          {isFeatured && (
                            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                              Most Popular
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                            {pack.name}
                          </h3>
                          <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                            {pack.credits} credits
                          </span>
                        </div>

                        <div className="mt-4 flex items-baseline gap-2">
                          <span className="font-display font-bold text-3xl text-slate-900 dark:text-white tabular-nums">
                            {pack.currency} {packPrice.toFixed(2)}
                          </span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            · {pack.currency} {unitCost}/credit
                          </span>
                        </div>

                        <ul className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                          {highlights.map((line) => (
                            <li key={line} className="flex items-start gap-2.5">
                              <Check className="w-4 h-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="px-6 pb-6">
                      <button
                        type="button"
                        data-testid={`buy-pack-${pack.code}`}
                        onClick={() => openCheckoutModal(pack)}
                        className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                          isFeatured
                            ? 'bg-teal-700 hover:bg-teal-800 text-white'
                            : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                        }`}
                      >
                        <span>
                          {session
                            ? `Buy ${pack.name} — ${pack.currency} ${packPrice.toFixed(2)}`
                            : `Log In to Buy ${pack.name}`}
                        </span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Per-Action Credit Schedule & Selar Order History */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Per-Action Credit Usage
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Transparent rates applied across Med Pilot AI study tools
            </p>

            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">STG AI Chat Message</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {costs?.chatRequest ?? 1} credit
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">Unlock Case Study</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {costs?.caseUnlock ?? costs?.caseGeneration ?? 5} credits
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">Case Grading (up to 3 attempts)</span>
                <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                  {(costs?.caseGrading ?? 0) === 0 ? 'Free' : `${costs?.caseGrading} credit`}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">Paid Courses &amp; Practice Exams</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  One-time unlock
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Recent Selar Payment Orders
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Failed or cancelled orders never add credits and can be safely retried
                </p>
              </div>
              {session && (
                <button
                  type="button"
                  onClick={() => void fetchUserOrders()}
                  disabled={loadingOrders}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {!session ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Sign in to view your Selar payment receipts and transaction statuses.
              </div>
            ) : loadingOrders && orders.length === 0 ? (
              <div className="mt-5 space-y-2.5">
                <div className="h-10 rounded-lg skeleton-shimmer" />
                <div className="h-10 rounded-lg skeleton-shimmer" />
              </div>
            ) : orders.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No Selar orders yet. Select any credit pack above to top up your wallet.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Reference</th>
                      <th className="py-2.5 px-3 font-medium">Pack</th>
                      <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Credits</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {orders.slice(0, 8).map((order) => {
                      const canVerify = order.status === 'pending' || order.status === 'initiated';
                      const canRetry = order.status === 'failed' || order.status === 'cancelled';
                      const retryPack = packs.find((p) => p.code === order.packCode || p.id === order.packId);
                      return (
                        <tr key={order.clientReference} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 pr-3 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {order.clientReference}
                            {order.mode === 'test' && (
                              <span className="ml-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                                (Test)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {order.packName}
                          </td>
                          <td className="py-3 px-3 font-mono text-right text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                            {order.currency} {Number(order.amountGhs || 0).toFixed(2)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {renderOrderStatus(order)}
                          </td>
                          <td className="py-3 px-3 font-mono text-right tabular-nums whitespace-nowrap">
                            {order.creditsAwarded ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                +{order.credits}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">0</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            {canVerify ? (
                              <button
                                type="button"
                                disabled={verifyingRef === order.clientReference}
                                onClick={() => void handleReverifyOrder(order)}
                                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-50"
                              >
                                {order.mode === 'test'
                                  ? 'Complete Test'
                                  : !order.receiptSubmittedAt
                                  ? 'Submit Receipt'
                                  : 'Check Status'}
                              </button>
                            ) : canRetry && retryPack ? (
                              <button
                                type="button"
                                onClick={() => openCheckoutModal(retryPack)}
                                className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 hover:underline"
                              >
                                Retry
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">Settled</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Selar Checkout Confirmation Modal */}
      {selectedPack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="selar-checkout-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden animate-sheet-up">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="selar-checkout-title"
                  className="font-display font-bold text-lg text-slate-900 dark:text-white"
                >
                  Confirm Your Order
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isTestMode ? 'Test Mode · No real money charged' : 'Pay safely via Selar (MoMo, Card, or Transfer)'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCheckoutModal}
                disabled={submittingCheckout || cancellingPrepared}
                aria-label="Close checkout dialog"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
              {/* Server-Verified Order Summary */}
              <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Selected Pack</p>
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {selectedPack.name} · {selectedPack.credits} credits
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total</p>
                  <p className="font-mono font-bold text-lg text-teal-700 dark:text-teal-400 tabular-nums">
                    {selectedPack.currency} {Number(selectedPack.price || 0).toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Account Email Attribution Notice */}
              <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-800 dark:text-teal-300">
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Crediting Account: {profile?.email || 'Your Med Pilot AI account'}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {isTestMode
                    ? 'You will be taken to the Med Pilot AI test checkout terminal to verify approved, failed, or cancelled flows.'
                    : 'Your email will be pre-filled on Selar. After completing checkout, return to Med Pilot AI and enter your Selar Receipt / Order ID to unlock your credits.'}
                </p>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="pt-1 space-y-2.5">
                {preparedLiveCheckout ? (
                  <>
                    <a
                      href={preparedLiveCheckout.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        const targetRef = preparedLiveCheckout.clientReference;
                        window.setTimeout(() => {
                          setSelectedPack(null);
                          setPreparedLiveCheckout(null);
                          navigate(`/payment-callback?clientReference=${encodeURIComponent(targetRef)}`);
                        }, 300);
                      }}
                      data-testid="open-selar-portal-link"
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      <span>
                        Pay on Selar.com Now ({selectedPack.currency} {Number(selectedPack.price || 0).toFixed(2)})
                      </span>
                    </a>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-3 space-y-2">
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Slow mobile network or Selar page stalled on Safari?
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          data-testid="open-selar-lite-same-tab"
                          onClick={() => {
                            const liteUrl =
                              preparedLiveCheckout.fallbackCheckoutUrl ||
                              preparedLiveCheckout.checkoutUrl;
                            window.location.assign(liteUrl);
                          }}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold cursor-pointer"
                        >
                          Open Lite Selar in This Tab
                        </button>
                        {preparedLiveCheckout.fallbackCheckoutUrl && (
                          <a
                            href={preparedLiveCheckout.fallbackCheckoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="open-selar-lite-link"
                            onClick={() => {
                              const targetRef = preparedLiveCheckout.clientReference;
                              window.setTimeout(() => {
                                setSelectedPack(null);
                                setPreparedLiveCheckout(null);
                                navigate(
                                  `/payment-callback?clientReference=${encodeURIComponent(targetRef)}`,
                                );
                              }, 300);
                            }}
                            className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lite New Tab</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const targetRef = preparedLiveCheckout.clientReference;
                          setSelectedPack(null);
                          setPreparedLiveCheckout(null);
                          navigate(`/payment-callback?clientReference=${encodeURIComponent(targetRef)}&receipt=1`);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        Already Paid? Enter Receipt ID
                      </button>
                      <button
                        type="button"
                        data-testid="cancel-prepared-checkout"
                        disabled={cancellingPrepared}
                        onClick={() => void handleCancelPreparedCheckout()}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-medium cursor-pointer"
                      >
                        {cancellingPrepared ? 'Cancelling...' : 'Cancel Checkout'}
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="submit"
                    data-testid="confirm-selar-checkout"
                    disabled={submittingCheckout}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submittingCheckout ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Preparing Selar Checkout...</span>
                      </>
                    ) : (
                      <>
                        {isTestMode ? (
                          <Lock className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>
                          {isTestMode
                            ? `Open Selar Test Checkout (${selectedPack.currency} ${Number(selectedPack.price || 0).toFixed(2)})`
                            : `Proceed to Selar.com (${selectedPack.currency} ${Number(selectedPack.price || 0).toFixed(2)})`}
                        </span>
                      </>
                    )}
                  </button>
                )}
                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  Protected by server-side receipt verification &amp; anti-duplicate checkout locking
                </p>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
