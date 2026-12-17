import { useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  FlaskConical,
  Loader2,
  Pill,
  RefreshCw,
  Search,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminComprehensiveAnalyticsResponse,
  AdminUserAnalyticsDetail,
  PostHogVerificationResult,
} from '../../types/medpilot';
import { medPilotApi } from '../../services/api';

interface AdminAnalyticsTabProps {
  analytics: AdminComprehensiveAnalyticsResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: (options?: { search?: string; refreshPostHog?: boolean }) => Promise<void>;
}

type ActivityFilterKind = 'all' | 'case' | 'test' | 'module_quiz' | 'drug_quiz';
type InspectorSubTab = 'cases' | 'tests' | 'modules' | 'drugs';

function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${Math.round(value)}%`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toLocaleDateString()} · ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function formatDuration(seconds: number | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function formatActivityKindLabel(kind: ActivityFilterKind | 'case' | 'test' | 'module_quiz' | 'drug_quiz'): string {
  switch (kind) {
    case 'case':
      return 'Clinical Case';
    case 'test':
      return 'Practice Test';
    case 'module_quiz':
      return 'Module Quiz';
    case 'drug_quiz':
      return 'Drug Quiz';
    default:
      return 'All Activities';
  }
}

function summarizePostHogProperties(props: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof props.topic === 'string' && props.topic) parts.push(props.topic);
  if (typeof props.testTitle === 'string' && props.testTitle) parts.push(props.testTitle);
  if (typeof props.moduleTitle === 'string' && props.moduleTitle) parts.push(props.moduleTitle);
  if (typeof props.category === 'string' && props.category) parts.push(props.category);
  if (typeof props.score === 'number') parts.push(`Score: ${Math.round(props.score)}%`);
  if (typeof props.passed === 'boolean') parts.push(props.passed ? 'Passed' : 'Needs Review');
  if (typeof props.creditsSpent === 'number') parts.push(`-${props.creditsSpent} cr`);
  if (parts.length > 0) return parts.join(' · ');
  const keys = Object.keys(props).filter(
    (k) => !k.startsWith('$') && k !== 'userEmail' && k !== 'userName',
  );
  if (keys.length === 0) return 'Recorded event';
  return keys
    .slice(0, 3)
    .map((k) => `${k}: ${String(props[k])}`)
    .join(' · ');
}

export function AdminAnalyticsTab({
  analytics,
  loading,
  error,
  onRefresh,
}: AdminAnalyticsTabProps) {
  const [searchInput, setSearchInput] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilterKind>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorSubTab>('cases');
  const [syncingPostHog, setSyncingPostHog] = useState(false);
  const [verifyingPostHog, setVerifyingPostHog] = useState(false);
  const [posthogVerification, setPosthogVerification] = useState<PostHogVerificationResult | null>(
    null,
  );
  const [posthogVerifyError, setPosthogVerifyError] = useState<string | null>(null);

  const selectedUser: AdminUserAnalyticsDetail | null = useMemo(() => {
    if (!analytics || !selectedUserId) return null;
    return analytics.users.find((u) => u.userId === selectedUserId) ?? null;
  }, [analytics, selectedUserId]);

  const filteredRecentGradings = useMemo(() => {
    if (!analytics) return [];
    if (activityFilter === 'all') return analytics.recentGradings;
    return analytics.recentGradings.filter((item) => item.kind === activityFilter);
  }, [analytics, activityFilter]);

  const maxDailyTotal = useMemo(() => {
    if (!analytics || analytics.dailyActivitySeries.length === 0) return 1;
    return Math.max(1, ...analytics.dailyActivitySeries.map((d) => d.totalEvents));
  }, [analytics]);

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onRefresh({ search: searchInput.trim() || undefined });
  };

  const handleSyncPostHog = async () => {
    setSyncingPostHog(true);
    try {
      await onRefresh({
        search: searchInput.trim() || undefined,
        refreshPostHog: true,
      });
    } finally {
      setSyncingPostHog(false);
    }
  };

  const handleVerifyPostHog = async () => {
    setVerifyingPostHog(true);
    setPosthogVerifyError(null);
    try {
      const result = await medPilotApi.adminVerifyPostHog();
      setPosthogVerification(result);
      await onRefresh({
        search: searchInput.trim() || undefined,
        refreshPostHog: true,
      });
    } catch (err) {
      setPosthogVerifyError(
        err instanceof Error ? err.message : 'Unable to verify PostHog connection.',
      );
    } finally {
      setVerifyingPostHog(false);
    }
  };

  if (loading && !analytics) {
    return (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-teal-700 dark:text-teal-400" aria-hidden="true" />
        <span>Loading comprehensive learner & PostHog analytics...</span>
      </section>
    );
  }

  if (!analytics) {
    return (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <p className="text-sm font-medium text-red-700 dark:text-red-300">
          {error || 'Analytics data is currently unavailable.'}
        </p>
        <button
          type="button"
          onClick={() => void onRefresh({ refreshPostHog: true })}
          className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Retry Analytics</span>
        </button>
      </section>
    );
  }

  const { overview, posthog } = analytics;
  const activePostHogEvents =
    posthog.queriedRecentEvents.length > 0
      ? posthog.queriedRecentEvents
      : posthog.localRecentEvents;
  const activeEventBreakdown =
    posthog.queriedEventBreakdown.length > 0
      ? posthog.queriedEventBreakdown
      : posthog.localEventBreakdown;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Comprehensive Cohort & Learner Analytics
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-persisted completions, gradings, tried vs. passed rates, credits, and PostHog event telemetry · Updated {formatDateTime(analytics.generatedAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 basis-full sm:basis-auto min-w-0">
              <div className="relative flex-1 sm:flex-initial min-w-0">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Filter learners in analytics"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Filter learner, email, school..."
                  className="min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white w-full sm:w-64"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Apply
              </button>
            </form>

            <button
              type="button"
              disabled={loading || syncingPostHog}
              onClick={() => void onRefresh({ search: searchInput.trim() || undefined })}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              disabled={loading || syncingPostHog || verifyingPostHog}
              onClick={() => void handleSyncPostHog()}
              className="min-h-[40px] px-3.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100/70 dark:hover:bg-teal-950/50 text-teal-800 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {syncingPostHog ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Sync PostHog Query</span>
            </button>

            <button
              type="button"
              disabled={loading || syncingPostHog || verifyingPostHog}
              onClick={() => void handleVerifyPostHog()}
              className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {verifyingPostHog ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Verify PostHog</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}
      </section>

      {/* 4 Cohort KPI Summary Cards */}
      <section aria-label="Cohort KPI summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Clinical Cases */}
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Clinical Case Studies
            </p>
            <Stethoscope className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {overview.cases.solvedCount} solved
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            Tried {overview.cases.triedCount} · Unlocked {overview.cases.unlockedCount} · Pool{' '}
            {overview.cases.totalPoolCount}
          </p>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
              Pass {overview.cases.passedCount} / Fail {overview.cases.failedCount}
            </span>
            <span className="text-slate-700 dark:text-slate-200 whitespace-nowrap">
              Avg {formatPercent(overview.cases.avgScore)} · Dx{' '}
              {formatPercent(overview.cases.avgDiagnosisScore)} · Tx{' '}
              {formatPercent(overview.cases.avgTreatmentScore)}
            </span>
          </div>
        </article>

        {/* Practice Tests */}
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Practice Tests
            </p>
            <ClipboardCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {overview.tests.completedCount} completed
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            Tried {overview.tests.triedCount} · Attempts {overview.tests.attemptsCount} ·{' '}
            {overview.tests.uniqueUsersCompleted} learners
          </p>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">
              Pass {overview.tests.passedCount} / Fail {overview.tests.failedCount} (
              {formatPercent(overview.tests.passRate)})
            </span>
            <span className="text-slate-700 dark:text-slate-200">
              Avg {formatPercent(overview.tests.avgScore)}
            </span>
          </div>
        </article>

        {/* Learning Modules */}
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Courses & Modules
            </p>
            <BookOpen className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {overview.modules.completedCount} completed
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            Started {overview.modules.startedCount} · Lessons {overview.modules.lessonsCompletedCount}{' '}
            · Avg {formatPercent(overview.modules.avgCompletionPercent)}
          </p>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">
              Quizzes {overview.modules.quizPassedCount}/{overview.modules.quizTriedCount} passed
            </span>
            <span className="text-slate-700 dark:text-slate-200">
              Avg Quiz {formatPercent(overview.modules.avgQuizScore)}
            </span>
          </div>
        </article>

        {/* Drug Practice, Active Users & Credits */}
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Drug Quizzes & Credits
            </p>
            <Coins className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {overview.drugs.quizzesCount} quizzes
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            Active 7d {overview.activeLearners7d}/{overview.totalUsers} · Drug Avg{' '}
            {formatPercent(overview.drugs.avgScore)} ({overview.drugs.passedCount} pass)
          </p>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-700 dark:text-slate-200">
              Credits {overview.credits.totalRemaining} left · {overview.credits.totalServerSpent} spent
            </span>
            <span className="text-teal-700 dark:text-teal-400 font-semibold">
              GHS {overview.credits.totalRevenueGhs.toFixed(0)}
            </span>
          </div>
        </article>
      </section>

      {/* 14-Day Activity Breakdown + Condition Topic Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* 14-Day Daily Activity Series */}
        <section className="xl:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              14-Day Learning Activity Volume
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily breakdown of graded cases, tests, lessons, and drug quizzes.
            </p>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {analytics.dailyActivitySeries.map((day) => {
              const barWidth =
                day.totalEvents > 0
                  ? Math.max(4, Math.round((day.totalEvents / maxDailyTotal) * 100))
                  : 0;
              return (
                <div
                  key={day.dateKey}
                  className="grid grid-cols-12 items-center gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                >
                  <span className="col-span-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {day.label}
                  </span>
                  <div className="col-span-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {barWidth > 0 && (
                      <div
                        className="h-full bg-teal-600 dark:bg-teal-500 rounded-full"
                        style={{ width: `${barWidth}%` }}
                      />
                    )}
                  </div>
                  <span className="col-span-5 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {day.totalEvents} ({day.casesGraded}c · {day.testsCompleted}t ·{' '}
                    {day.moduleLessons}m · {day.drugQuizzes}d)
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Condition / Topic Case Grading Performance */}
        <section className="xl:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Clinical Condition Performance Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aggregated diagnosis vs. treatment accuracy across every graded case study topic.
            </p>
          </div>

          {analytics.conditionPerformance.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No graded case submissions recorded yet. Scores will populate automatically as learners submit case diagnoses and treatments.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-[#F6F8F8] dark:bg-slate-950 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Condition / Topic</th>
                    <th className="py-2.5 px-3 font-medium">Attempts</th>
                    <th className="py-2.5 px-3 font-medium">Pass Rate</th>
                    <th className="py-2.5 px-3 font-medium">Avg Overall</th>
                    <th className="py-2.5 px-3 font-medium">Dx Avg</th>
                    <th className="py-2.5 px-4 font-medium">Tx Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.conditionPerformance.map((cond) => (
                    <tr key={cond.topic} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                        {cond.topic}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {cond.attempts}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {cond.passRate}% ({cond.passedCount}/{cond.attempts})
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {cond.avgScore}%
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {cond.avgDiagnosisScore}%
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {cond.avgTreatmentScore}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Inline Learner Grading & Attempt Inspector */}
      {selectedUser && (
        <section
          aria-label="Learner detailed analytics inspector"
          className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-600/30 dark:border-teal-500/30 p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                {selectedUser.fullName || selectedUser.displayName} · Learner Grading Inspector
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {selectedUser.email} · {selectedUser.schoolName || 'No school set'} · Credits:{' '}
                {selectedUser.creditsRemaining} left / {selectedUser.creditsSpent} spent · Streak:{' '}
                {selectedUser.currentStreak}d
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedUserId(null)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close Inspector</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Learner grading sections"
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                {
                  key: 'cases',
                  label: `Case Gradings (${selectedUser.cases.gradings.length})`,
                  icon: Stethoscope,
                },
                {
                  key: 'tests',
                  label: `Practice Tests (${selectedUser.tests.attemptHistory.length} attempts · ${selectedUser.tests.summaries.length} tests)`,
                  icon: ClipboardCheck,
                },
                {
                  key: 'modules',
                  label: `Modules & Quizzes (${selectedUser.modules.progress.length} · ${selectedUser.modules.quizAttempts.length} quizzes)`,
                  icon: BookOpen,
                },
                {
                  key: 'drugs',
                  label: `Drug Quizzes (${selectedUser.drugs.history.length})`,
                  icon: Pill,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = inspectorTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setInspectorTab(tab.key)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {inspectorTab === 'cases' && (
            <div className="space-y-3">
              {selectedUser.cases.gradings.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  No graded case studies yet (Tried: {selectedUser.cases.triedCount}, Unlocked:{' '}
                  {selectedUser.cases.unlockedCount}).
                </p>
              ) : (
                selectedUser.cases.gradings.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {g.caseTitle || g.topic}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {g.topic} · {g.difficulty} · {formatDateTime(g.timestamp)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p
                          className={`text-sm font-bold ${
                            g.passed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {g.score}% · {g.passed ? 'Passed' : 'Needs Review'}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Dx {g.diagnosisScore}% ({g.diagnosisCorrect ? 'Match' : 'Miss'}) · Tx{' '}
                          {g.treatmentScore}%
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200/80 dark:border-slate-800">
                      <div>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          Student Diagnosis vs. Expected
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          Submitted: {g.studentDiagnosis || '—'}
                        </p>
                        <p className="text-teal-800 dark:text-teal-300 mt-0.5">
                          Expected: {g.expectedDiagnosis || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          Student Treatment vs. Expected
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-3">
                          Submitted: {g.studentTreatment || '—'}
                        </p>
                        {g.expectedTreatment.length > 0 && (
                          <p className="text-teal-800 dark:text-teal-300 mt-0.5 line-clamp-3">
                            Expected: {g.expectedTreatment.join('; ')}
                          </p>
                        )}
                      </div>
                    </div>
                    {g.explanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Feedback: {g.explanation}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {inspectorTab === 'tests' && (
            <div className="space-y-4">
              {selectedUser.tests.summaries.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Test Paper</th>
                        <th className="py-2 px-3 font-medium">Attempts</th>
                        <th className="py-2 px-3 font-medium">Best Score</th>
                        <th className="py-2 px-3 font-medium">Last Score</th>
                        <th className="py-2 pl-3 font-medium">Last Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedUser.tests.summaries.map((t) => (
                        <tr key={t.testId}>
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                            {t.testTitle}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums">{t.attempts}</td>
                          <td className="py-2 px-3 font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                            {t.bestScore}%
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums">{t.lastScore}%</td>
                          <td className="py-2 pl-3 font-mono text-slate-500 dark:text-slate-400">
                            {formatDateTime(t.completedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedUser.tests.attemptHistory.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No individual practice test attempt logs yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {selectedUser.tests.attemptHistory.map((a) => (
                    <div
                      key={a.attemptId}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {a.testTitle}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono">
                          {a.correct}/{a.total} correct · {a.difficulty} ·{' '}
                          {formatDuration(a.timeTakenSeconds)} · {formatDateTime(a.timestamp)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          a.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {a.score}% · {a.passed ? 'Passed' : 'Below 70%'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {inspectorTab === 'modules' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Lesson Progress ({selectedUser.modules.progress.length})
                </p>
                {selectedUser.modules.progress.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No module progress recorded yet.
                  </p>
                ) : (
                  selectedUser.modules.progress.map((mod) => (
                    <div
                      key={mod.moduleId}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {mod.moduleTitle}
                        </span>
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {mod.completionPercent}%
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Lessons {mod.completedSubtopics}/{mod.subtopicCount} · Best Quiz{' '}
                        {mod.bestQuizScore != null ? `${mod.bestQuizScore}%` : '—'}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Module Quiz Attempts ({selectedUser.modules.quizAttempts.length})
                </p>
                {selectedUser.modules.quizAttempts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No module quiz submissions recorded yet.
                  </p>
                ) : (
                  selectedUser.modules.quizAttempts.map((qa) => (
                    <div
                      key={qa.id}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {qa.moduleTitle}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono">
                          {qa.correctCount}/{qa.totalQuestions} · {formatDateTime(qa.timestamp)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          qa.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {qa.score}% · {qa.passed ? 'Passed' : 'Review'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {inspectorTab === 'drugs' && (
            <div className="space-y-2">
              {selectedUser.drugs.history.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No drug practice quizzes completed yet.
                </p>
              ) : (
                selectedUser.drugs.history.map((dq) => (
                  <div
                    key={dq.id}
                    className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {dq.category || 'All Drug Categories'}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 font-mono">
                        {dq.correct}/{dq.total} correct · {formatDateTime(dq.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold ${
                        dq.passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {dq.score}% · {dq.passed ? 'Passed' : 'Review'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {/* Per-Learner Analytics Matrix */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Per-Learner Performance Matrix ({analytics.users.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select Inspect on any learner to view full case gradings, diagnosis/treatment answers, test attempts, and module quizzes.
            </p>
          </div>
        </div>

        {analytics.users.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No learners matched your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-[#F6F8F8] dark:bg-slate-950">
                <tr>
                  <th className="py-3 px-4 font-medium">Learner & School</th>
                  <th className="py-3 px-3 font-medium">Cases (Tried / Solved / Pass)</th>
                  <th className="py-3 px-3 font-medium">Tests (Tried / Done / Pass)</th>
                  <th className="py-3 px-3 font-medium">Modules & Quizzes</th>
                  <th className="py-3 px-3 font-medium">Drug Quizzes</th>
                  <th className="py-3 px-3 font-medium">Credits</th>
                  <th className="py-3 px-4 font-medium text-right">Gradings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.users.map((u) => {
                  const isSelected = u.userId === selectedUserId;
                  return (
                    <tr
                      key={u.userId}
                      className={
                        isSelected
                          ? 'bg-teal-50/50 dark:bg-teal-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3 px-4 align-top">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {u.fullName || u.displayName}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {u.schoolName || 'No school set'} · Last:{' '}
                          {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleDateString() : '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <p>
                          {u.cases.triedCount} tried · {u.cases.solvedCount} solved ·{' '}
                          {u.cases.passedCount} pass
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Avg {formatPercent(u.cases.avgScore)} · Dx{' '}
                          {formatPercent(u.cases.avgDiagnosisScore)} · Tx{' '}
                          {formatPercent(u.cases.avgTreatmentScore)}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <p>
                          {u.tests.triedCount} tried · {u.tests.completedCount} done ·{' '}
                          {u.tests.passedCount} pass
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Avg {formatPercent(u.tests.avgScore)} · Best{' '}
                          {formatPercent(u.tests.bestScore)}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <p>
                          {u.modules.startedCount} started · {u.modules.completedCount} done
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Quizzes {u.modules.quizPassedCount}/{u.modules.quizTriedCount} · Avg{' '}
                          {formatPercent(u.modules.avgQuizScore)}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <p>
                          {u.drugs.attemptsCount} tried · {u.drugs.passedCount} pass
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Avg {formatPercent(u.drugs.avgScore)}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums">
                        <p className="font-semibold text-teal-700 dark:text-teal-400">
                          {u.creditsRemaining} left
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {u.creditsSpent} spent
                        </p>
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUserId(isSelected ? null : u.userId);
                            setInspectorTab('cases');
                          }}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            isSelected
                              ? 'bg-slate-800 dark:bg-slate-700 text-white'
                              : 'bg-teal-700 hover:bg-teal-800 text-white'
                          }`}
                        >
                          {isSelected ? 'Close' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Graded Submissions Stream */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Recent Graded Submissions ({filteredRecentGradings.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audit individual case, test, module quiz, and drug quiz grades in real time.
            </p>
          </div>

          <div role="group" aria-label="Filter recent gradings by type" className="flex flex-wrap gap-1.5">
            {(['all', 'case', 'test', 'module_quiz', 'drug_quiz'] as const).map((kind) => {
              const active = activityFilter === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setActivityFilter(kind)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                  }`}
                >
                  {formatActivityKindLabel(kind)}
                </button>
              );
            })}
          </div>
        </div>

        {filteredRecentGradings.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No graded submissions recorded for this category yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-[#F6F8F8] dark:bg-slate-950 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Student</th>
                  <th className="py-2.5 px-3 font-medium">Activity</th>
                  <th className="py-2.5 px-3 font-medium">Breakdown</th>
                  <th className="py-2.5 px-3 font-medium">Grade</th>
                  <th className="py-2.5 px-4 font-medium text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecentGradings.slice(0, 60).map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 align-top">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {entry.userName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.schoolName || entry.userEmail}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <p className="font-medium text-slate-900 dark:text-white">{entry.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatActivityKindLabel(entry.kind)} · {entry.topicOrCategory}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-slate-600 dark:text-slate-300">
                      {entry.summaryText}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          entry.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {entry.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{entry.score}%</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 align-top text-right font-mono text-slate-500 dark:text-slate-400">
                      {formatDateTime(entry.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* PostHog Integration & Event Telemetry Panel */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                PostHog Analytics & Event Telemetry
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-side PostHog capture + HogQL readback synchronized with the durable learner ledger.
              </p>
            </div>
          </div>
          <div className="text-xs font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
            <p>
              Capture:{' '}
              <strong
                className={
                  posthog.captureConfigured
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {posthog.captureConfigured ? 'Active' : 'Not Configured'}
              </strong>{' '}
              · HogQL Query:{' '}
              <strong
                className={
                  posthog.queryConfigured
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {posthog.queryConfigured ? 'Connected' : 'Keys Needed'}
              </strong>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Host: {posthog.captureHost}
              {posthog.projectId ? ` · Project ${posthog.projectId}` : ''} · Sent since boot:{' '}
              {posthog.capturedSinceBoot} · Local mirrored: {posthog.localMirroredTotal}
              {posthog.hydratedEventsCount > 0
                ? ` · Hydrated from PostHog: ${posthog.hydratedEventsCount}`
                : ''}
            </p>
          </div>
        </div>

        {(!posthog.captureConfigured || !posthog.queryConfigured) && (
          <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
            {!posthog.captureConfigured
              ? 'To stream events to PostHog Cloud, set POSTHOG_API_KEY and POSTHOG_HOST in server environment Secrets. To display PostHog HogQL 30-day workspace metrics here, also set POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY.'
              : 'PostHog event capture is active. To query PostHog HogQL 30-day workspace metrics back into this console, set POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY in server environment Secrets.'}
          </div>
        )}

        {(posthog.queryError || posthog.lastCaptureError || posthogVerifyError) && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {posthogVerifyError || posthog.queryError || posthog.lastCaptureError}
          </div>
        )}

        {posthogVerification && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
              posthogVerification.captureOk && posthogVerification.queryOk
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            <p className="font-semibold">
              Live Verification ({formatDateTime(posthogVerification.verifiedAt)})
            </p>
            <p>
              Event Capture: {posthogVerification.captureOk ? 'Verified (test event sent)' : `Failed — ${posthogVerification.captureError || 'Not configured'}`}
              {' · '}
              HogQL Query: {posthogVerification.queryOk ? `Verified (${posthogVerification.totalEvents30d ?? 0} events in 30d)` : `Failed — ${posthogVerification.queryError || 'Not configured'}`}
            </p>
          </div>
        )}

        {posthog.queryConfigured && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-slate-500 dark:text-slate-400">PostHog 30d Events</p>
              <p className="font-mono font-bold text-lg text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {posthog.queriedTotalEvents30d ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-slate-500 dark:text-slate-400">PostHog 30d Users</p>
              <p className="font-mono font-bold text-lg text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {posthog.queriedUniqueUsers30d ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-slate-500 dark:text-slate-400">Captured This Boot</p>
              <p className="font-mono font-bold text-lg text-teal-700 dark:text-teal-400 mt-0.5 tabular-nums">
                {posthog.capturedSinceBoot}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-slate-500 dark:text-slate-400">Last Query Sync</p>
              <p className="font-mono font-semibold text-xs text-slate-900 dark:text-white mt-1">
                {formatDateTime(posthog.queriedAt)}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Event Breakdown */}
          <div className="lg:col-span-4 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Event Volume Breakdown (
              {posthog.queriedEventBreakdown.length > 0 ? 'PostHog 30d' : 'Server Ledger'})
            </h4>
            {activeEventBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No tracked events recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {activeEventBreakdown.map((row) => (
                  <div
                    key={row.event}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs bg-[#F6F8F8]/60 dark:bg-slate-950/60"
                  >
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      {row.event}
                    </span>
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Event Stream */}
          <div className="lg:col-span-8 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Recent Event Stream (
              {posthog.queriedRecentEvents.length > 0 ? 'PostHog Live Stream' : 'Server Ledger'})
            </h4>
            {activePostHogEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recent events captured yet.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-[#F6F8F8] dark:bg-slate-950 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-medium">Event</th>
                      <th className="py-2 px-3 font-medium">User</th>
                      <th className="py-2 px-3 font-medium">Details</th>
                      <th className="py-2 px-3 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activePostHogEvents.slice(0, 40).map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 px-3 font-mono font-medium text-teal-700 dark:text-teal-400">
                          {ev.event}
                        </td>
                        <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                          {ev.userName || ev.userEmail || ev.distinctId}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                          {summarizePostHogProperties(ev.properties)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateTime(ev.timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
