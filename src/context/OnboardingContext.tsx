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
import { medPilotApi } from '../services/api';
import type { CaseDifficulty, ProfileAnalyticsResponse } from '../types/medpilot';
import {
  PENDING_SIGNUP_STORAGE_KEY,
  SAMPLE_CASE_ANSWER,
  SAMPLE_CASE_TOPIC,
  SAMPLE_CHAT_PROMPT,
  WALKTHROUGH_TASKS,
  createDefaultWalkthroughState,
  getWalkthroughStorageKey,
  goToWalkthroughStep,
  parsePendingSignupMarker,
  parseStoredWalkthroughState,
  resetWalkthroughForReplay,
  resolveActiveTourTarget,
  resolveInitialOnboardingDecision,
  transitionWalkthrough,
  type PendingSignupMarker,
  type TourTargetId,
  type WalkthroughEvent,
  type WalkthroughState,
  type WalkthroughStepId,
  type WalkthroughTaskId,
} from '../utils/onboardingWalkthrough';

export function markPendingSignupOnboarding(options: {
  email?: string;
  confirmedViaHash?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const marker: PendingSignupMarker = {
      ...(options.email ? { email: options.email.trim().toLowerCase() } : {}),
      ...(options.confirmedViaHash ? { confirmedViaHash: true } : {}),
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(PENDING_SIGNUP_STORAGE_KEY, JSON.stringify(marker));
  } catch {
    // Ignore storage write errors
  }
}

export function clearPendingSignupOnboarding(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readPendingSignupMarker(): PendingSignupMarker | null {
  if (typeof window === 'undefined') return null;
  try {
    return parsePendingSignupMarker(localStorage.getItem(PENDING_SIGNUP_STORAGE_KEY));
  } catch {
    return null;
  }
}

function loadUserWalkthroughState(userId: string): WalkthroughState | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    return parseStoredWalkthroughState(localStorage.getItem(getWalkthroughStorageKey(userId)));
  } catch {
    return null;
  }
}

function saveUserWalkthroughState(userId: string, state: WalkthroughState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(getWalkthroughStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage write errors
  }
}

export interface OnboardingContextValue {
  state: WalkthroughState;
  isActive: boolean;
  activeTarget: TourTargetId;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  justCompletedTask: WalkthroughTaskId | null;
  suppressCompletionModal: boolean;
  setSuppressCompletionModal: (suppressed: boolean) => void;
  isCaseDetailOpen: boolean;
  setIsCaseDetailOpen: (open: boolean) => void;
  reportEvent: (event: WalkthroughEvent) => void;
  jumpToStep: (step: WalkthroughStepId, navigateToRoute?: boolean) => void;
  replayWalkthrough: () => void;
  chatSampleTrigger: { prompt: string; seq: number } | null;
  requestFillSampleChat: () => void;
  caseGeneratorSampleTrigger: {
    topic: string;
    difficulty: CaseDifficulty;
    seq: number;
  } | null;
  requestFillSampleCaseGenerator: () => void;
  caseAnswerSampleTrigger: {
    diagnosis: string;
    treatment: string;
    seq: number;
  } | null;
  requestFillSampleCaseAnswer: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { profile, session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [state, setState] = useState<WalkthroughState>(() =>
    createDefaultWalkthroughState('idle'),
  );
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [justCompletedTask, setJustCompletedTask] = useState<WalkthroughTaskId | null>(null);
  const [suppressCompletionModal, setSuppressCompletionModal] = useState(false);
  const [isCaseDetailOpen, setIsCaseDetailOpen] = useState(false);

  const [chatSampleTrigger, setChatSampleTrigger] = useState<{
    prompt: string;
    seq: number;
  } | null>(null);
  const [caseGeneratorSampleTrigger, setCaseGeneratorSampleTrigger] = useState<{
    topic: string;
    difficulty: CaseDifficulty;
    seq: number;
  } | null>(null);
  const [caseAnswerSampleTrigger, setCaseAnswerSampleTrigger] = useState<{
    diagnosis: string;
    treatment: string;
    seq: number;
  } | null>(null);

  const initializedUserIdRef = useRef<string | null>(null);
  const analyticsFetchedForUserRef = useRef<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const searchParams = new URLSearchParams(location.search);
  const forceAutostart = searchParams.get('walkthrough') === '1';

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!session || !profile?.id) {
      initializedUserIdRef.current = null;
      analyticsFetchedForUserRef.current = null;
      setState(createDefaultWalkthroughState('idle'));
      setJustCompletedTask(null);
      return;
    }

    if (initializedUserIdRef.current === profile.id && !forceAutostart) {
      return;
    }

    const stored = loadUserWalkthroughState(profile.id);
    const pending = readPendingSignupMarker();

    const firstDecision = resolveInitialOnboardingDecision({
      profile,
      storedState: stored,
      pendingSignup: pending,
      analyticsLoaded: false,
      forceAutostart,
    });

    if (firstDecision.action !== 'wait_analytics') {
      initializedUserIdRef.current = profile.id;
      if (firstDecision.consumePending) {
        clearPendingSignupOnboarding();
      }
      if (firstDecision.action === 'start' || firstDecision.action === 'resume') {
        saveUserWalkthroughState(profile.id, firstDecision.state);
        setState(firstDecision.state);
        setIsCollapsed(false);
      } else {
        setState(stored ?? createDefaultWalkthroughState('idle'));
      }
      return;
    }

