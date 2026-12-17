import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildComprehensiveAdminAnalytics,
  createEmptyAnalyticsLedgerStore,
  hydrateAnalyticsLedgerFromPostHogEvents,
  normalizeAnalyticsLedgerStore,
  purgeUserFromAnalyticsLedger,
  recordAnalyticsEvent,
} from './adminAnalyticsEngine.ts';
import { createEmptyUserActivityStore, mergeUserActivityBucket } from './adminUsersStore.ts';
import { createEmptyCreditLedgerStore } from './creditLedger.ts';
import { resolvePostHogConfig } from './posthogClient.ts';
import { createEmptySelarStore } from './selarPayments.ts';
import type { CasePoolStoreState } from './casePoolEngine.ts';
import type { AdminUserRecord } from '../types/medpilot.ts';

test('recordAnalyticsEvent tracks tried, completed, passed, and gradings without duplicates', () => {
  let store = createEmptyAnalyticsLedgerStore();

  const started = recordAnalyticsEvent(store, {
    id: 'evt-start-1',
    event: 'test_started',
    userId: 'user-1',
    userEmail: 'kwame@example.com',
    userName: 'Kwame Mensah',
    timestamp: '2026-12-05T10:00:00.000Z',
    properties: { testId: 'test-malaria', testTitle: 'Malaria Guidelines MCQ' },
  });
  store = started.store;

  const completed = recordAnalyticsEvent(store, {
    id: 'evt-comp-1',
    event: 'test_completed',
    userId: 'user-1',
    userEmail: 'kwame@example.com',
    userName: 'Kwame Mensah',
    timestamp: '2026-12-05T10:12:00.000Z',
    properties: {
      attemptId: 'att-1',
      testId: 'test-malaria',
      testTitle: 'Malaria Guidelines MCQ',
      difficulty: 'medium',
      score: 84,
      correct: 42,
      total: 50,
      passed: true,
      timeTakenSeconds: 480,
    },
  });
  store = completed.store;

  // Duplicate event id is ignored
  const dup = recordAnalyticsEvent(store, {
    id: 'evt-comp-1',
    event: 'test_completed',
    userId: 'user-1',
    timestamp: '2026-12-05T10:12:00.000Z',
    properties: { attemptId: 'att-1', testId: 'test-malaria', score: 84 },
  });
  assert.equal(dup.deduped, true);

  const mq = recordAnalyticsEvent(dup.store, {
    id: 'evt-mq-1',
    event: 'module_quiz_submitted',
    userId: 'user-1',
    timestamp: '2026-12-05T10:30:00.000Z',
    properties: {
      attemptId: 'mq-1',
      moduleId: 'mod-1',
      moduleTitle: 'Differential Diagnosis',
      score: 90,
      correctCount: 9,
      totalQuestions: 10,
      passed: true,
      attemptNumber: 1,
    },
  });
  store = mq.store;

  const dq = recordAnalyticsEvent(store, {
    id: 'evt-dq-1',
    event: 'drug_quiz_completed',
    userId: 'user-1',
    timestamp: '2026-12-05T11:00:00.000Z',
    properties: {
      attemptId: 'dq-1',
      category: 'Antimalarials',
      score: 60,
      correct: 6,
      total: 10,
      passed: false,
    },
  });
  store = dq.store;

  const normalized = normalizeAnalyticsLedgerStore(JSON.parse(JSON.stringify(store)));
  const bucket = normalized.userBuckets['user-1'];
  assert.ok(bucket);
  assert.equal(bucket.testAttempts.length, 1);
  assert.equal(bucket.testAttempts[0].score, 84);
  assert.equal(bucket.testAttempts[0].passed, true);
  assert.equal(bucket.moduleQuizAttempts.length, 1);
  assert.equal(bucket.drugQuizzes.length, 1);
  assert.equal(bucket.drugQuizzes[0].passed, false);
});

