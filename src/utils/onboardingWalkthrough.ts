import type { ProfileAnalyticsResponse, UserProfile } from '../types/medpilot';

export type WalkthroughTaskId =
  | 'send_chat'
  | 'explore_tests'
  | 'generate_case'
  | 'solve_case';

export type WalkthroughStepId = 'welcome' | WalkthroughTaskId | 'complete';

export type WalkthroughStatus = 'idle' | 'active' | 'completed' | 'skipped';

export type WalkthroughEvent =
  | 'start_tour'
  | 'chat_sent'
  | 'tests_explored'
  | 'case_generated'
  | 'case_graded'
  | 'finish_tour'
  | 'skip_tour';

export type TourTargetId =
  | 'chat-composer'
  | 'modules-hub'
  | 'tests-hub'
  | 'case-generator'
  | 'case-solver'
  | 'nav-chat'
  | 'nav-modules'
  | 'nav-tests'
  | 'nav-cases'
  | null;

export interface WalkthroughState {
  version: 1;
  status: WalkthroughStatus;
  currentStep: WalkthroughStepId;
  completedTasks: Record<WalkthroughTaskId, boolean>;
  lastCompletedTask: WalkthroughTaskId | null;
  startedAt?: string;
  completedAt?: string;
}

export interface PendingSignupMarker {
  email?: string;
  confirmedViaHash?: boolean;
  createdAt: string;
}

export interface TaskDefinition {
  id: WalkthroughTaskId;
  stepNumber: number;
  shortLabel: string;
  mobileLabel: string;
  title: string;
  instruction: string;
  actionHint: string;
  route: '/chat' | '/modules' | '/tests' | '/cases';
  navTarget: 'nav-chat' | 'nav-modules' | 'nav-tests' | 'nav-cases';
  pageTarget: 'chat-composer' | 'modules-hub' | 'tests-hub' | 'case-generator' | 'case-solver';
  ctaLabel: string;
}

export const WALKTHROUGH_TASK_ORDER: readonly WalkthroughTaskId[] = [
  'send_chat',
  'explore_tests',
  'generate_case',
  'solve_case',
];

export const SAMPLE_CHAT_PROMPT =
  'What is the first-line treatment for uncomplicated malaria in adults according to Ghana STG?';

export const SAMPLE_CASE_TOPIC = 'Uncomplicated Malaria';

export const SAMPLE_CASE_ANSWER = {
  diagnosis: 'Uncomplicated Plasmodium falciparum Malaria',
  treatment:
    'Oral Artemether-Lumefantrine (AL) 20/120 mg twice daily for 3 days taken with a fatty meal, antipyretic (paracetamol) for fever, hydration, and safety counseling for danger signs.',
};

export const WALKTHROUGH_TASKS: Record<WalkthroughTaskId, TaskDefinition> = {
  send_chat: {
    id: 'send_chat',
    stepNumber: 1,
    shortLabel: 'Chat',
    mobileLabel: 'Chat',
    title: 'Send Your First STG Chat',
    instruction:
      'Ask Med Pilot any Ghana STG question or load our sample question, then press Send.',
    actionHint: 'Completed automatically when your first clinical answer arrives.',
    route: '/chat',
    navTarget: 'nav-chat',
    pageTarget: 'chat-composer',
    ctaLabel: 'Go to Chat',
  },
  explore_tests: {
    id: 'explore_tests',
    stepNumber: 2,
    shortLabel: 'Modules',
    mobileLabel: 'Modules',
    title: 'Explore Learning Modules',
    instruction:
      'Open the Modules tab at the bottom and tap any Ghana STG module to explore its lessons.',
    actionHint: 'Completed automatically when you open a learning module or switch test modes.',
    route: '/modules',
    navTarget: 'nav-modules',
    pageTarget: 'modules-hub',
    ctaLabel: 'Go to Modules',
  },
  generate_case: {
    id: 'generate_case',
    stepNumber: 3,
    shortLabel: 'New Case',
    mobileLabel: 'Case',
    title: 'Generate a Case Study',
    instruction:
      'Add an optional keyword or leave it blank, then click Generate Case to draw an unsolved pharmacy case from the pool.',
    actionHint: 'Completed automatically as soon as your patient case appears.',
    route: '/cases',
    navTarget: 'nav-cases',
    pageTarget: 'case-generator',
    ctaLabel: 'Go to Clinical Cases',
  },
  solve_case: {
    id: 'solve_case',
    stepNumber: 4,
    shortLabel: 'Solve Case',
    mobileLabel: 'Solve',
    title: 'Solve & Grade Your Case',
    instruction:
      'Read the patient notes, enter your Working Diagnosis and Treatment Plan, and submit for grading.',
    actionHint: 'Completed automatically once your STG grading summary appears.',
    route: '/cases',
    navTarget: 'nav-cases',
    pageTarget: 'case-solver',
    ctaLabel: 'Open Clinical Cases',
  },
};

