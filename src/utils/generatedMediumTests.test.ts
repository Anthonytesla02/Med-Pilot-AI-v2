import assert from 'node:assert/strict';
import test from 'node:test';
import { isNearDuplicateQuestion } from './aiTestGenerator.ts';
import { createSeededA4PracticeTest } from './a4PharmacyTestSeed.ts';
import {
  createSeededCalc001PracticeTest,
  createSeededOtc2PracticeTest,
  createSeededQ2PracticeTest,
  createSeededR3PracticeTest,
  createSeededR4PracticeTest,
  createSeededR5PracticeTest,
} from './convertedPracticePapers.ts';
import { createGeneratedAdvancedMasteryMockTest } from './generatedMockAdvancedMastery.ts';
import { createGeneratedCardiometabolicMockTest } from './generatedMockCardiometabolic.ts';
import { createGeneratedInfectiousMockTest } from './generatedMockInfectious.ts';
import { createAllGeneratedMediumUntimedTests } from './generatedMediumTests.ts';
import {
  createSeededA6PracticeTest,
  createSeededFairfieldPracticeTest,
} from './seededPracticePapers.ts';

test('generated 5 medium untimed practice tests have exact 50 questions, medium difficulty, untimed, instant answer keys & explanations', () => {
  const exams = createAllGeneratedMediumUntimedTests();
  assert.equal(exams.length, 5);

  for (const exam of exams) {
    assert.equal(exam.difficulty, 'medium', `${exam.title} must have medium difficulty`);
    assert.equal(exam.isTimed, false, `${exam.title} must be untimed for instant answers`);
    assert.equal(exam.timeLimitMinutes, null, `${exam.title} timeLimitMinutes must be null`);
    assert.equal(exam.isPublished, true, `${exam.title} must be published`);
    assert.equal(exam.questionCount, 50, `${exam.title} must have 50 questions`);
    assert.equal(exam.questions.length, 50, `${exam.title} questions array must have length 50`);

    const buckets = [0, 0, 0, 0];
    for (const q of exam.questions) {
      assert.equal(q.options.length, 4, `${q.id} must have 4 options`);
      const uniqueOpts = new Set(q.options.map((o) => o.trim().toLowerCase()));
      assert.equal(uniqueOpts.size, 4, `${q.id} options must be distinct`);
      assert.ok(
        typeof q.correctIndex === 'number' &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3,
        `${q.id} must have integer correctIndex in 0..3`,
      );
      buckets[q.correctIndex] += 1;
      assert.ok(
        typeof q.explanation === 'string' && q.explanation.trim().length > 25,
        `${q.id} must include instant explanation text`,
      );
    }

    for (let idx = 0; idx < 4; idx += 1) {
      assert.ok(
        buckets[idx] >= 10,
        `${exam.title} answer index ${idx} count=${buckets[idx]} should be balanced >= 10`,
      );
    }
  }
});

test('all 250 medium untimed questions have zero near-duplicate collisions across existing library or within themselves', () => {
  const existingLibrary = [
    createSeededA4PracticeTest(),
    createSeededFairfieldPracticeTest(),
    createSeededA6PracticeTest(),
    createSeededQ2PracticeTest(),
    createSeededR3PracticeTest(),
    createSeededR4PracticeTest(),
    createSeededR5PracticeTest(),
    createSeededOtc2PracticeTest(),
    createSeededCalc001PracticeTest(),
    createGeneratedInfectiousMockTest(),
    createGeneratedCardiometabolicMockTest(),
    createGeneratedAdvancedMasteryMockTest(),
  ];

  const seenStems: Array<{ source: string; stem: string }> = [];
  for (const paper of existingLibrary) {
    for (const q of paper.questions) {
      seenStems.push({ source: paper.id, stem: q.question });
    }
  }

  const newTests = createAllGeneratedMediumUntimedTests();
  const collisions: string[] = [];

  for (const exam of newTests) {
    for (const q of exam.questions) {
      if (isNearDuplicateQuestion(q.question, seenStems.map((s) => s.stem), 0.72)) {
        const matched = seenStems.find((s) =>
          isNearDuplicateQuestion(q.question, [s.stem], 0.72),
        );
        collisions.push(
          `[${exam.id} ${q.id}] "${q.question.slice(0, 65)}..." vs [${matched?.source}] "${matched?.stem.slice(0, 65)}..."`,
        );
      }
      seenStems.push({ source: `${exam.id}:${q.id}`, stem: q.question });
    }
  }

  assert.deepEqual(collisions, []);
});