test('buildComprehensiveAdminAnalytics aggregates cases, tests, modules, drugs, and credits accurately', () => {
  let ledger = createEmptyAnalyticsLedgerStore();
  ledger = recordAnalyticsEvent(ledger, {
    id: 'e1',
    event: 'test_completed',
    userId: 'u1',
    userEmail: 'ama@example.com',
    timestamp: '2026-12-05T12:00:00.000Z',
    properties: {
      attemptId: 'a1',
      testId: 't1',
      testTitle: 'STG Cardiology Test',
      difficulty: 'hard',
      score: 80,
      correct: 16,
      total: 20,
    },
  }).store;

  ledger = recordAnalyticsEvent(ledger, {
    id: 'e2',
    event: 'case_drawn',
    userId: 'u1',
    timestamp: '2026-12-05T12:10:00.000Z',
    properties: { caseId: 'c1', caseTitle: 'Swollen Cheek', topic: 'Acute Bacterial Sialadenitis' },
  }).store;

  ledger = recordAnalyticsEvent(ledger, {
    id: 'e3',
    event: 'drug_quiz_completed',
    userId: 'u1',
    timestamp: '2026-12-05T12:20:00.000Z',
    properties: { attemptId: 'dq1', category: 'Antibiotics', score: 90, correct: 9, total: 10 },
  }).store;

  let activity = createEmptyUserActivityStore();
  activity = mergeUserActivityBucket(activity, {
    userId: 'u1',
    email: 'ama@example.com',
    modules: [
      {
        moduleId: 'm1',
        moduleTitle: 'Infectious Diseases',
        completedSubtopics: 10,
        subtopicCount: 10,
        completionPercent: 100,
        bestQuizScore: 88,
        quizPassed: true,
        isPurchased: true,
      },
    ],
    testsCompleted: [
      {
        testId: 't1',
        testTitle: 'STG Cardiology Test',
        attempts: 1,
        bestScore: 80,
        lastScore: 80,
        completedAt: '2026-12-05T12:00:00.000Z',
      },
    ],
  });

  const casePoolStore: CasePoolStoreState = {
    pool: [
      {
        id: 'c1',
        difficulty: 'medium',
        topic: 'Acute Bacterial Sialadenitis',
        title: 'Tender Parotid Swelling',
        case: { presentingComplaint: 'Swollen jaw' },
        citations: [],
        created_at: '2026-12-04T10:00:00.000Z',
        releasedAt: '2026-12-04T10:00:00.000Z',
        createdBy: 'admin',
        createdByUserId: 'admin-1',
        answerKey: {
          expectedDiagnosis: 'Acute Bacterial Sialadenitis',
          expectedDisposition: 'Antibiotic + hydration + sialogogues',
          expectedTreatment: ['Amoxicillin-clavulanate 625mg'],
          keyReasoningPoints: ['Parotid swelling'],
        },
      },
    ],
    userStates: {
      u1: {
        c1: {
          appearedAt: '2026-12-05T12:10:00.000Z',
          cycle: 0,
          drawn: true,
          drawnAt: '2026-12-05T12:10:00.000Z',
          unlocked: true,
          unlockedAt: '2026-12-05T12:11:00.000Z',
          solved: true,
          solvedAt: '2026-12-05T12:18:00.000Z',
          attempts: [
            {
              id: 'cg-1',
              diagnosis: 'Tonsillitis',
              treatment: 'Amoxicillin-clavulanate 625mg',
              score: 30,
              diagnosis_correct: false,
              diagnosis_score: 0,
              treatment_score: 60,
              created_at: '2026-12-05T12:18:00.000Z',
              grading: {
                score: 30,
                diagnosisCorrect: false,
                diagnosisScore: 0,
                treatmentScore: 60,
                expectedDiagnosis: 'Acute Bacterial Sialadenitis',
                expectedTreatment: ['Amoxicillin-clavulanate 625mg'],
                correctPoints: ['Antibiotic choice'],
                missingPoints: ['Sialogogues'],
                corrections: [],
                explanation: 'Different gland involved.',
              },
            },
          ],
        },
      },
    },
    emailAliases: {},
    lastDailyDropDateKey: null,
    lastDailyDropAt: null,
  };

  const users: AdminUserRecord[] = [
    {
      id: 'u1',
      email: 'ama@example.com',
      full_name: 'Ama Boateng',
      school_name: 'Origin College',
      roles: ['student'],
      credits: 15,
      modules: Object.values(activity.users['u1'].modules),
      testsCompleted: Object.values(activity.users['u1'].testsCompleted),
      casesSolvedCount: 1,
      casesUnlockedCount: 1,
      modulesCompletedCount: 1,
      testsCompletedCount: 1,
    },
  ];

  let creditLedger = createEmptyCreditLedgerStore();
  creditLedger = {
    ...creditLedger,
    spends: [
      {
        id: 'sp-1',
        userId: 'u1',
        type: 'case_unlock',
        amount: 5,
        caseId: 'c1',
        description: 'Unlock case',
        createdAt: '2026-12-05T12:11:00.000Z',
      },
    ],
  };

  const result = buildComprehensiveAdminAnalytics({
    users,
    userActivityStore: activity,
    casePoolStore,
    analyticsLedger: ledger,
    creditLedger,
    selarStore: createEmptySelarStore(),
    posthogConfig: resolvePostHogConfig({} as NodeJS.ProcessEnv),
    posthogDeliveryStats: {
      capturedSinceBoot: 0,
      failedSinceBoot: 0,
      lastCaptureAt: null,
      lastCaptureError: null,
    },
    nowMs: Date.parse('2026-12-06T00:00:00.000Z'),
  });

  assert.equal(result.overview.totalUsers, 1);
  assert.equal(result.overview.activeLearners, 1);
  assert.equal(result.overview.cases.triedCount, 1);
  assert.equal(result.overview.cases.unlockedCount, 1);
  assert.equal(result.overview.cases.solvedCount, 1);
  assert.equal(result.overview.cases.passedCount, 0);
  assert.equal(result.overview.cases.failedCount, 1);
  assert.equal(result.overview.cases.avgScore, 30);
  assert.equal(result.overview.cases.avgDiagnosisScore, 0);
  assert.equal(result.overview.cases.avgTreatmentScore, 60);

  assert.equal(result.overview.tests.triedCount, 1);
  assert.equal(result.overview.tests.completedCount, 1);
  assert.equal(result.overview.tests.passedCount, 1);
  assert.equal(result.overview.tests.avgScore, 80);

  assert.equal(result.overview.modules.completedCount, 1);
  assert.equal(result.overview.modules.quizPassedCount, 1);
  assert.equal(result.overview.drugs.quizzesCount, 1);
  assert.equal(result.overview.drugs.avgScore, 90);
  assert.equal(result.overview.credits.totalServerSpent, 5);

  assert.equal(result.recentGradings.length, 3);
  assert.equal(result.conditionPerformance.length, 1);
  assert.equal(result.conditionPerformance[0].topic, 'Acute Bacterial Sialadenitis');
});

