import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  MessageSquareText,
  Pill,
  Stethoscope,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { PricingGridSkeleton } from '../components/Skeleton';
import { MedPilotApiError, medPilotApi } from '../services/api';
import { LANDING_FAQ_ITEMS } from '../utils/quickHelpGuide';
import type { PricingResponse } from '../types/medpilot';

type FooterInfoKey = 'about' | 'help' | 'privacy' | 'stg' | 'disclaimer' | null;

const FOOTER_INFO_CONTENT: Record<Exclude<FooterInfoKey, null>, { title: string; body: string[] }> = {
  about: {
    title: 'About Med Pilot AI',
    body: [
      'Med Pilot AI helps pharmacy and medical learners study Ghana Standard Treatment Guidelines (STG).',
      'Students, interns, and teachers can use AI chat, practice patient cases, and take short courses on mobile or desktop.',
    ],
  },
  help: {
    title: 'Help and Support',
    body: [
      'Need help signing in or buying credits? Send a message from the Feedback box on your Profile page.',
      'Forgot your password? Tap "Log In" and then tap "Forgot password?" to get a reset link in your email.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'We only save what your account needs: your sign-in details, school, study progress, and credits.',
      'Your chats and test answers stay private and are never shared unless you appear on the leaderboard.',
    ],
  },
  stg: {
    title: 'Ghana STG Information',
    body: [
      'Answers come from official Ghana Ministry of Health Standard Treatment Guidelines stored on our server.',
      'Always check the latest printed book and local hospital rules when treating real patients.',
    ],
  },
  disclaimer: {
    title: 'Medical Disclaimer',
    body: [
      'Med Pilot AI is for study and training only.',
      'It is not medical advice and must not replace a licensed doctor or pharmacist.',
    ],
  },
};

const START_STEPS = [
  {
    number: '01',
    title: 'Create your free account',
    detail:
      'Tap "Create Free Account". Enter your name, pick your role, choose your school or hospital, and add your email and password. Takes about 1 minute.',
  },
  {
    number: '02',
    title: 'Log in anytime with your email',
    detail:
      'You get 10 free credits right away with no payment card needed. Next time you visit, just tap "Log In" and enter your email and password.',
  },
  {
    number: '03',
    title: 'Start learning right away',
    detail:
      'Use the simple bar at the bottom of your screen to open Chat, Courses, Cases, Tests, or Profile. Everything is clearly labeled in one place.',
  },
];

const APP_FEATURES = [
  {
    number: '01',
    title: 'Ask AI Questions',
    where: 'Bottom menu → Chat',
    description:
      'Type any question about drug doses, side effects, or treatments and get a plain answer with the exact Ghana STG book page.',
    icon: MessageSquareText,
  },
  {
    number: '02',
    title: 'Take Practice Tests',
    where: 'Bottom menu → Tests',
    description:
      'Pick a timed or untimed multiple-choice test, answer at your own pace, and see your score and explanations as soon as you finish.',
    icon: ClipboardCheck,
  },
  {
    number: '03',
    title: 'Read Short Courses',
    where: 'Bottom menu → Courses',
    description:
      'Follow easy step-by-step pharmacy lessons on your phone. Finish the lesson and score 70% or higher on the quiz to complete it.',
    icon: BookOpen,
  },
  {
    number: '04',
    title: 'Patient Cases & Drug Drills',
    where: 'Bottom menu → Cases / Tests',
    description:
      'Practice real patient stories with quick grading feedback, and match Ghana brand-name drugs to their generic ingredients.',
    icon: Stethoscope,
  },
];

