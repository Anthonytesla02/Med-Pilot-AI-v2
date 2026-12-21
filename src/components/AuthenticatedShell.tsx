import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BriefcaseMedical,
  ClipboardCheck,
  Coins,
  HelpCircle,
  Layers,
  MessageSquareText,
  UserCircle2,
} from 'lucide-react';
import { AccountMenuModal } from './AccountMenuModal';
import { AppRefreshButton } from './AppRefreshButton';
import { BrandMark } from './BrandMark';
import { DailyStreakModal } from './DailyStreakModal';
import { InteractiveWalkthrough } from './InteractiveWalkthrough';
import { QuickHelpModal } from './QuickHelpModal';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import { useReleaseNoticesOptional } from '../context/ReleaseNoticeContext';
import { medPilotApi } from '../services/api';
import type { ReputationSummary } from '../types/medpilot';
import { getUserAvatarLabel } from '../utils/accountSettings';
import { resolveAuthenticatedRouteMeta, type BottomNavKey } from '../utils/routeGuards';
import {
  REPUTATION_UPDATED_EVENT,
  getUserReputationSummary,
  registerReputationUserEmail,
  syncReputationFromServer,
} from '../utils/streakAndReputationStore';

interface AuthenticatedShellProps {
  children: ReactNode;
  pageTitle?: string;
}

const NAV_ITEMS: ReadonlyArray<{
  key: BottomNavKey;
  to: string;
  label: string;
  icon: typeof MessageSquareText;
}> = [
  { key: 'chat', to: '/chat', label: 'Chat', icon: MessageSquareText },
  { key: 'modules', to: '/modules', label: 'Courses', icon: Layers },
  { key: 'cases', to: '/cases', label: 'Cases', icon: BriefcaseMedical },
  { key: 'tests', to: '/tests', label: 'Tests', icon: ClipboardCheck },
  { key: 'profile', to: '/profile', label: 'Profile', icon: UserCircle2 },
];

