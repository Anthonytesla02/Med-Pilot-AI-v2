import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { medPilotApi } from '../../services/api';
import type { LearningModuleSummary } from '../../types/medpilot';
import { formatTestDifficultyLabel } from '../../utils/testPricing';

interface UnlockModuleCardProps {
  moduleSummary: LearningModuleSummary;
  creditCost: number;
  onUnlocked: () => void | Promise<void>;
  onCancel: () => void;
  cancelLabel?: string;
}

export function UnlockModuleCard({
  moduleSummary,
  creditCost,
  onUnlocked,
  onCancel,
  cancelLabel = 'Back to Modules',
}: UnlockModuleCardProps) {
  const { profile, refreshProfile } = useAuth();
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const availableCredits = profile?.credits ?? 0;
  const topicsDisplay = moduleSummary.topicCount ?? moduleSummary.subtopicCount;

  const handleUnlock = async () => {
    if (purchasing) return;
    setPurchasing(true);
    setPurchaseError(null);
    try {
      await medPilotApi.purchaseModule({
        moduleId: moduleSummary.id,
        userId: profile?.id,
        availableCredits,
      });
      await refreshProfile();
      await onUnlocked();
    } catch (err) {
      setPurchaseError(
        err instanceof Error ? err.message : 'Unable to unlock this learning module.',
      );
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 animate-app-enter">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-mono text-amber-700 dark:text-amber-400 font-semibold uppercase tracking-wide">
            Paid Learning Module · One-Time Purchase
          </p>
          <h2 className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">
            {moduleSummary.title}
          </h2>
          {moduleSummary.description && (
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {moduleSummary.description}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4 text-xs">
        <div>
          <p className="text-slate-500 dark:text-slate-400">Curriculum</p>
          <p className="mt-0.5 font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
            {topicsDisplay} topics · {moduleSummary.subtopicCount} lessons
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Level</p>
          <p className="mt-0.5 font-semibold text-sm text-slate-900 dark:text-white">
            {formatTestDifficultyLabel(moduleSummary.difficulty || 'medium')}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Unlock Price</p>
          <p className="mt-0.5 font-mono font-semibold text-sm text-teal-700 dark:text-teal-400 tabular-nums">
            {creditCost} {creditCost === 1 ? 'credit' : 'credits'}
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
        This is a <strong className="text-slate-900 dark:text-white">one-time purchase</strong>. Once unlocked, you have full permanent access to all topics, clinical case studies, reference tools, and the{' '}
        {moduleSummary.quizQuestionCount > 0 ? `${moduleSummary.quizQuestionCount}-question ` : ''}
        module quiz without paying again.
      </p>

      {purchaseError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-sm text-red-900 dark:text-red-200"
        >
          {purchaseError}
        </div>
      )}

      {availableCredits < creditCost ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
            You need <strong>{creditCost - availableCredits}</strong> more{' '}
            {creditCost - availableCredits === 1 ? 'credit' : 'credits'} to unlock this course module.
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
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={purchasing}
            onClick={() => void handleUnlock()}
            className="app-press min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            {purchasing ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Coins className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {purchasing
                ? 'Unlocking...'
                : `Unlock & Open Module (${creditCost} ${
                    creditCost === 1 ? 'Credit' : 'Credits'
                  })`}
            </span>
          </button>
          <button
            type="button"
            disabled={purchasing}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
          >
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
