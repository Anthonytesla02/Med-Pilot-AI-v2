import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Play,
} from 'lucide-react';
import { BackendStatusBanner } from '../BackendStatusBanner';
import { useAuth } from '../../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../../services/api';
import type {
  LearningModuleDetailResponse,
  LearningModuleProgress,
  LearningModuleSummary,
} from '../../types/medpilot';
import {
  computeTopicProgressFromTopics,
  flattenModuleSubtopics,
} from '../../utils/learningNormalizer';
import { ModulePaymentRequiredError } from '../../utils/modulesStore';
import { ModuleCourseReaderSkeleton, ModuleOverviewSkeleton } from '../Skeleton';
import { ModuleReaderPanel } from './ModuleReaderPanel';
import { UnlockModuleCard } from './UnlockModuleCard';

export type ModuleDetailMode = 'overview' | 'course';

interface ModuleDetailViewProps {
  moduleId: string;
  mode?: ModuleDetailMode;
  onEnterCourse?: () => void;
  onBackToOverview?: () => void;
  onBackToModules: () => void;
  onTakeQuiz: (moduleId: string, moduleTitle: string) => void;
  onProgressChange?: (moduleId: string, progress: LearningModuleProgress) => void;
  onUnlockedModule?: () => void;
}

export function ModuleDetailView({
  moduleId,
  mode,
  onEnterCourse,
  onBackToOverview,
  onBackToModules,
  onTakeQuiz,
  onProgressChange,
  onUnlockedModule,
}: ModuleDetailViewProps) {
  const { profile } = useAuth();
  const [detail, setDetail] = useState<LearningModuleDetailResponse | null>(null);
  const [lockedModule, setLockedModule] = useState<{
    summary: LearningModuleSummary;
    creditCost: number;
  } | null>(null);
  const [internalMode, setInternalMode] = useState<ModuleDetailMode>('overview');
  const [activeSubtopicId, setActiveSubtopicId] = useState<string | null>(null);
  const [collapsedTopics, setCollapsedTopics] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(Boolean(moduleId));
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);

  const resolvedMode: ModuleDetailMode = mode ?? internalMode;

  const loadModule = useCallback(async () => {
    if (!moduleId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setLockedModule(null);
    try {
      const res = await medPilotApi.getModuleDetail(moduleId, profile?.id);
      setDetail(res);

      // Default to first uncompleted subtopic if available, otherwise first subtopic
      const flat = flattenModuleSubtopics(res.topics);
      const firstUnread = flat.find((entry) => !entry.subtopic.completed);
      const initialId = firstUnread?.subtopic.id ?? flat[0]?.subtopic.id ?? null;
      setActiveSubtopicId((prev) =>
        prev && flat.some((item) => item.subtopic.id === prev) ? prev : initialId,
      );
    } catch (err) {
      if (err instanceof ModulePaymentRequiredError) {
        setDetail(null);
        setLockedModule({
          summary: err.moduleSummary,
          creditCost: err.creditCost,
        });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to load learning module.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [moduleId, profile?.id]);

  useEffect(() => {
    void loadModule();
  }, [loadModule]);

  useEffect(() => {
    if (resolvedMode === 'course' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [resolvedMode]);

  const orderedSubtopics = useMemo(
    () => (detail?.topics ? flattenModuleSubtopics(detail.topics) : []),
    [detail],
  );

  const activeIndex = orderedSubtopics.findIndex((item) => item.subtopic.id === activeSubtopicId);
  const resolvedIndex = activeIndex >= 0 ? activeIndex : 0;
  const activeEntry = orderedSubtopics[resolvedIndex] ?? null;

  const enterCourseAt = (subtopicId?: string) => {
    if (subtopicId) {
      setActiveSubtopicId(subtopicId);
    } else if (!activeSubtopicId && orderedSubtopics[0]) {
      const firstUnread = orderedSubtopics.find((entry) => !entry.subtopic.completed);
      setActiveSubtopicId(firstUnread?.subtopic.id ?? orderedSubtopics[0].subtopic.id);
    }
    if (onEnterCourse) {
      onEnterCourse();
    } else {
      setInternalMode('course');
    }
  };

  const returnToOverview = () => {
    if (onBackToOverview) {
      onBackToOverview();
    } else {
      setInternalMode('overview');
    }
  };

  const persistSubtopicCompletion = async (
    subtopicId: string,
    nextCompleted: boolean,
  ): Promise<boolean> => {
    setSavingId(subtopicId);
    setError(null);
    try {
      const res = await medPilotApi.completeSubtopic(subtopicId, nextCompleted, profile?.id);
      if (detail) {
        const updatedTopics = detail.topics.map((topic) => ({
          ...topic,
          subtopics: topic.subtopics.map((sub) =>
            sub.id === subtopicId ? { ...sub, completed: nextCompleted } : sub,
          ),
        }));
        const computed = computeTopicProgressFromTopics(updatedTopics);
        const mergedProgress: LearningModuleProgress = {
          completedTopics: res.progress?.completedTopics ?? computed.completedTopics,
          topicCount: res.progress?.topicCount ?? computed.topicCount,
          completedSubtopics: res.progress?.completedSubtopics ?? computed.completedSubtopics,
          subtopicCount: res.progress?.subtopicCount ?? computed.subtopicCount,
          completionPercent: res.progress?.completionPercent ?? computed.completionPercent,
        };
        setDetail({
          ...detail,
          topics: updatedTopics,
          progress: mergedProgress,
        });
        onProgressChange?.(detail.module.id || moduleId, mergedProgress);
      }
      return true;
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to save subtopic progress.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
      return false;
    } finally {
      setSavingId(null);
    }
  };

  const handlePrevious = () => {
    if (resolvedIndex > 0) {
      setActiveSubtopicId(orderedSubtopics[resolvedIndex - 1].subtopic.id);
    }
  };

  const handleSkip = () => {
    // Skipping intentionally advances without calling completeSubtopic
    if (resolvedIndex < orderedSubtopics.length - 1) {
      setActiveSubtopicId(orderedSubtopics[resolvedIndex + 1].subtopic.id);
    }
  };

  const handleNextAndComplete = async () => {
    if (!activeEntry) return;
    const currentSub = activeEntry.subtopic;
    if (!currentSub.completed) {
      const ok = await persistSubtopicCompletion(currentSub.id, true);
      if (!ok) return;
    }
    if (resolvedIndex < orderedSubtopics.length - 1) {
      setActiveSubtopicId(orderedSubtopics[resolvedIndex + 1].subtopic.id);
    }
  };

  const toggleTopicCollapse = (topicId: string) => {
    setCollapsedTopics((prev) => ({ ...prev, [topicId]: !prev[topicId] }));
  };

  const totalTopicsCount = detail?.progress.topicCount ?? detail?.topics.length ?? 0;
  const completedTopicsCount = detail?.progress.completedTopics ?? 0;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {resolvedMode === 'course' ? (
          <button
            type="button"
            onClick={returnToOverview}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Module Overview</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBackToModules}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Modules</span>
          </button>
        )}

        {detail && (
          <button
            type="button"
            onClick={() => onTakeQuiz(detail.module.id || moduleId, detail.module.title)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-800 dark:text-slate-100 text-sm font-semibold whitespace-nowrap transition-colors"
          >
            <ClipboardCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>Take Module Quiz</span>
          </button>
        )}
      </div>

      {error && (
        <BackendStatusBanner
          message={error.message}
          isConfigMissing={error.isConfigMissing}
          onRetry={loadModule}
        />
      )}

      {loading ? (
        resolvedMode === 'course' ? (
          <ModuleCourseReaderSkeleton />
        ) : (
          <ModuleOverviewSkeleton />
        )
      ) : lockedModule ? (
        <UnlockModuleCard
          moduleSummary={lockedModule.summary}
          creditCost={lockedModule.creditCost}
          onUnlocked={async () => {
            setLockedModule(null);
            onUnlockedModule?.();
            await loadModule();
          }}
          onCancel={onBackToModules}
        />
      ) : detail ? (
        resolvedMode === 'course' ? (
          /* DEDICATED COURSE READER VIEW (no overview banner or TOC pushing it down) */
          <div key={`course-${activeSubtopicId ?? 'init'}`} className="max-w-4xl mx-auto animate-app-enter">
            <ModuleReaderPanel
              moduleId={detail.module.id || moduleId}
              moduleName={detail.module.title}
              activeEntry={activeEntry}
              completedSubtopics={detail.progress.completedSubtopics}
              subtopicCount={detail.progress.subtopicCount}
              completionPercent={detail.progress.completionPercent}
              savingId={savingId}
              onPrevious={handlePrevious}
              onNextAndComplete={handleNextAndComplete}
              onSkip={handleSkip}
              onToggleComplete={persistSubtopicCompletion}
              onTakeQuiz={() => onTakeQuiz(detail.module.id || moduleId, detail.module.title)}
            />
          </div>
        ) : (
          /* MODULE OVERVIEW & TABLE OF CONTENTS VIEW */
          <div key="overview" className="max-w-4xl mx-auto space-y-5 animate-app-enter">
            {/* Module Details & Enter Course Card */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
              <div className="space-y-2">
                <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white text-balance">
                  {detail.module.title}
                </h2>
                {detail.module.description && (
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                    {detail.module.description}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Topics</span>
                  <span className="mt-0.5 block font-mono font-semibold text-base text-slate-900 dark:text-white tabular-nums">
                    {completedTopicsCount}/{totalTopicsCount}
                  </span>
                </div>
                <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Lessons</span>
                  <span className="mt-0.5 block font-mono font-semibold text-base text-slate-900 dark:text-white tabular-nums">
                    {detail.progress.completedSubtopics}/{detail.progress.subtopicCount}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Progress</span>
                  <span className="mt-0.5 block font-mono font-semibold text-base text-teal-700 dark:text-teal-400 tabular-nums">
                    {detail.progress.completionPercent}%
                  </span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={orderedSubtopics.length === 0}
                  onClick={() => enterCourseAt()}
                  className="app-press select-none min-h-[44px] px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Enter Course</span>
                </button>
              </div>
            </section>

            {/* Table of Contents (Topics & Subtopics) */}
            <section
              aria-label="Table of Contents"
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
            >
              <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Table of Contents
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {detail.progress.subtopicCount} lessons
                </span>
              </div>

              {detail.topics.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No topics found in this module.
                </p>
              ) : (
                <div className="space-y-3">
                  {detail.topics.map((topic, tIdx) => {
                    const isCollapsed = Boolean(collapsedTopics[topic.id]);
                    const topicDone = topic.subtopics.filter((s) => s.completed).length;

                    return (
                      <div
                        key={topic.id}
                        className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-3 last:pb-0"
                      >
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          onClick={() => toggleTopicCollapse(topic.id)}
                          className="w-full min-h-[44px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {tIdx + 1}. {topic.title}
                            </p>
                            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {topicDone}/{topic.subtopics.length} lessons completed
                            </p>
                          </div>
                          {isCollapsed ? (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                          )}
                        </button>

                        {!isCollapsed && (
                          <div className="mt-1.5 space-y-1 pl-2">
                            {topic.subtopics.map((sub, sIdx) => (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => enterCourseAt(sub.id)}
                                className="app-press w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:text-teal-900 dark:hover:text-teal-200 flex items-center justify-between gap-3 transition-colors"
                              >
                                <span className="truncate">
                                  <span className="font-mono text-xs text-slate-400 dark:text-slate-500 mr-2 tabular-nums">
                                    {tIdx + 1}.{sIdx + 1}
                                  </span>
                                  {sub.title}
                                </span>
                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                  {sub.completed && (
                                    <CheckCircle2
                                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                                      aria-label="Completed"
                                    />
                                  )}
                                  <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )
      ) : null}
    </div>
  );
}
