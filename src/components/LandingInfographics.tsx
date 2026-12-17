import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  FileSearch,
  GraduationCap,
  MessageSquare,
  Pill,
  Stethoscope,
  UserPlus,
} from 'lucide-react';

export function HeroQuickMapInfographic() {
  const items = [
    { label: 'AI Chat', icon: MessageSquare },
    { label: 'Cases', icon: Stethoscope },
    { label: 'Courses', icon: GraduationCap },
    { label: 'Drugs', icon: Pill },
  ];

  return (
    <div
      aria-label="Four core learning tools"
      className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 py-2 px-1.5 flex flex-col items-center text-center gap-1"
          >
            <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function StgFlowInfographic() {
  return (
    <div
      aria-label="How Med Pilot checks Ghana STG"
      className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4"
    >
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
        <div className="flex flex-col items-center text-center gap-1">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 leading-tight">
            1. Ask
          </span>
          <span className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
            Any drug question
          </span>
        </div>

        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />

        <div className="flex flex-col items-center text-center gap-1">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center">
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 leading-tight">
            2. STG Check
          </span>
          <span className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
            Reads official book
          </span>
        </div>

        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />

        <div className="flex flex-col items-center text-center gap-1">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <FileSearch className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 leading-tight">
            3. Page Proof
          </span>
          <span className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
            Shows exact page
          </span>
        </div>
      </div>
    </div>
  );
}

export function PracticeLoopInfographic() {
  return (
    <div
      aria-label="Study, Practice, and Pass cycle"
      className="rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4"
    >
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="flex flex-col items-center text-center gap-1">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-teal-700 dark:text-teal-400">
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100">
            Short Lessons
          </span>
          <div className="w-14 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" aria-hidden="true">
            <div className="h-full w-2/3 bg-teal-700 dark:bg-teal-400 rounded-full" />
          </div>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-teal-700 dark:text-teal-400">
            <Stethoscope className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100">
            Patient Cases
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Easy · Med · Hard
          </span>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                className="stroke-teal-700 dark:stroke-teal-400"
                strokeWidth="3.5"
                strokeDasharray="62 88"
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute text-[10px] font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              70%
            </span>
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100">
            Quiz Pass
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Instant score
          </span>
        </div>
      </div>
    </div>
  );
}

interface WalkthroughMapProps {
  activeId: string;
  onSelect: (id: string) => void;
}

const WALKTHROUGH_NODES = [
  { id: 'onboarding', label: 'Sign Up', icon: UserPlus },
  { id: 'ai-chat', label: 'Chat', icon: MessageSquare },
  { id: 'learning-modules', label: 'Courses', icon: GraduationCap },
  { id: 'clinical-cases', label: 'Cases', icon: Stethoscope },
  { id: 'drug-profile', label: 'Drugs', icon: Pill },
];

export function WalkthroughFlowInfographic({ activeId, onSelect }: WalkthroughMapProps) {
  return (
    <div
      aria-label="5-step guide map"
      className="grid grid-cols-5 gap-1.5 rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-2 sm:p-2.5"
    >
      {WALKTHROUGH_NODES.map((node) => {
        const Icon = node.icon;
        const selected = activeId === node.id;
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelect(node.id)}
            className={`app-press min-h-[48px] rounded-xl px-1 py-1.5 flex flex-col items-center justify-center gap-1 transition-colors ${
              selected
                ? 'bg-teal-700 dark:bg-teal-600 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 border border-slate-200/80 dark:border-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            <span className="text-[10px] sm:text-xs font-medium truncate max-w-full">
              {node.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface CreditUsageInfographicProps {
  chatCost?: number;
  caseCost?: number;
  gradingCost?: number;
}

export function CreditUsageInfographic({
  chatCost = 1,
  caseCost = 1,
  gradingCost = 0,
}: CreditUsageInfographicProps) {
  const rows = [
    { label: 'AI Chat', value: `${chatCost} credit`, icon: MessageSquare },
    { label: 'New Case', value: `${caseCost} credit`, icon: Stethoscope },
    {
      label: 'Case Score',
      value: gradingCost === 0 ? 'Free' : `${gradingCost} credit`,
      icon: ClipboardCheck,
    },
  ];

  return (
    <div
      aria-label="Credit usage chart"
      className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3"
    >
      {rows.map((row) => {
        const Icon = row.icon;
        return (
          <div
            key={row.label}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 py-2 px-2 flex flex-col items-center text-center gap-0.5"
          >
            <Icon className="w-4 h-4 text-teal-700 dark:text-teal-400 mb-0.5" aria-hidden="true" />
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {row.label}
            </span>
            <span className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
              {row.value}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function LaunchChecklistInfographic() {
  const steps = [
    { label: 'Sign Up', detail: '1 min', icon: UserPlus },
    { label: '10 Credits', detail: 'Free start', icon: Coins },
    { label: 'Dashboard', detail: 'Instant entry', icon: CheckCircle2 },
    { label: 'Learn STG', detail: 'Ready', icon: Award },
  ];

  return (
    <div
      aria-label="Account setup steps"
      className="grid grid-cols-4 gap-2 rounded-2xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3.5"
    >
      {steps.map((step) => {
        const Icon = step.icon;
        return (
          <div key={step.label} className="flex flex-col items-center text-center gap-1">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {step.label}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {step.detail}
            </span>
          </div>
        );
      })}
    </div>
  );
}
