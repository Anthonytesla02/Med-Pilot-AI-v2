import { useEffect, useState, type CSSProperties } from 'react';
import { Flame, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { medPilotApi } from '../services/api';
import {
  computeCompletionAnalytics,
  type CompletionActivityType,
  type CompletionAnalyticsResult,
} from '../utils/completionAnalytics';

interface DuolingoAnalyticsBannerProps {
  activityType: CompletionActivityType;
  score: number;
  itemId?: string;
}

const CONFETTI_PARTICLES: Array<{
  x: string;
  y: string;
  r: string;
  delay: string;
  colorClass: string;
}> = [
  { x: '-54px', y: '-34px', r: '-140deg', delay: '40ms', colorClass: 'bg-emerald-500' },
  { x: '52px', y: '-38px', r: '125deg', delay: '80ms', colorClass: 'bg-amber-400' },
  { x: '-36px', y: '-52px', r: '-95deg', delay: '120ms', colorClass: 'bg-teal-500' },
  { x: '34px', y: '-50px', r: '160deg', delay: '150ms', colorClass: 'bg-sky-400' },
  { x: '-62px', y: '8px', r: '-170deg', delay: '190ms', colorClass: 'bg-amber-500' },
  { x: '60px', y: '10px', r: '110deg', delay: '220ms', colorClass: 'bg-emerald-400' },
];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

function useAnimatedCounter(target: number, enabled: boolean): number {
  const [value, setValue] = useState(enabled ? 0 : target);

  useEffect(() => {
    if (!enabled) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const duration = 560;
    const start = performance.now();
    const startVal = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, enabled]);

  return value;
}

export function DuolingoAnalyticsBanner({
  activityType,
  score,
  itemId,
}: DuolingoAnalyticsBannerProps) {
  const { profile } = useAuth();
  const prefersReducedMotion = usePrefersReducedMotion();
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));

  const [analytics, setAnalytics] = useState<CompletionAnalyticsResult>(() =>
    computeCompletionAnalytics({
      activityType,
      userId: profile?.id || 'local-learner',
      score: safeScore,
      userSchool: profile?.schoolName || null,
      participants: [],
    }),
  );

  useEffect(() => {
    let active = true;
    medPilotApi
      .getCompletionAnalytics({
        activityType,
        score: safeScore,
        ...(itemId ? { itemId } : {}),
        ...(profile?.schoolName ? { schoolName: profile.schoolName } : {}),
      })
      .then((res) => {
        if (active) {
          setAnalytics(res);
        }
      })
      .catch(() => {
        // Keep clean local fallback if network unavailable
      });

    return () => {
      active = false;
    };
  }, [activityType, safeScore, itemId, profile?.schoolName]);

  const animatedPercentile = useAnimatedCounter(
    analytics.percentileHigherThan,
    !prefersReducedMotion && analytics.hasPeers,
  );
  const animatedTopPct = useAnimatedCounter(
    analytics.topCompletionPercent,
    !prefersReducedMotion && analytics.hasPeers,
  );

  const activityWord =
    activityType === 'test'
      ? 'test'
      : activityType === 'case'
      ? 'case study'
      : 'course';

  const topLine = analytics.hasPeers
    ? `You're in the top ${animatedTopPct}% of ${activityWord} completions.`
    : analytics.topCompletionLine;

  const scoreLine = !analytics.hasPeers
    ? analytics.scoreComparisonLine
    : analytics.percentileHigherThan <= 0
    ? analytics.scoreComparisonLine
    : `You scored ${analytics.score}%, that's higher than ${animatedPercentile}% of ${analytics.peerLabel}.`;

  return (
    <section
      data-testid={`duolingo-analytics-banner-${activityType}`}
      aria-label="Performance Comparison"
      className="relative overflow-hidden rounded-2xl border border-emerald-200/90 dark:border-emerald-800/80 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/75 dark:from-emerald-950/45 dark:via-slate-900 dark:to-teal-950/35 p-4 sm:p-5 animate-completion-pop"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Celebratory Emblem + Particle Burst */}
        <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm animate-flame-celebrate">
          {analytics.score >= 80 ? (
            <Trophy className="w-6 h-6" aria-hidden="true" />
          ) : (
            <Flame className="w-6 h-6" aria-hidden="true" />
          )}

          {!prefersReducedMotion &&
            CONFETTI_PARTICLES.map((particle, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={`absolute w-2 h-2 rounded-sm ${particle.colorClass} animate-confetti-burst pointer-events-none`}
                style={
                  {
                    '--confetti-x': particle.x,
                    '--confetti-y': particle.y,
                    '--confetti-r': particle.r,
                    animationDelay: particle.delay,
                  } as CSSProperties
                }
              />
            ))}
        </div>

        {/* Dynamic Motivational Copy */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{topLine}</span>
            </span>
          </div>

          <p className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
            {scoreLine}
          </p>

          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>{analytics.completionCount} completed</span>
            <span aria-hidden="true"> · </span>
            <span>
              {analytics.hasPeers
                ? `${analytics.cohortSize} ${
                    analytics.peerScope === 'school' ? `${analytics.peerLabel} peers` : 'participants'
                  } compared`
                : 'First completion recorded'}
            </span>
          </p>
        </div>

        {/* Numeric Standout Stat */}
        {analytics.hasPeers && analytics.percentileHigherThan > 0 && (
          <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end gap-2 sm:gap-0.5 pt-1 sm:pt-0 border-t sm:border-t-0 border-emerald-200/70 dark:border-emerald-800/60">
            <span className="inline-flex items-center gap-1 font-display font-extrabold text-2xl sm:text-3xl text-emerald-700 dark:text-emerald-400 tabular-nums leading-none">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
              <span>Top {animatedTopPct}%</span>
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Cohort Rank
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
