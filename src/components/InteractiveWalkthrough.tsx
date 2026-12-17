import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  MessageSquareText,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import {
  WALKTHROUGH_TASKS,
  WALKTHROUGH_TASK_ORDER,
  getTaskCompletionCount,
  getWalkthroughProgressPercent,
} from '../utils/onboardingWalkthrough';

const TASK_ICONS = {
  send_chat: MessageSquareText,
  explore_tests: BookOpen,
  generate_case: Sparkles,
  solve_case: Stethoscope,
} as const;

interface InteractiveWalkthroughProps {
  variant?: 'banner' | 'modal' | 'all';
}

export function InteractiveWalkthrough({ variant = 'all' }: InteractiveWalkthroughProps) {
  const onboarding = useOnboardingOptional();
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!onboarding || !onboarding.isActive) {
    return null;
  }

  const {
    state,
    isCollapsed,
    setIsCollapsed,
    justCompletedTask,
    suppressCompletionModal,
    isCaseDetailOpen,
    reportEvent,
    jumpToStep,
    requestFillSampleChat,
    requestFillSampleCaseGenerator,
    requestFillSampleCaseAnswer,
  } = onboarding;

  const firstName =
    profile?.fullName?.trim().split(/\s+/)[0] || 'Clinician';
  const completedCount = getTaskCompletionCount(state);
  const progressPercent = getWalkthroughProgressPercent(state);

  const showModal = variant === 'all' || variant === 'modal';
  const showBanner = variant === 'all' || variant === 'banner';

  // Welcome Modal (Step 0)
  if (state.currentStep === 'welcome') {
    if (!showModal) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="walkthrough-welcome-title"
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      >
        <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-sheet-up">
          <div className="bg-teal-900 text-white px-5 py-5 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5 text-teal-200" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-200">
                    Quick Interactive Setup
                  </p>
                  <h2
                    id="walkthrough-welcome-title"
                    className="font-display font-bold text-lg sm:text-xl leading-snug"
                  >
                    Welcome to Med Pilot AI, {firstName}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Skip interactive walkthrough"
                onClick={() => reportEvent('skip_tour')}
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-teal-200 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-teal-100/95 leading-relaxed">
              Learn by doing in under 2 minutes. Complete these 4 hands-on steps inside the live app to master every study tool:
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-3">
            {WALKTHROUGH_TASK_ORDER.map((taskId) => {
              const task = WALKTHROUGH_TASKS[taskId];
              const Icon = TASK_ICONS[taskId];
              const done = state.completedTasks[taskId];
              return (
                <div
                  key={taskId}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-3"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      done
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                        : 'bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {done ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {task.stepNumber}. {task.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {task.instruction}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-5 py-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pb-safe">
            <button
              type="button"
              onClick={() => reportEvent('skip_tour')}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              Skip for now
            </button>
            <button
              type="button"
              onClick={() => {
                reportEvent('start_tour');
                if (location.pathname !== '/chat') {
                  navigate('/chat');
                }
              }}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Start Interactive Setup</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Completion Celebration Modal
  if (state.currentStep === 'complete') {
    if (!showModal || suppressCompletionModal) {
      return null;
    }

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="walkthrough-complete-title"
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      >
        <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-sheet-up">
          <div className="p-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <Award className="w-7 h-7" aria-hidden="true" />
            </div>
            <p className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              4 / 4 Missions Complete
            </p>
            <h2
              id="walkthrough-complete-title"
              className="font-display font-bold text-xl text-slate-900 dark:text-white"
            >
              You&apos;re Ready to Practice!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Great job, {firstName}. You&apos;ve sent your first STG chat, explored modules and practice tests, generated a patient case, and completed AI grading.
            </p>

            <div className="pt-2 grid grid-cols-2 gap-2 text-left text-xs">
              {WALKTHROUGH_TASK_ORDER.map((taskId) => {
                const task = WALKTHROUGH_TASKS[taskId];
                return (
                  <div
                    key={taskId}
                    className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-medium"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{task.shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 flex flex-col sm:flex-row gap-2.5 pb-safe">
            <button
              type="button"
              onClick={() => {
                reportEvent('finish_tour');
                navigate('/profile');
              }}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-600 transition-colors"
            >
              View Profile
            </button>
            <button
              type="button"
              onClick={() => reportEvent('finish_tour')}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
            >
              Finish Walkthrough
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active In-Flow Mission Dock (Steps 1-4) — never overlaps inputs, buttons, or bottom nav
  if (!showBanner) {
    return null;
  }
  const activeTask = WALKTHROUGH_TASKS[state.currentStep];
  const isOnTargetRoute =
    location.pathname === activeTask.route ||
    location.pathname.startsWith(`${activeTask.route}/`);

  return (
    <section
      aria-label="Interactive Setup Walkthrough"
      data-testid="interactive-walkthrough-banner"
      className="mb-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-600/80 dark:border-teal-500/70 shadow-sm overflow-hidden animate-app-enter"
    >
      {/* Top Status & Progress Strip */}
      <div className="px-3 sm:px-3.5 py-2 bg-teal-50/80 dark:bg-teal-950/50 border-b border-teal-200/70 dark:border-teal-800/60 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Compass
            className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 truncate">
            <span className="sm:hidden">
              Setup · {activeTask.stepNumber}/{WALKTHROUGH_TASK_ORDER.length}
            </span>
            <span className="hidden sm:inline">
              Interactive Setup · Step {activeTask.stepNumber} of {WALKTHROUGH_TASK_ORDER.length}
            </span>
          </span>
          <span className="hidden sm:inline text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
            ({completedCount}/{WALKTHROUGH_TASK_ORDER.length} done)
          </span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand walkthrough guide' : 'Minimize walkthrough guide'}
            className="min-h-[36px] px-2 sm:px-2.5 rounded-lg text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 inline-flex items-center gap-1 transition-colors"
          >
            <span>{isCollapsed ? 'Expand' : 'Minimize'}</span>
            {isCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => reportEvent('skip_tour')}
            className="min-h-[36px] px-2 sm:px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Skip setup
          </button>
        </div>
      </div>

      {/* Slim Progress Line */}
      <div
        role="progressbar"
        aria-valuenow={progressPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Interactive walkthrough progress ${progressPercent}%`}
        className="h-1 bg-slate-100 dark:bg-slate-800"
      >
        <div
          className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {!isCollapsed && (
        <div className="p-3 sm:p-4 space-y-2.5">
          {/* Task Completion Celebration Feedback */}
          {justCompletedTask && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>
                Completed: {WALKTHROUGH_TASKS[justCompletedTask].title}! Moving to next task.
              </span>
            </div>
          )}

          {/* 4-Step Interactive Milestone Stepper */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {WALKTHROUGH_TASK_ORDER.map((taskId) => {
              const task = WALKTHROUGH_TASKS[taskId];
              const isDone = state.completedTasks[taskId];
              const isCurrent = state.currentStep === taskId;
              return (
                <button
                  key={taskId}
                  type="button"
                  onClick={() => jumpToStep(taskId, true)}
                  className={`min-w-0 min-h-[40px] px-1.5 sm:px-2 py-1.5 rounded-xl border text-left flex items-center gap-1 sm:gap-1.5 overflow-hidden transition-colors ${
                    isCurrent
                      ? 'border-teal-600 bg-teal-50/90 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 font-semibold'
                      : isDone
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isDone ? <Check className="w-3 h-3" aria-hidden="true" /> : task.stepNumber}
                  </span>
                  <span className="text-[11px] sm:text-xs truncate">
                    <span className="sm:hidden">{task.mobileLabel}</span>
                    <span className="hidden sm:inline">{task.shortLabel}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Mission Details + Contextual Action Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {activeTask.title}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeTask.instruction}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTask.actionHint}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isOnTargetRoute ? (
                <button
                  type="button"
                  onClick={() => navigate(activeTask.route)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>{activeTask.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  {state.currentStep === 'send_chat' && (
                    <button
                      type="button"
                      onClick={requestFillSampleChat}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Try Sample Question
                    </button>
                  )}

                  {state.currentStep === 'generate_case' && (
                    <button
                      type="button"
                      onClick={requestFillSampleCaseGenerator}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Fill Topic: Malaria
                    </button>
                  )}

                  {state.currentStep === 'solve_case' && isCaseDetailOpen && (
                    <button
                      type="button"
                      onClick={requestFillSampleCaseAnswer}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Insert Example Answer
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
