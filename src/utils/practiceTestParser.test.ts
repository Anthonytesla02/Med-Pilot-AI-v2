import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { applyA4AnswerKeysAndRationales, createSeededA4PracticeTest } from './a4PharmacyTestSeed';
import { parsePracticeTestMarkdown } from './practiceTestParser';
import {
  FAIRFIELD_TEST_ID,
  A6_TEST_ID,
  createSeededA6PracticeTest,
  createSeededFairfieldPracticeTest,
} from './seededPracticePapers';
import {
  CALC_001_TEST_ID,
  OTC2_TEST_ID,
  Q2_TEST_ID,
  R3_TEST_ID,
  R4_TEST_ID,
  R5_TEST_ID,
} from './convertedPracticePapers';
import { INFECTIOUS_MOCK_TEST_ID } from './generatedMockInfectious';
import { CARDIOMETABOLIC_MOCK_TEST_ID } from './generatedMockCardiometabolic';
import { ADVANCED_MASTERY_TEST_ID } from './generatedMockAdvancedMastery';
import {
  clearPracticeTestsMemoryForTesting,
  deleteStoredPracticeTest,
  listStoredAdminTests,
  listStoredPublishedTestSummaries,
  listStoredTestHistory,
  saveNewStoredPracticeTest,
  startStoredTestAttempt,
  submitStoredTestAttempt,
  updateStoredPracticeTest,
} from './practiceTestsStore';

test('parsePracticeTestMarkdown parses the actual attached A4 Markdown file cleanly without duplicates', () => {
  const assetPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/a4-pharmacy-training-questions-1_dc79f1eb.md',
  );
  const raw = fs.readFileSync(assetPath, 'utf8');

  const draft = parsePracticeTestMarkdown(raw, {
    fileName: 'a4-pharmacy-training-questions-1_dc79f1eb.md',
  });

  assert.equal(draft.title, 'A4: Pharmacy Training Questions');
  assert.equal(draft.questions.length, 69); // Q1-Q53 + Q55-Q70 (#54 omitted in PDF)
  assert.equal(draft.stats.duplicatesSkipped, 12); // Page 2-3 duplicates of Q5-Q16
  assert.equal(draft.stats.withAnswerKey, 16); // Q1-Q16 have explicit Answer lines

  // Check Q1
  const q1 = draft.questions.find((q) => q.questionNumber === 1);
  assert.ok(q1);
  assert.equal(q1.correctIndex, 0);
  assert.deepEqual(q1.options, [
    'Licensed chemical seller',
    'Dispensary',
    'Chemist',
    'All of the above',
  ]);

  // Check Q17 two-column canonical sorting (a, b, c, d instead of a, c, b, d)
  const q17 = draft.questions.find((q) => q.questionNumber === 17);
  assert.ok(q17);
  assert.deepEqual(q17.options, ['Four', 'Three', 'Two', 'Six']);

  // Check Q19 multi-line wrapped option c
  const q19 = draft.questions.find((q) => q.questionNumber === 19);
  assert.ok(q19);
  assert.equal(
    q19.options[2],
    'Submitting a complaint, information or written report to Council about a pharmacist who is in breach of professional standards.',
  );

  // Check Q24 wrapped 2-column option c ("health\nservice")
  const q24 = draft.questions.find((q) => q.questionNumber === 24);
  assert.ok(q24);
  assert.equal(q24.options[2], 'Their right and responsibility in health service');

  // Check Q55 parentheses option markers on one line
  const q55 = draft.questions.find((q) => q.questionNumber === 55);
  assert.ok(q55);
  assert.deepEqual(q55.options, ['12 hours', '24 hours', '48 hours', '8 hours']);

  // Check Q61 split across "---" and "## Page 10"
  const q61 = draft.questions.find((q) => q.questionNumber === 61);
  assert.ok(q61);
  assert.match(q61.question, /worm infestation/i);
  assert.deepEqual(q61.options, ['Antihaematinic', 'Anthelminthic', 'Mebendazole', 'Albendazole']);

  // Check Q68 and Q69 multi-line wrapped final options
  const q68 = draft.questions.find((q) => q.questionNumber === 68);
  assert.ok(q68);
  assert.equal(q68.options[3], 'Makes the drug more stable');

  const q69 = draft.questions.find((q) => q.questionNumber === 69);
  assert.ok(q69);
  assert.equal(q69.options[3], 'Latanoprost eye drop');

  // Check A4 enrichment gives all 69 verified answer keys + rationales
  const enriched = applyA4AnswerKeysAndRationales(draft.questions);
  assert.equal(enriched.length, 69);
  for (const q of enriched) {
    assert.ok(
      typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `Question ${q.questionNumber} should have a valid correctIndex`,
    );
    assert.ok(q.explanation && q.explanation.length > 10);
  }
});

