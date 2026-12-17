import type { ReactNode } from 'react';

interface SkeletonProps {
  className?: string;
}

export function SkeletonBlock({ className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-lg ${className}`} />;
}

export function SkeletonCircle({ className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-full shrink-0 ${className}`} />;
}

export function SkeletonStatusWrapper({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/**
 * Full-screen authenticated app shell skeleton (matches AuthenticatedShell sticky header + bottom tab bar).
 */
export function AppShellSkeleton() {
  return (
    <SkeletonStatusWrapper
      label="Loading Med Pilot AI workspace"
      className="min-h-screen flex flex-col bg-[#F6F8F8] dark:bg-slate-950"
    >
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 pt-safe">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="w-7 h-7 rounded-lg" />
            <SkeletonBlock className="hidden md:block h-4 w-24" />
            <SkeletonBlock className="h-4 w-28" />
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-9 w-20 rounded-lg" />
            <SkeletonBlock className="h-9 w-9 rounded-lg" />
            <SkeletonCircle className="w-9 h-9" />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 space-y-5">
        <div className="space-y-2">
          <SkeletonBlock className="h-6 w-44" />
          <SkeletonBlock className="h-4 w-72 max-w-full" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <SkeletonBlock className="h-5 w-3/4" />
              <div className="space-y-2">
                <SkeletonBlock className="h-3.5 w-full" />
                <SkeletonBlock className="h-3.5 w-5/6" />
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <SkeletonBlock className="h-3 w-28" />
                <SkeletonBlock className="h-3 w-12" />
              </div>
            </div>
          ))}
        </div>
      </main>

      <nav
        aria-hidden="true"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 h-16">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col items-center justify-center gap-1.5">
              <SkeletonBlock className="w-5 h-5 rounded-md" />
              <SkeletonBlock className="w-9 h-2.5 rounded-sm" />
            </div>
          ))}
        </div>
      </nav>
    </SkeletonStatusWrapper>
  );
}

/**
 * Chat sidebar list skeleton.
 */
export function ChatConversationListSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading consultation history" className="space-y-1.5 p-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="rounded-xl px-3 py-2.5 space-y-1.5">
          <SkeletonBlock className={`h-3.5 ${i % 2 === 0 ? 'w-3/4' : 'w-5/6'}`} />
          <SkeletonBlock className="h-2.5 w-20" />
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Chat thread message bubbles skeleton.
 */
export function ChatMessagesSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading consultation messages" className="space-y-4">
      {/* User message bubble */}
      <div className="flex justify-end">
        <div className="w-3/4 sm:w-2/3 rounded-2xl bg-teal-700/10 dark:bg-teal-900/25 p-4 space-y-2">
          <SkeletonBlock className="h-3.5 w-full" />
          <SkeletonBlock className="h-3.5 w-2/3" />
        </div>
      </div>

      {/* Assistant STG response bubble */}
      <div className="flex justify-start">
        <div className="w-[90%] sm:w-4/5 rounded-2xl bg-[#F6F8F8] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <SkeletonBlock className="h-4 w-48" />
          <div className="space-y-2">
            <SkeletonBlock className="h-3.5 w-full" />
            <SkeletonBlock className="h-3.5 w-[94%]" />
            <SkeletonBlock className="h-3.5 w-[82%]" />
          </div>
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center gap-2">
            <SkeletonBlock className="h-3 w-28" />
            <SkeletonBlock className="h-3 w-20" />
          </div>
        </div>
      </div>

      {/* Follow-up user bubble */}
      <div className="flex justify-end">
        <div className="w-2/3 sm:w-1/2 rounded-2xl bg-teal-700/10 dark:bg-teal-900/25 p-4">
          <SkeletonBlock className="h-3.5 w-4/5" />
        </div>
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * Clinical Cases card grid skeleton.
 */
export function CasesGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonStatusWrapper
      label="Loading clinical cases"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="h-3 w-10" />
            </div>
            <SkeletonBlock className="h-5 w-4/5" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-full" />
              <SkeletonBlock className="h-3.5 w-5/6" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <SkeletonBlock className="h-3.5 w-20" />
            <SkeletonBlock className="h-4 w-4 rounded-md" />
          </div>
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Clinical Case vignette detail skeleton (patient profile, complaint, history, vitals, task).
 */
