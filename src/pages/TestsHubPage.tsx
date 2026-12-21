import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  Lock,
  Pill,
  Play,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import {
  DrugCategoryGridSkeleton,
  McqListSkeleton,
} from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type {
  DrugCategorySummary,
  PracticeTestSummary,
  TestHistoryRecord,
} from '../types/medpilot';
import {
  DIFFICULTY_FILTER_OPTIONS,
  countByDifficulty,
  filterByDifficulty,
  type DifficultyFilterValue,
} from '../utils/difficultyFilter';
import { formatTestDifficultyLabel } from '../utils/testPricing';

type TestsTabKey = 'mcq' | 'drugs';

const TABS: ReadonlyArray<{
  key: TestsTabKey;
  label: string;
  icon: typeof ClipboardList;
}> = [
  { key: 'mcq', label: 'Multiple Choice', icon: ClipboardList },
  { key: 'drugs', label: 'Drug Drills', icon: Pill },
];

function parseTabParam(raw: string | null): TestsTabKey {
  if (raw === 'drugs') return 'drugs';
  return 'mcq';
}

export function TestsHubPage() {
  const { profile } = useAuth();
  const onboarding = useOnboardingOptional();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab = parseTabParam(rawTab);

  // Redirect legacy ?tab=modules URLs cleanly to the top-level /modules route
  useEffect(() => {
    if (rawTab === 'modules') {
      const next = new URLSearchParams();
      const moduleId = searchParams.get('moduleId');
      const mode = searchParams.get('mode');
      if (moduleId) next.set('moduleId', moduleId);
      if (mode) next.set('mode', mode);
      const query = next.toString();
      navigate(query ? `/modules?${query}` : '/modules', { replace: true });
    }
  }, [rawTab, searchParams, navigate]);

  const [tests, setTests] = useState<PracticeTestSummary[]>([]);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilterValue>('all');
  const [history, setHistory] = useState<TestHistoryRecord[]>([]);
  const [drugCategories, setDrugCategories] = useState<DrugCategorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const loadHub = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [testsResult, histResult, drugResult] = await Promise.allSettled([
        medPilotApi.listTests(profile?.id),
        medPilotApi.listTestHistory(),
        medPilotApi.listDrugCategories(),
      ]);

      if (testsResult.status === 'fulfilled') {
        setTests(testsResult.value.tests || []);
      }
      if (histResult.status === 'fulfilled') {
        setHistory(histResult.value.history || []);
      }
      if (drugResult.status === 'fulfilled') {
        setDrugCategories(drugResult.value.categories || []);
      }

      const firstRejected = [testsResult, histResult].find(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      );
      if (firstRejected) {
        const err = firstRejected.reason;
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to load practice tests and assessment history.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    if (rawTab === 'modules') return;
    void loadHub();
  }, [loadHub, rawTab]);

  const handleSelectTab = (tab: TestsTabKey) => {
    const next = new URLSearchParams();
    next.set('tab', tab);
    setSearchParams(next);
    onboarding?.reportEvent('tests_explored');
  };

  return (
    <AuthenticatedShell pageTitle="Practice Tests">
      <div className="space-y-6">
        {/* Two-tab Bar */}
        <div
          role="tablist"
          aria-label="Practice Test Modes"
          data-tour-highlighted={
            onboarding?.activeTarget === 'tests-hub' ? 'true' : undefined
          }
          className={`grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border select-none transition-shadow ${
            onboarding?.activeTarget === 'tests-hub'
              ? 'border-teal-600 ring-2 ring-teal-600/80 ring-offset-2 dark:ring-offset-slate-950'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`tests-tab-${tab.key}`}
                aria-selected={isActive}
                aria-controls={`tests-panel-${tab.key}`}
                onClick={() => handleSelectTab(tab.key)}
                className={`app-press min-h-[44px] px-3 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 font-semibold shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={loadHub}
          />
        )}

        {/* TAB A: MCQ PRACTICE */}
        {activeTab === 'mcq' && (
          <section
            key="panel-mcq"
            role="tabpanel"
            id="tests-panel-mcq"
            aria-labelledby="tests-tab-mcq"
            className="space-y-8 animate-app-enter"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                  Multiple-Choice Practice Tests
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  1. Pick any test below · 2. Answer at your own pace · 3. See your score and answers right away.
                </p>
              </div>
              <Link
                to="/mcq-practice"
                className="app-press min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Start Quick Test</span>
              </Link>
            </div>

            {!loading && tests.length > 0 && (() => {
              const counts = countByDifficulty(tests);
              return (
                <div
                  role="group"
                  aria-label="Filter tests by difficulty"
                  className="flex flex-wrap items-center gap-2"
                >
                  {DIFFICULTY_FILTER_OPTIONS.map((opt) => {
                    const active = difficultyFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`tests-filter-${opt.value}`}
                        aria-pressed={active}
                        onClick={() => setDifficultyFilter(opt.value)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            active ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          ({counts[opt.value]})
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {loading ? (
              <McqListSkeleton count={3} />
            ) : tests.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-600 dark:text-slate-400">
                No practice tests returned by the backend yet.
              </div>
            ) : (() => {
              const filteredTests = filterByDifficulty(tests, difficultyFilter);
              if (filteredTests.length === 0) {
                return (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
                    <span>
                      No {difficultyFilter === 'all' ? 'filtered' : formatTestDifficultyLabel(difficultyFilter).toLowerCase()} practice tests available right now.
                    </span>
                    <button
                      type="button"
                      onClick={() => setDifficultyFilter('all')}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Show All Tests
                    </button>
                  </div>
                );
              }
              const historyTestIds = new Set(
                history.map((h) => h.test_id).filter((id): id is string => Boolean(id)),
              );
              const isTestCompleted = (t: PracticeTestSummary) =>
                Boolean(t.isCompleted || (t.attempts ?? 0) > 0 || historyTestIds.has(t.id));
              const activeTests = filteredTests.filter((t) => !isTestCompleted(t));
              const completedTests = filteredTests.filter((t) => isTestCompleted(t));

              const renderTestCard = (test: PracticeTestSummary, completed: boolean) => {
                const isPaidLocked = Boolean(test.isPaid && test.creditCost && !test.isPurchased);
                const isPaidUnlocked = Boolean(test.isPaid && test.isPurchased);
                return (
                  <Link
                    key={test.id}
                    to={`/mcq-practice?testId=${encodeURIComponent(test.id)}`}
                    className={`app-press rounded-2xl bg-white dark:bg-slate-900 border p-5 flex flex-col justify-between transition-colors ${
                      completed
                        ? 'border-emerald-300/80 dark:border-emerald-900/70 hover:border-teal-600 dark:hover:border-teal-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">
                          {test.questionCount} questions · {formatTestDifficultyLabel(test.difficulty || 'medium')}
                        </span>
                        {test.is_timed && test.time_limit_minutes ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {test.time_limit_minutes}m
                          </span>
                        ) : (
                          <span>Untimed</span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display font-semibold text-base text-slate-900 dark:text-white">
                        {test.title}
                      </h3>
                      {test.description && (
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                          {test.description}
                        </p>
                      )}
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums inline-flex items-center gap-1.5">
                        {completed ? (
                          <>
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Completed
                              {test.bestScore !== null && test.bestScore !== undefined
                                ? ` · Best ${test.bestScore}%`
                                : ''}
                            </span>
                          </>
                        ) : isPaidUnlocked ? (
                          <>
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Purchased
                            </span>
                          </>
                        ) : isPaidLocked ? (
                          <>
                            <Coins className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                            <span>One-time unlock</span>
                          </>
                        ) : (
                          `${test.attempts ?? 0} attempts · Free`
                        )}
                      </span>
                      {isPaidLocked && !completed ? (
                        <span className="font-semibold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1 whitespace-nowrap">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Unlock · {test.creditCost} {test.creditCost === 1 ? 'credit' : 'credits'}
                          </span>
                        </span>
                      ) : (
                        <span className="font-medium text-teal-700 dark:text-teal-400 inline-flex items-center gap-1 whitespace-nowrap">
                          {completed ? 'Retake Test' : 'Start Test'}
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </Link>
                );
              };

              return (
                <div className="space-y-8">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        Available Tests ({activeTests.length})
                      </h3>
                    </div>
                    {activeTests.length === 0 ? (
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-600 dark:text-slate-400">
                        You have completed all currently published tests. Review or retake any completed exam below.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {activeTests.map((t) => renderTestCard(t, false))}
                      </div>
                    )}
                  </div>

                  {completedTests.length > 0 && (
                    <div data-testid="hub-completed-tests-section" className="space-y-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                          Completed Tests ({completedTests.length})
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {completedTests.map((t) => renderTestCard(t, true))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Assessment History */}
            <div className="space-y-3">
              <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                Recent Assessment History
              </h3>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
                {history.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
                    Completed practice tests and assessments will be listed here.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-3 px-4 font-medium">Test</th>
                        <th className="py-3 px-4 font-medium">Score</th>
                        <th className="py-3 px-4 font-medium">Correct</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {history.map((rec) => (
                        <tr key={rec.id}>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                            {rec.test_title || rec.title || 'Practice Test'}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-teal-700 dark:text-teal-400 font-semibold">
                            {rec.score}%
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {rec.correct !== undefined && rec.total !== undefined
                              ? `${rec.correct}/${rec.total}`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {new Date(rec.created_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB C: DRUG PRACTICE */}
        {activeTab === 'drugs' && (
          <section
            key="panel-drugs"
            role="tabpanel"
            id="tests-panel-drugs"
            aria-labelledby="tests-tab-drugs"
            className="space-y-5 animate-app-enter"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                  Drug-Brand Practice
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Match trade names commonly dispensed in Ghana to their generic active ingredients.
                </p>
              </div>
              <Link
                to="/drug-practice"
                className="app-press min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <Pill className="w-4 h-4" aria-hidden="true" />
                <span>Open Drug Practice</span>
              </Link>
            </div>

            {loading ? (
              <DrugCategoryGridSkeleton count={3} />
            ) : drugCategories.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-600 dark:text-slate-400 flex items-center justify-between gap-4 flex-wrap">
                <span>Launch Drug-Brand Practice to select a therapeutic category.</span>
                <Link
                  to="/drug-practice"
                  className="font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Go to Drug Practice
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {drugCategories.map((cat) =>
                  cat.available ? (
                    <Link
                      key={cat.name}
                      to={`/drug-practice?category=${encodeURIComponent(cat.name)}`}
                      className="app-press rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 p-5 flex items-center justify-between gap-4 transition-colors"
                    >
                      <div>
                        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                          {cat.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {cat.drugCount} approved drugs
                        </p>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  ) : (
                    <div
                      key={cat.name}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4 opacity-60"
                    >
                      <div>
                        <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                          {cat.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {cat.drugCount} approved drugs (needs ≥4 for quiz)
                        </p>
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </AuthenticatedShell>
  );
}