    if (analyticsFetchedForUserRef.current === profile.id) {
      return;
    }
    analyticsFetchedForUserRef.current = profile.id;

    let cancelled = false;
    medPilotApi
      .getProfileAnalytics()
      .then((analytics: ProfileAnalyticsResponse) => {
        if (cancelled) return;
        initializedUserIdRef.current = profile.id;
        const decision = resolveInitialOnboardingDecision({
          profile,
          storedState: loadUserWalkthroughState(profile.id),
          pendingSignup: readPendingSignupMarker(),
          analytics,
          analyticsLoaded: true,
          forceAutostart,
        });
        if (decision.action === 'start' || decision.action === 'resume') {
          saveUserWalkthroughState(profile.id, decision.state);
          setState(decision.state);
          setIsCollapsed(false);
        } else if (decision.action === 'mark_existing_completed') {
          saveUserWalkthroughState(profile.id, decision.state);
          setState(decision.state);
        }
      })
      .catch(() => {
        if (!cancelled) {
          initializedUserIdRef.current = profile.id;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session, profile, forceAutostart]);

  const commitState = useCallback(
    (next: WalkthroughState) => {
      setState(next);
      if (profile?.id) {
        saveUserWalkthroughState(profile.id, next);
      }
    },
    [profile?.id],
  );

  const reportEvent = useCallback(
    (event: WalkthroughEvent) => {
      setState((prev) => {
        const next = transitionWalkthrough(prev, event);
        if (next === prev) return prev;
        if (profile?.id) {
          saveUserWalkthroughState(profile.id, next);
        }
        if (next.lastCompletedTask && next.lastCompletedTask !== prev.lastCompletedTask) {
          setJustCompletedTask(next.lastCompletedTask);
          setIsCollapsed(false);
          if (noticeTimerRef.current !== null) {
            window.clearTimeout(noticeTimerRef.current);
          }
          noticeTimerRef.current = window.setTimeout(() => {
            setJustCompletedTask(null);
          }, 4500);
        }
        if (event === 'skip_tour' || event === 'finish_tour') {
          setJustCompletedTask(null);
        }
        return next;
      });
    },
    [profile?.id],
  );

  const jumpToStep = useCallback(
    (step: WalkthroughStepId, navigateToRoute = true) => {
      setState((prev) => {
        const next = goToWalkthroughStep(prev, step);
        if (profile?.id) {
          saveUserWalkthroughState(profile.id, next);
        }
        return next;
      });
      setIsCollapsed(false);
      if (
        navigateToRoute &&
        step !== 'welcome' &&
        step !== 'complete'
      ) {
        const targetRoute = WALKTHROUGH_TASKS[step].route;
        if (location.pathname !== targetRoute) {
          navigate(targetRoute);
        }
      }
    },
    [profile?.id, location.pathname, navigate],
  );

  const replayWalkthrough = useCallback(() => {
    const fresh = resetWalkthroughForReplay();
    initializedUserIdRef.current = profile?.id ?? null;
    commitState(fresh);
    setJustCompletedTask(null);
    setIsCollapsed(false);
    setSuppressCompletionModal(false);
    if (location.pathname !== '/chat') {
      navigate('/chat');
    }
  }, [profile?.id, commitState, location.pathname, navigate]);

  const requestFillSampleChat = useCallback(() => {
    setChatSampleTrigger((prev) => ({
      prompt: SAMPLE_CHAT_PROMPT,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const requestFillSampleCaseGenerator = useCallback(() => {
    setCaseGeneratorSampleTrigger((prev) => ({
      topic: SAMPLE_CASE_TOPIC,
      difficulty: 'medium',
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const requestFillSampleCaseAnswer = useCallback(() => {
    setCaseAnswerSampleTrigger((prev) => ({
      diagnosis: SAMPLE_CASE_ANSWER.diagnosis,
      treatment: SAMPLE_CASE_ANSWER.treatment,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const isActive = Boolean(session && profile && state.status === 'active');

  const activeTarget = useMemo<TourTargetId>(() => {
    if (!isActive) return null;
    return resolveActiveTourTarget(state, location.pathname);
  }, [isActive, state, location.pathname]);

  const value = useMemo<OnboardingContextValue>(
    () => ({
      state,
      isActive,
      activeTarget,
      isCollapsed,
      setIsCollapsed,
      justCompletedTask,
      suppressCompletionModal,
      setSuppressCompletionModal,
      isCaseDetailOpen,
      setIsCaseDetailOpen,
      reportEvent,
      jumpToStep,
      replayWalkthrough,
      chatSampleTrigger,
      requestFillSampleChat,
      caseGeneratorSampleTrigger,
      requestFillSampleCaseGenerator,
      caseAnswerSampleTrigger,
      requestFillSampleCaseAnswer,
    }),
    [
      state,
      isActive,
      activeTarget,
      isCollapsed,
      justCompletedTask,
      suppressCompletionModal,
      isCaseDetailOpen,
      reportEvent,
      jumpToStep,
      replayWalkthrough,
      chatSampleTrigger,
      requestFillSampleChat,
      caseGeneratorSampleTrigger,
      requestFillSampleCaseGenerator,
      caseAnswerSampleTrigger,
      requestFillSampleCaseAnswer,
    ],
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error('useOnboarding must be used inside OnboardingProvider');
  }
  return ctx;
}

export function useOnboardingOptional(): OnboardingContextValue | null {
  return useContext(OnboardingContext);
}
