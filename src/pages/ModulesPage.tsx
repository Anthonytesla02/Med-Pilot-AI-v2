import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { ModulesGridSkeleton } from '../components/Skeleton';
import { ModuleDetailView } from '../components/learning/ModuleDetailView';
import { ModuleQuizRunner } from '../components/learning/ModuleQuizRunner';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type {
  LearningModuleProgress,
  LearningModuleSummary,
} from '../types/medpilot';
import { getModuleTopicDisplayCounts } from '../utils/learningNormalizer';
import {
  DIFFICULTY_FILTER_OPTIONS,
  countByDifficulty,
  filterByDifficulty,
  type DifficultyFilterValue,
} from '../utils/difficultyFilter';
import { formatTestDifficultyLabel } from '../utils/testPricing';

export function ModulesPage() {
  const { profile, isLoading: authLoading } = useAuth();
  const onboarding = useOnboardingOptional();
  const [searchParams, setSearchParams] = useSearchParams();
  const openModuleId = searchParams.get('moduleId') || '';
  const rawMode = searchParams.get('mode');
  const openModuleMode =
    rawMode === 'quiz' ? 'quiz' : rawMode === 'course' ? 'course' : 'overview';

  const [modules, setModules] = useState<LearningModuleSummary[]>([]);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilterValue>('all');
  const [activeModuleTitle, setActiveModuleTitle] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await medPilotApi.listModules(profile?.id);
      setModules(res.modules || []);
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load learning modules.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    if (authLoading) return;
    void loadModules();
  }, [authLoading, loadModules]);

  const handleOpenModule = (mod: LearningModuleSummary) => {
    setActiveModuleTitle(mod.title);
    const next = new URLSearchParams();
    next.set('moduleId', mod.id);
    setSearchParams(next);
    onboarding?.reportEvent('tests_explored');
  };

  const handleBackToModules = () => {
    setSearchParams(new URLSearchParams());
    void medPilotApi
      .listModules(profile?.id)
      .then((res) => setModules(res.modules || []))
      .catch(() => {});
  };

  const handleTakeQuiz = (moduleId: string, moduleTitle: string) => {
    setActiveModuleTitle(moduleTitle);
    const next = new URLSearchParams();
    next.set('moduleId', moduleId);
    next.set('mode', 'quiz');
    setSearchParams(next);
  };

  const handleEnterCourse = () => {
    if (!openModuleId) return;
    const next = new URLSearchParams();
    next.set('moduleId', openModuleId);
    next.set('mode', 'course');
    setSearchParams(next);
    onboarding?.reportEvent('tests_explored');
  };

  const handleBackToModuleDetail = () => {
    const next = new URLSearchParams();
    if (openModuleId) {
      next.set('moduleId', openModuleId);
    }
    setSearchParams(next);
  };

  const handleModuleProgressChange = (moduleId: string, progress: LearningModuleProgress) => {
    setModules((prev) =>
      prev.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              completedTopics: progress.completedTopics ?? m.completedTopics,
              topicCount: progress.topicCount ?? m.topicCount,
              completedSubtopics: progress.completedSubtopics,
              subtopicCount: progress.subtopicCount,
              completionPercent: progress.completionPercent,
            }
          : m,
      ),
    );
  };

  const resolvedModuleTitle =
    activeModuleTitle || modules.find((m) => m.id === openModuleId)?.title || '';

  return (
    <AuthenticatedShell pageTitle="Learning Modules">
      <div className="space-y-6 animate-app-enter">
        {error && (
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={loadModules}
          />
        )}

        {openModuleId ? (
          openModuleMode === 'quiz' ? (
            <ModuleQuizRunner
              moduleId={openModuleId}
              moduleTitle={resolvedModuleTitle}
              onBackToModule={handleBackToModuleDetail}
              onQuizCompleted={() => {
                void medPilotApi
                  .listModules(profile?.id)
                  .then((res) => setModules(res.modules || []))
                  .catch(() => {});
              }}
            />
          ) : (
            <ModuleDetailView
              moduleId={openModuleId}
              mode={openModuleMode === 'course' ? 'course' : 'overview'}
              onEnterCourse={handleEnterCourse}
              onBackToOverview={handleBackToModuleDetail}
              onBackToModules={handleBackToModules}
              onTakeQuiz={handleTakeQuiz}
              onProgressChange={handleModuleProgressChange}
              onUnlockedModule={() => {
                void medPilotApi
                  .listModules(profile?.id)
                  .then((res) => setModules(res.modules || []))
                  .catch(() => {});
              }}
            />
          )
        ) : (
          <section aria-label="Learning Modules" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                  Short Courses
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  1. Pick any course below · 2. Read the short lessons · 3. Score 70% or higher on the quiz to finish.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {filterByDifficulty(modules, difficultyFilter).length} of {modules.length} courses
              </span>
            </div>

            {!loading && modules.length > 0 && (() => {
              const counts = countByDifficulty(modules);
              return (
                <div
                  role="group"
                  aria-label="Filter modules by difficulty"
                  className="flex flex-wrap items-center gap-2"
                >
                  {DIFFICULTY_FILTER_OPTIONS.map((opt) => {
                    const active = difficultyFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`modules-filter-${opt.value}`}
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
              <ModulesGridSkeleton count={3} />
            ) : modules.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-600 dark:text-slate-400 flex items-center gap-3">
                <BookOpen
                  className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0"
                  aria-hidden="true"
                />
                <span>No curriculum modules returned by the backend yet.</span>
              </div>
            ) : filterByDifficulty(modules, difficultyFilter).length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
                <span>
                  No {difficultyFilter === 'all' ? 'filtered' : formatTestDifficultyLabel(difficultyFilter).toLowerCase()} modules available right now.
                </span>
                <button
                  type="button"
                  onClick={() => setDifficultyFilter('all')}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Show All Modules
                </button>
              </div>
            ) : (
              <div
                data-tour-highlighted={
                  onboarding?.activeTarget === 'modules-hub' ? 'true' : undefined
                }
                className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 rounded-2xl transition-shadow ${
                  onboarding?.activeTarget === 'modules-hub'
                    ? 'p-1 ring-2 ring-teal-600/80 ring-offset-2 dark:ring-offset-slate-950'
                    : ''
                }`}
              >
                {filterByDifficulty(modules, difficultyFilter).map((mod) => {
                  const { completedTopics, totalTopics } = getModuleTopicDisplayCounts(mod);
                  const percent = Math.min(100, Math.max(0, mod.completionPercent));
                  const isLockedPaid = Boolean(
                    mod.isPaid && (mod.creditCost ?? 0) > 0 && !mod.isPurchased,
                  );

                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => handleOpenModule(mod)}
                      className="app-press text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 p-5 flex flex-col justify-between gap-4 transition-colors min-h-[196px]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                          <span>
                            {totalTopics} topics · {mod.subtopicCount} lessons ·{' '}
                            {formatTestDifficultyLabel(mod.difficulty || 'medium')}
                          </span>
                          {mod.quizQuestionCount > 0 && (
                            <span className="tabular-nums shrink-0">
                              {mod.quizQuestionCount} Qs
                            </span>
                          )}
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white leading-snug">
                            {mod.title}
                          </h3>
                          <ChevronRight
                            className="w-4 h-4 text-slate-400 shrink-0 mt-1"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {mod.description || 'Explore module topics, subtopics, and quiz.'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 w-full">
                        {isLockedPaid ? (
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              One-time unlock
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              Unlock · {mod.creditCost}{' '}
                              {mod.creditCost === 1 ? 'credit' : 'credits'}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                              <span className="font-mono tabular-nums">
                                Topics:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                  {completedTopics}/{totalTopics}
                                </strong>
                                <span aria-hidden="true"> · </span>
                                {mod.isPaid ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                    Unlocked
                                  </span>
                                ) : (
                                  <span>Free</span>
                                )}
                              </span>
                              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                                {percent}%
                              </span>
                            </div>
                            <div
                              role="progressbar"
                              aria-valuenow={percent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={`${mod.title} progress ${percent}%`}
                              className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                            >
                              <div
                                className="h-full bg-teal-700 dark:bg-teal-500"
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </AuthenticatedShell>
  );
}
