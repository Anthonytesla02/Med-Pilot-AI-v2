import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePracticeTestCreditCost,
  normalizeTestDifficulty,
  resolveEffectiveTestCreditCost,
} from './testPricing';
import {
  PracticeTestPaymentRequiredError,
  applyLocalCreditDeduction,
  clearPracticeTestsMemoryForTesting,
  hasUserPurchasedTest,
  listLocalCreditTransactions,
  listStoredPublishedTestSummaries,
  purchaseStoredPracticeTest,
  saveNewStoredPracticeTest,
  startStoredTestAttempt,
  submitStoredTestAttempt,
  updateStoredPracticeTest,
} from './practiceTestsStore';
import { A4_TEST_ID } from './a4PharmacyTestSeed';

test('calculatePracticeTestCreditCost scales strictly with difficulty and question count', () => {
  for (const count of [1, 10, 20, 25, 45, 69, 90]) {
    const easy = calculatePracticeTestCreditCost(count, 'easy');
    const med = calculatePracticeTestCreditCost(count, 'medium');
    const hard = calculatePracticeTestCreditCost(count, 'hard');
    assert.ok(easy >= 1, `easy cost should be >= 1 for ${count} Qs`);
    assert.ok(
      easy < med && med < hard,
      `expected easy (${easy}) < medium (${med}) < hard (${hard}) for ${count} Qs`,
    );
  }

  // Monotonic growth across question counts
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    const c10 = calculatePracticeTestCreditCost(10, difficulty);
    const c25 = calculatePracticeTestCreditCost(25, difficulty);
    const c50 = calculatePracticeTestCreditCost(50, difficulty);
    const c69 = calculatePracticeTestCreditCost(69, difficulty);
    assert.ok(c10 <= c25 && c25 <= c50 && c50 <= c69);
  }

  assert.equal(normalizeTestDifficulty('unknown'), 'medium');
  assert.equal(resolveEffectiveTestCreditCost({ isPaid: false, explicitCreditCost: 12, questionCount: 69, difficulty: 'hard' }), 0);
  assert.equal(
    resolveEffectiveTestCreditCost({ isPaid: true, questionCount: 69, difficulty: 'hard' }),
    calculatePracticeTestCreditCost(69, 'hard'),
  );
  assert.equal(
    resolveEffectiveTestCreditCost({ isPaid: true, explicitCreditCost: 15, questionCount: 20, difficulty: 'easy' }),
    15,
  );
});

test('saveNewStoredPracticeTest preserves explicit admin creditCost override when provided', () => {
  clearPracticeTestsMemoryForTesting();
  const customPriced = saveNewStoredPracticeTest({
    title: 'AI Generated Custom Credits Exam',
    difficulty: 'hard',
    isPaid: true,
    creditCost: 18,
    isTimed: true,
    timeLimitMinutes: 35,
    isPublished: true,
    questions: [
      {
        id: 'c1',
        question: 'Which drug is first-line for status epilepticus initial emergency management in Ghana STG?',
        options: ['Diazepam IV', 'Carbamazepine PO', 'Ethosuximide PO', 'Topiramate PO'],
        correctIndex: 0,
      },
    ],
  });
  assert.equal(customPriced.isPaid, true);
  assert.equal(customPriced.creditCost, 18);
  const summary = listStoredPublishedTestSummaries('user-custom').find((t) => t.id === customPriced.id);
  assert.equal(summary?.creditCost, 18);
});

