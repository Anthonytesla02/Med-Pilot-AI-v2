import type {
  LeaderboardEntry,
  ReputationLedgerEntry,
  StreakCheckInLocation,
  TestHistoryRecord,
  UserProfile,
} from '../types/medpilot';
import {
  REPUTATION_WEIGHT_LONGEST_STREAK,
  REPUTATION_WEIGHT_RARE_MERIT,
  REPUTATION_WEIGHT_STUDY_MARK,
  calculateReputationScore,
  formatLocalDateKey,
} from './reputationEngine.ts';

export interface UserReputationBucket {
  rareCredits: number;
  regularCredits: number;
  currentStreak: number;
  longestStreak: number;
  lastClaimDateKey: string | null;
  lastClaimAt: string | null;
  lastLocation: StreakCheckInLocation | null;
  totalCheckIns: number;
  recentCheckIns: StreakCheckInLocation[];
  ledger: ReputationLedgerEntry[];
  paidRewardClaims: Record<string, { completion: boolean; mastery: boolean }>;
  freeRewardClaims: Record<string, { lastRewardDateKey: string }>;
  adminOverrideAt?: string | null;
}

export function createEmptyReputationBucket(): UserReputationBucket {
  return {
    rareCredits: 0,
    regularCredits: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastClaimDateKey: null,
    lastClaimAt: null,
    lastLocation: null,
    totalCheckIns: 0,
    recentCheckIns: [],
    ledger: [],
    paidRewardClaims: {},
    freeRewardClaims: {},
  };
}

function toSafeNonNegInt(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function toNullableTrimmedString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

export function normalizeReputationBucket(raw: unknown): UserReputationBucket {
  const empty = createEmptyReputationBucket();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }

  const obj = raw as Record<string, unknown>;
  const rareCredits = toSafeNonNegInt(obj.rareCredits);
  const regularCredits = toSafeNonNegInt(obj.regularCredits);
  const currentStreak = toSafeNonNegInt(obj.currentStreak);
  const longestStreak = Math.max(currentStreak, toSafeNonNegInt(obj.longestStreak));
  const lastClaimDateKey = toNullableTrimmedString(obj.lastClaimDateKey);
  const lastClaimAt = toNullableTrimmedString(obj.lastClaimAt);
  const lastLocation =
    obj.lastLocation && typeof obj.lastLocation === 'object' && !Array.isArray(obj.lastLocation)
      ? (obj.lastLocation as StreakCheckInLocation)
      : null;
  const totalCheckIns = Math.max(
    toSafeNonNegInt(obj.totalCheckIns),
    lastClaimDateKey ? Math.max(1, currentStreak) : 0,
  );

  const recentCheckIns = Array.isArray(obj.recentCheckIns)
    ? (obj.recentCheckIns.filter(
        (item) => item && typeof item === 'object' && !Array.isArray(item),
      ) as StreakCheckInLocation[])
    : [];

  const ledger = Array.isArray(obj.ledger)
    ? (obj.ledger.filter(
        (item) => item && typeof item === 'object' && !Array.isArray(item),
      ) as ReputationLedgerEntry[])
    : [];

  const paidRewardClaims: Record<string, { completion: boolean; mastery: boolean }> = {};
  if (obj.paidRewardClaims && typeof obj.paidRewardClaims === 'object' && !Array.isArray(obj.paidRewardClaims)) {
    for (const [k, v] of Object.entries(obj.paidRewardClaims as Record<string, unknown>)) {
      if (!k || !v || typeof v !== 'object') continue;
      const claim = v as Record<string, unknown>;
      paidRewardClaims[k] = {
        completion: Boolean(claim.completion),
        mastery: Boolean(claim.mastery),
      };
    }
  }

  const freeRewardClaims: Record<string, { lastRewardDateKey: string }> = {};
  if (obj.freeRewardClaims && typeof obj.freeRewardClaims === 'object' && !Array.isArray(obj.freeRewardClaims)) {
    for (const [k, v] of Object.entries(obj.freeRewardClaims as Record<string, unknown>)) {
      if (!k || !v || typeof v !== 'object') continue;
      const claim = v as Record<string, unknown>;
      const dateKey = toNullableTrimmedString(claim.lastRewardDateKey);
      if (dateKey) {
        freeRewardClaims[k] = { lastRewardDateKey: dateKey };
      }
    }
  }

  const adminOverrideAt = toNullableTrimmedString(obj.adminOverrideAt);

  return {
    rareCredits,
    regularCredits,
    currentStreak,
    longestStreak,
    lastClaimDateKey,
    lastClaimAt,
    lastLocation,
    totalCheckIns,
    recentCheckIns: recentCheckIns.slice(0, 15),
    ledger: ledger.slice(0, 60),
    paidRewardClaims,
    freeRewardClaims,
    ...(adminOverrideAt ? { adminOverrideAt } : {}),
  };
}

