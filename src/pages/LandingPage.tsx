import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  FileText,
  GraduationCap,
  Pill,
  PlayCircle,
  Sparkles,
  Stethoscope,
  VideoOff,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { PricingGridSkeleton } from '../components/Skeleton';
import {
  CreditUsageInfographic,
  HeroQuickMapInfographic,
  LaunchChecklistInfographic,
  PracticeLoopInfographic,
  StgFlowInfographic,
  WalkthroughFlowInfographic,
} from '../components/LandingInfographics';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type { PricingResponse } from '../types/medpilot';

interface WrittenGuideSection {
  id: string;
  title: string;
  summary: string;
  steps: string[];
}

const WRITTEN_GUIDE_SECTIONS: WrittenGuideSection[] = [
  {
    id: 'onboarding',
    title: 'Sign Up',
    summary: 'Make your free account in 1 minute.',
    steps: [
      'Pick Student, Teacher, or Intern.',
      'Choose your school or hospital name.',
      'Go straight to your dashboard with free credits.',
    ],
  },
  {
    id: 'ai-chat',
    title: 'AI Chat',
    summary: 'Ask drug and treatment questions.',
    steps: [
      'Tap Chat in the bottom bar.',
      'Ask about doses, drugs, or side effects.',
      'See the Ghana STG page for proof.',
    ],
  },
  {
    id: 'learning-modules',
    title: 'Courses & Quizzes',
    summary: 'Read short lessons and test yourself.',
    steps: [
      'Open Tests and pick a module.',
      'Tap Enter Course to read step by step.',
      'Score 70% or more on the quiz to pass.',
    ],
  },
  {
    id: 'clinical-cases',
    title: 'Patient Cases',
    summary: 'Solve practice cases with quick scores.',
    steps: [
      'Open Cases and pick Easy, Medium, or Hard.',
      'Read the patient symptoms and test results.',
      'Send your treatment plan to get your score.',
    ],
  },
  {
    id: 'drug-profile',
    title: 'Drug Drills & Profile',
    summary: 'Match drug brands and check credits.',
    steps: [
      'Open Drug Practice to match brand names.',
      'Check your study stats on Profile.',
      'Add more credits anytime on Pricing.',
    ],
  },
];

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
      'After signing up, check your email inbox and click the confirm link before signing in.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'We only save what your account needs: your sign-in details, school, study progress, and credits.',
      'Your chats and test answers stay private and are never shared unless you turn on the leaderboard.',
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

interface DeckSlideMeta {
  id: string;
  shortLabel: string;
  headerLabel: string;
}

const DECK_SLIDES: ReadonlyArray<DeckSlideMeta> = [
  { id: 'hero', shortLabel: 'Welcome', headerLabel: 'Overview' },
  { id: 'stg-ai', shortLabel: 'STG & AI', headerLabel: 'STG & AI' },
  { id: 'cases-practice', shortLabel: 'Cases & Drills', headerLabel: 'Practice' },
  { id: 'tutorials', shortLabel: 'Guide', headerLabel: 'Guide' },
  { id: 'pricing', shortLabel: 'Pricing', headerLabel: 'Pricing' },
  { id: 'start', shortLabel: 'Start', headerLabel: 'Get Started' },
];

const SLIDE_TRANSLATE_CLASSES: ReadonlyArray<string> = [
  'translate-x-0',
  '-translate-x-[100%]',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
  '-translate-x-[400%]',
  '-translate-x-[500%]',
];

