import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CASE_UNLOCK_CREDIT_COST,
  CASE_UNSOLVED_VISIBLE_MS,
  buildSeededPoolCases,
  computeDeterministicCooldownMs,
  computeUserPoolStats,
  evaluateUserCaseVisibility,
  getLatestDailyDropBoundary,
  hasUserDrawnCase,
  pickRandomUnsolvedCaseFromPool,
  sanitizePoolCaseForUser,
  searchAvailablePoolCases,
  shuffleCasesRandomly,
  type PoolCaseEntry,
  type UserCaseVisibilityState,
} from './casePoolEngine.ts';

test('getLatestDailyDropBoundary distinguishes before vs after 10:00 AM GMT', () => {
  const before = getLatestDailyDropBoundary(new Date('2026-12-02T09:45:00.000Z'));
  assert.equal(before.isAfterTodayDrop, false);
  assert.equal(before.dateKey, '2026-12-01');
  assert.equal(before.nextDropAtIso, '2026-12-02T10:00:00.000Z');

  const after = getLatestDailyDropBoundary(new Date('2026-12-02T10:05:00.000Z'));
  assert.equal(after.isAfterTodayDrop, true);
  assert.equal(after.dateKey, '2026-12-02');
  assert.equal(after.latestDropAtIso, '2026-12-02T10:00:00.000Z');
  assert.equal(after.nextDropAtIso, '2026-12-03T10:00:00.000Z');
});

test('unsolved cases stay visible for 24h, disappear on cooldown, and reappear at varied times', () => {
  const userKey = 'student-1';
  const caseId = 'rx-case-seed-malaria-rdt';
  const startMs = Date.parse('2026-12-02T10:00:00.000Z');

  // Initial appearance
  const initial = evaluateUserCaseVisibility({
    userKey,
    caseId,
    releasedAtIso: '2026-12-01T10:00:00.000Z',
    nowMs: startMs,
  });
  assert.equal(initial.visible, true);
  assert.equal(initial.updatedState.cycle, 0);

  // At 23h 59m still visible
  const before24h = evaluateUserCaseVisibility({
    userKey,
    caseId,
    releasedAtIso: '2026-12-01T10:00:00.000Z',
    state: initial.updatedState,
    nowMs: startMs + CASE_UNSOLVED_VISIBLE_MS - 60_000,
  });
  assert.equal(before24h.visible, true);

  // At 24h + 5m -> disappears and schedules future reappearance
  const expired = evaluateUserCaseVisibility({
    userKey,
    caseId,
    releasedAtIso: '2026-12-01T10:00:00.000Z',
    state: initial.updatedState,
    nowMs: startMs + CASE_UNSOLVED_VISIBLE_MS + 5 * 60_000,
  });
  assert.equal(expired.visible, false);
  assert.ok(expired.reappearAtIso);

  const cooldownA = computeDeterministicCooldownMs(userKey, caseId, 0);
  const cooldownB = computeDeterministicCooldownMs(userKey, 'rx-case-seed-ors-zinc', 0);
  assert.notEqual(cooldownA, cooldownB);

  // After reappearAt -> becomes visible again in next cycle and preserves unlock status
  const unlockedState = { ...expired.updatedState, unlocked: true, unlockedAt: '2026-12-02T12:00:00.000Z' };
  const reappeared = evaluateUserCaseVisibility({
    userKey,
    caseId,
    releasedAtIso: '2026-12-01T10:00:00.000Z',
    state: unlockedState,
    nowMs: Date.parse(expired.reappearAtIso!) + 1000,
  });
  assert.equal(reappeared.visible, true);
  assert.equal(reappeared.updatedState.cycle, 1);
  assert.equal(reappeared.updatedState.unlocked, true);
});

test('solved cases never disappear after 24 hours', () => {
  const solvedState = {
    appearedAt: '2026-11-01T10:00:00.000Z',
    cycle: 0,
    unlocked: true,
    solved: true,
    solvedAt: '2026-11-01T12:00:00.000Z',
    attempts: [{ id: 'a1', score: 90 }],
  };
  const check = evaluateUserCaseVisibility({
    userKey: 'student-1',
    caseId: 'rx-case-1',
    releasedAtIso: '2026-11-01T10:00:00.000Z',
    state: solvedState,
    nowMs: Date.parse('2026-12-02T10:00:00.000Z'),
  });
  assert.equal(check.visible, true);
});

