import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { BackendStatusBanner } from '../BackendStatusBanner';
import { QuizRunnerSkeleton } from '../Skeleton';
import { useAuth } from '../../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../../services/api';
import type { LearningModuleSummary, ModuleQuizQuestion } from '../../types/medpilot';
import {
  MODULE_QUIZ_PASS_PERCENT,
  calculateModuleQuizSummary,
} from '../../utils/learningNormalizer';
import { ModulePaymentRequiredError } from '../../utils/modulesStore';
import { DuolingoAnalyticsBanner } from '../DuolingoAnalyticsBanner';
import { UnlockModuleCard } from './UnlockModuleCard';

interface AnswerFeedback {
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation?: string;
}

interface ModuleQuizRunnerProps {
  moduleId: string;
  moduleTitle?: string;
  onBackToModule: () => void;
  onQuizCompleted?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function ModuleQuizRunner({
  moduleId,
  moduleTitle,
  onBackToModule,
  onQuizCompleted,
}: ModuleQuizRunnerProps) {
  const { profile } = useAuth();
  const [questions, setQuestions] = useState<ModuleQuizQuestion[]>([]);
  const [lockedModule, setLockedModule] = useState<{
    summary: LearningModuleSummary;
    creditCost: number;
  } | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedbackByQuestion, setFeedbackByQuestion] = useState<Record<string, AnswerFeedback>>({});
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const [submittingResults, setSubmittingResults] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [attemptNumber, setAttemptNumber] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(moduleId));
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const loadQuiz = useCallback(async () => {
    if (!moduleId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setLockedModule(null);
    setCurrentIndex(0);
    setFeedbackByQuestion({});
    setShowResults(false);
    setAttemptNumber(undefined);

    try {
      const res = await medPilotApi.getModuleQuiz(moduleId, profile?.id);
      setQuestions(res.questions || []);
    } catch (err) {
      if (err instanceof ModulePaymentRequiredError) {
        setQuestions([]);
        setLockedModule({
          summary: err.moduleSummary,
          creditCost: err.creditCost,
        });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to load module quiz.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [moduleId, profile?.id]);

  useEffect(() => {
    void loadQuiz();
  }, [loadQuiz]);

  const currentQuestion = questions[currentIndex] ?? null;
  const currentFeedback = currentQuestion ? feedbackByQuestion[currentQuestion.id] : undefined;
  const isLastQuestion = questions.length > 0 && currentIndex === questions.length - 1;

  const handleSelectOption = async (optIdx: number) => {
    if (!currentQuestion || currentFeedback || checkingAnswer || submittingResults) return;
    setError(null);

    if (typeof currentQuestion.correctIndex === 'number') {
      const correctIndex = currentQuestion.correctIndex;
      setFeedbackByQuestion((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          selectedIndex: optIdx,
          correctIndex,
          isCorrect: optIdx === correctIndex,
          explanation: currentQuestion.explanation,
        },
      }));
      return;
    }

    // Fallback when moduleQuiz.get omits correctIndex: verify this question with the backend
    setCheckingAnswer(true);
    try {
      const res = await medPilotApi.submitModuleQuiz(
        moduleId,
        [{ questionId: currentQuestion.id, selectedIndex: optIdx }],
        profile?.id,
      );
      const item =
        res.results?.find((r) => r.questionId === currentQuestion.id) ?? res.results?.[0];
      if (!item || typeof item.correctIndex !== 'number') {
        throw new Error('Quiz answer feedback was not returned by the backend.');
      }
      setFeedbackByQuestion((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          selectedIndex: optIdx,
          correctIndex: item.correctIndex,
          isCorrect: Boolean(item.isCorrect),
          explanation: item.explanation,
        },
      }));
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to check answer with backend.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setCheckingAnswer(false);
    }
  };

  const handleAdvance = async () => {
    if (!currentQuestion || !currentFeedback) return;

    if (!isLastQuestion) {
      setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
      return;
    }

    // Final question -> persist full attempt to backend and show results
    setSubmittingResults(true);
    setError(null);
    try {
      const payload = questions.map((q) => ({
        questionId: q.id,
        selectedIndex: feedbackByQuestion[q.id]?.selectedIndex ?? null,
      }));
      const res = await medPilotApi.submitModuleQuiz(moduleId, payload, profile?.id);
      if (typeof res.attemptNumber === 'number') {
        setAttemptNumber(res.attemptNumber);
      }
      onQuizCompleted?.();
      setShowResults(true);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to save module quiz results.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setSubmittingResults(false);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setFeedbackByQuestion({});
    setShowResults(false);
    setAttemptNumber(undefined);
    setError(null);
  };

  const correctCount = questions.reduce(
    (acc, q) => (feedbackByQuestion[q.id]?.isCorrect ? acc + 1 : acc),
    0,
  );
  const summary = calculateModuleQuizSummary(questions.length, correctCount);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToModule}
          className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Module</span>
        </button>

        {moduleTitle && (
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
            {moduleTitle}
          </span>
        )}
      </div>

      {error && (
        <BackendStatusBanner
          message={error.message}
          isConfigMissing={error.isConfigMissing}
          onRetry={loadQuiz}
        />
      )}

      {loading ? (
        <QuizRunnerSkeleton />
      ) : lockedModule ? (
        <UnlockModuleCard
          moduleSummary={lockedModule.summary}
          creditCost={lockedModule.creditCost}
          onUnlocked={async () => {
            setLockedModule(null);
            await loadQuiz();
          }}
          onCancel={onBackToModule}
          cancelLabel="Back to Module"
        />
      ) : questions.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          No quiz questions are available for this module yet.
        </div>
      ) : showResults ? (
        <div className="space-y-4">
          <DuolingoAnalyticsBanner
            activityType="course"
            score={summary.percentage}
            itemId={moduleId}
          />
          <section
            key="quiz-results"
            aria-label="Module Quiz Results"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 animate-app-enter"
          >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2">
                {summary.passed ? (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" aria-hidden="true" />
                )}
                <span
                  className={`font-display font-bold text-sm ${
                    summary.passed
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {summary.passed ? 'Pass' : 'Fail'}
                </span>
              </div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                {summary.passed ? 'Module Quiz Passed' : 'Module Quiz Not Passed'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                A score of {MODULE_QUIZ_PASS_PERCENT}% or higher is required to pass.
                {attemptNumber ? ` Attempt #${attemptNumber} saved.` : ''}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Score</span>
              <span
                className={`font-mono font-bold text-3xl tabular-nums ${
                  summary.passed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {summary.percentage}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Correct</span>
              <span className="mt-1 block font-mono font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                {summary.correctCount}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Total Questions
              </span>
              <span className="mt-1 block font-mono font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                {summary.totalQuestions}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Percentage</span>
              <span className="mt-1 block font-mono font-bold text-lg text-teal-700 dark:text-teal-400 tabular-nums">
                {summary.percentage}%
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Result</span>
              <span
                className={`mt-1 block font-display font-bold text-lg ${
                  summary.passed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {summary.passed ? 'Pass' : 'Fail'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Restart Quiz</span>
            </button>
            <button
              type="button"
              onClick={onBackToModule}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium whitespace-nowrap transition-colors"
            >
              Return to Module
            </button>
          </div>
        </section>
        </div>
      ) : currentQuestion ? (
        <section
          key={currentQuestion.id}
          aria-label="Module Quiz Question"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 animate-app-enter"
        >
          {/* Question Progress */}
          <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <span className="font-mono tabular-nums">
                {Math.round(((currentIndex + 1) / questions.length) * 100)}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={currentIndex + 1}
              aria-valuemin={1}
              aria-valuemax={questions.length}
              className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className="h-full bg-teal-700 dark:bg-teal-500 transition-[width] duration-200"
                style={{
                  width: `${Math.round(((currentIndex + 1) / questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Question Prompt */}
          <h2 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed">
            {currentQuestion.question}
          </h2>

          {/* Options */}
          <div className="space-y-2.5">
            {currentQuestion.options.map((optText, optIdx) => {
              const isSelected = currentFeedback?.selectedIndex === optIdx;
              const isCorrectOption = currentFeedback?.correctIndex === optIdx;
              const isWrongSelected =
                Boolean(currentFeedback) && isSelected && !currentFeedback?.isCorrect;
              const letter = OPTION_LETTERS[optIdx] ?? String(optIdx + 1);

              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={Boolean(currentFeedback) || checkingAnswer}
                  onClick={() => void handleSelectOption(optIdx)}
                  className={`app-press w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm flex items-center justify-between gap-3 transition-colors ${
                    isCorrectOption
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 font-medium'
                      : isWrongSelected
                      ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-100'
                      : currentFeedback
                      ? 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 opacity-80'
                      : 'border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/30 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="flex items-start gap-3 min-w-0">
                    <span className="font-mono font-semibold text-xs mt-0.5 text-slate-500 dark:text-slate-400 shrink-0">
                      {letter}.
                    </span>
                    <span className="leading-snug">{optText}</span>
                  </span>

                  <span className="shrink-0 flex items-center gap-1.5 text-xs font-semibold">
                    {checkingAnswer && !currentFeedback ? null : isCorrectOption ? (
                      <>
                        <span className="text-emerald-700 dark:text-emerald-400">Correct</span>
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-700 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                      </>
                    ) : isWrongSelected ? (
                      <>
                        <span className="text-red-700 dark:text-red-400">Your choice</span>
                        <XCircle
                          className="w-4 h-4 text-red-700 dark:text-red-400"
                          aria-hidden="true"
                        />
                      </>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          {checkingAnswer && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
              <span>Checking answer...</span>
            </div>
          )}

          {/* Immediate Feedback & Explanation */}
          {currentFeedback && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div
                role="status"
                className={`rounded-xl p-4 border space-y-1.5 ${
                  currentFeedback.isCorrect
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30'
                }`}
              >
                <div className="flex items-center gap-2">
                  {currentFeedback.isCorrect ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`font-display font-semibold text-sm ${
                      currentFeedback.isCorrect
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-red-800 dark:text-red-300'
                    }`}
                  >
                    {currentFeedback.isCorrect ? 'Correct Answer' : 'Incorrect Answer'}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {currentFeedback.explanation ||
                    `The correct option is ${
                      currentQuestion.options[currentFeedback.correctIndex] ?? 'highlighted above'
                    }.`}
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submittingResults}
                  onClick={() => void handleAdvance()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  {submittingResults && (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{isLastQuestion ? 'View Results' : 'Next Question'}</span>
                  {!submittingResults && <ChevronRight className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