export function CaseDetailSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading clinical case presentation" className="space-y-5 pt-2">
      {[1, 2, 3].map((block) => (
        <div key={block} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3.5 w-full" />
          <SkeletonBlock className="h-3.5 w-[88%]" />
        </div>
      ))}
      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
        <SkeletonBlock className="h-3 w-28" />
        <SkeletonBlock className="h-4 w-5/6" />
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * Full-card skeleton shown when generating a new clinical case.
 */
export function CaseGeneratingSkeleton() {
  return (
    <SkeletonStatusWrapper
      label="Generating new clinical case"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-teal-600/30 dark:border-teal-500/30 p-5 sm:p-6 space-y-4 animate-app-enter"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-3 w-32" />
          <SkeletonBlock className="h-5 w-64 max-w-full" />
        </div>
        <span className="text-xs font-medium text-teal-700 dark:text-teal-400 shrink-0">
          Preparing STG vignette...
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <SkeletonBlock className="h-16 rounded-xl" />
        <SkeletonBlock className="h-16 rounded-xl" />
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * Learning Modules grid skeleton.
 */
export function ModulesGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonStatusWrapper
      label="Loading learning modules"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 min-h-[180px]"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <SkeletonBlock className="h-5 w-4/5" />
              <SkeletonBlock className="h-4 w-4 rounded-md shrink-0" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-full" />
              <SkeletonBlock className="h-3.5 w-4/6" />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3 w-40" />
              <SkeletonBlock className="h-3 w-9" />
            </div>
            <SkeletonBlock className="h-1.5 w-full rounded-full" />
          </div>
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Module Overview + Table of Contents skeleton.
 */
export function ModuleOverviewSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading module overview" className="max-w-4xl mx-auto space-y-5">
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
        <div className="space-y-2.5">
          <SkeletonBlock className="h-7 w-72 max-w-full" />
          <SkeletonBlock className="h-4 w-full max-w-2xl" />
          <SkeletonBlock className="h-4 w-3/4 max-w-xl" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`${
                i === 3 ? 'col-span-2 sm:col-span-1' : ''
              } rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2`}
            >
              <SkeletonBlock className="h-3 w-14" />
              <SkeletonBlock className="h-5 w-12" />
            </div>
          ))}
        </div>

        <SkeletonBlock className="h-11 w-36 rounded-xl" />
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <SkeletonBlock className="h-5 w-36" />
          <SkeletonBlock className="h-3 w-16" />
        </div>
        <div className="space-y-4">
          {[1, 2].map((t) => (
            <div key={t} className="space-y-2">
              <SkeletonBlock className="h-5 w-60" />
              <div className="space-y-1.5 pl-3">
                <SkeletonBlock className="h-10 w-full rounded-xl" />
                <SkeletonBlock className="h-10 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </SkeletonStatusWrapper>
  );
}

/**
 * Dedicated Course Reader skeleton (matches ModuleReaderPanel layout).
 */
export function ModuleCourseReaderSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading course lesson" className="max-w-4xl mx-auto">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
        <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-3.5 w-52 max-w-[70%]" />
            <SkeletonBlock className="h-3.5 w-20" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SkeletonBlock className="h-7 w-72 max-w-full" />
            <SkeletonBlock className="h-10 w-32 rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-3 w-32" />
              <SkeletonBlock className="h-3 w-20" />
            </div>
            <SkeletonBlock className="h-2 w-full rounded-full" />
          </div>
        </div>

        <div className="space-y-3 py-2">
          <SkeletonBlock className="h-5 w-48" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-[95%]" />
          <SkeletonBlock className="h-4 w-[88%]" />
          <SkeletonBlock className="h-4 w-full mt-3" />
          <SkeletonBlock className="h-4 w-4/5" />
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <SkeletonBlock className="h-11 w-28 rounded-xl" />
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="h-11 w-24 rounded-xl" />
            <SkeletonBlock className="h-11 w-28 rounded-xl" />
          </div>
        </div>
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * Quiz Question Runner skeleton (used for Module Quiz, MCQ Runner, and Drug Quiz loading).
 */
export function QuizRunnerSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading assessment questions">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
        <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3.5 w-28" />
            <SkeletonBlock className="h-3.5 w-10" />
          </div>
          <SkeletonBlock className="h-1.5 w-full rounded-full" />
        </div>

        <div className="space-y-2">
          <SkeletonBlock className="h-5 w-full" />
          <SkeletonBlock className="h-5 w-3/4" />
        </div>

        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((opt) => (
            <SkeletonBlock key={opt} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * MCQ Practice list skeleton.
 */
export function McqListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonStatusWrapper
      label="Loading practice tests"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-3 w-14" />
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-5 w-4/5" />
            <SkeletonBlock className="h-3.5 w-full" />
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-3.5 w-20" />
          </div>
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Drug Practice category grid skeleton.
 */
export function DrugCategoryGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonStatusWrapper
      label="Loading drug practice categories"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-5 w-3/4" />
            <SkeletonBlock className="h-3 w-28" />
          </div>
          <SkeletonBlock className="h-5 w-5 rounded-md shrink-0" />
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Pricing packs grid skeleton (shared between Landing teaser and Pricing page).
 */
export function PricingGridSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <SkeletonStatusWrapper
      label="Loading credit packs"
      className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6"
    >
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <SkeletonBlock className="h-6 w-28" />
              <SkeletonBlock className="h-3.5 w-16" />
            </div>
            <SkeletonBlock className="h-9 w-36" />
            {!compact && (
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <SkeletonBlock className="h-3.5 w-full" />
                <SkeletonBlock className="h-3.5 w-5/6" />
                <SkeletonBlock className="h-3.5 w-4/5" />
              </div>
            )}
          </div>
          <SkeletonBlock className="h-11 w-full rounded-xl" />
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Profile analytics summary + activity cards skeleton.
 */
export function ProfileAnalyticsSkeleton() {
  return (
    <SkeletonStatusWrapper
      label="Loading learning analytics"
      className="grid grid-cols-2 sm:grid-cols-4 gap-3"
    >
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
        >
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-6 w-12" />
        </div>
      ))}
    </SkeletonStatusWrapper>
  );
}