export function isReputationBucketEmpty(
  bucket: UserReputationBucket | null | undefined,
): boolean {
  if (!bucket) return true;
  const b = normalizeReputationBucket(bucket);
  return (
    b.rareCredits === 0 &&
    b.regularCredits === 0 &&
    b.currentStreak === 0 &&
    b.longestStreak === 0 &&
    b.totalCheckIns === 0 &&
    !b.lastClaimDateKey &&
    b.ledger.length === 0 &&
    Object.keys(b.paidRewardClaims).length === 0 &&
    Object.keys(b.freeRewardClaims).length === 0
  );
}

function compareClaimRecency(a: UserReputationBucket, b: UserReputationBucket): number {
  const keyA = a.lastClaimDateKey || '';
  const keyB = b.lastClaimDateKey || '';
  if (keyA !== keyB) {
    if (!keyA) return -1;
    if (!keyB) return 1;
    return keyA.localeCompare(keyB);
  }
  const tsA = a.lastClaimAt ? Date.parse(a.lastClaimAt) || 0 : 0;
  const tsB = b.lastClaimAt ? Date.parse(b.lastClaimAt) || 0 : 0;
  if (tsA !== tsB) {
    return tsA - tsB;
  }
  return a.currentStreak - b.currentStreak;
}

function mergeCheckInHistory(
  listA: StreakCheckInLocation[],
  listB: StreakCheckInLocation[],
): StreakCheckInLocation[] {
  const map = new Map<string, StreakCheckInLocation>();
  for (const item of [...listA, ...listB]) {
    if (!item || typeof item !== 'object') continue;
    const key =
      item.capturedAtIso ||
      `${item.localDateKey || ''}|${item.localTimeLabel || ''}|${item.locationLabel || ''}`;
    if (!map.has(key)) {
      map.set(key, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (Date.parse(b.capturedAtIso || '') || 0) - (Date.parse(a.capturedAtIso || '') || 0))
    .slice(0, 15);
}

function mergeLedgerEntries(
  listA: ReputationLedgerEntry[],
  listB: ReputationLedgerEntry[],
): ReputationLedgerEntry[] {
  const byKey = new Map<string, ReputationLedgerEntry>();
  for (const item of [...listA, ...listB]) {
    if (!item || typeof item !== 'object') continue;
    const key = item.id || `${item.source}|${item.createdAt}|${item.description}`;
    if (!byKey.has(key)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
    .slice(0, 60);
}

/**
 * Monotonically combines two reputation buckets without ever discarding earned merits,
 * study marks, check-in records, or the most recent streak progress.
 */
export function mergeReputationBuckets(
  primaryRaw: UserReputationBucket | null | undefined,
  secondaryRaw: UserReputationBucket | null | undefined,
): UserReputationBucket {
  const p = normalizeReputationBucket(primaryRaw);
  const s = normalizeReputationBucket(secondaryRaw);

  const recency = compareClaimRecency(p, s);
  const newer = recency >= 0 ? p : s;
  const sameDayOrBothEmpty =
    (p.lastClaimDateKey || null) === (s.lastClaimDateKey || null);

  const currentStreak = sameDayOrBothEmpty
    ? Math.max(p.currentStreak, s.currentStreak)
    : newer.currentStreak;

  const longestStreak = Math.max(
    p.longestStreak,
    s.longestStreak,
    p.currentStreak,
    s.currentStreak,
    currentStreak,
  );

  const paidRewardClaims: Record<string, { completion: boolean; mastery: boolean }> = {};
  const paidKeys = new Set([
    ...Object.keys(p.paidRewardClaims),
    ...Object.keys(s.paidRewardClaims),
  ]);
  for (const key of paidKeys) {
    paidRewardClaims[key] = {
      completion: Boolean(p.paidRewardClaims[key]?.completion || s.paidRewardClaims[key]?.completion),
      mastery: Boolean(p.paidRewardClaims[key]?.mastery || s.paidRewardClaims[key]?.mastery),
    };
  }

  const freeRewardClaims: Record<string, { lastRewardDateKey: string }> = {};
  const freeKeys = new Set([
    ...Object.keys(p.freeRewardClaims),
    ...Object.keys(s.freeRewardClaims),
  ]);
  for (const key of freeKeys) {
    const kP = p.freeRewardClaims[key]?.lastRewardDateKey || '';
    const kS = s.freeRewardClaims[key]?.lastRewardDateKey || '';
    const best = kP >= kS ? kP : kS;
    if (best) {
      freeRewardClaims[key] = { lastRewardDateKey: best };
    }
  }

  const pOverrideMs = p.adminOverrideAt ? Date.parse(p.adminOverrideAt) || 0 : 0;
  const sOverrideMs = s.adminOverrideAt ? Date.parse(s.adminOverrideAt) || 0 : 0;

  if (pOverrideMs !== sOverrideMs && Math.max(pOverrideMs, sOverrideMs) > 0) {
    const auth = sOverrideMs > pOverrideMs ? s : p;
    const other = auth === s ? p : s;
    const latestOverrideAt = auth.adminOverrideAt ?? null;
    return {
      rareCredits: auth.rareCredits,
      regularCredits: auth.regularCredits,
      currentStreak: auth.currentStreak,
      longestStreak: Math.max(auth.currentStreak, auth.longestStreak),
      lastClaimDateKey: auth.lastClaimDateKey ?? other.lastClaimDateKey,
      lastClaimAt: auth.lastClaimAt ?? other.lastClaimAt,
      lastLocation: auth.lastLocation ?? other.lastLocation,
      totalCheckIns: Math.max(auth.totalCheckIns, auth.currentStreak),
      recentCheckIns: mergeCheckInHistory(p.recentCheckIns, s.recentCheckIns),
      ledger: mergeLedgerEntries(p.ledger, s.ledger),
      paidRewardClaims,
      freeRewardClaims,
      ...(latestOverrideAt ? { adminOverrideAt: latestOverrideAt } : {}),
    };
  }

  const sharedOverrideAt = p.adminOverrideAt || s.adminOverrideAt || null;

  return {
    rareCredits: Math.max(p.rareCredits, s.rareCredits),
    regularCredits: Math.max(p.regularCredits, s.regularCredits),
    currentStreak,
    longestStreak,
    lastClaimDateKey: newer.lastClaimDateKey,
    lastClaimAt: newer.lastClaimAt,
    lastLocation: newer.lastLocation ?? (newer === p ? s.lastLocation : p.lastLocation),
    totalCheckIns: Math.max(p.totalCheckIns, s.totalCheckIns),
    recentCheckIns: mergeCheckInHistory(p.recentCheckIns, s.recentCheckIns),
    ledger: mergeLedgerEntries(p.ledger, s.ledger),
    paidRewardClaims,
    freeRewardClaims,
    ...(sharedOverrideAt ? { adminOverrideAt: sharedOverrideAt } : {}),
  };
}

function findMatchingLeaderboardEntry(
  entries: LeaderboardEntry[] | undefined,
  profile: UserProfile | null | undefined,
): LeaderboardEntry | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  const explicit = entries.find((e) => e.isCurrentUser);
  if (explicit) return explicit;

  if (!profile) return null;
  const candidates = [
    profile.displayName,
    profile.fullName,
    profile.email ? profile.email.split('@')[0] : '',
  ]
    .map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .filter((v) => v.length >= 2);

  for (const candidate of candidates) {
    const hit = entries.find(
      (e) => typeof e.display_name === 'string' && e.display_name.trim().toLowerCase() === candidate,
    );
    if (hit) return hit;
  }

  return null;
}

/**
 * Supplements a bucket using authoritative remote leaderboard points/streaks and
 * remote test history whenever local/server state was missing or reset.
 * Never reduces existing credits or streaks.
 */
export function recoverReputationFromRemote(input: {
  bucket: UserReputationBucket;
  profile?: UserProfile | null;
  leaderboard?: LeaderboardEntry[];
  testHistory?: TestHistoryRecord[];
  now?: Date;
}): { bucket: UserReputationBucket; recovered: boolean } {
  const now = input.now ?? new Date();
  let working = normalizeReputationBucket(input.bucket);
  let recovered = false;

  const localScoreBefore = calculateReputationScore({
    rareCredits: working.rareCredits,
    regularCredits: working.regularCredits,
    longestStreak: working.longestStreak,
  });

  const remoteMatch = findMatchingLeaderboardEntry(input.leaderboard, input.profile);
  let recoveredFromLeaderboardMarks = 0;

  if (remoteMatch) {
    const remotePoints = Math.max(
      0,
      Math.round(remoteMatch.reputationScore ?? remoteMatch.points ?? 0),
    );
    const remoteRare =
      typeof remoteMatch.rareCredits === 'number'
        ? Math.max(0, Math.floor(remoteMatch.rareCredits))
        : 0;
    const remoteStreak =
      typeof remoteMatch.streakDays === 'number'
        ? Math.max(0, Math.floor(remoteMatch.streakDays))
        : 0;

    if (
      remotePoints > localScoreBefore ||
      remoteRare > working.rareCredits ||
      remoteStreak > working.currentStreak
    ) {
      const recoveredLongest = Math.max(working.longestStreak, remoteStreak);
      const recoveredCurrent = Math.max(working.currentStreak, remoteStreak);

      const remainingAfterStreakAndMarks = Math.max(
        0,
        remotePoints -
          recoveredLongest * REPUTATION_WEIGHT_LONGEST_STREAK -
          working.regularCredits * REPUTATION_WEIGHT_STUDY_MARK,
      );

      const recoveredRare = Math.max(
        working.rareCredits,
        remoteRare,
        Math.floor(remainingAfterStreakAndMarks / REPUTATION_WEIGHT_RARE_MERIT),
      );

      const scoreWithRecoveredRare =
        recoveredRare * REPUTATION_WEIGHT_RARE_MERIT +
        recoveredLongest * REPUTATION_WEIGHT_LONGEST_STREAK +
        working.regularCredits * REPUTATION_WEIGHT_STUDY_MARK;

      const extraMarksNeeded = Math.max(
        0,
        Math.ceil((remotePoints - scoreWithRecoveredRare) / REPUTATION_WEIGHT_STUDY_MARK),
      );
      recoveredFromLeaderboardMarks = extraMarksNeeded;
      const recoveredRegular = working.regularCredits + extraMarksNeeded;

      const rareDelta = Math.max(0, recoveredRare - working.rareCredits);
      const repAfter = calculateReputationScore({
        rareCredits: recoveredRare,
        regularCredits: recoveredRegular,
        longestStreak: recoveredLongest,
      });

      const yesterday = new Date(now.getTime() - 86_400_000);
      const recoveredClaimDateKey =
        working.lastClaimDateKey ??
        (recoveredCurrent > 0 ? formatLocalDateKey(yesterday) : null);

      const nextLedger = [...working.ledger];
      const hasRecoveryNote = nextLedger.some((entry) => entry.id === 'rep-recovered-remote-profile');
      if (!hasRecoveryNote && (rareDelta > 0 || extraMarksNeeded > 0 || recoveredCurrent > 0)) {
        nextLedger.unshift({
          id: 'rep-recovered-remote-profile',
          currency: rareDelta > 0 ? 'clinical_merit' : 'study_mark',
          amount: rareDelta > 0 ? rareDelta : extraMarksNeeded,
          reputationDelta: Math.max(0, repAfter - localScoreBefore),
          source: 'daily_streak',
          description: 'Restored account streak & clinical reputation',
          createdAt: now.toISOString(),
        });
      }

      working = {
        ...working,
        rareCredits: recoveredRare,
        regularCredits: recoveredRegular,
        currentStreak: recoveredCurrent,
        longestStreak: recoveredLongest,
        lastClaimDateKey: recoveredClaimDateKey,
        totalCheckIns: Math.max(working.totalCheckIns, recoveredCurrent),
        ledger: nextLedger.slice(0, 60),
      };
      recovered = true;
    }
  }

  if (Array.isArray(input.testHistory) && input.testHistory.length > 0) {
    const nextFreeClaims = { ...working.freeRewardClaims };
    const nextLedger = [...working.ledger];
    let addedMarks = 0;
    let newlyRecordedTests = 0;

    for (const item of input.testHistory) {
      const testKey = String(item.test_id || item.test_title || item.title || item.id || '').trim();
      if (!testKey) continue;
      if (nextFreeClaims[testKey] || working.paidRewardClaims[testKey]) continue;

      const parsedCreated = item.created_at ? new Date(item.created_at) : now;
      const dateKey = Number.isNaN(parsedCreated.getTime())
        ? formatLocalDateKey(now)
        : formatLocalDateKey(parsedCreated);

      nextFreeClaims[testKey] = { lastRewardDateKey: dateKey };
      newlyRecordedTests += 1;
      const marksForTest = 3;
      if (newlyRecordedTests * 3 > recoveredFromLeaderboardMarks) {
        addedMarks += marksForTest;
        const ledgerId = `rep-recovered-test-${testKey}`;
        if (!nextLedger.some((entry) => entry.id === ledgerId)) {
          nextLedger.push({
            id: ledgerId,
            currency: 'study_mark',
            amount: marksForTest,
            reputationDelta: marksForTest * REPUTATION_WEIGHT_STUDY_MARK,
            source: 'free_test_completion',
            description: `Restored test completion: ${item.test_title || item.title || 'Practice Test'}`,
            createdAt: Number.isNaN(parsedCreated.getTime())
              ? now.toISOString()
              : parsedCreated.toISOString(),
          });
        }
      }
    }

    if (newlyRecordedTests > 0) {
      working = {
        ...working,
        regularCredits: working.regularCredits + addedMarks,
        freeRewardClaims: nextFreeClaims,
        ledger: nextLedger
          .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
          .slice(0, 60),
      };
      recovered = true;
    }
  }

  return { bucket: working, recovered };
}