export const WALKTHROUGH_STORAGE_PREFIX = 'medpilot_walkthrough_v1_';
export const PENDING_SIGNUP_STORAGE_KEY = 'medpilot_pending_signup_v1';
const PENDING_SIGNUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const RECENT_SIGNUP_MAX_AGE_MS = 15 * 60 * 1000;

export function getWalkthroughStorageKey(userId: string): string {
  return `${WALKTHROUGH_STORAGE_PREFIX}${userId}`;
}

export function createEmptyCompletedTasks(): Record<WalkthroughTaskId, boolean> {
  return {
    send_chat: false,
    explore_tests: false,
    generate_case: false,
    solve_case: false,
  };
}

export function createDefaultWalkthroughState(
  status: WalkthroughStatus = 'idle',
  nowIso = new Date().toISOString(),
): WalkthroughState {
  return {
    version: 1,
    status,
    currentStep: status === 'completed' ? 'complete' : 'welcome',
    completedTasks: createEmptyCompletedTasks(),
    lastCompletedTask: null,
    ...(status === 'active' ? { startedAt: nowIso } : {}),
    ...(status === 'completed' ? { completedAt: nowIso } : {}),
  };
}

export function resetWalkthroughForReplay(nowIso = new Date().toISOString()): WalkthroughState {
  return {
    version: 1,
    status: 'active',
    currentStep: 'welcome',
    completedTasks: createEmptyCompletedTasks(),
    lastCompletedTask: null,
    startedAt: nowIso,
  };
}

export function getTaskCompletionCount(state: WalkthroughState): number {
  return WALKTHROUGH_TASK_ORDER.reduce(
    (count, taskId) => count + (state.completedTasks[taskId] ? 1 : 0),
    0,
  );
}

export function getWalkthroughProgressPercent(state: WalkthroughState): number {
  const count = getTaskCompletionCount(state);
  return Math.round((count / WALKTHROUGH_TASK_ORDER.length) * 100);
}

export function areAllTasksCompleted(completedTasks: Record<WalkthroughTaskId, boolean>): boolean {
  return WALKTHROUGH_TASK_ORDER.every((taskId) => Boolean(completedTasks[taskId]));
}

export function getNextUncompletedTask(
  completedTasks: Record<WalkthroughTaskId, boolean>,
  afterTask?: WalkthroughTaskId,
): WalkthroughTaskId | null {
  if (!afterTask) {
    return WALKTHROUGH_TASK_ORDER.find((id) => !completedTasks[id]) ?? null;
  }
  const startIndex = WALKTHROUGH_TASK_ORDER.indexOf(afterTask);
  for (let offset = 1; offset <= WALKTHROUGH_TASK_ORDER.length; offset += 1) {
    const candidate = WALKTHROUGH_TASK_ORDER[(startIndex + offset) % WALKTHROUGH_TASK_ORDER.length];
    if (!completedTasks[candidate]) {
      return candidate;
    }
  }
  return null;
}

const EVENT_TO_TASK: Partial<Record<WalkthroughEvent, WalkthroughTaskId>> = {
  chat_sent: 'send_chat',
  tests_explored: 'explore_tests',
  case_generated: 'generate_case',
  case_graded: 'solve_case',
};

function resolveNextStepAfterCompletion(
  currentStep: WalkthroughStepId,
  completedTask: WalkthroughTaskId,
  nextCompleted: Record<WalkthroughTaskId, boolean>,
): WalkthroughStepId {
  if (areAllTasksCompleted(nextCompleted)) {
    return 'complete';
  }
  if (currentStep === completedTask || currentStep === 'welcome') {
    return getNextUncompletedTask(nextCompleted, completedTask) ?? 'complete';
  }
  if (
    currentStep !== 'complete' &&
    !nextCompleted[currentStep]
  ) {
    return currentStep;
  }
  return getNextUncompletedTask(nextCompleted, completedTask) ?? 'complete';
}