export function LandingPage() {
  const [activeStep, setActiveStep] = useState(0);
  const [tutorialMode, setTutorialMode] = useState<'written' | 'video'>('written');
  const [openGuideId, setOpenGuideId] = useState<string>('onboarding');
  const [pricingData, setPricingData] = useState<PricingResponse | null>(null);
  const [pricingLoading, setPricingLoading] = useState<boolean>(true);
  const [pricingError, setPricingError] = useState<{
    message: string;
    isConfigMissing: boolean;
  } | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [deskImgError, setDeskImgError] = useState(false);
  const [activeFooterModal, setActiveFooterModal] = useState<FooterInfoKey>(null);

  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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

  const goToStep = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(DECK_SLIDES.length - 1, nextIndex));
    setActiveStep(clamped);
    slideRefs.current[clamped]?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNext = () => {
    if (activeStep < DECK_SLIDES.length - 1) {
      goToStep(activeStep + 1);
    }
  };

  const handlePrev = () => {
    if (activeStep > 0) {
      goToStep(activeStep - 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (activeFooterModal) {
        if (event.key === 'Escape') setActiveFooterModal(null);
        return;
      }
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'ArrowRight') {
        setActiveStep((prev) => Math.min(DECK_SLIDES.length - 1, prev + 1));
      } else if (event.key === 'ArrowLeft') {
        setActiveStep((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFooterModal]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  const packs = pricingData?.packs ?? [];
  const currentSlide = DECK_SLIDES[activeStep];
  const isFirst = activeStep === 0;
  const isLast = activeStep === DECK_SLIDES.length - 1;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Compact App Top Bar (3 zones on desktop, tight single-row app bar on mobile) */}
      <header className="shrink-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe select-none">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => goToStep(0)}
            className="flex items-center gap-2 font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <BrandMark className="w-7 h-7 sm:w-8 sm:h-8" />
            <span>Med Pilot AI</span>
          </button>

          <nav
            aria-label="Landing Sections"
            className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {[0, 1, 3, 4].map((stepIdx) => {
              const slide = DECK_SLIDES[stepIdx];
              const active = activeStep === stepIdx;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goToStep(stepIdx)}
                  className={`min-h-[40px] px-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-teal-700 dark:border-teal-400 text-teal-700 dark:text-teal-400 font-semibold'
                      : 'border-transparent hover:text-teal-700 dark:hover:text-teal-400'
                  }`}
                >
                  {slide.headerLabel}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/auth?mode=signin"
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 whitespace-nowrap"
            >
              Sign In
            </Link>
            <Link
              to="/auth?mode=signup"
              className="app-press inline-flex items-center justify-center min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>

        {/* Mobile/App Segmented Story Progress Strip */}
        <div className="border-t border-slate-100 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 px-3 sm:px-6 py-2">
          <div className="max-w-4xl mx-auto grid grid-cols-6 gap-1.5" role="tablist" aria-label="Introduction Steps">
            {DECK_SLIDES.map((slide, idx) => {
              const isCurrent = idx === activeStep;
              const isVisited = idx < activeStep;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={`Step ${idx + 1}: ${slide.shortLabel}`}
                  onClick={() => goToStep(idx)}
                  className="group flex flex-col items-stretch gap-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
                >
                  <span
                    className={`h-1.5 rounded-full transition-colors ${
                      isCurrent
                        ? 'bg-teal-700 dark:bg-teal-400'
                        : isVisited
                        ? 'bg-teal-700/40 dark:bg-teal-500/40'
                        : 'bg-slate-200 dark:bg-slate-800 group-hover:bg-slate-300 dark:group-hover:bg-slate-700'
                    }`}
                  />
                  <span
                    className={`hidden sm:block text-[11px] truncate text-center ${
                      isCurrent
                        ? 'font-semibold text-teal-700 dark:text-teal-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {slide.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Viewport Stage (horizontal sliding deck of bite-sized app cards) */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 min-h-0 overflow-hidden relative"
      >
        <div
          data-testid="landing-slide-track"
          data-active-step={activeStep}
          className={`h-full w-full flex transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
            SLIDE_TRANSLATE_CLASSES[activeStep] ?? 'translate-x-0'
          }`}
        >
          {/* STEP 1: HERO */}
          <div
            ref={(el) => {
              slideRefs.current[0] = el;
            }}
            aria-hidden={activeStep !== 0}
            inert={activeStep !== 0}
            data-slide-index={0}
            data-active={activeStep === 0 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 0 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Med Pilot AI Overview"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 lg:p-10 shadow-xs"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
                <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col">
                  <div className="inline-flex items-center gap-2.5 mb-3">
                    <BrandMark className="w-9 h-9 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-400">
                      Ghana Standard Treatment Guidelines
                    </span>
                  </div>

                  <h1 className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-[clamp(1.6rem,4vw,2.75rem)] leading-[1.12] text-balance">
                    Learn Ghana STG the easy way
                  </h1>

                  <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    Ask AI, solve patient cases, and practice drugs on your phone.
                  </p>

                  <div className="mt-4 sm:mt-5 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
                    <Link
                      to="/auth?mode=signup"
                      className="app-press inline-flex items-center justify-center gap-2 min-h-[44px] px-4 sm:px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      <span>Get Started</span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/auth?mode=signin"
                      className="app-press inline-flex items-center justify-center min-h-[44px] px-4 sm:px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Sign In
                    </Link>
                  </div>

                  <div className="mt-4">
                    <HeroQuickMapInfographic />
                  </div>
                </div>

                <div className="lg:col-span-6 order-1 lg:order-2">
                  <div className="h-40 sm:h-64 lg:h-80 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                    {!heroImgError ? (
                      <img
                        src="/src/assets/images/hero_clinical_pharmacy_1795032211610.jpg"
                        alt="Clinical pharmacy learners reviewing guidelines on a digital tablet"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-teal-900 to-slate-900 text-white text-center">
                        <Stethoscope className="w-10 h-10 text-teal-300 mb-2" aria-hidden="true" />
                        <p className="font-display font-semibold text-base">
                          Ghana STG Clinical Workspace
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
            </div>
          </div>

          {/* STEP 2: GHANA STG & AI CONSULTATION */}
          <div
            ref={(el) => {
              slideRefs.current[1] = el;
            }}
            aria-hidden={activeStep !== 1}
            inert={activeStep !== 1}
            data-slide-index={1}
            data-active={activeStep === 1 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 1 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Ghana STG Guidelines and AI Learning"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 space-y-3.5 sm:space-y-5 shadow-xs"
            >
              <div className="space-y-1">
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                  Step 02 · Trusted Answers
                </p>
                <h2 className="font-display font-bold text-xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance leading-snug">
                  Clear answers from Ghana STG
                </h2>
                <p className="text-xs sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                  Get drug doses with the exact book page.
                </p>
              </div>

              <StgFlowInfographic />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                <article className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="font-display font-semibold text-sm sm:text-lg text-slate-900 dark:text-white">
                      01. Ghana STG Guidelines
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Answers match Ghana&apos;s official treatment book.
                  </p>
                </article>

                <article className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h3 className="font-display font-semibold text-sm sm:text-lg text-slate-900 dark:text-white">
                      02. AI-Powered Learning
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Simple step-by-step answers with book page proof.
                  </p>
                </article>
              </div>
            </section>
            </div>
          </div>

          {/* STEP 3: CASES & PHARMACY EDUCATION */}
          <div
            ref={(el) => {
              slideRefs.current[2] = el;
            }}
            aria-hidden={activeStep !== 2}
            inert={activeStep !== 2}
            data-slide-index={2}
            data-active={activeStep === 2 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 2 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Clinical Case Practice and Pharmacy Education"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 space-y-3.5 sm:space-y-5 shadow-xs"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
                <div className="lg:col-span-7 space-y-3 sm:space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                      Step 03 · Practice &amp; Quizzes
                    </p>
                    <h2 className="font-display font-bold text-xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance leading-snug">
                      Practice with real patient stories
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      Read short lessons, solve cases, and test what you know.
                    </p>
                  </div>

                  <PracticeLoopInfographic />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <article className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                          <Stethoscope className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                          03. Clinical Case Practice
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Pick a treatment plan and get your score fast.
                      </p>
                    </article>

                    <article className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                          <GraduationCap className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                          04. Pharmacy Education
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Short courses, quick quizzes, and Ghana drug drills.
                      </p>
                    </article>
                  </div>
                </div>

                <div className="hidden lg:block lg:col-span-5">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                    <div className="aspect-[4/3] w-full">
                      {!deskImgError ? (
                        <img
                          src="/src/assets/images/stg_study_desk_1795032256943.jpg"
                          alt="Ghana STG clinical manual and structured pharmacy study cards"
                          referrerPolicy="no-referrer"
                          onError={() => setDeskImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <Pill className="w-10 h-10 mb-2 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                          <span className="text-sm font-medium">Pharmacy &amp; STG Reference</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
            </div>
          </div>

          {/* STEP 4: INTERACTIVE WALKTHROUGH / TUTORIALS */}
          <div
            ref={(el) => {
              slideRefs.current[3] = el;
            }}
            aria-hidden={activeStep !== 3}
            inert={activeStep !== 3}
            data-slide-index={3}
            data-active={activeStep === 3 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 3 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Platform Walkthrough and Tutorials"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 space-y-3 sm:space-y-5 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
                <div>
                  <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                    Step 04 · Quick Guide
                  </p>
                  <h2 className="mt-0.5 font-display font-bold text-lg sm:text-2xl tracking-tight text-slate-900 dark:text-white">
                    5 easy steps to start
                  </h2>
                </div>

                <div
                  role="tablist"
                  aria-label="Tutorial Mode"
                  className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 select-none"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tutorialMode === 'written'}
                    onClick={() => setTutorialMode('written')}
                    className={`app-press inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                      tutorialMode === 'written'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    Written Guide
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tutorialMode === 'video'}
                    onClick={() => setTutorialMode('video')}
                    className={`app-press inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                      tutorialMode === 'video'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <PlayCircle className="w-4 h-4" aria-hidden="true" />
                    Video Guide
                  </button>
                </div>
              </div>

              {tutorialMode === 'written' ? (
                <div className="space-y-2.5 sm:space-y-3">
                  <WalkthroughFlowInfographic
                    activeId={openGuideId}
                    onSelect={(id) => setOpenGuideId(id)}
                  />
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 overflow-hidden">
                    {WRITTEN_GUIDE_SECTIONS.map((section, idx) => {
                      const isOpen = openGuideId === section.id;
                      return (
                        <div key={section.id} className="bg-white dark:bg-slate-900">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpenGuideId(isOpen ? '' : section.id)}
                            className="w-full min-h-[42px] px-3.5 sm:px-5 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="truncate">
                                <span className="text-xs font-mono text-teal-700 dark:text-teal-400 mr-1.5">
                                  0{idx + 1}.
                                </span>
                                <span className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                                  {section.title}
                                </span>
                              </div>
                              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {section.summary}
                              </p>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-teal-700 dark:text-teal-400' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          {isOpen && (
                            <div className="px-3.5 sm:px-5 pb-2.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 animate-app-enter">
                              <ol className="space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside">
                                {section.steps.map((step, stepIdx) => (
                                  <li key={stepIdx} className="leading-snug sm:leading-relaxed">
                                    {step}
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-6 sm:p-8 text-center">
                  <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
                    <VideoOff className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
                    Video Guide Currently Unavailable
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    No videos yet. Tap below to read the 5-step quick guide.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTutorialMode('written')}
                    className="app-press mt-4 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
                  >
                    Open Written Guide
                  </button>
                </div>
              )}
            </section>
            </div>
          </div>

          {/* STEP 5: LIVE PRICING */}
          <div
            ref={(el) => {
              slideRefs.current[4] = el;
            }}
            aria-hidden={activeStep !== 4}
            inert={activeStep !== 4}
            data-slide-index={4}
            data-active={activeStep === 4 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 4 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Credit Packs and Pricing"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 space-y-3.5 sm:space-y-5 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-3">
                <div>
                  <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                    Step 05 · Simple Pricing
                  </p>
                  <h2 className="mt-0.5 font-display font-bold text-lg sm:text-2xl tracking-tight text-slate-900 dark:text-white leading-snug">
                    Start free with 10 credits
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Buy more only when you need them.
                  </p>
                </div>
                <Link
                  to="/pricing"
                  className="app-press inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 hover:border-teal-600 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap self-start sm:self-auto transition-colors"
                >
                  <span>Full Pricing</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <CreditUsageInfographic
                chatCost={pricingData?.costs?.chatRequest}
                caseCost={pricingData?.costs?.caseGeneration}
                gradingCost={pricingData?.costs?.caseGrading}
              />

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
                <div className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-600 dark:text-slate-400">
                  No packs yet. Check the{' '}
                  <Link to="/pricing" className="text-teal-700 dark:text-teal-400 font-medium underline">
                    Pricing page
                  </Link>
                  .
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-4">
                  {packs.map((pack) => {
                    const isFeatured = pack.code === 'standard';
                    return (
                      <div
                        key={pack.id}
                        className={`rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border p-3 md:p-5 flex flex-row md:flex-col items-center md:items-stretch justify-between gap-3 ${
                          isFeatured
                            ? 'border-teal-600 dark:border-teal-500'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 md:justify-between">
                            <h3 className="font-display font-semibold text-sm sm:text-lg text-slate-900 dark:text-white truncate">
                              {pack.name}
                            </h3>
                            <span className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums font-semibold whitespace-nowrap">
                              {pack.credits} credits
                            </span>
                          </div>
                          <p className="mt-0.5 md:mt-2 font-display text-lg sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                            {pack.currency} {pack.price}
                          </p>
                          <p className="hidden md:block mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {pricingData?.creditsExpire ? 'Timed validity' : 'Never expires'}
                          </p>
                        </div>
                        <Link
                          to="/pricing"
                          className="app-press md:mt-4 inline-flex items-center justify-center min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                        >
                          View Pack
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            </div>
          </div>

          {/* STEP 6: READY TO START & TRUST / FOOTER LINKS */}
          <div
            ref={(el) => {
              slideRefs.current[5] = el;
            }}
            aria-hidden={activeStep !== 5}
            inert={activeStep !== 5}
            data-slide-index={5}
            data-active={activeStep === 5 ? 'true' : 'false'}
            className={`w-full h-full shrink-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-start sm:justify-center transition-opacity duration-300 ${
              activeStep === 5 ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="w-full max-w-5xl mx-auto">
            <section
              aria-label="Create Account and Platform Information"
              className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-8 space-y-3.5 sm:space-y-5 shadow-xs"
            >
              <div className="max-w-2xl space-y-1">
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                  Step 06 · Start Now
                </p>
                <h2 className="font-display font-bold text-xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance leading-snug">
                  Ready to start learning?
                </h2>
                <p className="text-xs sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Join in 1 minute and get 10 free credits right away.
                </p>
              </div>

              <LaunchChecklistInfographic />

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
                <Link
                  to="/auth?mode=signup"
                  className="app-press inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[48px] px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Create Account</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  to="/auth?mode=signin"
                  className="app-press inline-flex items-center justify-center min-h-[44px] sm:min-h-[48px] px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => setActiveFooterModal('about')}
                      className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[38px]"
                    >
                      About
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFooterModal('help')}
                      className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[38px]"
                    >
                      Help
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFooterModal('privacy')}
                      className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[38px]"
                    >
                      Privacy
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFooterModal('stg')}
                      className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[38px]"
                    >
                      STG Info
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFooterModal('disclaimer')}
                      className="hover:text-teal-700 dark:hover:text-teal-400 min-h-[38px]"
                    >
                      Disclaimer
                    </button>
                  </div>
                  <ThemeToggle showLabel />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <p>
                    For Ghana STG study only. Not medical advice.
                  </p>
                  <p className="whitespace-nowrap">© 2026 Med Pilot AI</p>
                </div>
              </div>
            </section>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Mobile-First Thumb Action Dock (Back / Step Indicator / Next) */}
      <footer className="shrink-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3 sm:px-6 pb-safe select-none">
        <div className="max-w-5xl mx-auto h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isFirst}
            onClick={handlePrev}
            className="app-press min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
              {activeStep + 1} / {DECK_SLIDES.length}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline truncate">{currentSlide.shortLabel}</span>
          </div>

          {!isLast ? (
            <button
              type="button"
              onClick={handleNext}
              className="app-press min-h-[44px] px-5 sm:px-6 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <Link
              to="/auth?mode=signup"
              className="app-press min-h-[44px] px-5 sm:px-6 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>Start Free</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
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
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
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
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                className="app-press min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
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
