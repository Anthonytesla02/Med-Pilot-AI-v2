import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPaymentRequiredFromError,
  normalizeAdminPracticeTestsList,
  normalizePracticeTestAttemptStart,
  normalizePracticeTestSubmitResponse,
  normalizePracticeTestsList,
  normalizeTestHistoryList,
  normalizeTestPurchaseResponse,
} from './practiceTestNormalizer';
import { calculatePracticeTestCreditCost } from './testPricing';

test('normalizeAdminPracticeTestsList handles snake_case and camelCase backend test payloads', () => {
  const list = normalizeAdminPracticeTestsList({
    tests: [
      {
        id: 'uuid-test-1',
        title: 'Fairfield Mock Paper 6',
        description: '50-question timed calculation mock',
        source_file_name: 'fairfield.md',
        difficulty: 'hard',
        is_paid: true,
        is_timed: true,
        time_limit_minutes: 45,
        is_published: true,
        question_count: 50,
        questions: [
          {
            id: 'q1',
            question_number: 1,
            prompt: 'Calculate 25% discount on GHC 800.',
            options: ['GHC 500', 'GHC 600', 'GHC 700', 'GHC 800'],
            correct_index: 1,
            rationale: '800 - 200 = 600.',
          },
          {
            id: 'q2',
            question: 'Which drug is an ACE inhibitor?',
            options: ['Losartan', 'Atenolol', 'Lisinopril', 'Amlodipine'],
            correctAnswer: 'C',
          },
        ],
      },
    ],
  });

  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'uuid-test-1');
  assert.equal(list[0].sourceFileName, 'fairfield.md');
  assert.equal(list[0].difficulty, 'hard');
  assert.equal(list[0].isPaid, true);
  assert.equal(list[0].creditCost, calculatePracticeTestCreditCost(50, 'hard'));
  assert.equal(list[0].isTimed, true);
  assert.equal(list[0].timeLimitMinutes, 45);
  assert.equal(list[0].isPublished, true);
  assert.equal(list[0].questionCount, 50);
  assert.equal(list[0].questions[0].correctIndex, 1);
  assert.equal(list[0].questions[0].explanation, '800 - 200 = 600.');
  assert.equal(list[0].questions[1].correctIndex, 2);
});

test('normalizePracticeTestsList normalizes paid ownership, pricing, and completion status', () => {
  const summaries = normalizePracticeTestsList(
    {
      tests: [
        {
          id: 'paid-locked',
          title: 'Paid Locked Test',
          difficulty: 'medium',
          is_paid: true,
          is_purchased: false,
          question_count: 40,
          is_timed: true,
          time_limit_minutes: 30,
          attempts: 0,
        },
        {
          id: 'paid-owned',
          title: 'Paid Purchased Test',
          difficulty: 'easy',
          isPaid: true,
          creditCost: 2,
          isPurchased: true,
          questionCount: 25,
          attempts: 2,
          best_score: 88,
          is_completed: true,
          completed_at: '2026-11-23T12:00:00Z',
        },
      ],
    },
    {
      'paid-locked': {
        attempts: 1,
        bestScore: 76,
        lastScore: 76,
        completedAt: '2026-11-23T10:00:00Z',
      },
    },
  );

  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].isPaid, true);
  assert.equal(summaries[0].isPurchased, false);
  assert.equal(summaries[0].creditCost, calculatePracticeTestCreditCost(40, 'medium'));
  assert.equal(summaries[0].isCompleted, true);
  assert.equal(summaries[0].bestScore, 76);

  assert.equal(summaries[1].isPaid, true);
  assert.equal(summaries[1].isPurchased, true);
  assert.equal(summaries[1].creditCost, 2);
  assert.equal(summaries[1].attempts, 2);
  assert.equal(summaries[1].bestScore, 88);
  assert.equal(summaries[1].completedAt, '2026-11-23T12:00:00Z');
});

test('normalizePracticeTestAttemptStart, submit, history, and purchase responses handle backend formats', () => {
  const attempt = normalizePracticeTestAttemptStart({
    attempt_id: 'att-99',
    started_at: '2026-11-23T11:00:00Z',
    expires_at: null,
    test: {
      id: 't-1',
      title: 'A4 Training',
      is_timed: false,
      question_count: 1,
    },
    questions: [
      {
        question_id: 'q-1',
        prompt: 'What is normal refrigeration range?',
        options: ['2-8C', '15-25C'],
        correct_index: 0,
        rationale: 'Cold chain standard is 2 to 8 degrees C.',
      },
    ],
  });

  assert.equal(attempt.attemptId, 'att-99');
  assert.equal(attempt.test?.id, 't-1');
  assert.equal(attempt.questions[0].id, 'q-1');
  assert.equal(attempt.questions[0].correctIndex, 0);
  assert.equal(attempt.questions[0].explanation, 'Cold chain standard is 2 to 8 degrees C.');

  const submit = normalizePracticeTestSubmitResponse({
    total: 1,
    correct: 1,
    score: 100,
    time_taken_seconds: 12,
    time_expired: false,
    results: [
      {
        question_id: 'q-1',
        correct_index: 0,
        is_correct: true,
        rationale: 'Cold chain standard is 2 to 8 degrees C.',
      },
    ],
  });

  assert.equal(submit.timeTakenSeconds, 12);
  assert.equal(submit.timeExpired, false);
  assert.equal(submit.results[0].questionId, 'q-1');
  assert.equal(submit.results[0].isCorrect, true);

  const purchase = normalizeTestPurchaseResponse({
    already_purchased: false,
    credits_spent: 5,
    credits: { available: 15, balance: 15 },
    test: { id: 't-paid', title: 'Paid Test', is_paid: true, is_purchased: true, question_count: 50 },
  });
  assert.equal(purchase.alreadyPurchased, false);
  assert.equal(purchase.creditsSpent, 5);
  assert.equal(purchase.remainingCredits, 15);
  assert.equal(purchase.test?.isPurchased, true);

  const history = normalizeTestHistoryList({
    results: [
      { id: 'h1', testId: 't-1', testTitle: 'A4 Training', score: 92, createdAt: '2026-11-23T12:00:00Z' },
    ],
  });
  assert.equal(history.length, 1);
  assert.equal(history[0].test_id, 't-1');
  assert.equal(history[0].score, 92);
});

test('extractPaymentRequiredFromError detects 402/403/code lock responses and extracts creditCost', () => {
  const err402 = extractPaymentRequiredFromError({
    status: 402,
    code: 'TEST_PAYMENT_REQUIRED',
    message: 'Unlock this test for 7 credits to continue.',
    details: {
      credit_cost: 7,
      test: { id: 'fairfield-1', title: 'Fairfield', is_paid: true, question_count: 50, difficulty: 'hard' },
    },
  });
  assert.equal(err402.isPaymentRequired, true);
  assert.equal(err402.creditCost, 7);
  assert.equal(err402.testSummary?.id, 'fairfield-1');

  const errMsgOnly = extractPaymentRequiredFromError({
    status: 403,
    code: 'FORBIDDEN',
    message: 'You must purchase this paid test (4 credits) before starting.',
  });
  assert.equal(errMsgOnly.isPaymentRequired, true);
  assert.equal(errMsgOnly.creditCost, 4);

  const errOther = extractPaymentRequiredFromError({
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'Database timeout',
  });
  assert.equal(errOther.isPaymentRequired, false);
});