/**
 * Payment verification card skeleton.
 */
export function PaymentVerificationSkeleton() {
  return (
    <SkeletonStatusWrapper label="Verifying payment status" className="space-y-3 flex flex-col items-center">
      <SkeletonCircle className="w-11 h-11" />
      <SkeletonBlock className="h-6 w-44" />
      <SkeletonBlock className="h-3.5 w-52" />
    </SkeletonStatusWrapper>
  );
}

/**
 * Admin console loading skeleton (KPI cards + panel rows).
 */
export function AdminDashboardSkeleton() {
  return (
    <SkeletonStatusWrapper label="Loading admin console" className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
          >
            <SkeletonBlock className="h-3 w-28" />
            <SkeletonBlock className="h-7 w-20" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <SkeletonBlock className="h-5 w-44" />
        {[1, 2, 3, 4].map((row) => (
          <SkeletonBlock key={row} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </SkeletonStatusWrapper>
  );
}

/**
 * Admin module outline loading skeleton when expanding a mini-course.
 */
export function AdminModuleOutlineSkeleton() {
  return (
    <SkeletonStatusWrapper
      label="Loading mini-course outline"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 py-1"
    >
      <div className="lg:col-span-5 space-y-2.5">
        <SkeletonBlock className="h-3.5 w-40" />
        <SkeletonBlock className="h-8 w-full rounded-lg" />
        <SkeletonBlock className="h-8 w-full rounded-lg" />
        <SkeletonBlock className="h-8 w-5/6 rounded-lg" />
      </div>
      <div className="lg:col-span-7 space-y-2.5">
        <SkeletonBlock className="h-4 w-56" />
        <SkeletonBlock className="h-3.5 w-full" />
        <SkeletonBlock className="h-3.5 w-[90%]" />
        <SkeletonBlock className="h-3.5 w-3/4" />
      </div>
    </SkeletonStatusWrapper>
  );
}
