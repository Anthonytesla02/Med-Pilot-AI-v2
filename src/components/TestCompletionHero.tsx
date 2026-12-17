import { Award, BookCheck, CheckCircle2, RotateCcw, ShieldCheck, Trophy } from 'lucide-react';
import type { PracticeTestSubmitResponse } from '../types/medpilot';
import { RARE_CURRENCY_NAME, REGULAR_CURRENCY_NAME } from '../utils/reputationEngine';
import { DuolingoAnalyticsBanner } from './DuolingoAnalyticsBanner';

interface TestCompletionHeroProps {
  testId?: string;
  testTitle: string;
  submission: PracticeTestSubmitResponse;
  onRetake?: () => void;
  onBackToTests: () => void;
}

export function TestCompletionHero({
  testId,
  testTitle,
  submission,
  onRetake,
  onBackToTests,
}: TestCompletionHeroProps) {
  const score = Math.max(0, Math.min(100, Math.round(submission.score)));
  const radius = 46;
  const circumference = 2 * Math.PI * radius; // ~289
  const dashOffset = circumference - (score / 100) * circumference;

  const isDistinction = score >= 80;
  const isPassing = score >= 60;
  const tierHeadline = isDistinction
    ? 'Outstanding Mastery'
    : isPassing
    ? 'Assessment Completed'
    : 'Practice Completed';

  const rewards = submission.rewardsEarned;
  const isRareReward = rewards?.earnedCurrency === 'clinical_merit';
  const isRegularReward = rewards?.earnedCurrency === 'study_mark';

  return (
    <div className="space-y-4">
      <DuolingoAnalyticsBanner activityType="test" score={score} itemId={testId} />

      <section
        data-testid="test-completion-hero"
        className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-teal-600/80 dark:border-teal-500/70 p-5 sm:p-7 shadow-sm animate-completion-pop"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          {/* Left: Animated Circular Score Ring + Status */}
          <div className="flex items-center gap-5">
            <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
              {/* Compositor-only geometric pulse burst on completion */}
              <div
                aria-hidden="true"
                className="absolute inset-1 rounded-full border-2 border-emerald-400/50 dark:border-emerald-500/40 animate-completion-burst pointer-events-none"
              />
              <svg
                viewBox="0 0 112 112"
                className="w-28 h-28 -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={`animate-ring-draw ${
                    isDistinction
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isPassing
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
                  {score}%
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 tabular-nums">
                  {submission.correct}/{submission.total}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                {isDistinction ? (
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{tierHeadline}</span>
              </p>
              <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white leading-snug">
                {testTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Moved to <strong className="text-slate-900 dark:text-white">Completed Tests</strong> · You answered {submission.correct} of {submission.total} correctly
                {submission.timeExpired ? ' (time limit reached).' : '.'}
              </p>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2.5 shrink-0">
            {onRetake && (
              <button
                type="button"
                onClick={onRetake}
                className="app-press min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retake Test</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToTests}
              className="app-press min-h-[42px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View Completed Tests</span>
            </button>
          </div>
        </div>

        {/* Earned Rewards Breakdown */}
        {rewards && (
          <div
            data-testid="completion-reward-banner"
            className={`mt-5 rounded-xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isRareReward
                ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30'
                : isRegularReward
                ? 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950'
            }`}
          >
            <div className="flex items-start gap-3">
              {isRareReward ? (
                <Award
                  className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : isRegularReward ? (
                <BookCheck
                  className="w-5 h-5 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <ShieldCheck
                  className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  {rewards.earnedAmount > 0
                    ? `+${rewards.earnedAmount} ${
                        isRareReward ? RARE_CURRENCY_NAME : REGULAR_CURRENCY_NAME
                      } Earned`
                    : 'Score Recorded in Completed Tests'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {rewards.reason}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
              {rewards.reputationDelta > 0 && (
                <span className="font-bold text-teal-700 dark:text-teal-400">
                  +{rewards.reputationDelta} Rep
                </span>
              )}
              <span className="text-slate-600 dark:text-slate-300">
                {rewards.newReputationScore} Total Rep
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
