import { useEffect } from 'react';
import {
  ArrowRight,
  BriefcaseMedical,
  ClipboardCheck,
  Coins,
  Layers,
  Loader2,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReleaseNoticesOptional } from '../context/ReleaseNoticeContext';
import { getReleaseNoticeCategoryLabel } from '../utils/releaseNotices';

export function ReleaseNoticeModal() {
  const { profile } = useAuth();
  const ctx = useReleaseNoticesOptional();

  const isVisible = Boolean(ctx?.isModalVisible && ctx.activeNotice && ctx.activeNoticeCta);
  const dismiss = ctx?.dismissCurrentNotice;

  useEffect(() => {
    if (!isVisible || !dismiss) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, dismiss]);

  if (!isVisible || !ctx || !ctx.activeNotice || !ctx.activeNoticeCta) {
    return null;
  }

  const notice = ctx.activeNotice;
  const cta = ctx.activeNoticeCta;
  const categoryLabel = getReleaseNoticeCategoryLabel(notice.kind);

  const KindIcon =
    notice.kind === 'test'
      ? ClipboardCheck
      : notice.kind === 'module'
        ? Layers
        : BriefcaseMedical;

  const metaParts: string[] = [];
  if (notice.topic) {
    metaParts.push(notice.topic);
  }
  if (notice.questionCount && notice.kind === 'test') {
    metaParts.push(`${notice.questionCount} MCQs`);
  }
  if (notice.subtopicCount && notice.kind === 'module') {
    metaParts.push(`${notice.subtopicCount} Lessons`);
  }
  if (notice.difficulty) {
    metaParts.push(
      notice.difficulty.charAt(0).toUpperCase() + notice.difficulty.slice(1).toLowerCase(),
    );
  }
  metaParts.push(
    notice.isPaid && notice.creditCost > 0
      ? `${notice.creditCost} ${notice.creditCost === 1 ? 'Credit' : 'Credits'}`
      : 'Free Access',
  );

  const userBalance = profile?.credits ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="release-notice-modal-title"
      data-testid="release-notice-modal"
      className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 pt-safe pb-safe animate-fade-in overflow-y-auto"
    >
      <div className="relative w-full max-w-[420px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-completion-pop">
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-teal-700 via-emerald-600 to-teal-500" />

        <div className="p-5 sm:p-6">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <KindIcon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>New {categoryLabel}</span>
                  {ctx.queueCount > 1 && (
                    <span className="text-slate-400 dark:text-slate-500 font-medium normal-case">
                      · 1 of {ctx.queueCount}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Just published for Med Pilot learners
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={ctx.dismissCurrentNotice}
              disabled={ctx.actionPending}
              aria-label="Close new release notice"
              data-testid="dismiss-release-notice-icon-btn"
              className="app-press w-11 h-11 -mt-1.5 -mr-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Content Summary */}
          <div className="mt-4">
            <h2
              id="release-notice-modal-title"
              data-testid="release-notice-title"
              className="font-display font-bold text-lg sm:text-xl leading-snug text-slate-900 dark:text-white"
            >
              {notice.title}
            </h2>

            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              {metaParts.join(' · ')}
            </p>

            {notice.description && (
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
                {notice.description}
              </p>
            )}
          </div>

          {/* Access & Credit Summary Strip */}
          {notice.isPaid && notice.creditCost > 0 && !profile?.isAdmin && (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>
                  Unlock price:{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {notice.creditCost} {notice.creditCost === 1 ? 'credit' : 'credits'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-mono tabular-nums shrink-0">
                <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>Bal: {userBalance}</span>
              </div>
            </div>
          )}

          {ctx.actionError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 space-y-1.5"
            >
              <p>{ctx.actionError}</p>
              <button
                type="button"
                onClick={ctx.goToPricingFromNotice}
                className="font-semibold underline underline-offset-2 text-teal-700 dark:text-teal-300 cursor-pointer"
              >
                Go to Pricing & Top Up Credits
              </button>
            </div>
          )}

          {/* Action Footer */}
          <div className="mt-5 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={ctx.dismissCurrentNotice}
              disabled={ctx.actionPending}
              data-testid="dismiss-release-notice-btn"
              className="app-press min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              Close
            </button>

            <button
              type="button"
              onClick={() => void ctx.executePrimaryAction()}
              disabled={ctx.actionPending}
              data-testid="release-notice-primary-btn"
              className="app-press flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {ctx.actionPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Unlocking…</span>
                </>
              ) : (
                <>
                  {cta.mode === 'purchase_and_open' && (
                    <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{cta.label}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