test('hydrateAnalyticsLedgerFromPostHogEvents restores events cleanly and purgeUserFromAnalyticsLedger removes deleted accounts', () => {
  let ledger = createEmptyAnalyticsLedgerStore();
  const hydrated = hydrateAnalyticsLedgerFromPostHogEvents(
    ledger,
    [
      {
        id: 'ph-uuid-1',
        event: 'test_completed',
        distinctId: 'u-restored',
        userEmail: 'restored@example.com',
        timestamp: '2026-12-05T09:00:00.000Z',
        properties: {
          attemptId: 'att-ph-1',
          testId: 'test-1',
          testTitle: 'Restored Test',
          score: 76,
          correct: 38,
          total: 50,
          userEmail: 'restored@example.com',
        },
      },
    ],
    { 'restored@example.com': 'u-restored' },
  );

  assert.equal(hydrated.hydratedCount, 1);
  assert.equal(hydrated.store.userBuckets['u-restored'].testAttempts.length, 1);

  const purged = purgeUserFromAnalyticsLedger(hydrated.store, 'u-restored', 'restored@example.com');
  assert.equal(purged.removed, true);
  assert.equal(purged.store.userBuckets['u-restored'], undefined);
  assert.equal(purged.store.events.length, 0);
});

test('resolvePostHogConfig rejects unsafe localhost/private SSRF hosts and keeps secrets safe', () => {
  const unsafe = resolvePostHogConfig({
    POSTHOG_API_KEY: 'phc_test_123',
    POSTHOG_HOST: 'http://169.254.169.254',
    POSTHOG_PROJECT_ID: '12345',
    POSTHOG_PERSONAL_API_KEY: 'phx_secret',
  } as unknown as NodeJS.ProcessEnv);

  assert.equal(unsafe.captureHost, 'https://us.i.posthog.com');
  assert.equal(unsafe.apiHost, 'https://us.posthog.com');
  assert.equal(unsafe.captureConfigured, true);
  assert.equal(unsafe.queryConfigured, true);
});

test('resolvePostHogConfig strips outer quotes, supports env aliases, and flags swapped phx/phc keys', () => {
  const aliased = resolvePostHogConfig({
    VITE_POSTHOG_KEY: '  "phc_alias_999"  ',
    VITE_POSTHOG_HOST: "'https://eu.i.posthog.com'",
    POSTHOG_PROJECT_ID: '"54321"',
    POSTHOG_PERSONAL_API_KEY: '"phx_personal_999"',
  } as unknown as NodeJS.ProcessEnv);

  assert.equal(aliased.apiKey, 'phc_alias_999');
  assert.equal(aliased.captureHost, 'https://eu.i.posthog.com');
  assert.equal(aliased.apiHost, 'https://eu.posthog.com');
  assert.equal(aliased.projectId, '54321');
  assert.equal(aliased.personalApiKey, 'phx_personal_999');
  assert.equal(aliased.captureKeyHint, null);
  assert.equal(aliased.queryKeyHint, null);

  const swapped = resolvePostHogConfig({
    POSTHOG_API_KEY: 'phx_wrong_slot',
    POSTHOG_PROJECT_ID: '123',
    POSTHOG_PERSONAL_API_KEY: 'phc_wrong_slot',
  } as unknown as NodeJS.ProcessEnv);

  assert.ok(swapped.captureKeyHint?.includes('phc_*'));
  assert.ok(swapped.queryKeyHint?.includes('phx_*'));
});
