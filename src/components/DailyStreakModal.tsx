import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ReputationSummary, StreakCheckInLocation } from '../types/medpilot';
import {
  RARE_CURRENCY_NAME,
  computeNextStreakCount,
  formatLocalDateKey,
  formatStreakLocationRecord,
  getDailyStreakRewardPreview,
  resolveUserTimezone,
} from '../utils/reputationEngine';
import { medPilotApi } from '../services/api';

interface DailyStreakModalProps {
  userId: string;
  userEmail?: string;
  userName?: string;
  summary: ReputationSummary;
  onClaimed: (nextSummary: ReputationSummary) => void;
  onDismiss?: () => void;
}

type LocationStatus = 'locating' | 'gps_ready' | 'denied' | 'unavailable';

const CONFETTI_PIECES: ReadonlyArray<{
  left: string;
  top: string;
  x: string;
  y: string;
  r: string;
  delay: string;
  colorClass: string;
}> = [
  { left: '14%', top: '34%', x: '-42px', y: '-48px', r: '-120deg', delay: '0ms', colorClass: 'bg-amber-400' },
  { left: '22%', top: '28%', x: '-26px', y: '-56px', r: '145deg', delay: '60ms', colorClass: 'bg-emerald-500' },
  { left: '78%', top: '28%', x: '26px', y: '-56px', r: '-135deg', delay: '45ms', colorClass: 'bg-amber-300' },
  { left: '86%', top: '34%', x: '44px', y: '-48px', r: '125deg', delay: '90ms', colorClass: 'bg-emerald-400' },
  { left: '34%', top: '46%', x: '-36px', y: '-38px', r: '95deg', delay: '110ms', colorClass: 'bg-teal-500' },
  { left: '66%', top: '46%', x: '36px', y: '-38px', r: '-95deg', delay: '75ms', colorClass: 'bg-amber-500' },
];