test('admin can toggle A4 or new test paid, price adjusts dynamically, and one-time purchase unlocks forever per user', () => {
  clearPracticeTestsMemoryForTesting();

  // Admin switches seeded A4 (69 Qs) to Paid with Hard difficulty
  const a4Hard = updateStoredPracticeTest(A4_TEST_ID, {
    isPaid: true,
    difficulty: 'hard',
  });
  assert.equal(a4Hard.isPaid, true);
  assert.equal(a4Hard.difficulty, 'hard');
  assert.equal(a4Hard.creditCost, calculatePracticeTestCreditCost(69, 'hard'));

  // Changing difficulty to Easy lowers the credit price automatically
  const a4Easy = updateStoredPracticeTest(A4_TEST_ID, { difficulty: 'easy' });
  assert.ok(a4Easy.creditCost < a4Hard.creditCost);

  // Admin creates a new paid test (25 questions, medium difficulty)
  const manyQuestions = Array.from({ length: 25 }, (_, i) => ({
    id: `q-${i + 1}`,
    question: `Sample clinical question ${i + 1}?`,
    options: ['Option A', 'Option B', 'Option C', 'Option D'],
    correctIndex: 0,
    explanation: 'Option A is first-line under Ghana STG.',
  }));
  const paidQuiz = saveNewStoredPracticeTest({
    title: 'Paid Cardiovascular Exam',
    difficulty: 'medium',
    isPaid: true,
    isTimed: false,
    isPublished: true,
    questions: manyQuestions,
  });
  const expectedPrice = calculatePracticeTestCreditCost(25, 'medium');
  assert.equal(paidQuiz.isPaid, true);
  assert.equal(paidQuiz.creditCost, expectedPrice);

  // User 1 cannot open paid test before buying
  assert.throws(
    () => startStoredTestAttempt(paidQuiz.id, 'user-1'),
    (err: unknown) => err instanceof PracticeTestPaymentRequiredError && err.creditCost === expectedPrice,
  );

  // Insufficient balance prevents purchase without deducting
  assert.throws(
    () =>
      purchaseStoredPracticeTest({
        testId: paidQuiz.id,
        userId: 'user-1',
        availableCredits: expectedPrice - 1,
      }),
    /Insufficient credits/,
  );
  assert.equal(hasUserPurchasedTest('user-1', paidQuiz.id), false);
  assert.equal(applyLocalCreditDeduction('user-1', 10), 10);

  // Successful one-time purchase deducts once and records transaction
  const buy1 = purchaseStoredPracticeTest({
    testId: paidQuiz.id,
    userId: 'user-1',
    availableCredits: 10,
  });
  assert.equal(buy1.alreadyPurchased, false);
  assert.equal(buy1.creditsSpent, expectedPrice);
  assert.equal(buy1.remainingCredits, 10 - expectedPrice);
  assert.equal(hasUserPurchasedTest('user-1', paidQuiz.id), true);
  assert.equal(applyLocalCreditDeduction('user-1', 10), 10 - expectedPrice);

  const txs = listLocalCreditTransactions('user-1');
  assert.equal(txs.length, 1);
  assert.equal(txs[0].amount, -expectedPrice);

  // Re-purchasing or retaking costs 0 extra credits
  const buyAgain = purchaseStoredPracticeTest({
    testId: paidQuiz.id,
    userId: 'user-1',
    availableCredits: 10 - expectedPrice,
  });
  assert.equal(buyAgain.alreadyPurchased, true);
  assert.equal(buyAgain.creditsSpent, 0);
  assert.equal(applyLocalCreditDeduction('user-1', 10), 10 - expectedPrice);

  // User 1 can open, complete, and reopen/retake freely
  const attempt1 = startStoredTestAttempt(paidQuiz.id, 'user-1');
  assert.ok(attempt1);
  assert.equal(attempt1.questions.length, 25);
  const done1 = submitStoredTestAttempt(
    attempt1.attemptId,
    attempt1.questions.map((q) => ({ questionId: q.id, selectedIndex: 0 })),
  );
  assert.equal(done1.score, 100);

  const attempt2 = startStoredTestAttempt(paidQuiz.id, 'user-1');
  assert.ok(attempt2);

  // Summary reflects ownership per user cleanly
  const user1Summary = listStoredPublishedTestSummaries('user-1').find((t) => t.id === paidQuiz.id);
  const user2Summary = listStoredPublishedTestSummaries('user-2').find((t) => t.id === paidQuiz.id);
  assert.equal(user1Summary?.isPurchased, true);
  assert.equal(user2Summary?.isPurchased, false);

  // User 2 must still pay to open it
  assert.throws(
    () => startStoredTestAttempt(paidQuiz.id, 'user-2'),
    PracticeTestPaymentRequiredError,
  );
});