test('sanitizePoolCaseForUser strips vignette and answerKey until unlocked (5 credits)', () => {
  const [sample] = buildSeededPoolCases();
  const locked = sanitizePoolCaseForUser(sample, {
    unlocked: false,
    solved: false,
    isAdmin: false,
    attempts: [],
  });
  assert.equal(locked.isUnlocked, false);
  assert.equal(locked.unlockCost, CASE_UNLOCK_CREDIT_COST);
  assert.equal((locked as unknown as Record<string, unknown>).answerKey, undefined);
  assert.equal(locked.case.patient, undefined);
  assert.equal(locked.title, 'Locked Pharmacy Case Study');

  const unlockedUnsolved = sanitizePoolCaseForUser(sample, {
    unlocked: true,
    solved: false,
    isAdmin: false,
    attempts: [],
  });
  assert.equal(unlockedUnsolved.isUnlocked, true);
  assert.ok(unlockedUnsolved.case.patient);
  assert.equal(unlockedUnsolved.title, 'Blind Clinical Case Vignette');
  assert.deepEqual(unlockedUnsolved.citations, []);

  const solved = sanitizePoolCaseForUser(sample, {
    unlocked: true,
    solved: true,
    isAdmin: false,
    attempts: [{ id: 'a1', score: 92 }],
  });
  assert.equal(solved.isSolved, true);
  assert.equal(solved.title, sample.title);
  assert.ok((solved.citations?.length ?? 0) > 0);
});

test('searchAvailablePoolCases searches existing pool by difficulty & topic and shuffles randomly', () => {
  const pool = buildSeededPoolCases();
  const hardMatches = searchAvailablePoolCases(pool, { difficulty: 'hard' });
  assert.ok(hardMatches.length >= 2);
  assert.ok(hardMatches.every((c) => c.difficulty === 'hard'));

  const malariaMatches = searchAvailablePoolCases(pool, { difficulty: 'all', topic: 'malaria' });
  assert.equal(malariaMatches.length, 1);
  assert.equal(malariaMatches[0].id, 'rx-case-seed-malaria-rdt');

  // Deterministic reversed RNG confirms Fisher-Yates reorders items
  const shuffled = shuffleCasesRandomly([1, 2, 3, 4], () => 0);
  assert.deepEqual(shuffled, [2, 3, 4, 1]);
});

test('buildSeededPoolCases includes the 5 newly added medium community pharmacy case studies', () => {
  const pool = buildSeededPoolCases();
  const newMediumIds = [
    'rx-case-seed-gout-ckd',
    'rx-case-seed-pregnancy-uti',
    'rx-case-seed-diabetes-hypo',
    'rx-case-seed-paed-fever-dosing',
    'rx-case-seed-ocp-missed-ddi',
  ];

  for (const id of newMediumIds) {
    const found = pool.find((entry) => entry.id === id);
    assert.ok(found, `Missing medium case study ${id}`);
    assert.equal(found.difficulty, 'medium');
    assert.ok(found.case.patient && found.case.presentingComplaint);
    assert.ok(found.answerKey.expectedDiagnosis);
    assert.ok(found.answerKey.expectedTreatment.length >= 3);
  }
});

test('hasUserDrawnCase returns false for undrawn/legacy passive entries until user generates or unlocks', () => {
  assert.equal(hasUserDrawnCase(undefined), false);
  assert.equal(
    hasUserDrawnCase({
      appearedAt: '2026-12-01T10:00:00.000Z',
      cycle: 0,
      unlocked: false,
      solved: false,
      attempts: [],
    }),
    false,
  );
  assert.equal(
    hasUserDrawnCase({
      appearedAt: '2026-12-01T10:00:00.000Z',
      cycle: 0,
      drawn: true,
      unlocked: false,
      solved: false,
      attempts: [],
    }),
    true,
  );
  assert.equal(
    hasUserDrawnCase({
      appearedAt: '2026-12-01T10:00:00.000Z',
      cycle: 0,
      unlocked: true,
      solved: false,
      attempts: [],
    }),
    true,
  );
});