test('parsePracticeTestMarkdown parses Fairfield College Mock Paper 6 (all 50 Qs + answers + timing metadata)', () => {
  const assetPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/fairfield-college-mock-paper-6-pharmacy-practice_5c57633e.md',
  );
  const raw = fs.readFileSync(assetPath, 'utf8');

  const draft = parsePracticeTestMarkdown(raw, {
    fileName: 'fairfield-college-mock-paper-6-pharmacy-practice_5c57633e.md',
  });

  assert.equal(draft.questions.length, 50);
  assert.equal(draft.stats.withAnswerKey, 50);
  assert.equal(draft.stats.missingAnswerKey, 0);
  assert.equal(draft.suggestedIsTimed, true);
  assert.equal(draft.suggestedTimeLimitMinutes, 60);

  // Check Q1
  const q1 = draft.questions.find((q) => q.questionNumber === 1);
  assert.ok(q1);
  assert.match(q1.question, /blood pressure monitor/i);
  assert.equal(q1.correctIndex, 1);

  // Check Q6 ("Answer shown in source" + "Correction:")
  const q6 = draft.questions.find((q) => q.questionNumber === 6);
  assert.ok(q6);
  assert.equal(q6.correctIndex, 0);
  assert.match(q6.explanation || '', /twice daily for 2 days/i);

  // Check Q34 ("Clinical review note:")
  const q34 = draft.questions.find((q) => q.questionNumber === 34);
  assert.ok(q34);
  assert.equal(q34.correctIndex, 2);
  assert.match(q34.explanation || '', /120\/70 mmHg/);

  // Check Q37 multi-line taper schedule
  const q37 = draft.questions.find((q) => q.questionNumber === 37);
  assert.ok(q37);
  assert.match(q37.question, /40 mg once daily for 2 days/);
  assert.equal(q37.correctIndex, 3);

  // Check Q50 not polluted by trailing Answer Key or Import Notes
  const q50 = draft.questions.find((q) => q.questionNumber === 50);
  assert.ok(q50);
  assert.equal(q50.correctIndex, 2);
  assert.equal(q50.options.length, 4);
});

test('parsePracticeTestMarkdown parses A6 Pharmacy Practice Mock Questions and detects missing answers', () => {
  const assetPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/a6-pharmacy-practice-mock-questions_4b3f2f14.md',
  );
  const raw = fs.readFileSync(assetPath, 'utf8');

  const draft = parsePracticeTestMarkdown(raw, {
    fileName: 'a6-pharmacy-practice-mock-questions_4b3f2f14.md',
  });

  assert.equal(draft.questions.length, 94);
  assert.equal(draft.stats.withAnswerKey, 0);
  assert.equal(draft.stats.missingAnswerKey, 94);

  // Q1 missing-period ellipsis start
  assert.equal(draft.questions[0].questionNumber, 1);
  assert.match(draft.questions[0].question, /^______ alter body temperature/);
  assert.equal(draft.questions[0].options[2], 'Antipyretics');

  // Q11 parenthesized options (a)-(e)
  const q11 = draft.questions.find((q) => q.questionNumber === 11);
  assert.ok(q11);
  assert.equal(q11.options.length, 5);
  assert.equal(q11.options[2], 'Constipation');

  // Q33 keeps I.-IV. statements inside stem while preserving lettered a)-d) options
  const q33 = draft.questions.find((q) => q.questionNumber === 33);
  assert.ok(q33);
  assert.match(q33.question, /IV\. All members shall hold office for 3 years except ex-officio members\./);
  assert.deepEqual(q33.options, ['I only', 'III only', 'IV only', 'I only']);

  // Matching tables & Page 10 shared clues
  assert.ok(draft.questions.some((q) => q.question.includes('Vitamin B1') && q.options.includes('Thiamine')));
  assert.ok(draft.questions.some((q) => q.question.includes('Oral') && q.options.includes('Drug passes through the G.I. tract')));
  assert.ok(draft.questions.some((q) => q.question.includes('Intermittent Preventive Treatment in Pregnancy')));
});