export function DailyStreakModal({
  userId,
  userEmail,
  summary,
  onClaimed,
  onDismiss,
}: DailyStreakModalProps) {
  const [now] = useState<Date>(() => new Date());
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('locating');
  const [capturedLocation, setCapturedLocation] = useState<StreakCheckInLocation | null>(null);
  const [mascotFailed, setMascotFailed] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimResult, setClaimResult] = useState<{
    streakDay: number;
    meritsAwarded: number;
    milestoneBonus: number;
    reputationDelta: number;
    alreadyClaimed: boolean;
    nextSummary: ReputationSummary;
  } | null>(null);

  const timezone = resolveUserTimezone();

  const captureGeolocation = useCallback(() => {
    const captureNow = new Date();

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unavailable');
      setCapturedLocation(
        formatStreakLocationRecord({
          source: 'timezone_fallback',
          timezone,
          now: captureNow,
        }),
      );
      return;
    }

    setLocationStatus('locating');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const verifiedTime = new Date();
        const record = formatStreakLocationRecord({
          source: 'gps',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
          timezone,
          now: verifiedTime,
        });
        setCapturedLocation(record);
        setLocationStatus('gps_ready');
      },
      (err) => {
        const fallbackTime = new Date();
        const fallbackRecord = formatStreakLocationRecord({
          source: 'timezone_fallback',
          timezone,
          now: fallbackTime,
        });
        setCapturedLocation(fallbackRecord);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationStatus('denied');
        } else {
          setLocationStatus('unavailable');
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 4500,
        maximumAge: 60_000,
      },
    );
  }, [timezone]);

  useEffect(() => {
    captureGeolocation();
  }, [captureGeolocation]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (claimResult) {
          onClaimed(claimResult.nextSummary);
        } else if (onDismiss) {
          onDismiss();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [claimResult, onClaimed, onDismiss]);

  const todayKey = formatLocalDateKey(now);
  const projectedStreakDay = computeNextStreakCount(
    summary.streak.currentStreak,
    summary.streak.lastClaimDateKey,
    todayKey,
  );
  const rewardPreview = getDailyStreakRewardPreview(projectedStreakDay);
  const alreadyClaimedToday = summary.streak.claimedToday;

  const handleClose = () => {
    if (claimResult) {
      onClaimed(claimResult.nextSummary);
      return;
    }
    onDismiss?.();
  };

  const handleClaimStreak = async () => {
    if (claiming || claimResult || alreadyClaimedToday) return;
    setClaiming(true);
    setClaimError(null);

    const checkInNow = new Date();
    const finalLocation =
      capturedLocation?.source === 'gps'
        ? {
            ...capturedLocation,
            capturedAtIso: checkInNow.toISOString(),
            localDateKey: formatLocalDateKey(checkInNow),
          }
        : formatStreakLocationRecord({
            source: 'timezone_fallback',
            timezone,
            now: checkInNow,
          });

    try {
      const result = await medPilotApi.claimDailyStreak({
        userId,
        email: userEmail,
        location: finalLocation,
      });

      setClaimResult({
        streakDay: result.streakDay || result.summary.streak.currentStreak,
        meritsAwarded: result.meritsAwarded,
        milestoneBonus: result.milestoneBonus,
        reputationDelta: result.reputationDelta,
        alreadyClaimed: result.alreadyClaimed,
        nextSummary: result.summary,
      });
    } catch (err) {
      setClaimError(
        err instanceof Error
          ? err.message
          : 'Unable to verify and claim daily streak right now. Please try again.',
      );
    } finally {
      setClaiming(false);
    }
  };

  const locationIssue = locationStatus === 'denied' || locationStatus === 'unavailable';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-streak-modal-title"
      data-testid="daily-streak-modal"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 pt-safe pb-safe animate-fade-in overflow-y-auto"
    >
      <div className="relative w-full max-w-[368px] sm:max-w-[404px] mt-10 sm:mt-12 rounded-[28px] bg-white dark:bg-slate-900 border-2 border-teal-800/90 dark:border-teal-600/80 shadow-2xl px-5 sm:px-7 pb-6 pt-0 text-center animate-completion-pop">
        {/* Top-Right Close Button */}
        {(onDismiss || claimResult) && (
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close daily streak check-in"
            data-testid="dismiss-daily-streak-btn"
            className="app-press absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
          </button>
        )}

        {/* Subtle Celebration Confetti on Successful Claim */}
        {claimResult && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-visible z-20"
          >
            {CONFETTI_PIECES.map((piece, idx) => (
              <span
                key={idx}
                style={
                  {
                    left: piece.left,
                    top: piece.top,
                    animationDelay: piece.delay,
                    '--confetti-x': piece.x,
                    '--confetti-y': piece.y,
                    '--confetti-r': piece.r,
                  } as CSSProperties
                }
                className={`absolute w-2.5 h-2.5 rounded-sm ${piece.colorClass} animate-confetti-burst`}
              />
            ))}
          </div>
        )}

        {/* Overlapping 3D Pharmacy Mascot + Flame Calendar Illustration */}
        <div className="relative z-10 -mt-14 sm:-mt-16 mb-2 flex justify-center pointer-events-none select-none">
          {!mascotFailed ? (
            <img
              src="/assets/daily-streak-mascot.png"
              alt="Cheerful Med Pilot AI pharmacy student mascot with daily streak calendar"
              referrerPolicy="no-referrer"
              onError={() => setMascotFailed(true)}
              className="w-[214px] sm:w-[238px] h-auto object-contain drop-shadow-sm"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-gradient-to-b from-teal-800 to-emerald-500 border-4 border-white dark:border-slate-900 shadow-lg flex items-center justify-center">
              <Flame className="w-11 h-11 text-amber-300" aria-hidden="true" />
            </div>
          )}
        </div>

        {claimResult ? (
          <div className="space-y-4 animate-fade-in">
            <div className="flex flex-col items-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-100/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 mb-2 animate-flame-celebrate">
                <Flame className="w-6 h-6 text-amber-500 fill-amber-400" aria-hidden="true" />
              </div>
              <h2
                id="daily-streak-modal-title"
                className="font-display font-bold text-2xl text-teal-950 dark:text-white tracking-tight text-balance"
              >
                {claimResult.alreadyClaimed
                  ? `Day ${claimResult.streakDay} Already Logged!`
                  : `Day ${claimResult.streakDay} Streak Claimed!`}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-snug max-w-[280px] mx-auto">
                {claimResult.alreadyClaimed
                  ? 'Your study attendance for today is already recorded.'
                  : 'Attendance verified. Your daily streak and clinical rewards are updated.'}
              </p>
            </div>

            {/* Earned Clinical Merits & Reputation Points */}
            <div className="grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-2xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/85 dark:bg-amber-950/30 p-3.5">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Award className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span className="truncate">{RARE_CURRENCY_NAME}</span>
                </p>
                <p
                  data-testid="claimed-merits-amount"
                  className="mt-1 font-mono font-bold text-xl text-amber-950 dark:text-amber-100 tabular-nums"
                >
                  +{claimResult.meritsAwarded}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                  {claimResult.milestoneBonus > 0
                    ? `Includes +${claimResult.milestoneBonus} milestone`
                    : 'Daily streak reward'}
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200/90 dark:border-emerald-800/60 bg-emerald-50/85 dark:bg-emerald-950/30 p-3.5">
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Reputation</span>
                </p>
                <p
                  data-testid="claimed-reputation-delta"
                  className="mt-1 font-mono font-bold text-xl text-teal-950 dark:text-teal-100 tabular-nums"
                >
                  +{claimResult.reputationDelta}
                </p>
                <p className="mt-0.5 text-[11px] text-teal-700 dark:text-teal-300 font-mono tabular-nums">
                  Total: {claimResult.nextSummary.reputationScore} Rep
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onClaimed(claimResult.nextSummary)}
              data-testid="continue-medpilot-btn"
              className="app-press w-full min-h-[50px] px-5 py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 dark:hover:bg-teal-600 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>Continue to Med Pilot AI</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2
                id="daily-streak-modal-title"
                className="font-display font-bold text-2xl sm:text-[26px] text-teal-950 dark:text-white tracking-tight text-balance leading-tight"
              >
                Claim Your Day {projectedStreakDay} Streak!
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[290px] mx-auto">
                Log your daily study attendance and keep your streak alive.
              </p>
            </div>

            {/* Compact Current Streak & Today's Reward Card */}
            <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-4 py-3 flex items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/70 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5 text-amber-500 fill-amber-400" aria-hidden="true" />
                </div>
                <div className="w-px h-8 bg-teal-900/20 dark:bg-teal-400/25 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-display font-bold text-base text-teal-950 dark:text-white leading-tight truncate">
                    Day {projectedStreakDay} Streak
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    {summary.streak.currentStreak > 0
                      ? `${summary.streak.currentStreak}d active · Keep going!`
                      : 'Keep going!'}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0 pl-2">
                <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                  Today&apos;s reward
                </p>
                <p className="font-mono font-bold text-sm text-amber-700 dark:text-amber-300 tabular-nums">
                  +{rewardPreview.totalMerits}{' '}
                  {rewardPreview.totalMerits === 1 ? 'Merit' : 'Merits'}
                </p>
              </div>
            </div>

            {claimError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50/90 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 text-left"
              >
                {claimError}
              </div>
            )}

            {/* Primary Deep-Teal CTA */}
            <button
              type="button"
              disabled={claiming || alreadyClaimedToday}
              onClick={() => void handleClaimStreak()}
              data-testid="claim-daily-streak-btn"
              className="app-press w-full min-h-[52px] px-5 py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 dark:bg-teal-700 dark:hover:bg-teal-600 disabled:opacity-60 text-white text-base font-semibold inline-flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer"
            >
              {claiming ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Recording Streak...</span>
                </>
              ) : (
                <>
                  <Flame className="w-4 h-4 text-amber-300 fill-amber-300" aria-hidden="true" />
                  <span>Claim Day {projectedStreakDay} Streak</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>

            {/* Subtle Non-Intrusive Location Verification Note + Retry */}
            {locationIssue && (
              <div
                data-testid="streak-location-status"
                className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-0.5"
              >
                <span>
                  {locationStatus === 'denied'
                    ? 'Location off — using local time.'
                    : 'Location unavailable — using local time.'}
                </span>
                <button
                  type="button"
                  onClick={captureGeolocation}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
