import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Loader2, SkipForward } from 'lucide-react';
import type { FlattenedModuleSubtopic } from '../../utils/learningNormalizer';
import { DuolingoAnalyticsBanner } from '../DuolingoAnalyticsBanner';
import { MarkdownLessonContent } from './MarkdownLessonContent';

interface ModuleReaderPanelProps {
  moduleId?: string;
  moduleName: string;
  activeEntry: FlattenedModuleSubtopic | null;
  completedSubtopics: number;
  subtopicCount: number;
  completionPercent: number;
  savingId: string | null;
  onPrevious: () => void;
  onNextAndComplete: () => void;
  onSkip: () => void;
  onToggleComplete: (subtopicId: string, nextCompleted: boolean) => void;
  onTakeQuiz?: () => void;
}

export function ModuleReaderPanel({
  moduleId,
  moduleName,
  activeEntry,
  completedSubtopics,
  subtopicCount,
  completionPercent,
  savingId,
  onPrevious,
  onNextAndComplete,
  onSkip,
  onToggleComplete,
  onTakeQuiz,
}: ModuleReaderPanelProps) {
  if (!activeEntry) {
    return (
      <article
        id="module-reader-panel"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center text-sm text-slate-500 dark:text-slate-400"
      >
        No subtopics are available in this module yet.
      </article>
    );
  }

  const { topicTitle, subtopic, index, total } = activeEntry;
  const hasPrevious = index > 0;
  const hasNext = index < total - 1;
  const isSaving = savingId === subtopic.id;

  return (
    <article
      id="module-reader-panel"
      aria-label="Module Reader"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5"
    >
      {/* Reader Header: Module name, Topic title, Subtopic title & Progress indicator */}
      <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="font-semibold text-teal-700 dark:text-teal-400 truncate">
              {moduleName}
            </span>
            <span aria-hidden="true">/</span>
            <span className="truncate text-slate-700 dark:text-slate-300">{topicTitle}</span>
          </div>
          <span className="font-mono tabular-nums shrink-0 text-slate-600 dark:text-slate-300">
            Lesson {index + 1} of {total}
          </span>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <h3 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white text-balance">
            {subtopic.title}
          </h3>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => onToggleComplete(subtopic.id, !subtopic.completed)}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
              subtopic.completed
                ? 'border-emerald-600/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-600 dark:hover:border-teal-500'
            }`}
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{subtopic.completed ? 'Completed' : 'Mark Complete'}</span>
          </button>
        </div>

        {/* Progress Indicator */}
        <div className="space-y-1.5" aria-label="Module reading progress">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {completedSubtopics}/{subtopicCount} subtopics completed
            </span>
            <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
              {completionPercent}% complete
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={completionPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Module completion ${completionPercent}%`}
            className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          >
            <div
              className="h-full bg-teal-700 dark:bg-teal-500 transition-[width] duration-200"
              style={{ width: `${Math.min(100, Math.max(0, completionPercent))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Lesson Content */}
      <MarkdownLessonContent content={subtopic.content} />

      {/* Completion Callout + Duolingo Analytics */}
      {completionPercent >= 100 && (
        <div className="space-y-3">
          <DuolingoAnalyticsBanner
            activityType="course"
            score={100}
            itemId={moduleId}
          />
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-display font-semibold text-sm text-emerald-900 dark:text-emerald-200">
                  Module completed
                </p>
                <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 mt-0.5">
                  You have gone through every bite-sized lesson in this module. Test your retention with the module quiz.
                </p>
              </div>
            </div>
            {onTakeQuiz && (
              <button
                type="button"
                onClick={onTakeQuiz}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                <span>Take Module Quiz</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Controls: Previous, Skip, Next */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={!hasPrevious || isSaving}
          onClick={onPrevious}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span>Previous</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          <button
            type="button"
            disabled={!hasNext || isSaving}
            onClick={onSkip}
            title="Move to the next subtopic without marking this lesson complete"
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" />
            <span>Skip</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onNextAndComplete}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{hasNext ? 'Next' : subtopic.completed ? 'Completed' : 'Complete Lesson'}</span>
            {hasNext && <ChevronRight className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </article>
  );
}
