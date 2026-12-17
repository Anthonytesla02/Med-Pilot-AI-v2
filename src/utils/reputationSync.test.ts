import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateReputationScore,
  computeNextStreakCount,
  formatLocalDateKey,
} from './reputationEngine.ts';
import {
  createEmptyReputationBucket,
  isReputationBucketEmpty,
  mergeReputationBuckets,
  recoverReputationFromRemote,
  type UserReputationBucket,
} from './reputationSync.ts';

describe('reputationSync — lossless merge & remote recovery', () => {
  it('identifies empty buckets accurately and never lets an empty bucket overwrite populated progress', () => {
    const empty = createEmptyReputationBucket();
    assert.equal(isReputationBucketEmpty(empty), true);

    const populated: UserReputationBucket = {
      ...createEmptyReputationBucket(),
      rareCredits: 8,
      regularCredits: 6,
      currentStreak: 5,
      longestStreak: 5,
      lastClaimDateKey: '2026-11-28',
      lastClaimAt: '2026-11-28T09:30:00.000Z',
      totalCheckIns: 5,
      ledger: [
        {
          id: 'rep-streak-5',
          currency: 'clinical_merit',
          amount: 1,
          reputationDelta: 40,
          source: 'daily_streak',
          description: 'Day 5 check-in',
          createdAt: '2026-11-28T09:30:00.000Z',
        },
      ],
      paidRewardClaims: { 'fairfield-6': { completion: true, mastery: true } },
      freeRewardClaims: { 'a4-1': { lastRewardDateKey: '2026-11-27' } },
    };
    assert.equal(isReputationBucketEmpty(populated), false);

    // Empty primary + populated secondary -> preserves all progress
    const mergedA = mergeReputationBuckets(empty, populated);
    assert.equal(mergedA.rareCredits, 8);
    assert.equal(mergedA.regularCredits, 6);
    assert.equal(mergedA.currentStreak, 5);
    assert.equal(mergedA.longestStreak, 5);
    assert.equal(mergedA.lastClaimDateKey, '2026-11-28');
    assert.equal(mergedA.totalCheckIns, 5);
    assert.equal(mergedA.ledger.length, 1);
    assert.deepEqual(mergedA.paidRewardClaims, populated.paidRewardClaims);
    assert.deepEqual(mergedA.freeRewardClaims, populated.freeRewardClaims);

    // Populated primary + empty secondary -> preserves all progress
    const mergedB = mergeReputationBuckets(populated, empty);
    assert.equal(mergedB.rareCredits, 8);
    assert.equal(mergedB.currentStreak, 5);
    assert.equal(mergedB.lastClaimDateKey, '2026-11-28');
  });

  it('prefers the newer claim date for currentStreak while monotonically taking max merits and longestStreak', () => {
    const olderBucket: UserReputationBucket = {
      ...createEmptyReputationBucket(),
      rareCredits: 4,
      regularCredits: 10,
      currentStreak: 3,
      longestStreak: 7,
      lastClaimDateKey: '2026-11-27',
      lastClaimAt: '2026-11-27T08:00:00.000Z',
      totalCheckIns: 10,
    };

    const newerBucket: UserReputationBucket = {
      ...createEmptyReputationBucket(),
      rareCredits: 6,
      regularCredits: 3,
      currentStreak: 4,
      longestStreak: 4,
      lastClaimDateKey: '2026-11-28',
      lastClaimAt: '2026-11-28T10:00:00.000Z',
      totalCheckIns: 4,
    };

    const merged = mergeReputationBuckets(olderBucket, newerBucket);
    assert.equal(merged.rareCredits, 6);
    assert.equal(merged.regularCredits, 10);
    assert.equal(merged.currentStreak, 4);
    assert.equal(merged.longestStreak, 7);
    assert.equal(merged.lastClaimDateKey, '2026-11-28');
    assert.equal(merged.totalCheckIns, 10);
  });

  it('recovers points and streak continuity from remote leaderboard + test history when local storage was wiped', () => {
    const now = new Date('2026-11-29T10:00:00');
    const empty = createEmptyReputationBucket();

    const { bucket, recovered } = recoverReputationFromRemote({
      bucket: empty,
      profile: {
        id: 'user-anthony',
        email: 'anthonyteslajnr@gmail.com',
        fullName: 'Anthony Tesla',
        displayName: 'Anthony Tesla',
        role: 'student',
        roles: ['student'],
        isAdmin: false,
        schoolName: 'Origin College',
        credits: 20,
      },
      leaderboard: [
        {
          rank: 2,
          display_name: 'Anthony Tesla',
          points: 205,
          streakDays: 4,
        },
      ],
      testHistory: [
        {
          id: 'hist-1',
          test_id: 'a4-pharmacy-training-questions-1',
          test_title: 'A4 Pharmacy Training Questions',
          score: 85,
          total: 50,
          created_at: '2026-11-26T12:00:00.000Z',
        },
      ],
      now,
    });

    assert.equal(recovered, true);
    assert.equal(bucket.currentStreak, 4);
    assert.equal(bucket.longestStreak, 4);
    assert.ok(bucket.rareCredits >= 5);

    const restoredScore = calculateReputationScore({
      rareCredits: bucket.rareCredits,
      regularCredits: bucket.regularCredits,
      longestStreak: bucket.longestStreak,
    });
    assert.ok(restoredScore >= 205);

    // Crucial: recovering a 4-day streak continues to Day 5 today instead of resetting to Day 1
    const todayKey = formatLocalDateKey(now);
    assert.equal(
      computeNextStreakCount(bucket.currentStreak, bucket.lastClaimDateKey, todayKey),
      5,
    );

    // Re-running recovery is idempotent (no duplicate points)
    const secondPass = recoverReputationFromRemote({
      bucket,
      profile: {
        id: 'user-anthony',
        email: 'anthonyteslajnr@gmail.com',
        fullName: 'Anthony Tesla',
        displayName: 'Anthony Tesla',
        role: 'student',
        roles: ['student'],
        isAdmin: false,
        schoolName: 'Origin College',
        credits: 20,
      },
      leaderboard: [{ rank: 2, display_name: 'Anthony Tesla', points: 205, streakDays: 4 }],
      testHistory: [
        {
          id: 'hist-1',
          test_id: 'a4-pharmacy-training-questions-1',
          test_title: 'A4 Pharmacy Training Questions',
          score: 85,
          total: 50,
          created_at: '2026-11-26T12:00:00.000Z',
        },
      ],
      now,
    });
    assert.equal(secondPass.recovered, false);
    assert.equal(secondPass.bucket.rareCredits, bucket.rareCredits);
    assert.equal(secondPass.bucket.regularCredits, bucket.regularCredits);
  });

  it('honors a newer adminOverrideAt adjustment even when local values are higher', () => {
    const staleLocal: UserReputationBucket = {
      ...createEmptyReputationBucket(),
      rareCredits: 12,
      regularCredits: 20,
      currentStreak: 9,
      longestStreak: 9,
      lastClaimDateKey: '2026-12-01',
    };

    const adminAdjusted: UserReputationBucket = {
      ...createEmptyReputationBucket(),
      rareCredits: 2,
      regularCredits: 4,
      currentStreak: 3,
      longestStreak: 3,
      adminOverrideAt: '2026-12-03T01:00:00.000Z',
    };

    const merged = mergeReputationBuckets(staleLocal, adminAdjusted);
    assert.equal(merged.rareCredits, 2);
    assert.equal(merged.regularCredits, 4);
    assert.equal(merged.currentStreak, 3);
    assert.equal(merged.longestStreak, 3);
    assert.equal(merged.adminOverrideAt, '2026-12-03T01:00:00.000Z');
  });
});