export function LandingPage() {
  const [pricingData, setPricingData] = useState<PricingResponse | null>(null);
  const [pricingLoading, setPricingLoading] = useState<boolean>(true);
  const [pricingError, setPricingError] = useState<{
    message: string;
    isConfigMissing: boolean;
  } | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [deskImgError, setDeskImgError] = useState(false);
  const [activeFooterModal, setActiveFooterModal] = useState<FooterInfoKey>(null);

  const loadPricing = async () => {
    setPricingLoading(true);
    setPricingError(null);
    try {
      const res = await medPilotApi.listPricing();
      setPricingData(res);
    } catch (err) {
      if (err instanceof MedPilotApiError) {
        setPricingError({ message: err.message, isConfigMissing: err.isConfigMissing });
      } else {
        setPricingError({
          message: 'Unable to load pricing from backend.',
          isConfigMissing: false,
        });
      }
    } finally {
      setPricingLoading(false);
    }
  };

  useEffect(() => {
    void loadPricing();
  }, []);

  useEffect(() => {
    if (!activeFooterModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveFooterModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFooterModal]);

  const packs = pricingData?.packs ?? [];
  const chatCost = pricingData?.costs?.chatRequest ?? 1;
  const caseCost = pricingData?.costs?.caseUnlock ?? pricingData?.costs?.caseGeneration ?? 5;
  const gradingCost = pricingData?.costs?.caseGrading ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean 3-Zone Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2 font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <BrandMark className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span>Med Pilot AI</span>
          </a>

          <nav
            aria-label="Page sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#how-it-works"
              className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0"
            >
              What You Get
            </a>
            <a
              href="#pricing"
              className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#help"
              className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0"
            >
              Help
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/auth?mode=signin"
              className="text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 min-h-[40px] inline-flex items-center px-1"
            >
              Log In
            </Link>
            <Link
              to="/auth?mode=signup"
              className="app-press inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Sign Up Free
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* 1. HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
                Ghana Standard Treatment Guidelines
              </p>

              <h1 className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.1] text-balance">
                Learn pharmacy and STG without confusion
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Scroll down to see how it works. Ask drug questions, read short courses, solve patient cases, and take practice tests right on your phone or laptop.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
                <Link
                  to="/auth?mode=signup"
                  className="app-press inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Create Free Account</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  to="/auth?mode=signin"
                  className="app-press inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-base font-semibold transition-colors whitespace-nowrap"
                >
                  Log In
                </Link>
              </div>

              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Free to join · Includes 10 free credits · No card needed
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-64 sm:h-80 lg:h-full lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_clinical_pharmacy_1795032211610.jpg"
                    alt="Pharmacy learners reviewing Ghana treatment guidelines together on a tablet"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-teal-900 to-slate-900 text-white text-center">
                    <Stethoscope className="w-12 h-12 text-teal-300 mb-3" aria-hidden="true" />
                    <p className="font-display font-semibold text-lg">
                      Ghana STG Learning Workspace
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. HOW TO START IN 3 EASY STEPS */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <div className="max-w-2xl">
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance">
                How to get started in 3 easy steps
              </h2>
              <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
                No technical setup required. Just follow these three steps from your phone or computer.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
              {START_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col"
                >
                  <span className="font-mono text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                    Step {step.number}
                  </span>
                  <h3 className="mt-2 font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link
                to="/auth?mode=signup"
                className="app-press inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>Go to Sign-Up Form</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/auth?mode=signin"
                className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline min-h-[44px] inline-flex items-center"
              >
                Already have an account? Log in here
              </Link>
            </div>
          </div>
        </section>

        {/* 3. WHAT YOU CAN DO INSIDE THE APP */}
        <section id="features" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance">
                Everything you need to study, easy to find
              </h2>
              <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
                After you log in, you will see these four study tools in the menu at the bottom of your screen.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
                {APP_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <article
                      key={feat.number}
                      className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Icon className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                        <span>{feat.where}</span>
                      </div>
                      <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                        {feat.number}. {feat.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {feat.description}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-64 sm:h-80 lg:h-full lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
                {!deskImgError ? (
                  <img
                    src="/src/assets/images/stg_study_desk_1795032256943.jpg"
                    alt="Ghana STG study guide and structured pharmacy study notes on a desk"
                    referrerPolicy="no-referrer"
                    onError={() => setDeskImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-center">
                    <Pill className="w-10 h-10 mb-2 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <span className="text-sm font-medium">Ghana STG Reference &amp; Practice</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 4. SIMPLE PRICING */}
        <section
          id="pricing"
          className="scroll-mt-20 border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance">
                  Start free with 10 credits. Pay only if you need more.
                </h2>
                <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
                  Buy extra credits anytime with MTN MoMo, Telecel Cash, Bank Card, or Bank Transfer through Selar.
                </p>
              </div>
              <Link
                to="/pricing"
                className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 min-h-[40px] inline-flex items-center"
              >
                Open Full Pricing Page →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-slate-200 dark:border-slate-800 text-sm">
              <div className="flex items-center justify-between sm:block">
                <span className="text-slate-600 dark:text-slate-400">1 AI Chat Question</span>
                <p className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {chatCost} {chatCost === 1 ? 'credit' : 'credits'}
                </p>
              </div>
              <div className="flex items-center justify-between sm:block">
                <span className="text-slate-600 dark:text-slate-400">Unlock 1 Patient Case</span>
                <p className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {caseCost} {caseCost === 1 ? 'credit' : 'credits'}
                </p>
              </div>
              <div className="flex items-center justify-between sm:block">
                <span className="text-slate-600 dark:text-slate-400">Case Grading Feedback</span>
                <p className="font-mono font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                  {gradingCost === 0 ? 'Free' : `${gradingCost} credit`}
                </p>
              </div>
            </div>

            {pricingLoading ? (
              <PricingGridSkeleton compact />
            ) : pricingError ? (
              <BackendStatusBanner
                title="Live Pricing Unavailable"
                message={pricingError.message}
                isConfigMissing={pricingError.isConfigMissing}
                onRetry={loadPricing}
              />
            ) : packs.length === 0 ? (
              <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-600 dark:text-slate-400">
                No credit packs are listed right now.{' '}
                <Link to="/pricing" className="text-teal-700 dark:text-teal-400 font-semibold underline">
                  Visit the Pricing page
                </Link>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {packs.map((pack) => {
                  const isFeatured = pack.code === 'standard';
                  const priceNum = Number(pack.price || 0);
                  return (
                    <article
                      key={pack.id}
                      className={`rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border p-6 flex flex-col justify-between ${
                        isFeatured
                          ? 'border-teal-700 dark:border-teal-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{isFeatured ? 'Most Popular' : 'One-time payment'}</span>
                          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                            {pack.credits} credits
                          </span>
                        </div>
                        <h3 className="mt-2 font-display font-bold text-xl text-slate-900 dark:text-white">
                          {pack.name}
                        </h3>
                        <p className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {pack.currency} {priceNum.toFixed(2)}
                        </p>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          {pricingData?.creditsExpire ? 'Valid for a limited time' : 'Credits never expire'}
                        </p>
                      </div>

                      <Link
                        to="/pricing"
                        className={`app-press mt-6 inline-flex items-center justify-center min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                          isFeatured
                            ? 'bg-teal-700 hover:bg-teal-800 text-white'
                            : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                        }`}
                      >
                        Buy {pack.name}
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 5. COMMON QUESTIONS (PLAIN ENGLISH FAQ) */}
        <section id="help" className="scroll-mt-20 max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white">
              Common questions
            </h2>
            <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
              Plain answers so you never feel stuck.
            </p>
          </div>

          <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {LANDING_FAQ_ITEMS.map((item) => (
              <div key={item.id} className="py-5 sm:py-6">
                <h3 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
                  {item.question}
                </h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. FINAL CALL TO ACTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-20">
          <div className="rounded-2xl bg-teal-900 text-white px-6 py-10 sm:px-12 sm:py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-balance">
                Ready to start studying?
              </h2>
              <p className="mt-2 text-base text-teal-100 leading-relaxed">
                Create your free account in 1 minute and get 10 free credits right away.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to="/auth?mode=signup"
                className="app-press inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-white hover:bg-teal-50 text-teal-900 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                <span>Create Free Account</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/auth?mode=signin"
                className="app-press inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-xl border border-teal-500/70 hover:bg-teal-800 text-white text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                Log In
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setActiveFooterModal('about')}
                className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] cursor-pointer"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => setActiveFooterModal('help')}
                className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] cursor-pointer"
              >
                Help
              </button>
              <button
                type="button"
                onClick={() => setActiveFooterModal('privacy')}
                className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] cursor-pointer"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setActiveFooterModal('stg')}
                className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] cursor-pointer"
              >
                STG Info
              </button>
              <button
                type="button"
                onClick={() => setActiveFooterModal('disclaimer')}
                className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[40px] cursor-pointer"
              >
                Disclaimer
              </button>
            </div>
            <ThemeToggle showLabel />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <p>For Ghana STG study only. Not medical advice.</p>
            <p>© 2026 Med Pilot AI</p>
          </div>
        </div>
      </footer>

      {/* Footer Info Sheet / Modal */}
      {activeFooterModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveFooterModal(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
        >
          <div className="max-w-lg w-full rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-lg animate-sheet-up pb-safe">
            <div className="flex items-start justify-between gap-4">
              <h3
                id="footer-modal-title"
                className="font-display font-bold text-lg text-slate-900 dark:text-white"
              >
                {FOOTER_INFO_CONTENT[activeFooterModal].title}
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setActiveFooterModal(null)}
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {FOOTER_INFO_CONTENT[activeFooterModal].body.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveFooterModal(null)}
                className="app-press min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
