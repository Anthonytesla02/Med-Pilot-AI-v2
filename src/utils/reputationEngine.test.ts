import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReputationLeaderboard,
  calculateReputationScore,
  canClaimDailyStreak,
  computeNextStreakCount,
  formatLocalDateKey,
  formatStreakLocationRecord,
  getDailyStreakRewardPreview,
  resolveReputationTier,
} from './reputationEngine.ts';
import {
  claimDailyStreakCheckIn,
  clearReputationMemoryForTesting,
  getUserReputationSummary,
} from './streakAndReputationStore.ts';
import {
  clearPracticeTestsMemoryForTesting,
  listStoredPublishedTestSummaries,
  purchaseStoredPracticeTest,
  startStoredTestAttempt,
  submitStoredTestAttempt,
} from './practiceTestsStore.ts';

describe('reputationEngine & streakEngine', () => {
  afterEach(() => {
    clearReputationMemoryForTesting();
    clearPracticeTestsMemoryForTesting();
  });

  it('tracks consecutive calendar days, prevents duplicate same-day claims, and resets on gaps', () => {
    const day1 = new Date('2026-11-20T09:15:00');
    const day2 = new Date('2026-11-21T08:05:00');
    const day4 = new Date('2026-11-23T10:00:00');

    const k1 = formatLocalDateKey(day1);
    const k2 = formatLocalDateKey(day2);
    const k4 = formatLocalDateKey(day4);

    assert.equal(canClaimDailyStreak(null, day1), true);
    assert.equal(canClaimDailyStreak(k1, day1), false);
    assert.equal(canClaimDailyStreak(k1, day2), true);

    assert.equal(computeNextStreakCount(0, null, k1), 1);
    assert.equal(computeNextStreakCount(1, k1, k2), 2);
    assert.equal(computeNextStreakCount(2, k1, k4), 1);

    assert.deepEqual(getDailyStreakRewardPreview(1), {
      baseMerits: 1,
      milestoneBonus: 0,
      totalMerits: 1,
    });
    assert.deepEqual(getDailyStreakRewardPreview(3), {
      baseMerits: 1,
      milestoneBonus: 2,
      totalMerits: 3,
    });
    assert.deepEqual(getDailyStreakRewardPreview(7), {
      baseMerits: 1,
      milestoneBonus: 4,
      totalMerits: 5,
    });
  });

  it('claims daily streak with GPS coordinates + datetime and blocks double-claim on the same day', () => {
    const day1 = new Date('2026-11-20T10:30:00');
    const loc = formatStreakLocationRecord({
      source: 'gps',
      latitude: 5.6037,
      longitude: -0.187,
      accuracyMeters: 18,
      timezone: 'Africa/Accra',
      now: day1,
    });

    const first = claimDailyStreakCheckIn({
      userId: 'user-accra-1',
      location: loc,
      now: day1,
    });

    assert.equal(first.alreadyClaimed, false);
    assert.equal(first.meritsAwarded, 1);
    assert.equal(first.summary.streak.currentStreak, 1);
    assert.equal(first.summary.streak.claimedToday, true);
    assert.equal(first.summary.rareCredits, 1);
    assert.equal(first.summary.regularCredits, 0);
    assert.equal(first.summary.reputationScore, calculateReputationScore({
      rareCredits: 1,
      regularCredits: 0,
      longestStreak: 1,
    }));
    assert.ok(first.summary.streak.lastLocation?.locationLabel.includes('5.604'));

    const duplicate = claimDailyStreakCheckIn({
      userId: 'user-accra-1',
      location: loc,
      now: new Date('2026-11-20T22:45:00'),
    });
    assert.equal(duplicate.alreadyClaimed, true);
    assert.equal(duplicate.meritsAwarded, 0);
    assert.equal(duplicate.summary.rareCredits, 1);

    // Next day consecutive claim
    const day2 = new Date('2026-11-21T07:00:00');
    const second = claimDailyStreakCheckIn({
      userId: 'user-accra-1',
      location: formatStreakLocationRecord({
        source: 'gps',
        latitude: 5.6037,
        longitude: -0.187,
        timezone: 'Africa/Accra',
        now: day2,
      }),
      now: day2,
    });
    assert.equal(second.alreadyClaimed, false);
    assert.equal(second.summary.streak.currentStreak, 2);
    assert.equal(second.summary.rareCredits, 2);
  });

  it('marks submitted tests as Completed per user and distinguishes Paid Rare Merits vs Free Study Marks', () => {
    const userA = 'learner-alpha';
    const userB = 'learner-beta';

    // 1. Free test completion -> marks completed + earns Study Marks (not Rare Merits)
    const freeAttempt = startStoredTestAttempt('a4-pharmacy-training-questions-1', userA);
    assert.ok(freeAttempt);
    const freeSubmission = submitStoredTestAttempt(
      freeAttempt.attemptId,
      freeAttempt.questions.map((q) => ({
        questionId: q.id,
        selectedIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
      })),
    );

    assert.equal(freeSubmission.rewardsEarned?.earnedCurrency, 'study_mark');
    assert.ok((freeSubmission.rewardsEarned?.earnedAmount ?? 0) >= 3);

    const summariesA = listStoredPublishedTestSummaries(userA);
    const a4ForA = summariesA.find((t) => t.id === 'a4-pharmacy-training-questions-1');
    assert.equal(a4ForA?.isCompleted, true);
    assert.equal(a4ForA?.attempts, 1);

    // User B still sees A4 as uncompleted
    const summariesB = listStoredPublishedTestSummaries(userB);
    const a4ForB = summariesB.find((t) => t.id === 'a4-pharmacy-training-questions-1');
    assert.equal(a4ForB?.isCompleted, false);

    // 2. Paid test (Fairfield) -> unlock then complete first attempt earns base Clinical Merits
    purchaseStoredPracticeTest({
      testId: 'fairfield-college-mock-paper-6',
      userId: userA,
      availableCredits: 20,
    });
    const paidAttempt = startStoredTestAttempt('fairfield-college-mock-paper-6', userA);
    assert.ok(paidAttempt);

    const paidSubmission = submitStoredTestAttempt(
      paidAttempt.attemptId,
      paidAttempt.questions.map((q) => ({ questionId: q.id, selectedIndex: 0 })),
    );
    assert.equal(paidSubmission.rewardsEarned?.earnedCurrency, 'clinical_merit');
    assert.ok((paidSubmission.rewardsEarned?.earnedAmount ?? 0) >= 4);

    // Repeat completion without passing mastery (>=75%) should not farm duplicate completion Merits
    const paidAttempt2 = startStoredTestAttempt('fairfield-college-mock-paper-6', userA);
    assert.ok(paidAttempt2);
    const paidRepeat = submitStoredTestAttempt(
      paidAttempt2.attemptId,
      paidAttempt2.questions.map((q) => ({ questionId: q.id, selectedIndex: -1 })),
    );
    assert.equal(paidRepeat.rewardsEarned?.earnedAmount, 0);

    const repSummaryA = getUserReputationSummary(userA);
    assert.ok(repSummaryA.rareCredits >= 4);
    assert.ok(repSummaryA.regularCredits >= 3);
    assert.ok(repSummaryA.reputationScore >= 100);
    assert.equal(
      resolveReputationTier(repSummaryA.reputationScore).tierLabel,
      repSummaryA.reputationTier,
    );
  });

  it('ranks leaderboard by Reputation Score powered by Rare Clinical Merits and streaks', () => {
    const loc = formatStreakLocationRecord({
      source: 'gps',
      latitude: 5.6037,
      longitude: -0.187,
      timezone: 'Africa/Accra',
    });
    claimDailyStreakCheckIn({ userId: 'rep-leader-user', location: loc });
    const summary = getUserReputationSummary('rep-leader-user');

    const ranked = buildReputationLeaderboard({
      remoteEntries: [
        { rank: 1, display_name: 'Kofi Mensah', school: 'Origin College', points: 20 },
        { rank: 2, display_name: 'Ama Boateng', school: 'Pharma Trust', points: 450 },
      ],
      profile: {
        id: 'rep-leader-user',
        email: 'kwame@example.com',
        fullName: 'Kwame Osei',
        role: 'student',
        roles: ['student'],
        isAdmin: false,
        schoolName: 'Senes College',
        credits: 10,
      },
      reputation: summary,
      limit: 10,
    });

    assert.equal(ranked.length, 3);
    assert.equal(ranked[0].display_name, 'Ama Boateng');
    assert.equal(ranked[1].display_name, 'Kwame Osei');
    assert.equal(ranked[1].isCurrentUser, true);
    assert.equal(ranked[1].rareCredits, 1);
    assert.equal(ranked[1].streakDays, 1);
    assert.equal(ranked[2].display_name, 'Kofi Mensah');
  });

  it('never wipes higher remote leaderboard points or streak days when local reputation is 0', () => {
    const emptyLocal = getUserReputationSummary('fresh-device-user');
    assert.equal(emptyLocal.reputationScore, 0);

    const ranked = buildReputationLeaderboard({
      remoteEntries: [
        { rank: 1, display_name: 'Anthony Tesla', school: 'Origin College', points: 240, streakDays: 6 },
        { rank: 2, display_name: 'Ama Boateng', school: 'Pharma Trust', points: 180, streakDays: 3 },
      ],
      profile: {
        id: 'fresh-device-user',
        email: 'anthonyteslajnr@gmail.com',
        fullName: 'Anthony Tesla',
        role: 'student',
        roles: ['student'],
        isAdmin: false,
        schoolName: 'Origin College',
        credits: 15,
      },
      reputation: emptyLocal,
      limit: 10,
    });

    const selfEntry = ranked.find((e) => e.isCurrentUser);
    assert.ok(selfEntry);
    assert.equal(selfEntry?.rank, 1);
    assert.equal(selfEntry?.reputationScore, 240);
    assert.equal(selfEntry?.streakDays, 6);
  });
});