test('pickRandomUnsolvedCaseFromPool skips solved cases, prefers undrawn cases, and detects exhaustion', () => {
  const pool = buildSeededPoolCases();
  const userStateMap: Record<string, UserCaseVisibilityState> = {};

  // Brand-new user has 0 solved cases and is not exhausted
  const initialStats = computeUserPoolStats(pool, userStateMap);
  assert.equal(initialStats.solvedCount, 0);
  assert.equal(initialStats.remainingUnsolvedCount, pool.length);
  assert.equal(initialStats.allPoolCasesSolved, false);

  // Solve every case except one specific target case
  const remainingId = pool[pool.length - 1].id;
  for (const entry of pool) {
    if (entry.id !== remainingId) {
      userStateMap[entry.id] = {
        appearedAt: '2026-12-01T10:00:00.000Z',
        cycle: 0,
        drawn: true,
        unlocked: true,
        solved: true,
        solvedAt: '2026-12-01T12:00:00.000Z',
        attempts: [{ id: 'a', score: 85 }],
      };
    }
  }

  // Regardless of rng returning 0 (always picking first slot), algorithm skips all solved cases and finds the last unsolved one
  const foundOnlyRemaining = pickRandomUnsolvedCaseFromPool({
    pool,
    userStateMap,
    rng: () => 0,
  });
  assert.equal(foundOnlyRemaining.status, 'found');
  assert.equal(foundOnlyRemaining.entry?.id, remainingId);

  // If the remaining unsolved case was drawn earlier, it still gets returned as fallback instead of false exhaustion
  userStateMap[remainingId] = {
    appearedAt: '2026-12-01T10:00:00.000Z',
    cycle: 0,
    drawn: true,
    unlocked: false,
    solved: false,
    attempts: [],
  };
  const fallbackPick = pickRandomUnsolvedCaseFromPool({ pool, userStateMap, rng: () => 0 });
  assert.equal(fallbackPick.status, 'found');
  assert.equal(fallbackPick.entry?.id, remainingId);

  // Add a fresh undrawn unsolved case -> algorithm prefers fresh undrawn case over already-drawn unsolved case
  const extraCase = { ...pool[0], id: 'rx-case-fresh-undrawn' };
  const preferFresh = pickRandomUnsolvedCaseFromPool({
    pool: [extraCase, ...pool],
    userStateMap,
    rng: () => 0.99,
  });
  assert.equal(preferFresh.status, 'found');
  assert.equal(preferFresh.entry?.id, 'rx-case-fresh-undrawn');

  // Once every case in the pool is solved -> returns exhausted with next 10 AM GMT drop time
  userStateMap[remainingId].solved = true;
  const exhausted = pickRandomUnsolvedCaseFromPool({
    pool,
    userStateMap,
    now: new Date('2026-12-04T15:00:00.000Z'),
  });
  assert.equal(exhausted.status, 'exhausted');
  assert.equal(exhausted.entry, null);
  assert.equal(exhausted.stats.allPoolCasesSolved, true);
  assert.equal(exhausted.nextDailyDropAt, '2026-12-05T10:00:00.000Z');
});

test('pickRandomUnsolvedCaseFromPool distinguishes topic_no_match from pool exhaustion and runs fast at scale', () => {
  const basePool = buildSeededPoolCases();
  const topicMiss = pickRandomUnsolvedCaseFromPool({
    pool: basePool,
    userStateMap: {},
    topic: 'zxqvnonexistentkeyword',
  });
  assert.equal(topicMiss.status, 'topic_no_match');
  assert.equal(topicMiss.stats.allPoolCasesSolved, false);

  // 10,000-case stress benchmark: 9,999 solved, 1 unsolved -> must complete in well under 50ms
  const largePool: PoolCaseEntry[] = [];
  const largeState: Record<string, UserCaseVisibilityState> = {};
  for (let i = 0; i < 10_000; i += 1) {
    const id = `stress-case-${i}`;
    largePool.push({ ...basePool[0], id });
    if (i !== 7331) {
      largeState[id] = {
        appearedAt: '2026-12-01T10:00:00.000Z',
        cycle: 0,
        drawn: true,
        unlocked: true,
        solved: true,
        attempts: [],
      };
    }
  }
  const t0 = performance.now();
  const stressRes = pickRandomUnsolvedCaseFromPool({ pool: largePool, userStateMap: largeState });
  const elapsedMs = performance.now() - t0;
  assert.equal(stressRes.status, 'found');
  assert.equal(stressRes.entry?.id, 'stress-case-7331');
  assert.ok(elapsedMs < 50, `Expected <50ms, got ${elapsedMs.toFixed(2)}ms`);
});