export function transitionWalkthrough(
  state: WalkthroughState,
  event: WalkthroughEvent,
  nowIso = new Date().toISOString(),
): WalkthroughState {
  if (event === 'skip_tour') {
    return {
      ...state,
      status: 'skipped',
      lastCompletedTask: null,
    };
  }

  if (event === 'finish_tour') {
    return {
      ...state,
      status: 'completed',
      currentStep: 'complete',
      lastCompletedTask: null,
      completedAt: state.completedAt ?? nowIso,
    };
  }

  if (event === 'start_tour') {
    const nextTask = getNextUncompletedTask(state.completedTasks);
    return {
      ...state,
      status: 'active',
      currentStep: nextTask ?? 'complete',
      lastCompletedTask: null,
      startedAt: state.startedAt ?? nowIso,
    };
  }

  if (state.status !== 'active') {
    return state;
  }

  const taskId = EVENT_TO_TASK[event];
  if (!taskId) {
    return state;
  }

  const nextCompleted: Record<WalkthroughTaskId, boolean> = {
    ...state.completedTasks,
    [taskId]: true,
  };

  const nextStep = resolveNextStepAfterCompletion(
    state.currentStep,
    taskId,
    nextCompleted,
  );

  return {
    ...state,
    status: 'active',
    currentStep: nextStep,
    completedTasks: nextCompleted,
    lastCompletedTask: taskId,
    ...(nextStep === 'complete' ? { completedAt: state.completedAt ?? nowIso } : {}),
  };
}

export function goToWalkthroughStep(
  state: WalkthroughState,
  step: WalkthroughStepId,
): WalkthroughState {
  if (state.status !== 'active') {
    return state;
  }
  return {
    ...state,
    currentStep: step,
  };
}

export function resolveActiveTourTarget(
  state: WalkthroughState,
  pathname: string,
): TourTargetId {
  if (state.status !== 'active') return null;
  if (state.currentStep === 'welcome' || state.currentStep === 'complete') return null;

  const task = WALKTHROUGH_TASKS[state.currentStep];
  if (!task) return null;

  const isOnTargetRoute =
    pathname === task.route || pathname.startsWith(`${task.route}/`);

  return isOnTargetRoute ? task.pageTarget : task.navTarget;
}

export function parseStoredWalkthroughState(raw: string | null): WalkthroughState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WalkthroughState>;
    if (
      parsed.version !== 1 ||
      (parsed.status !== 'idle' &&
        parsed.status !== 'active' &&
        parsed.status !== 'completed' &&
        parsed.status !== 'skipped')
    ) {
      return null;
    }

    const completedTasks: Record<WalkthroughTaskId, boolean> = {
      send_chat: Boolean(parsed.completedTasks?.send_chat),
      explore_tests: Boolean(parsed.completedTasks?.explore_tests),
      generate_case: Boolean(parsed.completedTasks?.generate_case),
      solve_case: Boolean(parsed.completedTasks?.solve_case),
    };

    const validSteps: WalkthroughStepId[] = [
      'welcome',
      'send_chat',
      'explore_tests',
      'generate_case',
      'solve_case',
      'complete',
    ];
    const currentStep: WalkthroughStepId = validSteps.includes(
      parsed.currentStep as WalkthroughStepId,
    )
      ? (parsed.currentStep as WalkthroughStepId)
      : 'welcome';

    return {
      version: 1,
      status: parsed.status,
      currentStep,
      completedTasks,
      lastCompletedTask:
        parsed.lastCompletedTask &&
        WALKTHROUGH_TASK_ORDER.includes(parsed.lastCompletedTask)
          ? parsed.lastCompletedTask
          : null,
      ...(typeof parsed.startedAt === 'string' ? { startedAt: parsed.startedAt } : {}),
      ...(typeof parsed.completedAt === 'string' ? { completedAt: parsed.completedAt } : {}),
    };
  } catch {
    return null;
  }
}

