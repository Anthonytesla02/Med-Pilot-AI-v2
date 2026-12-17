import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import type { ReleaseNoticeRecord } from '../types/medpilot';
import {
  buildReleaseNoticeActionPath,
  enqueueReleaseNotices,
  resolveReleaseNoticeCtaState,
  shouldDisplayReleaseNoticeModal,
  type QueuedReleaseNotice,
  type ReleaseNoticeCtaState,
} from '../utils/releaseNotices';
import { getUserReputationSummary } from '../utils/streakAndReputationStore';

interface ReleaseNoticeContextValue {
  activeNotice: ReleaseNoticeRecord | null;
  activeNoticeCta: ReleaseNoticeCtaState | null;
  queueCount: number;
  isModalVisible: boolean;
  actionPending: boolean;
  actionError: string | null;
  dismissCurrentNotice: () => void;
  executePrimaryAction: () => Promise<void>;
  goToPricingFromNotice: () => void;
  setShellStreakBlocking: (blocked: boolean) => void;
}

const ReleaseNoticeContext = createContext<ReleaseNoticeContextValue | undefined>(undefined);

const BACKOFF_DELAYS_MS = [1500, 3000, 6000, 12000, 15000] as const;

export function ReleaseNoticeProvider({ children }: { children: ReactNode }) {
  const { session, profile, isLoading: authLoading, refreshProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [queue, setQueue] = useState<QueuedReleaseNotice[]>([]);
  const [shellStreakBlocking, setShellStreakBlockingState] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dismissedLocalIdsRef = useRef<Set<string>>(new Set());
  const latestNoticeTsRef = useRef<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);

  const userId = profile?.id ?? null;
  const isAuthenticated = Boolean(!authLoading && session?.accessToken && userId);

  const setShellStreakBlocking = useCallback((blocked: boolean) => {
    setShellStreakBlockingState(blocked);
  }, []);

  const recordIncoming = useCallback(
    (incoming: Array<{ notice: ReleaseNoticeRecord; source: 'live' | 'offline' }>) => {
      const filtered = incoming.filter((item) => {
        if (dismissedLocalIdsRef.current.has(item.notice.id)) return false;
        const ts = Date.parse(item.notice.publishedAt);
        const currLatest = latestNoticeTsRef.current
          ? Date.parse(latestNoticeTsRef.current)
          : Number.NaN;
        if (Number.isFinite(ts) && (!Number.isFinite(currLatest) || ts > currLatest)) {
          latestNoticeTsRef.current = item.notice.publishedAt;
        }
        return true;
      });
      if (filtered.length === 0) return;
      setQueue((prev) => enqueueReleaseNotices(prev, filtered));
    },
    [],
  );

  useEffect(() => {
    if (currentUserIdRef.current !== userId) {
      currentUserIdRef.current = userId;
      dismissedLocalIdsRef.current = new Set();
      latestNoticeTsRef.current = null;
      setQueue([]);
      setActionError(null);
      setActionPending(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      return;
    }

    let cancelled = false;
    let streamController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    const fetchPending = async (source: 'offline' | 'live' = 'offline') => {
      try {
        const res = await medPilotApi.listPendingReleaseNotices();
        if (cancelled) return;
        if (res.notices.length > 0) {
          recordIncoming(res.notices.map((notice) => ({ notice, source })));
        }
      } catch {
        // Ignore transient offline errors; SSE or visibility focus retries
      }
    };

    const connectSse = async () => {
      if (cancelled) return;
      streamController?.abort();
      const controller = new AbortController();
      streamController = controller;

      try {
        await medPilotApi.openReleaseNoticeStream({
          sinceIso: latestNoticeTsRef.current || undefined,
          signal: controller.signal,
          onConnected: () => {
            reconnectAttempt = 0;
          },
          onNotice: (notice) => {
            if (cancelled) return;
            recordIncoming([{ notice, source: 'live' }]);
          },
          onDisconnect: (status) => {
            if (cancelled || controller.signal.aborted) return;
            if (status === 401 || status === 403) return;
            const delay =
              BACKOFF_DELAYS_MS[Math.min(reconnectAttempt, BACKOFF_DELAYS_MS.length - 1)];
            reconnectAttempt += 1;
            reconnectTimer = setTimeout(() => {
              void connectSse();
            }, delay);
          },
        });
      } catch {
        if (cancelled || controller.signal.aborted) return;
        const delay =
          BACKOFF_DELAYS_MS[Math.min(reconnectAttempt, BACKOFF_DELAYS_MS.length - 1)];
        reconnectAttempt += 1;
        reconnectTimer = setTimeout(() => {
          void connectSse();
        }, delay);
      }
    };

    void fetchPending('offline');
    void connectSse();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchPending('offline');
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      streamController?.abort();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isAuthenticated, userId, recordIncoming]);

  const activeEntry = queue[0] ?? null;
  const activeNotice = activeEntry?.notice ?? null;

  // Determine whether the streak check-in must finish before popping up offline queued notices
  const streakGateLocked = useMemo(() => {
    if (shellStreakBlocking) return true;
    if (!userId || !activeEntry) return false;
    // Live pushes always show immediately unless DailyStreakModal is currently open
    if (activeEntry.source === 'live') return false;
    // If user opened directly on Landing ('/') or '/pricing' outside AuthenticatedShell,
    // allow immediate popup only if they have already claimed today's streak locally;
    // otherwise wait until they claim streak inside AuthenticatedShell.
    if (location.pathname === '/' || location.pathname === '/pricing') {
      const localSummary = getUserReputationSummary(userId, new Date(), profile?.email);
      return !localSummary.streak.claimedToday;
    }
    return false;
  }, [shellStreakBlocking, userId, activeEntry, location.pathname, profile?.email]);

  const isModalVisible = shouldDisplayReleaseNoticeModal({
    isAuthenticated,
    pathname: location.pathname,
    queueLength: queue.length,
    streakGateLocked,
  });

  const activeNoticeCta = useMemo(() => {
    if (!activeNotice) return null;
    return resolveReleaseNoticeCtaState(activeNotice, {
      availableCredits: profile?.credits ?? 0,
      isAdmin: Boolean(profile?.isAdmin),
    });
  }, [activeNotice, profile?.credits, profile?.isAdmin]);

  const removeNoticeFromQueue = useCallback((noticeId: string, persistServerDismiss: boolean) => {
    dismissedLocalIdsRef.current.add(noticeId);
    setQueue((prev) => prev.filter((item) => item.notice.id !== noticeId));
    setActionError(null);
    if (persistServerDismiss) {
      void medPilotApi.dismissReleaseNotice(noticeId);
    }
  }, []);

  const dismissCurrentNotice = useCallback(() => {
    if (!activeNotice || actionPending) return;
    removeNoticeFromQueue(activeNotice.id, true);
  }, [activeNotice, actionPending, removeNoticeFromQueue]);

  const goToPricingFromNotice = useCallback(() => {
    if (!activeNotice) return;
    removeNoticeFromQueue(activeNotice.id, true);
    navigate('/pricing');
  }, [activeNotice, navigate, removeNoticeFromQueue]);

  const executePrimaryAction = useCallback(async () => {
    if (!activeNotice || !activeNoticeCta || actionPending) return;

    if (activeNoticeCta.mode === 'insufficient_credits') {
      removeNoticeFromQueue(activeNotice.id, true);
      navigate('/pricing');
      return;
    }

    const targetPath = buildReleaseNoticeActionPath(activeNotice);

    if (activeNoticeCta.mode === 'open_free' || activeNoticeCta.mode === 'open_admin') {
      removeNoticeFromQueue(activeNotice.id, true);
      navigate(targetPath);
      return;
    }

    setActionPending(true);
    setActionError(null);
    try {
      if (activeNotice.kind === 'test') {
        await medPilotApi.purchaseTest({
          testId: activeNotice.itemId,
          userId: profile?.id,
          availableCredits: profile?.credits ?? 0,
        });
      } else if (activeNotice.kind === 'module') {
        await medPilotApi.purchaseModule({
          moduleId: activeNotice.itemId,
          userId: profile?.id,
          availableCredits: profile?.credits ?? 0,
        });
      } else if (activeNotice.kind === 'case') {
        if (activeNotice.caseSource === 'shared_pool') {
          await medPilotApi.startSharedPoolCase(activeNotice.itemId);
        } else {
          await medPilotApi.unlockCase(activeNotice.itemId);
        }
      }

      await refreshProfile().catch(() => undefined);
      removeNoticeFromQueue(activeNotice.id, true);
      navigate(targetPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to unlock this item right now.';
      if (err instanceof MedPilotApiError && err.status === 402) {
        setActionError(`${msg} Please top up credits on the Pricing page.`);
      } else {
        setActionError(msg);
      }
    } finally {
      setActionPending(false);
    }
  }, [
    activeNotice,
    activeNoticeCta,
    actionPending,
    navigate,
    profile?.credits,
    profile?.id,
    refreshProfile,
    removeNoticeFromQueue,
  ]);

  const value = useMemo<ReleaseNoticeContextValue>(
    () => ({
      activeNotice,
      activeNoticeCta,
      queueCount: queue.length,
      isModalVisible,
      actionPending,
      actionError,
      dismissCurrentNotice,
      executePrimaryAction,
      goToPricingFromNotice,
      setShellStreakBlocking,
    }),
    [
      activeNotice,
      activeNoticeCta,
      queue.length,
      isModalVisible,
      actionPending,
      actionError,
      dismissCurrentNotice,
      executePrimaryAction,
      goToPricingFromNotice,
      setShellStreakBlocking,
    ],
  );

  return (
    <ReleaseNoticeContext.Provider value={value}>
      {children}
    </ReleaseNoticeContext.Provider>
  );
}

export function useReleaseNotices() {
  const ctx = useContext(ReleaseNoticeContext);
  if (!ctx) {
    throw new Error('useReleaseNotices must be used within ReleaseNoticeProvider.');
  }
  return ctx;
}

export function useReleaseNoticesOptional() {
  return useContext(ReleaseNoticeContext) ?? null;
}
