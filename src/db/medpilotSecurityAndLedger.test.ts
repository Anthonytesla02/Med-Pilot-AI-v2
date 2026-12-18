import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertAdminUser,
  gradeModuleQuizAnswers,
  gradePracticeTestAnswers,
  resolvePaywallGate,
  stripModuleQuizQuestionSecrets,
  stripPracticeTestQuestionSecrets,
} from './medpilotPgStore';
import { computeEffectiveCreditBalance } from '../utils/creditLedger';

test('assertAdminUser enforces 401 when unauthenticated and 403 for students', () => {
  assert.deepEqual(assertAdminUser(null), {
    allowed: false,
    status: 401,
    error: 'Authentication required.',
  });
  assert.deepEqual(assertAdminUser({ id: '', isAdmin: true }), {
    allowed: false,
    status: 401,
    error: 'Authentication required.',
  });
  assert.deepEqual(assertAdminUser({ id: 'student-1', isAdmin: false }), {
    allowed: false,
    status: 403,
    error: 'Administrator access required.',
  });
  assert.deepEqual(assertAdminUser({ id: 'admin-1', isAdmin: true }), {
    allowed: true,
  });
});

test('resolvePaywallGate blocks unpurchased paid content with 402 while allowing free, purchased, or admin access', () => {
  assert.deepEqual(
    resolvePaywallGate({ isPaid: true, creditCost: 12, isPurchased: false, isAdmin: false }),
    { allowed: false, status: 402, creditCost: 12 },
  );
  assert.deepEqual(
    resolvePaywallGate({ isPaid: true, creditCost: 12, isPurchased: true, isAdmin: false }),
    { allowed: true },
  );
  assert.deepEqual(
    resolvePaywallGate({ isPaid: true, creditCost: 12, isPurchased: false, isAdmin: true }),
    { allowed: true },
  );
  assert.deepEqual(
    resolvePaywallGate({ isPaid: false, creditCost: 0, isPurchased: false, isAdmin: false }),
    { allowed: true },
  );
});

test('stripPracticeTestQuestionSecrets removes correctIndex and explanation from payloads', () => {
  const sanitized = stripPracticeTestQuestionSecrets([
    {
      id: 'q1',
      questionNumber: 1,
      question: 'First-line drug for anaphylaxis?',
      options: ['Epinephrine IM', 'Cetirizine PO', 'Prednisolone PO', 'Salbutamol'],
      correctIndex: 0,
      explanation: 'IM epinephrine rapidly reverses bronchospasm and hypotension.',
    },
  ]);

  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].id, 'q1');
  assert.equal(sanitized[0].questionNumber, 1);
  assert.deepEqual(sanitized[0].options, [
    'Epinephrine IM',
    'Cetirizine PO',
    'Prednisolone PO',
    'Salbutamol',
  ]);
  assert.equal('correctIndex' in sanitized[0], false);
  assert.equal('explanation' in sanitized[0], false);
});

test('stripModuleQuizQuestionSecrets removes correctIndex and explanation from module quizzes', () => {
  const sanitized = stripModuleQuizQuestionSecrets([
    {
      id: 'mq-1',
      question: 'Which enzyme converts angiotensin I to II?',
      options: ['Renin', 'ACE', 'CYP3A4', 'COMT'],
      correctIndex: 1,
      explanation: 'ACE converts angiotensin I to angiotensin II.',
    },
  ]);

  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].id, 'mq-1');
  assert.equal('correctIndex' in sanitized[0], false);
  assert.equal('explanation' in sanitized[0], false);
});

test('gradePracticeTestAnswers scores answers accurately server-side including revealed questions', () => {
  const questions = [
    {
      id: 'q1',
      questionNumber: 1,
      question: 'Q1',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 2,
      explanation: 'C is right.',
    },
    {
      id: 'q2',
      questionNumber: 2,
      question: 'Q2',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'A is right.',
    },
    {
      id: 'q3',
      questionNumber: 3,
      question: 'Q3',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 3,
      explanation: 'D is right.',
    },
  ];

  const graded = gradePracticeTestAnswers({
    questions,
    answers: [
      { questionId: 'q1', selectedIndex: 1 }, // superseded by revealedQuestions below
      { questionId: 'q2', selectedIndex: 0 }, // correct
      { questionId: 'q3', selectedIndex: null }, // unanswered
    ],
    revealedQuestions: {
      q1: { selectedIndex: 2, correctIndex: 2, isCorrect: true },
    },
  });

  assert.equal(graded.totalQuestions, 3);
  assert.equal(graded.correctCount, 2);
  assert.equal(graded.score, 67);
  assert.equal(graded.results[0].isCorrect, true);
  assert.equal(graded.results[0].selectedIndex, 2);
  assert.equal(graded.results[1].isCorrect, true);
  assert.equal(graded.results[2].isCorrect, false);
  assert.equal(graded.results[2].selectedIndex, null);
});

test('gradeModuleQuizAnswers supports both single-question live check and full quiz scoring', () => {
  const questions = [
    { id: 'mq-1', question: 'Q1', options: ['A', 'B'], correctIndex: 0, explanation: 'Exp 1' },
    { id: 'mq-2', question: 'Q2', options: ['A', 'B'], correctIndex: 1, explanation: 'Exp 2' },
  ];

  const singleCheck = gradeModuleQuizAnswers({
    questions,
    answers: [{ questionId: 'mq-2', selectedIndex: 1 }],
  });
  assert.equal(singleCheck.isSingleQuestionCheck, true);
  assert.equal(singleCheck.results.length, 1);
  assert.equal(singleCheck.results[0].correctIndex, 1);
  assert.equal(singleCheck.results[0].isCorrect, true);

  const fullAttempt = gradeModuleQuizAnswers({
    questions,
    answers: [
      { questionId: 'mq-1', selectedIndex: 0 },
      { questionId: 'mq-2', selectedIndex: 0 },
    ],
  });
  assert.equal(fullAttempt.isSingleQuestionCheck, false);
  assert.equal(fullAttempt.score, 50);
  assert.equal(fullAttempt.passed, false);
});

test('computeEffectiveCreditBalance derives balance strictly from server ledger without client inflation', () => {
  assert.equal(
    computeEffectiveCreditBalance({
      remoteCredits: 5,
      verifiedPurchasedCredits: 50,
      serverSpentCredits: 18,
    }),
    37,
  );
  assert.equal(
    computeEffectiveCreditBalance({
      remoteCredits: 5,
      verifiedPurchasedCredits: 0,
      serverSpentCredits: 99,
    }),
    0,
  );
});
