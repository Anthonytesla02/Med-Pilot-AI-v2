import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Pill, RefreshCw, XCircle } from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { DrugCategoryGridSkeleton, QuizRunnerSkeleton } from '../components/Skeleton';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type {
  DrugCategorySummary,
  DrugQuizQuestion,
  DrugQuizResultItem,
} from '../types/medpilot';

export function DrugPracticePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || '';
  const [categories, setCategories] = useState<DrugCategorySummary[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DrugQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submission, setSubmission] = useState<{
    score: number;
    results: DrugQuizResultItem[];
  } | null>(null);

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setError(null);
    try {
      const res = await medPilotApi.listDrugCategories();
      setCategories(res.categories || []);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to load drug categories.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const startQuiz = useCallback(async (categoryName: string) => {
    setLoadingQuiz(true);
    setError(null);
    setSubmission(null);
    setAnswers({});
    try {
      const res = await medPilotApi.nextDrugQuiz(categoryName, 10);
      setActiveCategory(categoryName);
      setQuestions(res.questions || []);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to start drug-brand quiz.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoadingQuiz(false);
    }
  }, []);

  useEffect(() => {
    if (initialCategory && !activeCategory) {
      void startQuiz(initialCategory);
    }
  }, [initialCategory, activeCategory, startQuiz]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCategory || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = questions.map((q) => ({
        drugId: q.drugId,
        selected: answers[q.drugId] || '',
      }));
      const res = await medPilotApi.submitDrugQuiz(activeCategory, payload);
      setSubmission(res);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to grade drug-brand quiz.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthenticatedShell pageTitle="Drug-Brand Practice">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          {activeCategory ? (
            <button
              type="button"
              onClick={() => {
                setActiveCategory(null);
                setQuestions([]);
                setSubmission(null);
                setSearchParams({});
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              All Drug Categories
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
        </div>

        {error && (
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={loadCategories}
          />
        )}

        {!activeCategory ? (
          loadingQuiz ? (
            <QuizRunnerSkeleton />
          ) : loadingCategories ? (
            <DrugCategoryGridSkeleton count={4} />
          ) : categories.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
              <Pill className="w-9 h-9 text-teal-700 dark:text-teal-400 mx-auto" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
                No drug categories available yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Drug-brand matching categories will appear once populated on the backend.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  Choose a Therapeutic Category
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Match trade names commonly dispensed in Ghana to their generic active ingredients.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {categories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    disabled={!cat.available}
                    onClick={() => startQuiz(cat.name)}
                    className={`app-press text-left rounded-2xl bg-white dark:bg-slate-900 border p-5 flex items-center justify-between gap-4 transition-colors ${
                      cat.available
                        ? 'border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500'
                        : 'border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div>
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        {cat.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {cat.drugCount} approved drugs
                        {!cat.available ? ' (needs ≥4 for quiz)' : ''}
                      </p>
                    </div>
                    <Pill className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )
        ) : questions.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No questions returned for {activeCategory}.
          </div>
        ) : (
          <form key={activeCategory} onSubmit={handleSubmit} className="space-y-4 animate-app-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {activeCategory} — {questions.length} Items
              </h2>
              {submission && (
                <span className="font-mono font-bold text-xl text-teal-700 dark:text-teal-400 tabular-nums">
                  Score: {submission.score}%
                </span>
              )}
            </div>

            {questions.map((q, idx) => {
              const chosen = answers[q.drugId];
              const resItem = submission?.results.find((r) => r.drugId === q.drugId);

              return (
                <article
                  key={q.drugId}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      Item {idx + 1} of {questions.length}
                    </p>
                    <h3 className="mt-1 font-display font-bold text-lg text-slate-900 dark:text-white">
                      {q.brandName}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{q.prompt}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt) => {
                      const isSelected = chosen === opt;
                      const isCorrectOpt = resItem && resItem.correctAnswer === opt;
                      const isWrongSelected = resItem && isSelected && !resItem.isCorrect;

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={Boolean(submission)}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.drugId]: opt }))
                          }
                          className={`app-press min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-2 transition-colors ${
                            isCorrectOpt
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                              : isWrongSelected
                              ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-100'
                              : isSelected
                              ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span>{opt}</span>
                          {isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          )}
                          {isWrongSelected && (
                            <XCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            <div className="flex flex-wrap items-center gap-3">
              {!submission ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Submit Answers
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startQuiz(activeCategory)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  New Set in {activeCategory}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </AuthenticatedShell>
  );
}
