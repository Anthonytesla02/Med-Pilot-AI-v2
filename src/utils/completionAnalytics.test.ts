import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCompletionAnalytics } from './completionAnalytics.ts';

test('computes school-scoped score percentile and overall completion rank when school peers exist', () => {
  const result = computeCompletionAnalytics({
    activityType: 'test',
    userId: 'u-self',
    score: 88,
    userSchool: 'KNUST Faculty of Pharmacy',
    participants: [
      { userId: 'u-1', schoolName: 'KNUST Faculty of Pharmacy', completionCount: 2, bestOrLatestScore: 55 },
      { userId: 'u-2', schoolName: 'KNUST Faculty of Pharmacy', completionCount: 4, bestOrLatestScore: 70 },
      { userId: 'u-3', schoolName: 'KNUST Faculty of Pharmacy', completionCount: 1, bestOrLatestScore: 78 },
      { userId: 'u-4', schoolName: 'University of Ghana', completionCount: 10, bestOrLatestScore: 95 },
      { userId: 'u-self', schoolName: 'KNUST Faculty of Pharmacy', completionCount: 12, bestOrLatestScore: 88 },
    ],
  });

  assert.equal(result.peerScope, 'school');
  assert.equal(result.peerLabel, 'KNUST Faculty of Pharmacy');
  assert.equal(result.percentileHigherThan, 99);
  assert.equal(result.topCompletionPercent, 20); // rank 1 of 5 = top 20%
  assert.match(result.topCompletionLine, /top 20% of test completions/i);
  assert.match(
    result.scoreComparisonLine,
    /You scored 88%, that's higher than 99% of KNUST Faculty of Pharmacy\./,
  );
});

test('falls back to all participants when user has no same-school peers', () => {
  const result = computeCompletionAnalytics({
    activityType: 'case',
    userId: 'u-self',
    score: 80,
    userSchool: 'UHAS Ho',
    participants: [
      { userId: 'u-1', schoolName: 'KNUST', completionCount: 1, bestOrLatestScore: 40 },
      { userId: 'u-2', schoolName: 'UG', completionCount: 2, bestOrLatestScore: 60 },
      { userId: 'u-3', schoolName: 'UCC', completionCount: 3, bestOrLatestScore: 90 },
      { userId: 'u-4', schoolName: 'KNUST', completionCount: 4, bestOrLatestScore: 70 },
      { userId: 'u-self', schoolName: 'UHAS Ho', completionCount: 5, bestOrLatestScore: 80 },
    ],
  });

  assert.equal(result.peerScope, 'overall');
  assert.equal(result.peerLabel, 'all participants');
  assert.equal(result.percentileHigherThan, 75); // beats 3 of 4 other participants
  assert.match(
    result.scoreComparisonLine,
    /You scored 80%, that's higher than 75% of all participants\./,
  );
  assert.match(result.topCompletionLine, /top 20% of case study completions/i);
});

test('handles single first-ever participant gracefully without NaN', () => {
  const result = computeCompletionAnalytics({
    activityType: 'course',
    userId: 'solo',
    score: 100,
    userSchool: null,
    participants: [],
  });

  assert.equal(result.hasPeers, false);
  assert.equal(result.cohortSize, 1);
  assert.equal(result.percentileHigherThan, 100);
  assert.equal(result.topCompletionPercent, 100);
  assert.match(result.scoreComparisonLine, /You scored 100%/);
});
