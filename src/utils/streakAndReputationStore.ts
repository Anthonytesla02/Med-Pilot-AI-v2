import type {
  DailyStreakState,
  LeaderboardEntry,
  ReputationLedgerEntry,
  ReputationSummary,
  StreakCheckInLocation,
  TestCompletionRewardSummary,
  TestDifficulty,
  TestHistoryRecord,
  UserProfile,
} from '../types/medpilot';
import {
  RARE_CURRENCY_NAME,
  REGULAR_CURRENCY_NAME,
  calculateReputationScore,
  canClaimDailyStreak,
  computeFreeTestCompletionMarks,
  computeNextStreakCount,
  computePaidTestCompletionMerits,
  formatLocalDateKey,
  getDailyStreakRewardPreview,
  resolveReputationTier,
} from './reputationEngine';
import {
  type UserReputationBucket,
  createEmptyReputationBucket,
  isReputationBucketEmpty,
  mergeReputationBuckets,
  normalizeReputationBucket,
  recoverReputationFromRemote,
} from './reputationSync';

export type { UserReputationBucket };

const REPUTATION_STORAGE_KEY = 'medpilot-reputation-streak-v1';
export const REPUTATION_UPDATED_EVENT = 'medpilot:reputation-updated';

const memoryStorage = new Map<string, string>();
const knownEmailByUserId = new Map<string, string>();
const inFlightReputationSyncs = new Map<string, Promise<ReputationSummary>>();

function getStorageValue(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to in-memory store
  }
  return memoryStorage.get(key) ?? null;
}

function setStorageValue(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearReputationMemoryForTesting(): void {
  memoryStorage.clear();
  knownEmailByUserId.clear();
  inFlightReputationSyncs.clear();
}

export function registerReputationUserEmail(
  userId?: string | null,
  email?: string | null,
): void {
  const uid = resolveUserBucketKey(userId);
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (uid && uid !== 'anonymous' && cleanEmail) {
    knownEmailByUserId.set(uid, cleanEmail);
  }
}

function notifyReputationUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(REPUTATION_UPDATED_EVENT));
  }
}

function resolveUserBucketKey(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean || 'anonymous';
}

function createEmptyBucket(): UserReputationBucket {
  return createEmptyReputationBucket();
}

function readAllBuckets(): Record<string, UserReputationBucket> {
  const raw = getStorageValue(REPUTATION_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, UserReputationBucket>)
      : {};
  } catch {
    return {};
  }
}

function readUserBucket(userId?: string | null, email?: string | null): UserReputationBucket {
  const all = readAllBuckets();
  const key = resolveUserBucketKey(userId);
  const resolvedEmail = (
    (typeof email === 'string' ? email.trim().toLowerCase() : '') ||
    knownEmailByUserId.get(key) ||
    ''
  );
  if (resolvedEmail && key !== 'anonymous') {
    knownEmailByUserId.set(key, resolvedEmail);
  }

  let merged = all[key] ? normalizeReputationBucket(all[key]) : createEmptyBucket();
  let migrated = false;

  if (key !== 'anonymous') {
    const aliasKeys: string[] = [];
    if (resolvedEmail) {
      aliasKeys.push(resolvedEmail, `email:${resolvedEmail}`);
    }
    for (const aliasKey of aliasKeys) {
      if (all[aliasKey] && !isReputationBucketEmpty(all[aliasKey])) {
        merged = mergeReputationBuckets(merged, all[aliasKey]);
        migrated = true;
      }
    }
    if (isReputationBucketEmpty(merged) && all.anonymous && !isReputationBucketEmpty(all.anonymous)) {
      merged = mergeReputationBuckets(merged, all.anonymous);
      delete all.anonymous;
      migrated = true;
    }
  }

  if (migrated && !isReputationBucketEmpty(merged)) {
    all[key] = merged;
    setStorageValue(REPUTATION_STORAGE_KEY, JSON.stringify(all));
  }

  return merged;
}

function writeUserBucket(
  userId: string | null | undefined,
  bucket: UserReputationBucket,
  email?: string | null,
): void {
  const all = readAllBuckets();
  const key = resolveUserBucketKey(userId);
  const existing = all[key] ? normalizeReputationBucket(all[key]) : createEmptyBucket();
  const safeMerged = mergeReputationBuckets(existing, bucket);
  all[key] = safeMerged;

  const resolvedEmail = (
    (typeof email === 'string' ? email.trim().toLowerCase() : '') ||
    knownEmailByUserId.get(key) ||
    ''
  );
  if (resolvedEmail && key !== 'anonymous') {
    knownEmailByUserId.set(key, resolvedEmail);
    all[`email:${resolvedEmail}`] = safeMerged;
  }

  setStorageValue(REPUTATION_STORAGE_KEY, JSON.stringify(all));
}

