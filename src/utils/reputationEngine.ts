import type {
  LeaderboardEntry,
  ReputationSummary,
  StreakCheckInLocation,
  TestDifficulty,
  UserProfile,
} from '../types/medpilot';

export const RARE_CURRENCY_NAME = 'Clinical Merits';
export const RARE_CURRENCY_UNIT_SINGULAR = 'Merit';
export const RARE_CURRENCY_UNIT_PLURAL = 'Merits';

export const REGULAR_CURRENCY_NAME = 'Study Marks';
export const REGULAR_CURRENCY_UNIT_SINGULAR = 'Mark';
export const REGULAR_CURRENCY_UNIT_PLURAL = 'Marks';

export const REPUTATION_WEIGHT_RARE_MERIT = 25;
export const REPUTATION_WEIGHT_LONGEST_STREAK = 15;
export const REPUTATION_WEIGHT_STUDY_MARK = 2;

export const PAID_TEST_MASTERY_PASS_PERCENT = 75;

const STREAK_MILESTONE_BONUSES: Record<number, number> = {
  3: 2,
  7: 4,
  14: 6,
  30: 10,
  60: 15,
  100: 25,
};

export const REPUTATION_TIERS: ReadonlyArray<{ minScore: number; label: string }> = [
  { minScore: 0, label: 'Clinical Initiate' },
  { minScore: 100, label: 'Ward Apprentice' },
  { minScore: 300, label: 'Practice Resident' },
  { minScore: 700, label: 'Senior Fellow' },
  { minScore: 1500, label: 'Chief Preceptor' },
];

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatLocalTimeLabel(date: Date = new Date()): string {
  try {
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function parseDateKeyToUtcMidnightMs(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

export function diffLocalCalendarDays(fromDateKey: string, toDateKey: string): number | null {
  const fromMs = parseDateKeyToUtcMidnightMs(fromDateKey);
  const toMs = parseDateKeyToUtcMidnightMs(toDateKey);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function canClaimDailyStreak(
  lastClaimDateKey: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastClaimDateKey) return true;
  const todayKey = formatLocalDateKey(now);
  return lastClaimDateKey !== todayKey;
}

export function computeNextStreakCount(
  currentStreak: number,
  lastClaimDateKey: string | null | undefined,
  todayDateKey: string,
): number {
  const safeCurrent = Math.max(0, Math.floor(currentStreak));
  if (!lastClaimDateKey) return 1;
  const diff = diffLocalCalendarDays(lastClaimDateKey, todayDateKey);
  if (diff === null) return 1;
  if (diff === 0) return Math.max(1, safeCurrent);
  if (diff === 1) return safeCurrent + 1;
  return 1;
}

export function getStreakMilestoneBonus(streakDay: number): number {
  return STREAK_MILESTONE_BONUSES[streakDay] ?? 0;
}

export function getDailyStreakRewardPreview(nextStreakDay: number): {
  baseMerits: number;
  milestoneBonus: number;
  totalMerits: number;
} {
  const baseMerits = 1;
  const milestoneBonus = getStreakMilestoneBonus(nextStreakDay);
  return {
    baseMerits,
    milestoneBonus,
    totalMerits: baseMerits + milestoneBonus,
  };
}

export function resolveUserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatStreakLocationRecord(input: {
  source: 'gps' | 'timezone_fallback';
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  timezone?: string;
  now?: Date;
}): StreakCheckInLocation {
  const now = input.now ?? new Date();
  const timezone = (input.timezone || resolveUserTimezone()).trim() || 'UTC';
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);

  const latitude = hasCoords ? Number(input.latitude!.toFixed(4)) : null;
  const longitude = hasCoords ? Number(input.longitude!.toFixed(4)) : null;
  const accuracyMeters =
    typeof input.accuracyMeters === 'number' && Number.isFinite(input.accuracyMeters)
      ? Math.round(input.accuracyMeters)
      : null;

  const tzReadable = timezone.replace(/_/g, ' ');
  const locationLabel =
    hasCoords && latitude !== null && longitude !== null
      ? `${latitude.toFixed(3)}°, ${longitude.toFixed(3)}° · ${tzReadable}`
      : `${tzReadable} (device time verified)`;

  return {
    source: hasCoords ? input.source : 'timezone_fallback',
    latitude,
    longitude,
    accuracyMeters,
    timezone,
    locationLabel,
    capturedAtIso: now.toISOString(),
    localDateKey: formatLocalDateKey(now),
    localTimeLabel: formatLocalTimeLabel(now),
  };
}

export function calculateReputationScore(input: {
  rareCredits: number;
  regularCredits: number;
  longestStreak: number;
}): number {
  const rare = Math.max(0, Math.floor(input.rareCredits));
  const regular = Math.max(0, Math.floor(input.regularCredits));
  const longest = Math.max(0, Math.floor(input.longestStreak));
  return (
    rare * REPUTATION_WEIGHT_RARE_MERIT +
    longest * REPUTATION_WEIGHT_LONGEST_STREAK +
    regular * REPUTATION_WEIGHT_STUDY_MARK
  );
}

export function resolveReputationTier(score: number): {
  tierLabel: string;
  nextTierLabel: string | null;
  nextTierMinScore: number | null;
} {
  let current = REPUTATION_TIERS[0];
  let next: { minScore: number; label: string } | null = REPUTATION_TIERS[1] ?? null;

  for (let i = 0; i < REPUTATION_TIERS.length; i += 1) {
    if (score >= REPUTATION_TIERS[i].minScore) {
      current = REPUTATION_TIERS[i];
      next = REPUTATION_TIERS[i + 1] ?? null;
    }
  }

  return {
    tierLabel: current.label,
    nextTierLabel: next?.label ?? null,
    nextTierMinScore: next?.minScore ?? null,
  };
}

export function computePaidTestCompletionMerits(input: {
  difficulty: TestDifficulty;
  questionCount: number;
  score: number;
  alreadyClaimedCompletion: boolean;
  alreadyClaimedMastery: boolean;
}): {
  completionMerits: number;
  masteryMerits: number;
  totalMerits: number;
  claimCompletion: boolean;
  claimMastery: boolean;
} {
  const difficultyBase =
    input.difficulty === 'hard' ? 4 : input.difficulty === 'medium' ? 3 : 2;
  const lengthBonus = input.questionCount >= 40 ? 1 : 0;

  const claimCompletion = !input.alreadyClaimedCompletion;
  const completionMerits = claimCompletion ? difficultyBase + lengthBonus : 0;

  const passedMastery = input.score >= PAID_TEST_MASTERY_PASS_PERCENT;
  const claimMastery = passedMastery && !input.alreadyClaimedMastery;
  const masteryMerits = claimMastery ? 2 : 0;

  return {
    completionMerits,
    masteryMerits,
    totalMerits: completionMerits + masteryMerits,
    claimCompletion,
    claimMastery,
  };
}

export function computeFreeTestCompletionMarks(input: {
  questionCount: number;
  alreadyCompletedBefore: boolean;
  lastRewardDateKey?: string | null;
  todayDateKey: string;
}): {
  studyMarks: number;
  isFirstCompletion: boolean;
} {
  if (!input.alreadyCompletedBefore) {
    const firstAmount = input.questionCount >= 50 ? 4 : 3;
    return { studyMarks: firstAmount, isFirstCompletion: true };
  }

  if (input.lastRewardDateKey !== input.todayDateKey) {
    return { studyMarks: 1, isFirstCompletion: false };
  }

  return { studyMarks: 0, isFirstCompletion: false };
}

export function buildReputationLeaderboard(input: {
  remoteEntries: LeaderboardEntry[];
  profile: UserProfile | null;
  reputation: ReputationSummary;
  limit?: number;
}): LeaderboardEntry[] {
  const currentName = (
    input.profile?.displayName ||
    input.profile?.fullName ||
    'You'
  ).trim();
  const currentLower = currentName.toLowerCase();

  const normalizedRemote: LeaderboardEntry[] = (input.remoteEntries || []).map((entry) => {
    const score =
      typeof entry.reputationScore === 'number'
        ? entry.reputationScore
        : Math.max(0, Math.round(entry.points || 0));
    const rare =
      typeof entry.rareCredits === 'number'
        ? entry.rareCredits
        : Math.max(0, Math.floor(score / REPUTATION_WEIGHT_RARE_MERIT));
    const streakDays =
      typeof entry.streakDays === 'number'
        ? entry.streakDays
        : Math.min(30, Math.max(1, Math.floor(score / 120)));

    return {
      ...entry,
      reputationScore: score,
      rareCredits: rare,
      streakDays,
      reputationTier: entry.reputationTier || resolveReputationTier(score).tierLabel,
      isCurrentUser: entry.display_name.trim().toLowerCase() === currentLower,
    };
  });

  const existingIdx = normalizedRemote.findIndex((e) => e.isCurrentUser);
  const currentUserEntry: LeaderboardEntry = {
    rank: 1,
    display_name: currentName || 'Learner',
    school: input.profile?.schoolName || undefined,
    points: input.reputation.reputationScore,
    reputationScore: input.reputation.reputationScore,
    rareCredits: input.reputation.rareCredits,
    regularCredits: input.reputation.regularCredits,
    streakDays: input.reputation.streak.currentStreak,
    reputationTier: input.reputation.reputationTier,
    isCurrentUser: true,
  };

  if (input.profile) {
    if (existingIdx >= 0) {
      const existing = normalizedRemote[existingIdx];
      const bestScore = Math.max(
        existing.reputationScore ?? existing.points ?? 0,
        currentUserEntry.reputationScore ?? 0,
      );
      const bestRare = Math.max(
        existing.rareCredits ?? 0,
        currentUserEntry.rareCredits ?? 0,
      );
      const bestStreak = Math.max(
        existing.streakDays ?? 0,
        currentUserEntry.streakDays ?? 0,
      );
      normalizedRemote[existingIdx] = {
        ...existing,
        ...currentUserEntry,
        points: bestScore,
        reputationScore: bestScore,
        rareCredits: bestRare,
        streakDays: bestStreak,
        reputationTier:
          bestScore > (currentUserEntry.reputationScore ?? 0)
            ? existing.reputationTier || resolveReputationTier(bestScore).tierLabel
            : currentUserEntry.reputationTier,
      };
    } else {
      normalizedRemote.push(currentUserEntry);
    }
  }

  const sorted = [...normalizedRemote].sort((a, b) => {
    const scoreDiff = (b.reputationScore ?? b.points) - (a.reputationScore ?? a.points);
    if (scoreDiff !== 0) return scoreDiff;
    const rareDiff = (b.rareCredits ?? 0) - (a.rareCredits ?? 0);
    if (rareDiff !== 0) return rareDiff;
    return (b.streakDays ?? 0) - (a.streakDays ?? 0);
  });

  const limited =
    typeof input.limit === 'number' && input.limit > 0
      ? sorted.slice(0, input.limit)
      : sorted;

  return limited.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