export function AuthenticatedShell({ children, pageTitle }: AuthenticatedShellProps) {
  const { profile } = useAuth();
  const onboarding = useOnboardingOptional();
  const releaseNotices = useReleaseNoticesOptional();
  const location = useLocation();
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isQuickHelpOpen, setIsQuickHelpOpen] = useState(false);
  const [reputation, setReputation] = useState<ReputationSummary | null>(() =>
    profile?.id ? getUserReputationSummary(profile.id, new Date(), profile.email) : null,
  );
  const [hydratingReputation, setHydratingReputation] = useState<boolean>(() => Boolean(profile?.id));
  const [streakModalDismissedAfterClaim, setStreakModalDismissedAfterClaim] = useState(false);
  const meta = resolveAuthenticatedRouteMeta(location.pathname);
  const resolvedTitle = pageTitle || meta.title;
  const activeTarget = onboarding?.activeTarget ?? null;

  useEffect(() => {
    if (!profile?.id) {
      setReputation(null);
      setHydratingReputation(false);
      setStreakModalDismissedAfterClaim(false);
      return;
    }

    let cancelled = false;
    registerReputationUserEmail(profile.id, profile.email);
    const initial = getUserReputationSummary(profile.id, new Date(), profile.email);
    setReputation(initial);
    setStreakModalDismissedAfterClaim(initial.streak.claimedToday);
    setHydratingReputation(true);

    const hydrate = async () => {
      try {
        let synced = await syncReputationFromServer({
          userId: profile.id,
          email: profile.email,
          profile,
        });

        // If local & local-server buckets still have 0 streak/points, check remote backend history & leaderboard
        if (synced.reputationScore === 0 && synced.streak.currentStreak === 0) {
          const [leaderboardRes, historyRes] = await Promise.allSettled([
            medPilotApi.getLeaderboard(50),
            medPilotApi.listTestHistory(undefined, 50),
          ]);
          const leaderboard =
            leaderboardRes.status === 'fulfilled' ? leaderboardRes.value.leaderboard : undefined;
          const testHistory =
            historyRes.status === 'fulfilled' ? historyRes.value.history : undefined;

          if ((leaderboard && leaderboard.length > 0) || (testHistory && testHistory.length > 0)) {
            synced = await syncReputationFromServer({
              userId: profile.id,
              email: profile.email,
              profile,
              leaderboard,
              testHistory,
            });
          }
        }

        if (!cancelled) {
          setReputation(synced);
          setStreakModalDismissedAfterClaim((prev) => prev || synced.streak.claimedToday);
        }
      } catch {
        // Keep best local state if sync fails
      } finally {
        if (!cancelled) {
          setHydratingReputation(false);
        }
      }

      if (!cancelled) {
        void medPilotApi.syncUserWorkspaceToServer(profile.id).catch(() => undefined);
      }
    };

    void hydrate();

    const syncReputation = () => {
      const next = getUserReputationSummary(profile.id, new Date(), profile.email);
      setReputation(next);
    };
    window.addEventListener(REPUTATION_UPDATED_EVENT, syncReputation);
    return () => {
      cancelled = true;
      window.removeEventListener(REPUTATION_UPDATED_EVENT, syncReputation);
    };
  }, [profile]);

  const isPaymentFlowRoute = location.pathname.startsWith('/payment-callback');
  const showDailyStreakModal = Boolean(
    !isPaymentFlowRoute &&
      profile?.id &&
      reputation &&
      !hydratingReputation &&
      !streakModalDismissedAfterClaim,
  );

  const setShellStreakBlocking = releaseNotices?.setShellStreakBlocking;
  useLayoutEffect(() => {
    if (!setShellStreakBlocking) return;
    const isBlocking = Boolean(!isPaymentFlowRoute && profile?.id && (hydratingReputation || showDailyStreakModal));
    setShellStreakBlocking(isBlocking);
    return () => {
      setShellStreakBlocking(false);
    };
  }, [setShellStreakBlocking, isPaymentFlowRoute, profile?.id, hydratingReputation, showDailyStreakModal]);

  const initials = getUserAvatarLabel(profile?.fullName, profile?.email);

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Compact Header (56px) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 pt-safe">
        <div className="max-w-7xl mx-auto h-full min-w-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <Link
              to="/chat"
              className="flex items-center gap-2 shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-teal-600 rounded-lg"
              aria-label="Med Pilot AI Home"
            >
              <BrandMark className="w-7 h-7" />
              <span className="hidden md:inline font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                Med Pilot AI
              </span>
            </Link>
            <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <h1 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
              {resolvedTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 dark:hover:border-teal-500 transition-colors whitespace-nowrap"
              title="Check balance or buy more credits"
              aria-label={`Credits balance ${profile ? profile.credits : 'loading'}. Tap to buy more credits.`}
            >
              <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span className="font-mono tabular-nums font-semibold">
                {profile ? profile.credits : '—'}
              </span>
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400">Credits</span>
              <span className="text-teal-700 dark:text-teal-400 font-semibold">· Buy</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsQuickHelpOpen(true)}
              aria-label="Open quick help guide"
              title="Need help? Open Quick Guide"
              className="app-press inline-flex items-center justify-center gap-1 min-w-[40px] min-h-[40px] px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 dark:hover:border-teal-500 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span className="hidden md:inline">Help</span>
            </button>

            <AppRefreshButton />

            <button
              type="button"
              onClick={() => setIsAccountOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={isAccountOpen}
              aria-label={`Open account settings (${profile?.fullName || profile?.email || 'Learner'})`}
              title="Personal Details, Password & Sign Out"
              className="app-press w-10 h-10 rounded-full bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-teal-800/15 dark:ring-teal-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 transition-colors cursor-pointer"
            >
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        key={location.pathname}
        className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-28 animate-app-enter"
      >
        {!showDailyStreakModal && <InteractiveWalkthrough variant="banner" />}
        {children}
      </main>

      {/* Persistent Fixed Bottom Navigation (5 destinations, safe-area inset) */}
      <nav
        aria-label="Primary App Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe select-none"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = meta.activeTab === item.key;
            const isTourTarget = activeTarget === `nav-${item.key}`;
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                data-tour-highlighted={isTourTarget ? 'true' : undefined}
                className={`app-press relative flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-teal-700 dark:text-teal-400 font-semibold'
                    : isTourTarget
                    ? 'text-teal-800 dark:text-teal-300 font-semibold bg-teal-50/80 dark:bg-teal-950/50 ring-2 ring-inset ring-teal-600/80 rounded-xl mx-0.5 my-1'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-teal-700 dark:bg-teal-400"
                  />
                )}
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                <span className="text-[11px] leading-none tracking-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Top-Level Daily Streak, Walkthrough & Account Modals */}
      {showDailyStreakModal && profile?.id && reputation && (
        <DailyStreakModal
          userId={profile.id}
          userEmail={profile.email}
          userName={profile.fullName || profile.displayName || undefined}
          summary={reputation}
          onDismiss={() => setStreakModalDismissedAfterClaim(true)}
          onClaimed={(next) => {
            setReputation(next);
            setStreakModalDismissedAfterClaim(true);
          }}
        />
      )}
      {!showDailyStreakModal && <InteractiveWalkthrough variant="modal" />}
      <QuickHelpModal
        isOpen={isQuickHelpOpen}
        onClose={() => setIsQuickHelpOpen(false)}
        onRestartTour={onboarding ? () => onboarding.replayWalkthrough() : undefined}
      />
      <AccountMenuModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
      />
    </div>
  );
}