async function parseJsonIfPresent<T>(res: Response): Promise<T | null> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

let reputationAccessTokenProvider: (() => string | null) | null = null;

export function registerReputationAccessTokenProvider(provider: () => string | null): void {
  reputationAccessTokenProvider = provider;
}

function getStoredAccessTokenFromSession(): string | null {
  try {
    const token = reputationAccessTokenProvider?.();
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export function applyServerReputationBucket(
  userId: string | null | undefined,
  bucket: UserReputationBucket | null | undefined,
  email?: string | null,
  now: Date = new Date(),
): ReputationSummary {
  const key = resolveUserBucketKey(userId);
  const normalized = normalizeReputationBucket(bucket ?? null);
  const all = readAllBuckets();
  all[key] = normalized;

  const resolvedEmail = (
    (typeof email === 'string' ? email.trim().toLowerCase() : '') ||
    knownEmailByUserId.get(key) ||
    ''
  );
  if (resolvedEmail && key !== 'anonymous') {
    knownEmailByUserId.set(key, resolvedEmail);
    all[`email:${resolvedEmail}`] = normalized;
  }

  setStorageValue(REPUTATION_STORAGE_KEY, JSON.stringify(all));
  notifyReputationUpdated();
  return toReputationSummary(normalized, now);
}

async function fetchReputationBucketFromServer(
  userId: string,
  email?: string | null,
  accessToken?: string | null,
): Promise<UserReputationBucket | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  const key = resolveUserBucketKey(userId);
  if (!key || key === 'anonymous') return null;
  const token = (accessToken && accessToken.trim()) || getStoredAccessTokenFromSession();
  if (!token) return null;
  try {
    const params = new URLSearchParams();
    const resolvedEmail = (email || knownEmailByUserId.get(key) || '').trim().toLowerCase();
    if (resolvedEmail) params.set('email', resolvedEmail);
    const qs = params.toString();
    const res = await fetch(`/api/reputation-streak${qs ? `?${qs}` : ''}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await parseJsonIfPresent<{ bucket?: UserReputationBucket | null }>(res);
    if (!data?.bucket) return null;
    return normalizeReputationBucket(data.bucket);
  } catch {
    return null;
  }
}

async function pushReputationBucketToServer(
  userId: string | null | undefined,
  email?: string | null,
  accessToken?: string | null,
): Promise<UserReputationBucket | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  const key = resolveUserBucketKey(userId);
  if (!key || key === 'anonymous') return null;
  const token = (accessToken && accessToken.trim()) || getStoredAccessTokenFromSession();
  if (!token) return null;

  const resolvedEmail = (
    (typeof email === 'string' ? email.trim().toLowerCase() : '') ||
    knownEmailByUserId.get(key) ||
    ''
  );

  try {
    const res = await fetch('/api/reputation-streak/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    const data = await parseJsonIfPresent<{ bucket?: UserReputationBucket | null }>(res);
    if (!data?.bucket) return null;
    const authoritative = normalizeReputationBucket(data.bucket);
    const currentLocal = readUserBucket(key, resolvedEmail);
    if (JSON.stringify(authoritative) !== JSON.stringify(currentLocal)) {
      const all = readAllBuckets();
      all[key] = authoritative;
      if (resolvedEmail && key !== 'anonymous') {
        knownEmailByUserId.set(key, resolvedEmail);
        all[`email:${resolvedEmail}`] = authoritative;
      }
      setStorageValue(REPUTATION_STORAGE_KEY, JSON.stringify(all));
      notifyReputationUpdated();
    }
    return authoritative;
  } catch {
    return null;
  }
}

function toReputationSummary(
  bucket: UserReputationBucket,
  now: Date = new Date(),
): ReputationSummary {
  const claimedToday = !canClaimDailyStreak(bucket.lastClaimDateKey, now);
  const reputationScore = calculateReputationScore({
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    longestStreak: bucket.longestStreak,
  });
  const tier = resolveReputationTier(reputationScore);

  const streak: DailyStreakState = {
    currentStreak: bucket.currentStreak,
    longestStreak: bucket.longestStreak,
    lastClaimDateKey: bucket.lastClaimDateKey,
    lastClaimAt: bucket.lastClaimAt,
    lastLocation: bucket.lastLocation,
    claimedToday,
    totalCheckIns: bucket.totalCheckIns,
    recentCheckIns: bucket.recentCheckIns,
  };

  return {
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    reputationScore,
    reputationTier: tier.tierLabel,
    nextTierLabel: tier.nextTierLabel,
    nextTierMinScore: tier.nextTierMinScore,
    streak,
    ledger: bucket.ledger,
  };
}

export function getUserReputationSummary(
  userId?: string | null,
  now: Date = new Date(),
  email?: string | null,
): ReputationSummary {
  return toReputationSummary(readUserBucket(userId, email), now);
}

export async function syncReputationFromServer(input: {
  userId: string;
  email?: string | null;
  profile?: UserProfile | null;
  leaderboard?: LeaderboardEntry[];
  testHistory?: TestHistoryRecord[];
  accessToken?: string | null;
  now?: Date;
}): Promise<ReputationSummary> {
  const key = resolveUserBucketKey(input.userId);
  const cleanEmail = (input.email || input.profile?.email || '').trim().toLowerCase();
  if (cleanEmail && key !== 'anonymous') {
    knownEmailByUserId.set(key, cleanEmail);
  }

  const runSync = async (): Promise<ReputationSummary> => {
    const now = input.now ?? new Date();
    const localBefore = readUserBucket(key, cleanEmail);
    const serverBucket =
      (await fetchReputationBucketFromServer(key, cleanEmail, input.accessToken)) ??
      (await pushReputationBucketToServer(key, cleanEmail, input.accessToken));

    let combined = serverBucket ?? localBefore;

    if (
      isReputationBucketEmpty(combined) &&
      ((input.leaderboard && input.leaderboard.length > 0) ||
        (input.testHistory && input.testHistory.length > 0))
    ) {
      const recovery = recoverReputationFromRemote({
        bucket: combined,
        profile: input.profile,
        leaderboard: input.leaderboard,
        testHistory: input.testHistory,
        now,
      });
      combined = recovery.bucket;
    }

    if (serverBucket) {
      const all = readAllBuckets();
      all[key] = combined;
      if (cleanEmail && key !== 'anonymous') {
        all[`email:${cleanEmail}`] = combined;
      }
      setStorageValue(REPUTATION_STORAGE_KEY, JSON.stringify(all));
    } else if (!isReputationBucketEmpty(combined)) {
      writeUserBucket(key, combined, cleanEmail);
    }

    if (JSON.stringify(combined) !== JSON.stringify(localBefore)) {
      notifyReputationUpdated();
    }

    return toReputationSummary(combined, now);
  };

  const hasRemoteSupplements = Boolean(
    (input.leaderboard && input.leaderboard.length > 0) ||
      (input.testHistory && input.testHistory.length > 0),
  );

  if (!hasRemoteSupplements) {
    const existingPromise = inFlightReputationSyncs.get(key);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const promise = runSync().finally(() => {
    if (inFlightReputationSyncs.get(key) === promise) {
      inFlightReputationSyncs.delete(key);
    }
  });
  inFlightReputationSyncs.set(key, promise);
  return promise;
}

export function claimDailyStreakCheckIn(input: {
  userId?: string | null;
  email?: string | null;
  location: StreakCheckInLocation;
  now?: Date;
}): {
  alreadyClaimed: boolean;
  meritsAwarded: number;
  milestoneBonus: number;
  reputationDelta: number;
  summary: ReputationSummary;
} {
  const now = input.now ?? new Date();
  const bucket = readUserBucket(input.userId, input.email);
  const todayKey = formatLocalDateKey(now);

  if (!canClaimDailyStreak(bucket.lastClaimDateKey, now)) {
    return {
      alreadyClaimed: true,
      meritsAwarded: 0,
      milestoneBonus: 0,
      reputationDelta: 0,
      summary: toReputationSummary(bucket, now),
    };
  }

  const prevScore = calculateReputationScore({
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    longestStreak: bucket.longestStreak,
  });

  const nextStreak = computeNextStreakCount(
    bucket.currentStreak,
    bucket.lastClaimDateKey,
    todayKey,
  );
  const nextLongest = Math.max(bucket.longestStreak, nextStreak);
  const rewardPreview = getDailyStreakRewardPreview(nextStreak);

  const nextRare = bucket.rareCredits + rewardPreview.totalMerits;
  const nextScore = calculateReputationScore({
    rareCredits: nextRare,
    regularCredits: bucket.regularCredits,
    longestStreak: nextLongest,
  });
  const reputationDelta = Math.max(0, nextScore - prevScore);

  const entriesToAdd: ReputationLedgerEntry[] = [
    {
      id: `rep-streak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      currency: 'clinical_merit',
      amount: rewardPreview.baseMerits,
      reputationDelta:
        rewardPreview.milestoneBonus > 0
          ? Math.max(0, reputationDelta - rewardPreview.milestoneBonus * 25)
          : reputationDelta,
      source: 'daily_streak',
      description: `Day ${nextStreak} check-in (${input.location.locationLabel})`,
      createdAt: now.toISOString(),
    },
  ];

  if (rewardPreview.milestoneBonus > 0) {
    entriesToAdd.unshift({
      id: `rep-milestone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      currency: 'clinical_merit',
      amount: rewardPreview.milestoneBonus,
      reputationDelta: rewardPreview.milestoneBonus * 25,
      source: 'streak_milestone',
      description: `${nextStreak}-day streak milestone bonus`,
      createdAt: now.toISOString(),
    });
  }

  const nextBucket: UserReputationBucket = {
    ...bucket,
    rareCredits: nextRare,
    currentStreak: nextStreak,
    longestStreak: nextLongest,
    lastClaimDateKey: todayKey,
    lastClaimAt: now.toISOString(),
    lastLocation: input.location,
    totalCheckIns: bucket.totalCheckIns + 1,
    recentCheckIns: [input.location, ...bucket.recentCheckIns].slice(0, 15),
    ledger: [...entriesToAdd, ...bucket.ledger].slice(0, 60),
  };

  writeUserBucket(input.userId, nextBucket, input.email);
  notifyReputationUpdated();
  void pushReputationBucketToServer(input.userId, input.email);

  return {
    alreadyClaimed: false,
    meritsAwarded: rewardPreview.totalMerits,
    milestoneBonus: rewardPreview.milestoneBonus,
    reputationDelta,
    summary: toReputationSummary(nextBucket, now),
  };
}

export function awardPracticeTestCompletionRewards(input: {
  userId?: string | null;
  email?: string | null;
  testId: string;
  testTitle: string;
  isPaid: boolean;
  difficulty: TestDifficulty;
  questionCount: number;
  score: number;
  now?: Date;
}): TestCompletionRewardSummary {
  const now = input.now ?? new Date();
  const bucket = readUserBucket(input.userId, input.email);
  const todayKey = formatLocalDateKey(now);

  const prevScore = calculateReputationScore({
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    longestStreak: bucket.longestStreak,
  });

  if (input.isPaid) {
    const existingClaim = bucket.paidRewardClaims[input.testId] || {
      completion: false,
      mastery: false,
    };

    const meritCalc = computePaidTestCompletionMerits({
      difficulty: input.difficulty,
      questionCount: input.questionCount,
      score: input.score,
      alreadyClaimedCompletion: existingClaim.completion,
      alreadyClaimedMastery: existingClaim.mastery,
    });

    if (meritCalc.totalMerits <= 0) {
      return {
        earnedCurrency: 'none',
        earnedCurrencyLabel: RARE_CURRENCY_NAME,
        earnedAmount: 0,
        reputationDelta: 0,
        newReputationScore: prevScore,
        newRareBalance: bucket.rareCredits,
        newRegularBalance: bucket.regularCredits,
        reason:
          input.score < 75 && !existingClaim.mastery
            ? 'Score 75%+ on a retake to unlock the +2 Clinical Merit mastery bonus.'
            : 'Completion and mastery Clinical Merits already claimed for this paid test.',
      };
    }

    const nextRare = bucket.rareCredits + meritCalc.totalMerits;
    const nextRep = calculateReputationScore({
      rareCredits: nextRare,
      regularCredits: bucket.regularCredits,
      longestStreak: bucket.longestStreak,
    });
    const repDelta = nextRep - prevScore;

    const newLedgerItems: ReputationLedgerEntry[] = [];
    if (meritCalc.completionMerits > 0) {
      newLedgerItems.push({
        id: `rep-paid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        currency: 'clinical_merit',
        amount: meritCalc.completionMerits,
        reputationDelta: meritCalc.completionMerits * 25,
        source: 'paid_test_completion',
        description: `Completed paid exam: ${input.testTitle} (${input.score}%)`,
        createdAt: now.toISOString(),
      });
    }
    if (meritCalc.masteryMerits > 0) {
      newLedgerItems.push({
        id: `rep-mastery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        currency: 'clinical_merit',
        amount: meritCalc.masteryMerits,
        reputationDelta: meritCalc.masteryMerits * 25,
        source: 'paid_test_mastery',
        description: `75%+ mastery bonus: ${input.testTitle} (${input.score}%)`,
        createdAt: now.toISOString(),
      });
    }

    const nextBucket: UserReputationBucket = {
      ...bucket,
      rareCredits: nextRare,
      paidRewardClaims: {
        ...bucket.paidRewardClaims,
        [input.testId]: {
          completion: existingClaim.completion || meritCalc.claimCompletion,
          mastery: existingClaim.mastery || meritCalc.claimMastery,
        },
      },
      ledger: [...newLedgerItems, ...bucket.ledger].slice(0, 60),
    };

    writeUserBucket(input.userId, nextBucket, input.email);
    notifyReputationUpdated();
    void pushReputationBucketToServer(input.userId, input.email);

    const reasonParts: string[] = [];
    if (meritCalc.completionMerits > 0) {
      reasonParts.push(`+${meritCalc.completionMerits} paid test completion`);
    }
    if (meritCalc.masteryMerits > 0) {
      reasonParts.push(`+${meritCalc.masteryMerits} mastery bonus (75%+)`);
    }

    return {
      earnedCurrency: 'clinical_merit',
      earnedCurrencyLabel: RARE_CURRENCY_NAME,
      earnedAmount: meritCalc.totalMerits,
      reputationDelta: repDelta,
      newReputationScore: nextRep,
      newRareBalance: nextRare,
      newRegularBalance: bucket.regularCredits,
      reason: reasonParts.join(' · '),
    };
  }

  // Normal / free test -> Study Marks (regular earned currency)
  const existingFree = bucket.freeRewardClaims[input.testId];
  const freeCalc = computeFreeTestCompletionMarks({
    questionCount: input.questionCount,
    alreadyCompletedBefore: Boolean(existingFree),
    lastRewardDateKey: existingFree?.lastRewardDateKey ?? null,
    todayDateKey: todayKey,
  });

  if (freeCalc.studyMarks <= 0) {
    return {
      earnedCurrency: 'none',
      earnedCurrencyLabel: REGULAR_CURRENCY_NAME,
      earnedAmount: 0,
      reputationDelta: 0,
      newReputationScore: prevScore,
      newRareBalance: bucket.rareCredits,
      newRegularBalance: bucket.regularCredits,
      reason: 'Study Marks already awarded for this test today. Return tomorrow or tackle paid exams for rare Clinical Merits.',
    };
  }

  const nextRegular = bucket.regularCredits + freeCalc.studyMarks;
  const nextRep = calculateReputationScore({
    rareCredits: bucket.rareCredits,
    regularCredits: nextRegular,
    longestStreak: bucket.longestStreak,
  });
  const repDelta = nextRep - prevScore;

  const entry: ReputationLedgerEntry = {
    id: `rep-free-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    currency: 'study_mark',
    amount: freeCalc.studyMarks,
    reputationDelta: repDelta,
    source: 'free_test_completion',
    description: freeCalc.isFirstCompletion
      ? `First completion: ${input.testTitle} (${input.score}%)`
      : `Daily practice review: ${input.testTitle} (${input.score}%)`,
    createdAt: now.toISOString(),
  };

  const nextBucket: UserReputationBucket = {
    ...bucket,
    regularCredits: nextRegular,
    freeRewardClaims: {
      ...bucket.freeRewardClaims,
      [input.testId]: { lastRewardDateKey: todayKey },
    },
    ledger: [entry, ...bucket.ledger].slice(0, 60),
  };

  writeUserBucket(input.userId, nextBucket, input.email);
  notifyReputationUpdated();
  void pushReputationBucketToServer(input.userId, input.email);

  return {
    earnedCurrency: 'study_mark',
    earnedCurrencyLabel: REGULAR_CURRENCY_NAME,
    earnedAmount: freeCalc.studyMarks,
    reputationDelta: repDelta,
    newReputationScore: nextRep,
    newRareBalance: bucket.rareCredits,
    newRegularBalance: nextRegular,
    reason: freeCalc.isFirstCompletion
      ? 'First practice test completion bonus'
      : 'Daily practice refresh bonus',
  };
}