test('parsePracticeTestMarkdown parses newly uploaded custom quiz formats with answers and rationales', () => {
  const sample = `# Malaria Pharmacology Quick Check
> Timed clinical quiz based on Ghana STG 7th Edition.

1. What is first-line oral treatment for uncomplicated Plasmodium falciparum malaria in adults?
a. Artesunate-Amodiaquine c. Quinine tablets
b. Artemether-Lumefantrine d. Chloroquine
Answer: B
Explanation: Artemether-Lumefantrine or Artesunate-Amodiaquine is recommended per Ghana STG, with AL option B here.

2. Which injection is preferred for severe malaria?
A. IV Artesunate
B. Oral Sulphadoxine-Pyrimethamine
C. Chloroquine IM
D. Doxycycline
**Answer: A. IV Artesunate**`;

  const parsed = parsePracticeTestMarkdown(sample, { fileName: 'malaria-quick-check.md' });
  assert.equal(parsed.title, 'Malaria Pharmacology Quick Check');
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.stats.withAnswerKey, 2);
  assert.equal(parsed.stats.missingAnswerKey, 0);
  assert.equal(parsed.questions[0].correctIndex, 1);
  assert.deepEqual(parsed.questions[0].options, [
    'Artesunate-Amodiaquine',
    'Artemether-Lumefantrine',
    'Quinine tablets',
    'Chloroquine',
  ]);
  assert.match(parsed.questions[0].explanation || '', /Ghana STG/);
  assert.equal(parsed.questions[1].correctIndex, 0);
});

