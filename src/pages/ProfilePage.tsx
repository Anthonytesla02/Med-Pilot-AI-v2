import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookCheck,
  Coins,
  Compass,
  Flame,
  MapPin,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { ProfileAnalyticsSkeleton } from '../components/Skeleton';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import { medPilotApi } from '../services/api';
import {
  type CreditTransaction,
  type FeedbackItem,
  type LeaderboardEntry,
  type ProfileAnalyticsResponse,
  type ReputationSummary,
} from '../types/medpilot';
import {
  RARE_CURRENCY_NAME,
  REGULAR_CURRENCY_NAME,
  buildReputationLeaderboard,
} from '../utils/reputationEngine';
import {
  REPUTATION_UPDATED_EVENT,
  getUserReputationSummary,
  syncReputationFromServer,
} from '../utils/streakAndReputationStore';

export function ProfilePage() {
  const { profile } = useAuth();
  const onboarding = useOnboardingOptional();

  const [analytics, setAnalytics] = useState<ProfileAnalyticsResponse | null>(null);
  const [loadingExtended, setLoadingExtended] = useState(true);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myFeedback, setMyFeedback] = useState<FeedbackItem[]>([]);
  const [reputation, setReputation] = useState<ReputationSummary>(() =>
    getUserReputationSummary(profile?.id, new Date(), profile?.email),
  );

  const [feedbackCategory, setFeedbackCategory] = useState<
    'general' | 'bug' | 'content' | 'feature' | 'payment' | 'other'
  >('general');
  const [feedbackSubject, setFeedbackSubject] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);

  useEffect(() => {
    const syncRep = () => {
      setReputation(getUserReputationSummary(profile?.id, new Date(), profile?.email));
    };
    syncRep();
    window.addEventListener(REPUTATION_UPDATED_EVENT, syncRep);
    return () => window.removeEventListener(REPUTATION_UPDATED_EVENT, syncRep);
  }, [profile?.id, profile?.email]);

  const loadExtendedProfileData = useCallback(async () => {
    setLoadingExtended(true);
    try {
      const [analyticsRes, creditsRes, leaderboardRes, feedbackRes, historyRes] =
        await Promise.allSettled([
          medPilotApi.getProfileAnalytics(),
          medPilotApi.getCredits(true, 10),
          medPilotApi.getLeaderboard(10),
          medPilotApi.listMyFeedback(),
          medPilotApi.listTestHistory(undefined, 50),
        ]);

      if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value);
      if (creditsRes.status === 'fulfilled') {
        setTransactions(creditsRes.value.transactions || []);
      }
      const remoteLeaderboard =
        leaderboardRes.status === 'fulfilled' ? leaderboardRes.value.leaderboard || [] : [];
      if (leaderboardRes.status === 'fulfilled') {
        setLeaderboard(remoteLeaderboard);
      }
      if (feedbackRes.status === 'fulfilled') {
        setMyFeedback(feedbackRes.value.feedback || []);
      }
      if (profile?.id) {
        const testHistory =
          historyRes.status === 'fulfilled' ? historyRes.value.history || [] : undefined;
        const synced = await syncReputationFromServer({
          userId: profile.id,
          email: profile.email,
          profile,
          leaderboard: remoteLeaderboard,
          testHistory,
        });
        setReputation(synced);
      }
    } finally {
      setLoadingExtended(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadExtendedProfileData();
  }, [loadExtendedProfileData]);

  const rankedLeaderboard = useMemo(
    () =>
      buildReputationLeaderboard({
        remoteEntries: leaderboard,
        profile,
        reputation,
        limit: 10,
      }),
    [leaderboard, profile, reputation],
  );

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedbackMessage.trim()) return;
    setSubmittingFeedback(true);
    setFeedbackStatus(null);
    try {
      const res = await medPilotApi.submitFeedback({
        category: feedbackCategory,
        ...(feedbackSubject.trim() ? { subject: feedbackSubject.trim() } : {}),
        message: feedbackMessage.trim(),
      });
      setMyFeedback((prev) => [res.feedback, ...prev]);
      setFeedbackSubject('');
      setFeedbackMessage('');
      setFeedbackStatus('Feedback submitted.');
    } catch (err) {
      setFeedbackStatus(
        err instanceof Error ? err.message : 'Unable to submit feedback.',
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <AuthenticatedShell pageTitle="Profile & Credits">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Account & Credit Summary */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile?.role?.replace('_', '/') || 'Learner'} ·{' '}
              {profile?.schoolName || 'Institution'} · {reputation.reputationTier}
            </p>
            <h2 className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">
              {profile?.fullName || 'Med Pilot Learner'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{profile?.email}</p>
          </div>

          <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between sm:justify-start gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Purchasable Credits</p>
              <p className="font-mono font-bold text-2xl text-teal-700 dark:text-teal-400 tabular-nums flex items-center gap-1.5">
                <Coins className="w-5 h-5" aria-hidden="true" />
                {profile?.credits ?? 0}
              </p>
            </div>
            <Link
              to="/pricing"
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap inline-flex items-center"
            >
              Top Up
            </Link>
          </div>
        </section>

        {/* Reputation, Rare Clinical Merits, Study Marks & Daily Streak */}
        <section
          aria-label="Reputation and Earned Currencies"
          data-testid="reputation-overview-section"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
        >
          {/* Reputation Score */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-teal-300/80 dark:border-teal-800/70 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Reputation Score</span>
              </p>
              <p
                data-testid="profile-reputation-score"
                className="mt-1.5 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums"
              >
                {reputation.reputationScore}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                {reputation.reputationTier}
              </p>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {reputation.nextTierLabel && reputation.nextTierMinScore !== null
                ? `${Math.max(0, reputation.nextTierMinScore - reputation.reputationScore)} Rep to ${reputation.nextTierLabel}`
                : 'Highest clinical preceptor standing'}
            </p>
          </div>

          {/* Rare Earned Credits: Clinical Merits */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-800/70 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{RARE_CURRENCY_NAME} (Rare)</span>
              </p>
              <p
                data-testid="profile-rare-merits"
                className="mt-1.5 font-mono font-bold text-2xl text-amber-800 dark:text-amber-300 tabular-nums"
              >
                {reputation.rareCredits}
              </p>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Hard-earned via daily streaks &amp; paid exam mastery. Powers Reputation &amp; Leaderboard rank.
            </p>
          </div>

          {/* Regular Earned Credits: Study Marks */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                <BookCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{REGULAR_CURRENCY_NAME}</span>
              </p>
              <p
                data-testid="profile-study-marks"
                className="mt-1.5 font-mono font-bold text-2xl text-indigo-900 dark:text-indigo-200 tabular-nums"
              >
                {reputation.regularCredits}
              </p>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Earned from free practice tests. Separate from rare Clinical Merits &amp; Credits.
            </p>
          </div>

          {/* Daily Location & Datetime Streak */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>Daily Streak</span>
              </p>
              <p
                data-testid="profile-streak-days"
                className="mt-1.5 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums"
              >
                {reputation.streak.currentStreak}d
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Best: {reputation.streak.longestStreak}d · {reputation.streak.totalCheckIns} {reputation.streak.totalCheckIns === 1 ? 'check-in' : 'check-ins'}
              </p>
            </div>
            {reputation.streak.lastLocation ? (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="truncate" title={reputation.streak.lastLocation.locationLabel}>
                  {reputation.streak.lastLocation.locationLabel}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Daily check-in pending today
              </p>
            )}
          </div>
        </section>

        {/* Learning Analytics Summary */}
        {loadingExtended && !analytics ? (
          <ProfileAnalyticsSkeleton />
        ) : analytics ? (
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-app-enter">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Consultations</p>
              <p className="mt-1 font-mono font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                {analytics.chat?.conversations ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Cases Graded</p>
              <p className="mt-1 font-mono font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                {analytics.cases?.graded ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Tests Taken</p>
              <p className="mt-1 font-mono font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                {analytics.tests?.attempts ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Subtopics Done</p>
              <p className="mt-1 font-mono font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                {analytics.learning?.subtopicsCompleted ?? 0}
              </p>
            </div>
          </section>
        ) : null}

        {/* Reputation Leaderboard & Earned Reward / Credit Ledgers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Reputation Leaderboard */}
          {rankedLeaderboard.length > 0 && (
            <section
              data-testid="reputation-leaderboard"
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    Reputation Leaderboard
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Ranked by Clinical Merits &amp; Rep
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {rankedLeaderboard.map((entry) => (
                  <div
                    key={`${entry.rank}-${entry.display_name}`}
                    className={`py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 ${
                      entry.isCurrentUser ? 'bg-teal-50/70 dark:bg-teal-950/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-teal-700 dark:text-teal-400 tabular-nums w-6">
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {entry.display_name}
                          {entry.isCurrentUser ? ' (You)' : ''}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {entry.school || entry.reputationTier || 'Clinician'}
                          {entry.rareCredits !== undefined ? ` · ${entry.rareCredits} ${entry.rareCredits === 1 ? 'Merit' : 'Merits'}` : ''}
                          {entry.streakDays ? ` · ${entry.streakDays}d streak` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {entry.reputationScore ?? entry.points} Rep
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Earned Rewards Ledger (Clinical Merits & Study Marks) + Recent Credit Activity */}
          <div className="space-y-6">
            {reputation.ledger.length > 0 && (
              <section
                data-testid="reputation-ledger"
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
              >
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-3">
                  Merit &amp; Study Mark Ledger
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {reputation.ledger.slice(0, 8).map((item) => {
                    const isRare = item.currency === 'clinical_merit';
                    return (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {item.description}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {new Date(item.createdAt).toLocaleDateString()} · +{item.reputationDelta} Rep
                          </p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums shrink-0 ${
                            isRare
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-indigo-700 dark:text-indigo-400'
                          }`}
                        >
                          +{item.amount} {isRare ? (item.amount === 1 ? 'Merit' : 'Merits') : (item.amount === 1 ? 'Mark' : 'Marks')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {transactions.length > 0 && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-3">
                  Recent Credit Activity
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white truncate">
                          {tx.description || tx.type}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {new Date(tx.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          tx.amount >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Submit Feedback */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Submit Feedback
          </h3>
          {feedbackStatus && (
            <p className="mt-2 text-xs text-teal-700 dark:text-teal-400">{feedbackStatus}</p>
          )}
          <form onSubmit={handleSubmitFeedback} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                aria-label="Feedback category"
                value={feedbackCategory}
                onChange={(e) =>
                  setFeedbackCategory(
                    e.target.value as
                      | 'general'
                      | 'bug'
                      | 'content'
                      | 'feature'
                      | 'payment'
                      | 'other',
                  )
                }
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                <option value="general">General</option>
                <option value="content">STG Content</option>
                <option value="bug">Bug Report</option>
                <option value="feature">Feature Request</option>
                <option value="payment">Billing / Credits</option>
              </select>
              <input
                type="text"
                value={feedbackSubject}
                onChange={(e) => setFeedbackSubject(e.target.value)}
                placeholder="Subject (optional)"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              placeholder="Share clinical feedback or report an issue..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingFeedback || !feedbackMessage.trim()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium"
            >
              {submittingFeedback ? 'Sending...' : 'Send Feedback'}
            </button>
          </form>

          {myFeedback.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              {myFeedback.slice(0, 3).map((fb) => (
                <div key={fb.id} className="text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-900 dark:text-white">
                    {fb.subject || fb.category}:
                  </span>{' '}
                  {fb.message}
                  {fb.admin_reply && (
                    <p className="mt-0.5 text-teal-700 dark:text-teal-400">
                      Reply: {fb.admin_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Preferences & Setup Actions */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Appearance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between light clinical paper and dark mode.
              </p>
            </div>
            <ThemeToggle showLabel />
          </div>

          {!profile?.isAdmin && onboarding && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Interactive Setup Walkthrough
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {onboarding.state.status === 'completed'
                    ? 'Completed (4/4 tasks finished). Replay anytime to practice the core workflow.'
                    : onboarding.state.status === 'active'
                    ? 'Currently in progress. Resume guided hands-on tasks.'
                    : 'Guided hands-on tour of AI chat, learning modules, and clinical case grading.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onboarding.replayWalkthrough()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-400 dark:border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>
                  {onboarding.state.status === 'completed'
                    ? 'Replay Walkthrough'
                    : 'Start Walkthrough'}
                </span>
              </button>
            </div>
          )}

          {profile?.isAdmin && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Administration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage learners, feedback, drugs, and STG embeddings.
                </p>
              </div>
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-400 dark:border-teal-500 text-sm font-medium whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Admin Console
              </Link>
            </div>
          )}
        </section>
      </div>
    </AuthenticatedShell>
  );
}
