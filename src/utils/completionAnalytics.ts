import type { CasePoolStoreState } from './casePoolEngine.ts';
import {
  mergeAdminUserDirectory,
  type AdminUsersStoreState,
  type UserActivityStoreState,
} from './adminUsersStore.ts';
import type { SelarPaymentStoreState } from './selarPayments.ts';
import type { CreditLedgerStoreState } from './creditLedger.ts';
import type { UserReputationBucket } from './reputationSync.ts';

export type CompletionActivityType = 'test' | 'case' | 'course';

export interface CompletionParticipantRecord {
  userId: string;
  schoolName?: string | null;
  completionCount: number;
  bestOrLatestScore: number;
}

export interface ComputeCompletionAnalyticsInput {
  activityType: CompletionActivityType;
  userId: string;
  score: number;
  userSchool?: string | null;
  participants: ReadonlyArray<CompletionParticipantRecord>;
}

export interface CompletionAnalyticsResult {
  activityType: CompletionActivityType;
  score: number;
  percentileHigherThan: number;
  topCompletionPercent: number;
  peerLabel: string;
  peerScope: 'school' | 'overall';
  cohortSize: number;
  completionCount: number;
  hasPeers: boolean;
  topCompletionLine: string;
  scoreComparisonLine: string;
}

function normalizeSchoolKey(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function clampScore(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function activityPluralLabel(type: CompletionActivityType): string {
  if (type === 'test') return 'test';
  if (type === 'case') return 'case study';
  return 'course';
}

export function computeCompletionAnalytics(
  input: ComputeCompletionAnalyticsInput,
): CompletionAnalyticsResult {
  const roundedScore = clampScore(input.score);
  const cleanUserId = input.userId.trim();
  const normalizedUserSchool = normalizeSchoolKey(input.userSchool);
  const displaySchoolName = typeof input.userSchool === 'string' && input.userSchool.trim()
    ? input.userSchool.trim()
    : '';

  // Deduplicate by userId and ensure current user's just-completed submission is counted
  const byUser = new Map<string, CompletionParticipantRecord>();
  for (const p of input.participants) {
    const pid = p.userId.trim();
    if (!pid) continue;
    const prev = byUser.get(pid);
    const nextScore = clampScore(p.bestOrLatestScore);
    const nextCount = Math.max(0, Math.floor(p.completionCount));
    if (!prev) {
      byUser.set(pid, {
        userId: pid,
        schoolName: p.schoolName ?? null,
        completionCount: nextCount,
        bestOrLatestScore: nextScore,
      });
    } else {
      byUser.set(pid, {
        userId: pid,
        schoolName: p.schoolName || prev.schoolName,
        completionCount: Math.max(prev.completionCount, nextCount),
        bestOrLatestScore: Math.max(prev.bestOrLatestScore, nextScore),
      });
    }
  }

  const existingSelf = byUser.get(cleanUserId);
  const selfCompletionCount = Math.max(1, existingSelf?.completionCount ?? 1);
  const resolvedSchoolDisplay = displaySchoolName || existingSelf?.schoolName?.trim() || '';
  const resolvedSchoolKey = normalizeSchoolKey(resolvedSchoolDisplay) || normalizedUserSchool;

  byUser.set(cleanUserId, {
    userId: cleanUserId,
    schoolName: resolvedSchoolDisplay || null,
    completionCount: selfCompletionCount,
    bestOrLatestScore: roundedScore,
  });

  const activeParticipants = Array.from(byUser.values()).filter((p) => p.completionCount > 0);
  const otherOverallPeers = activeParticipants.filter((p) => p.userId !== cleanUserId);

  // School cohort: use school scope only when at least 1 other peer from the same school has completed this activity
  const sameSchoolOtherPeers = resolvedSchoolKey
    ? otherOverallPeers.filter((p) => normalizeSchoolKey(p.schoolName) === resolvedSchoolKey)
    : [];

  const useSchoolScope = Boolean(resolvedSchoolDisplay && sameSchoolOtherPeers.length >= 1);
  const scorePeers = useSchoolScope ? sameSchoolOtherPeers : otherOverallPeers;
  const peerScope: 'school' | 'overall' = useSchoolScope ? 'school' : 'overall';
  const peerLabel = useSchoolScope ? resolvedSchoolDisplay : 'all participants';
  const cohortSize = scorePeers.length + 1;
  const hasPeers = scorePeers.length > 0;

  let percentileHigherThan = 100;
  if (hasPeers) {
    let strictlyLower = 0;
    let equalOther = 0;
    for (const peer of scorePeers) {
      if (peer.bestOrLatestScore < roundedScore) {
        strictlyLower += 1;
      } else if (peer.bestOrLatestScore === roundedScore) {
        equalOther += 1;
      }
    }
    const rawPct = Math.round(((strictlyLower + 0.5 * equalOther) / scorePeers.length) * 100);
    if (strictlyLower === scorePeers.length) {
      percentileHigherThan = 99;
    } else if (strictlyLower === 0 && equalOther === 0) {
      percentileHigherThan = 0;
    } else {
      percentileHigherThan = Math.max(1, Math.min(99, rawPct));
    }
  }

  // Top X% of completions across all active participants
  const totalActive = Math.max(1, activeParticipants.length);
  const strictlyMoreCompletions = activeParticipants.filter(
    (p) => p.userId !== cleanUserId && p.completionCount > selfCompletionCount,
  ).length;
  const rank = strictlyMoreCompletions + 1;
  const topCompletionPercent = Math.max(1, Math.min(100, Math.ceil((rank / totalActive) * 100)));

  const plural = activityPluralLabel(input.activityType);

  const topCompletionLine = hasPeers
    ? `You're in the top ${topCompletionPercent}% of ${plural} completions.`
    : `You're #1 on the ${plural} completion board.`;

  let scoreComparisonLine: string;
  if (!hasPeers) {
    scoreComparisonLine = `You scored ${roundedScore}% — setting the benchmark for ${peerLabel}!`;
  } else if (percentileHigherThan <= 0) {
    scoreComparisonLine = `You scored ${roundedScore}% — complete another ${plural} to climb past peers in ${peerLabel}!`;
  } else {
    scoreComparisonLine = `You scored ${roundedScore}%, that's higher than ${percentileHigherThan}% of ${peerLabel}.`;
  }

  return {
    activityType: input.activityType,
    score: roundedScore,
    percentileHigherThan,
    topCompletionPercent,
    peerLabel,
    peerScope,
    cohortSize,
    completionCount: selfCompletionCount,
    hasPeers,
    topCompletionLine,
    scoreComparisonLine,
  };
}

export function buildParticipantRecordsFromStores(params: {
  activityType: CompletionActivityType;
  adminUsersStore: AdminUsersStoreState;
  userActivityStore: UserActivityStoreState;
  casePoolStore: CasePoolStoreState;
  selarStore: SelarPaymentStoreState;
  creditLedgerStore: CreditLedgerStoreState;
  reputationStore: { buckets: Record<string, UserReputationBucket>; emailAliases?: Record<string, string> };
  itemId?: string | null;
}): CompletionParticipantRecord[] {
  const directory = mergeAdminUserDirectory({
    upstreamUsers: [],
    adminStore: params.adminUsersStore,
    userActivityStore: params.userActivityStore,
    casePoolStore: params.casePoolStore,
    selarStore: params.selarStore,
    creditLedger: params.creditLedgerStore,
    reputationStore: params.reputationStore.buckets,
  });

  const cleanItemId = params.itemId?.trim() || '';
  const records: CompletionParticipantRecord[] = [];

  for (const u of directory) {
    if (params.activityType === 'test') {
      const tests = u.testsCompleted ?? [];
      const count = tests.length;
      if (count === 0) continue;
      const matchingTest = cleanItemId
        ? tests.find((t) => t.testId === cleanItemId)
        : undefined;
      const bestOrLatestScore = matchingTest
        ? matchingTest.lastScore ?? matchingTest.bestScore
        : Math.round(
            tests.reduce((acc, t) => acc + (t.bestScore ?? t.lastScore ?? 0), 0) / tests.length,
          );
      records.push({
        userId: u.id,
        schoolName: u.school_name || null,
        completionCount: count,
        bestOrLatestScore,
      });
    } else if (params.activityType === 'case') {
      const userCaseMap = params.casePoolStore.userStates[u.id] ?? {};
      const solvedEntries = Object.entries(userCaseMap).filter(([, state]) => Boolean(state?.solved));
      const count = Math.max(solvedEntries.length, u.casesSolvedCount ?? 0);
      if (count === 0) continue;

      let score = 70;
      const matchedCase = cleanItemId ? userCaseMap[cleanItemId] : undefined;
      if (matchedCase?.attempts && matchedCase.attempts.length > 0) {
        score = matchedCase.attempts[0]?.score ?? 70;
      } else if (solvedEntries.length > 0) {
        const scores = solvedEntries
          .map(([, state]) => state.attempts?.[0]?.score)
          .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
        if (scores.length > 0) {
          score = Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
        }
      }

      records.push({
        userId: u.id,
        schoolName: u.school_name || null,
        completionCount: count,
        bestOrLatestScore: score,
      });
    } else {
      // course completions (either 100% subtopics completed OR quiz passed)
      const mods = u.modules ?? [];
      const completedMods = mods.filter(
        (m) => m.completionPercent >= 100 || m.quizPassed,
      );
      const count = completedMods.length;
      if (count === 0 && !mods.some((m) => typeof m.bestQuizScore === 'number')) continue;

      const matchingMod = cleanItemId
        ? mods.find((m) => m.moduleId === cleanItemId)
        : undefined;
      let score = 100;
      if (matchingMod) {
        score =
          typeof matchingMod.bestQuizScore === 'number'
            ? matchingMod.bestQuizScore
            : matchingMod.completionPercent;
      } else {
        const quizScores = mods
          .map((m) => m.bestQuizScore)
          .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
        if (quizScores.length > 0) {
          score = Math.round(quizScores.reduce((sum, s) => sum + s, 0) / quizScores.length);
        } else if (completedMods.length > 0) {
          score = 100;
        }
      }

      records.push({
        userId: u.id,
        schoolName: u.school_name || null,
        completionCount: Math.max(count, 1),
        bestOrLatestScore: score,
      });
    }
  }

  return records;
}