test('practiceTestsStore seeds A4, Fairfield (timed & paid), and A6 (all answered) cleanly', () => {
  clearPracticeTestsMemoryForTesting();

  const a4Seed = createSeededA4PracticeTest();
  const fairfieldSeed = createSeededFairfieldPracticeTest();
  const a6Seed = createSeededA6PracticeTest();

  assert.equal(fairfieldSeed.id, FAIRFIELD_TEST_ID);
  assert.equal(fairfieldSeed.questions.length, 50);
  assert.equal(fairfieldSeed.isTimed, true);
  assert.equal(fairfieldSeed.timeLimitMinutes, 60);
  assert.equal(fairfieldSeed.isPaid, true);
  assert.equal(fairfieldSeed.creditCost, 5);
  assert.ok(fairfieldSeed.questions.every((q) => typeof q.correctIndex === 'number' && q.correctIndex >= 0));

  assert.equal(a6Seed.id, A6_TEST_ID);
  assert.equal(a6Seed.questions.length, 94);
  assert.equal(a6Seed.isPaid, false);
  assert.equal(a6Seed.isTimed, false);
  for (const [idx, q] of a6Seed.questions.entries()) {
    assert.ok(
      typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `A6 seeded question index ${idx} ("${q.question}") must have valid correctIndex`,
    );
    assert.ok(q.explanation && q.explanation.length > 10);
  }

  const adminTests = listStoredAdminTests();
  assert.equal(adminTests.length, 17);
  assert.ok(adminTests.some((t) => t.id === a4Seed.id));
  assert.ok(adminTests.some((t) => t.id === FAIRFIELD_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === A6_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === Q2_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === R3_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === R4_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === R5_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === OTC2_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === CALC_001_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === INFECTIOUS_MOCK_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === CARDIOMETABOLIC_MOCK_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === ADVANCED_MASTERY_TEST_ID));
  assert.ok(adminTests.some((t) => t.id === 'med-medium-untimed-cardiorenal'));

  const published = listStoredPublishedTestSummaries();
  assert.equal(published.length, 17);

  // Admin uploads a new test as Draft first
  const uploaded = saveNewStoredPracticeTest({
    title: 'Dispensing Law Drill',
    description: 'Short drill',
    sourceFileName: 'dispensing-drill.md',
    isTimed: true,
    timeLimitMinutes: 15,
    isPublished: false,
    questions: [
      {
        id: 'dq-1',
        question: 'Prescription retention period under Act 857?',
        options: ['1 year', '2 years', '5 years', '6 months'],
        correctIndex: 1,
        explanation: 'Fully dispensed restricted prescriptions are retained for 2 years.',
      },
      {
        id: 'dq-2',
        question: 'FDA Ghana Act number?',
        options: ['Act 489', 'Act 851', 'Act 857', 'Act 900'],
        correctIndex: 1,
      },
    ],
  });

  // Draft should NOT appear to learners yet
  assert.equal(listStoredPublishedTestSummaries().length, 17);

  // Publish it
  updateStoredPracticeTest(uploaded.id, { isPublished: true });
  assert.equal(listStoredPublishedTestSummaries().length, 18);

  // Untimed seeded A4 & new medium untimed tests include correctIndex and explanation immediately
  const a4Attempt = startStoredTestAttempt(a4Seed.id);
  assert.ok(a4Attempt);
  assert.equal(a4Attempt.expiresAt, null);
  assert.equal(a4Attempt.questions[0].correctIndex, 0);
  assert.ok(a4Attempt.questions[0].explanation);

  const medAttempt = startStoredTestAttempt('med-medium-untimed-cardiorenal');
  assert.ok(medAttempt);
  assert.equal(medAttempt.expiresAt, null);
  assert.equal(medAttempt.questions.length, 50);
  assert.equal(typeof medAttempt.questions[0].correctIndex, 'number');
  assert.ok((medAttempt.questions[0].explanation || '').length > 10);

  // Untimed seeded R3 test also provides immediate answer reveal & rationale
  const r3Attempt = startStoredTestAttempt(R3_TEST_ID);
  assert.ok(r3Attempt);
  assert.equal(r3Attempt.expiresAt, null);
  assert.equal(r3Attempt.questions.length, 50);
  assert.ok(typeof r3Attempt.questions[0].correctIndex === 'number');
  assert.ok(r3Attempt.questions[0].explanation);

  // Untimed seeded OTC2 test also provides immediate answer reveal & rationale
  const otc2Attempt = startStoredTestAttempt(OTC2_TEST_ID);
  assert.ok(otc2Attempt);
  assert.equal(otc2Attempt.expiresAt, null);
  assert.equal(otc2Attempt.questions.length, 48);
  assert.equal(otc2Attempt.questions[0].correctIndex, 0);
  assert.ok(otc2Attempt.questions[0].explanation);

  // Untimed seeded A6 test also provides immediate answer reveal & rationale
  const a6Attempt = startStoredTestAttempt(A6_TEST_ID);
  assert.ok(a6Attempt);
  assert.equal(a6Attempt.expiresAt, null);
  assert.equal(a6Attempt.questions.length, 94);
  assert.equal(a6Attempt.questions[0].correctIndex, 2);
  assert.ok(a6Attempt.questions[0].explanation);

  // Timed test hides answer keys until submission
  const attempt = startStoredTestAttempt(uploaded.id);
  assert.ok(attempt);
  assert.ok(attempt.expiresAt);
  assert.equal(attempt.questions.length, 2);
  assert.equal(attempt.questions[0].correctIndex, undefined);

  const submission = submitStoredTestAttempt(attempt.attemptId, [
    { questionId: 'dq-1', selectedIndex: 1 },
    { questionId: 'dq-2', selectedIndex: 0 },
  ]);

  assert.equal(submission.total, 2);
  assert.equal(submission.correct, 1);
  assert.equal(submission.score, 50);
  assert.equal(submission.results[0].isCorrect, true);
  assert.equal(submission.results[1].isCorrect, false);

  const history = listStoredTestHistory(uploaded.id, 10);
  assert.equal(history.length, 1);
  assert.equal(history[0].score, 50);

  const updatedSummary = listStoredPublishedTestSummaries().find((t) => t.id === uploaded.id);
  assert.equal(updatedSummary?.bestScore, 50);
  assert.equal(updatedSummary?.attempts, 1);

  assert.equal(deleteStoredPracticeTest(uploaded.id), true);
  assert.equal(listStoredPublishedTestSummaries().length, 17);
});
