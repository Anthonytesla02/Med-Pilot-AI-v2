import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  Grid2x2,
  Loader2,
  Lock,
  Play,
  XCircle,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { McqListSkeleton, QuizRunnerSkeleton } from '../components/Skeleton';
import { TestCompletionHero } from '../components/TestCompletionHero';
import { useAuth } from '../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type {
  PracticeTestAttemptStart,
  PracticeTestSubmitResponse,
  PracticeTestSummary,
} from '../types/medpilot';
import { PracticeTestPaymentRequiredError } from '../utils/practiceTestsStore';
import { formatTestDifficultyLabel } from '../utils/testPricing';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

export function McqPracticePage() {
  const { profile, isLoading: authLoading, refreshProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTestId = searchParams.get('testId') || '';

  const [tests, setTests] = useState<PracticeTestSummary[]>([]);
  const [attempt, setAttempt] = useState<PracticeTestAttemptStart | null>(null);
  const [lockedTest, setLockedTest] = useState<{
    test: PracticeTestSummary;
    creditCost: number;
  } | null>(null);
  const [purchasingTest, setPurchasingTest] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<
    Record<
      string,
      {
        selectedIndex: number;
        correctIndex: number;
        isCorrect: boolean;
        explanation?: string;
      }
    >
  >({});
  const [checkingQuestionId, setCheckingQuestionId] = useState<string | null>(null);
  const [answerCheckError, setAnswerCheckError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<PracticeTestSubmitResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  // Sequential single-question stepper state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [navDirection, setNavDirection] = useState<'next' | 'prev'>('next');
  const [showJumpGrid, setShowJumpGrid] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect'>('all');

  const [loadingTests, setLoadingTests] = useState(true);
  const [startingTestId, setStartingTestId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const autoSubmittedRef = useRef(false);
  const autoStartedTestIdRef = useRef<string | null>(null);
  const skipAutoStartRef = useRef(false);
  const navControlsRef = useRef<HTMLDivElement | null>(null);

  const loadTests = useCallback(async () => {
    setLoadingTests(true);
    setError(null);
    try {
      const res = await medPilotApi.listTests(profile?.id);
      setTests(res.tests || []);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Failed to load practice tests.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoadingTests(false);
    }
  }, [profile?.id]);

  const startTest = useCallback(async (testId: string) => {
    setStartingTestId(testId);
    setError(null);
    setPurchaseError(null);
    setLockedTest(null);
    setSubmission(null);
    setSelectedAnswers({});
    setRevealedAnswers({});
    setCheckingQuestionId(null);
    setAnswerCheckError(null);
    setCurrentIndex(0);
    setNavDirection('next');
    setShowJumpGrid(false);
    setReviewFilter('all');
    autoSubmittedRef.current = false;

    try {
      const res = await medPilotApi.startTestAttempt(testId, profile?.id);
      setAttempt(res);
      if (res.expiresAt) {
        const diff = Math.max(
          0,
          Math.floor((new Date(res.expiresAt).getTime() - Date.now()) / 1000),
        );
        setSecondsLeft(diff);
      } else {
        setSecondsLeft(null);
      }
    } catch (err) {
      if (err instanceof PracticeTestPaymentRequiredError) {
        setLockedTest({ test: err.testSummary, creditCost: err.creditCost });
        setAttempt(null);
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to start practice test.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      setStartingTestId(null);
    }
  }, [profile?.id]);

  const handleUnlockAndStart = async () => {
    if (!lockedTest || purchasingTest) return;
    setPurchasingTest(true);
    setPurchaseError(null);
    try {
      await medPilotApi.purchaseTest({
        testId: lockedTest.test.id,
        userId: profile?.id,
        availableCredits: profile?.credits ?? 0,
      });
      await refreshProfile();
      await loadTests();
      const targetId = lockedTest.test.id;
      setLockedTest(null);
      await startTest(targetId);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to unlock this test.');
    } finally {
      setPurchasingTest(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    void loadTests();
  }, [authLoading, loadTests]);

  useEffect(() => {
    if (authLoading) return;
    if (!initialTestId) {
      skipAutoStartRef.current = false;
      autoStartedTestIdRef.current = null;
      return;
    }
    if (skipAutoStartRef.current) {
      return;
    }
    if (autoStartedTestIdRef.current !== initialTestId) {
      autoStartedTestIdRef.current = initialTestId;
      if (attempt?.test?.id !== initialTestId) {
        void startTest(initialTestId);
      }
    }
  }, [authLoading, initialTestId, attempt?.test?.id, startTest]);

  const exitToTestCatalog = useCallback(() => {
    skipAutoStartRef.current = true;
    autoStartedTestIdRef.current = null;
    setStartingTestId(null);
    setAttempt(null);
    setLockedTest(null);
    setPurchaseError(null);
    setSubmission(null);
    setSelectedAnswers({});
    setRevealedAnswers({});
    setCheckingQuestionId(null);
    setAnswerCheckError(null);
    setSecondsLeft(null);
    setCurrentIndex(0);
    setShowJumpGrid(false);
    setSearchParams({}, { replace: true });
    void loadTests();
  }, [loadTests, setSearchParams]);

  const handleSubmitAttempt = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const answersPayload = attempt.questions.map((q) => ({
        questionId: q.id,
        selectedIndex: selectedAnswers[q.id] ?? null,
      }));
      const res = await medPilotApi.submitTestAttempt(attempt.attemptId, answersPayload);
      setSubmission(res);
      setShowJumpGrid(false);
      void loadTests();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to submit practice test.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setSubmitting(false);
    }
  }, [attempt, loadTests, selectedAnswers, submitting]);

  useEffect(() => {
    if (secondsLeft === null || submission) return;
    if (secondsLeft <= 0) {
      if (!autoSubmittedRef.current && attempt) {
        autoSubmittedRef.current = true;
        void handleSubmitAttempt();
      }
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, submission, attempt, handleSubmitAttempt]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isUntimedMode = Boolean(attempt && !attempt.test?.is_timed && !attempt.expiresAt);
  const totalQuestions = attempt?.questions.length ?? 0;
  const safeIndex = Math.min(currentIndex, Math.max(0, totalQuestions - 1));
  const currentQuestion = attempt?.questions[safeIndex] ?? null;

  const answeredCount = useMemo(() => {
    if (!attempt) return 0;
    return attempt.questions.filter((q) => selectedAnswers[q.id] !== undefined).length;
  }, [attempt, selectedAnswers]);

  const liveUntimedCorrectCount = useMemo(() => {
    if (!attempt || !isUntimedMode) return 0;
    return attempt.questions.filter((q) => revealedAnswers[q.id]?.isCorrect === true).length;
  }, [attempt, isUntimedMode, revealedAnswers]);

  const goToQuestion = (targetIdx: number) => {
    if (!attempt) return;
    const bounded = Math.max(0, Math.min(attempt.questions.length - 1, targetIdx));
    if (bounded === safeIndex) return;
    setAnswerCheckError(null);
    setNavDirection(bounded > safeIndex ? 'next' : 'prev');
    setCurrentIndex(bounded);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectOption = async (questionId: string, optIdx: number) => {
    if (!attempt || submission) return;
    if (!isUntimedMode) {
      setSelectedAnswers((prev) => ({ ...prev, [questionId]: optIdx }));
      return;
    }

    if (revealedAnswers[questionId] || checkingQuestionId === questionId) {
      return;
    }

    setAnswerCheckError(null);
    setCheckingQuestionId(questionId);
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optIdx }));

    try {
      const checked = await medPilotApi.checkTestQuestion(attempt.attemptId, questionId, optIdx);
      setRevealedAnswers((prev) => ({
        ...prev,
        [questionId]: {
          selectedIndex: checked.selectedIndex,
          correctIndex: checked.correctIndex,
          isCorrect: checked.isCorrect,
          explanation: checked.explanation,
        },
      }));
      window.requestAnimationFrame(() => {
        const el = navControlsRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const bottomSafeEdge = window.innerHeight - 84;
        if (rect.bottom > bottomSafeEdge) {
          el.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
      });
    } catch (err) {
      setSelectedAnswers((prev) => {
        const copy = { ...prev };
        delete copy[questionId];
        return copy;
      });
      setAnswerCheckError(
        err instanceof Error ? err.message : 'Unable to verify answer with server. Please retry.',
      );
    } finally {
      setCheckingQuestionId((prev) => (prev === questionId ? null : prev));
    }
  };

  const incorrectReviewCount = submission
    ? submission.results.filter((r) => !r.isCorrect && r.correctIndex >= 0).length
    : 0;

  const availableCredits = profile?.credits ?? 0;

  return (
    <AuthenticatedShell
      pageTitle={attempt?.test?.title || lockedTest?.test.title || 'MCQ Practice'}
    >
      <div className="max-w-3xl mx-auto space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {attempt || lockedTest ? (
            <button
              type="button"
              onClick={exitToTestCatalog}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              All Practice Tests
            </button>
          ) : (
            <Link
              to="/tests"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Tests
            </Link>
          )}

          <div className="flex items-center gap-2.5">
            {attempt && !submission && isUntimedMode && (
              <span className="text-xs font-mono text-teal-700 dark:text-teal-400">
                Instant Answer Mode
              </span>
            )}

            {secondsLeft !== null && !submission && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                <Clock className="w-4 h-4" aria-hidden="true" />
                {formatCountdown(secondsLeft)}
              </div>
            )}
          </div>
        </div>

        {error && (
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={loadTests}
          />
        )}

        {lockedTest ? (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 animate-app-enter">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-mono text-amber-700 dark:text-amber-400 font-semibold uppercase tracking-wide">
                  Paid Practice Test · One-Time Purchase
                </p>
                <h2 className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">
                  {lockedTest.test.title}
                </h2>
                {lockedTest.test.description && (
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    {lockedTest.test.description}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Questions</p>
                <p className="mt-0.5 font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                  {lockedTest.test.questionCount} MCQs
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Difficulty</p>
                <p className="mt-0.5 font-semibold text-sm text-slate-900 dark:text-white">
                  {formatTestDifficultyLabel(lockedTest.test.difficulty || 'medium')}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Unlock Price</p>
                <p className="mt-0.5 font-mono font-semibold text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                  {lockedTest.creditCost} {lockedTest.creditCost === 1 ? 'credit' : 'credits'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Your Balance</p>
                <p className="mt-0.5 font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                  {availableCredits} {availableCredits === 1 ? 'credit' : 'credits'}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              This is a <strong className="text-slate-900 dark:text-white">one-time purchase</strong> priced from the number of questions and difficulty level. Once unlocked, you can open, complete, and retake this test anytime without paying again.
            </p>

            {purchaseError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-sm text-red-900 dark:text-red-200"
              >
                {purchaseError}
              </div>
            )}

            {availableCredits < lockedTest.creditCost ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
                  You need <strong>{lockedTest.creditCost - availableCredits}</strong> more{' '}
                  {lockedTest.creditCost - availableCredits === 1 ? 'credit' : 'credits'} to unlock this test.
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/pricing"
                    className="app-press min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <Coins className="w-4 h-4" aria-hidden="true" />
                    <span>Get More Credits</span>
                  </Link>
                  <button
                    type="button"
                    onClick={exitToTestCatalog}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
                  >
                    Back to Tests
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={purchasingTest}
                  onClick={() => void handleUnlockAndStart()}
                  className="app-press min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  {purchasingTest ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Coins className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {purchasingTest
                      ? 'Unlocking...'
                      : `Unlock & Start Test (${lockedTest.creditCost} ${
                          lockedTest.creditCost === 1 ? 'Credit' : 'Credits'
                        })`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={purchasingTest}
                  onClick={exitToTestCatalog}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        ) : !attempt ? (
          startingTestId || authLoading ? (
            <QuizRunnerSkeleton />
          ) : loadingTests ? (
            <McqListSkeleton count={3} />
          ) : tests.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
              No practice tests published yet.
            </div>
          ) : (() => {
            const availableTests = tests.filter((t) => !(t.isCompleted || (t.attempts ?? 0) > 0));
            const completedTests = tests.filter((t) => Boolean(t.isCompleted || (t.attempts ?? 0) > 0));

            const renderPracticeRow = (t: PracticeTestSummary, isCompletedRow: boolean) => {
              const isPaidLocked = Boolean(t.isPaid && t.creditCost && !t.isPurchased);
              const isPaidUnlocked = Boolean(t.isPaid && t.isPurchased);
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCompletedRow
                      ? 'border-emerald-300/80 dark:border-emerald-900/70'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-2">
                      {isCompletedRow && (
                        <>
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Completed</span>
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{t.questionCount} questions</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTestDifficultyLabel(t.difficulty || 'medium')}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.is_timed && t.time_limit_minutes
                          ? `${t.time_limit_minutes} min limit`
                          : 'Untimed · Instant answers'}
                      </span>
                      <span aria-hidden="true">·</span>
                      {isPaidUnlocked ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Purchased
                        </span>
                      ) : isPaidLocked ? (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          {t.creditCost} {t.creditCost === 1 ? 'credit' : 'credits'}
                        </span>
                      ) : (
                        <span>Free</span>
                      )}
                      {t.bestScore !== null && t.bestScore !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Best {t.bestScore}%</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display font-semibold text-base text-slate-900 dark:text-white">
                      {t.title}
                    </h3>
                    {t.description && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        {t.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      skipAutoStartRef.current = false;
                      autoStartedTestIdRef.current = t.id;
                      setSearchParams({ testId: t.id });
                      void startTest(t.id);
                    }}
                    className={`min-h-[44px] px-5 py-2.5 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors ${
                      isPaidLocked && !isCompletedRow
                        ? 'bg-amber-700 hover:bg-amber-800'
                        : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    {isPaidLocked && !isCompletedRow ? (
                      <>
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>
                          Unlock · {t.creditCost} {t.creditCost === 1 ? 'credit' : 'credits'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" aria-hidden="true" />
                        <span>{isCompletedRow ? 'Retake Test' : 'Start Test'}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            };

            return (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                      Select a Practice Test
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      Step through questions smoothly one at a time. Untimed tests show instant answers and explanations.
                    </p>
                  </div>

                  {availableTests.length === 0 ? (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-600 dark:text-slate-400">
                      All published practice tests are completed! Retake any test in your Completed section below.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      {availableTests.map((t) => renderPracticeRow(t, false))}
                    </div>
                  )}
                </div>

                {completedTests.length > 0 && (
                  <section
                    data-testid="mcq-completed-tests-section"
                    className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                        Completed Tests ({completedTests.length})
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      {completedTests.map((t) => renderPracticeRow(t, true))}
                    </div>
                  </section>
                )}
              </div>
            );
          })()
        ) : submission ? (
          /* COMPLETED & REVIEW VIEW */
          <div key={`${attempt.attemptId}-done`} className="space-y-4 animate-app-enter">
            <TestCompletionHero
              testId={attempt.test?.id}
              testTitle={attempt.test?.title || 'Practice Test'}
              submission={submission}
              onRetake={
                attempt.test?.id ? () => void startTest(attempt.test!.id) : undefined
              }
              onBackToTests={exitToTestCatalog}
            />

            {incorrectReviewCount > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                    reviewFilter === 'all'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All ({attempt.questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('incorrect')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                    reviewFilter === 'incorrect'
                      ? 'bg-red-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Incorrect ({incorrectReviewCount})
                </button>
              </div>
            )}

            {attempt.questions.map((q, idx) => {
              const chosenIndex = selectedAnswers[q.id];
              const resultItem = submission.results.find((r) => r.questionId === q.id);
              if (
                reviewFilter === 'incorrect' &&
                (!resultItem || resultItem.isCorrect || resultItem.correctIndex < 0)
              ) {
                return null;
              }

              return (
                <article
                  key={q.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <p className="font-medium text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed">
                    {idx + 1}. {q.question}
                  </p>

                  <div className="space-y-2">
                    {q.options.map((optText, optIdx) => {
                      const isSelected = chosenIndex === optIdx;
                      const isCorrectOpt =
                        resultItem && resultItem.correctIndex >= 0 && resultItem.correctIndex === optIdx;
                      const isWrongSelected =
                        resultItem && resultItem.correctIndex >= 0 && isSelected && !resultItem.isCorrect;

                      return (
                        <div
                          key={optIdx}
                          className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-3 ${
                            isCorrectOpt
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                              : isWrongSelected
                              ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-100'
                              : 'border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span className="flex items-start gap-2.5">
                            <span className="font-mono text-xs font-semibold opacity-75 pt-0.5 shrink-0">
                              {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                            </span>
                            <span>{optText}</span>
                          </span>
                          {isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          )}
                          {isWrongSelected && (
                            <XCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {resultItem?.explanation && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                      {resultItem.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          /* SEQUENTIAL ONE-QUESTION-AT-A-TIME RUNNER */
          <div key={attempt.attemptId} className="space-y-3 sm:space-y-4 animate-app-enter">
            {/* Progress Bar & Question Navigator */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-2 sm:space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-display font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                  Question {safeIndex + 1} of {totalQuestions}
                </span>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {answeredCount}/{totalQuestions} answered
                    {isUntimedMode && answeredCount > 0
                      ? ` · ${liveUntimedCorrectCount} correct`
                      : ''}
                  </span>
                  {totalQuestions > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowJumpGrid((v) => !v)}
                      aria-expanded={showJumpGrid}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Questions</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-700 dark:bg-teal-500 transition-all duration-300"
                  style={{
                    width: `${totalQuestions > 0 ? Math.round(((safeIndex + 1) / totalQuestions) * 100) : 0}%`,
                  }}
                />
              </div>

              {showJumpGrid && totalQuestions > 1 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-7 sm:grid-cols-12 gap-1.5 max-h-44 overflow-y-auto">
                  {attempt.questions.map((q, idx) => {
                    const isCurrent = idx === safeIndex;
                    const chosen = selectedAnswers[q.id];
                    const isAnswered = chosen !== undefined;
                    const revealed = revealedAnswers[q.id];
                    const isRight = isUntimedMode && Boolean(revealed?.isCorrect);
                    const isWrong = isUntimedMode && Boolean(revealed && !revealed.isCorrect);

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          goToQuestion(idx);
                          setShowJumpGrid(false);
                        }}
                        className={`min-h-[34px] rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors ${
                          isCurrent
                            ? 'ring-2 ring-teal-700 dark:ring-teal-400 bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100'
                            : isRight
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            : isWrong
                            ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-800'
                            : isAnswered
                            ? 'bg-teal-700 text-white'
                            : 'bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-600'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Question Card */}
            {currentQuestion && (() => {
              const chosenIndex = selectedAnswers[currentQuestion.id];
              const revealed = revealedAnswers[currentQuestion.id];
              const isCheckingThis = checkingQuestionId === currentQuestion.id;
              const revealImmediate = isUntimedMode && Boolean(revealed);
              const correctIdx = revealed ? revealed.correctIndex : null;
              const isChosenCorrect = Boolean(revealed?.isCorrect);
              const isChosenWrong = Boolean(revealed && !revealed.isCorrect);
              const lockSelection = isUntimedMode && (Boolean(revealed) || isCheckingThis);

              return (
                <article
                  key={currentQuestion.id}
                  className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-3 sm:space-y-4 ${
                    navDirection === 'next' ? 'animate-question-next' : 'animate-question-prev'
                  }`}
                >
                  <p className="font-medium text-[15px] sm:text-lg text-slate-900 dark:text-white leading-snug sm:leading-relaxed">
                    {safeIndex + 1}. {currentQuestion.question}
                  </p>

                  <div className="space-y-2">
                    {currentQuestion.options.map((optText, optIdx) => {
                      const isSelected = chosenIndex === optIdx;
                      const isCorrectOpt = revealImmediate && correctIdx !== null && correctIdx === optIdx;
                      const isWrongSelected = revealImmediate && correctIdx !== null && isSelected && !isChosenCorrect;

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={lockSelection}
                          onClick={() => void handleSelectOption(currentQuestion.id, optIdx)}
                          className={`app-press w-full min-h-[44px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-3 transition-colors ${
                            isCorrectOpt
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                              : isWrongSelected
                              ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-100'
                              : isSelected
                              ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span className="flex items-start gap-2.5">
                            <span className="font-mono text-xs font-semibold opacity-75 pt-0.5 shrink-0">
                              {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                            </span>
                            <span>{optText}</span>
                          </span>
                          {isCheckingThis && isSelected && (
                            <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400 shrink-0" />
                          )}
                          {isCorrectOpt && (
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          )}
                          {isWrongSelected && (
                            <XCircle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {answerCheckError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50/80 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
                    >
                      {answerCheckError}
                    </div>
                  )}

                  {/* Immediate Untimed Feedback & Short Explanation */}
                  {revealImmediate && (
                    <div
                      role="status"
                      className={`animate-fade-in rounded-xl border px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-1 text-xs sm:text-sm ${
                        isChosenCorrect
                          ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                          : isChosenWrong
                          ? 'border-red-200 dark:border-red-800/70 bg-red-50/70 dark:bg-red-950/30 text-red-950 dark:text-red-100'
                          : 'border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <p className="font-semibold flex items-center gap-1.5">
                        {isChosenCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span>Correct</span>
                          </>
                        ) : isChosenWrong && correctIdx !== null ? (
                          <>
                            <XCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                            <span>
                              Incorrect — Correct answer is {OPTION_LETTERS[correctIdx] ?? correctIdx + 1}
                            </span>
                          </>
                        ) : (
                          <span>Answer recorded (answer key not set for this question)</span>
                        )}
                      </p>
                      {revealed?.explanation && (
                        <p className="leading-relaxed opacity-90">{revealed.explanation}</p>
                      )}
                    </div>
                  )}
                </article>
              );
            })()}

            {/* Sequential Navigation Controls */}
            <div ref={navControlsRef} className="space-y-2 pt-0.5 pb-6 scroll-mb-28">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => goToQuestion(safeIndex - 1)}
                  className="app-press min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 disabled:opacity-40 text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                {safeIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(safeIndex + 1)}
                    className="app-press min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>Next Question</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitAttempt}
                    className="app-press min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>Submit Test</span>
                  </button>
                )}
              </div>

              {answeredCount > 0 && safeIndex < totalQuestions - 1 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitAttempt}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-600 disabled:opacity-50 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap transition-colors"
                  >
                    Finish &amp; Save Score ({answeredCount}/{totalQuestions})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AuthenticatedShell>
  );
}