export function parsePendingSignupMarker(raw: string | null): PendingSignupMarker | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingSignupMarker>;
    if (typeof parsed.createdAt !== 'string') return null;
    return {
      email: typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : undefined,
      confirmedViaHash: Boolean(parsed.confirmedViaHash),
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function doesPendingSignupMatchUser(
  marker: PendingSignupMarker | null,
  userEmail: string | undefined,
  nowMs = Date.now(),
): boolean {
  if (!marker) return false;
  const createdMs = Date.parse(marker.createdAt);
  if (!Number.isFinite(createdMs) || nowMs - createdMs > PENDING_SIGNUP_MAX_AGE_MS) {
    return false;
  }
  if (marker.confirmedViaHash) {
    return true;
  }
  if (!marker.email || !userEmail) {
    return false;
  }
  return marker.email.trim().toLowerCase() === userEmail.trim().toLowerCase();
}

export function hasZeroPriorActivity(
  analytics: ProfileAnalyticsResponse | null | undefined,
): boolean {
  if (!analytics) return true;
  const conversations = analytics.chat?.conversations ?? 0;
  const messages = analytics.chat?.messages ?? 0;
  const casesGenerated = analytics.cases?.generated ?? 0;
  const casesGraded = analytics.cases?.graded ?? 0;
  const testAttempts = analytics.tests?.attempts ?? 0;
  const subtopicsCompleted = analytics.learning?.subtopicsCompleted ?? 0;
  const drugAttempts = analytics.drugPractice?.attempts ?? 0;

  return (
    conversations === 0 &&
    messages === 0 &&
    casesGenerated === 0 &&
    casesGraded === 0 &&
    testAttempts === 0 &&
    subtopicsCompleted === 0 &&
    drugAttempts === 0
  );
}

export function isRecentSignupTimestamp(
  createdAt?: string,
  nowMs = Date.now(),
  windowMs = RECENT_SIGNUP_MAX_AGE_MS,
): boolean {
  if (!createdAt) return false;
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return false;
  const delta = nowMs - createdMs;
  return delta >= -60_000 && delta <= windowMs;
}

export type InitialOnboardingDecision =
  | { action: 'start'; state: WalkthroughState; consumePending: boolean }
  | { action: 'resume'; state: WalkthroughState; consumePending: boolean }
  | { action: 'mark_existing_completed'; state: WalkthroughState; consumePending: boolean }
  | { action: 'none'; consumePending: boolean }
  | { action: 'wait_analytics' };

export function resolveInitialOnboardingDecision(params: {
  profile: Pick<UserProfile, 'id' | 'email' | 'isAdmin' | 'createdAt'>;
  storedState: WalkthroughState | null;
  pendingSignup: PendingSignupMarker | null;
  analytics?: ProfileAnalyticsResponse | null;
  analyticsLoaded: boolean;
  forceAutostart?: boolean;
  nowMs?: number;
}): InitialOnboardingDecision {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const matchesPending = doesPendingSignupMatchUser(
    params.pendingSignup,
    params.profile.email,
    nowMs,
  );

  if (params.forceAutostart) {
    if (params.storedState?.status === 'active') {
      return { action: 'resume', state: params.storedState, consumePending: matchesPending };
    }
    return {
      action: 'start',
      state: createDefaultWalkthroughState('active', nowIso),
      consumePending: matchesPending,
    };
  }

  if (params.storedState) {
    if (params.storedState.status === 'active') {
      return { action: 'resume', state: params.storedState, consumePending: matchesPending };
    }
    return { action: 'none', consumePending: matchesPending };
  }

  if (params.profile.isAdmin) {
    return { action: 'none', consumePending: matchesPending };
  }

  if (matchesPending) {
    return {
      action: 'start',
      state: createDefaultWalkthroughState('active', nowIso),
      consumePending: true,
    };
  }

  if (!params.analyticsLoaded) {
    return { action: 'wait_analytics' };
  }

  if (params.analytics && !hasZeroPriorActivity(params.analytics)) {
    return {
      action: 'mark_existing_completed',
      state: createDefaultWalkthroughState('completed', nowIso),
      consumePending: false,
    };
  }

  if (
    isRecentSignupTimestamp(params.profile.createdAt, nowMs) &&
    hasZeroPriorActivity(params.analytics)
  ) {
    return {
      action: 'start',
      state: createDefaultWalkthroughState('active', nowIso),
      consumePending: false,
    };
  }

  return { action: 'none', consumePending: false };
}
