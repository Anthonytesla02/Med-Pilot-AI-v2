import assert from 'node:assert/strict';
import test from 'node:test';
import { isNearDuplicateQuestion } from './aiTestGenerator';
import { createSeededA4PracticeTest } from './a4PharmacyTestSeed';
import {
  createSeededCalc001PracticeTest,
  createSeededOtc2PracticeTest,
  createSeededQ2PracticeTest,
  createSeededR3PracticeTest,
  createSeededR4PracticeTest,
  createSeededR5PracticeTest,
} from './convertedPracticePapers';
import { createGeneratedAdvancedMasteryMockTest } from './generatedMockAdvancedMastery';
import { createGeneratedCardiometabolicMockTest } from './generatedMockCardiometabolic';
import { createGeneratedInfectiousMockTest } from './generatedMockInfectious';
import {
  createSeededA6PracticeTest,
  createSeededFairfieldPracticeTest,
} from './seededPracticePapers';
import { calculatePracticeTestCreditCost } from './testPricing';

test('generated 3 mock exams meet exact count (50-70), difficulty (2 medium, 1 hard), paid credits, and balanced answer keys', () => {
  const inf = createGeneratedInfectiousMockTest();
  const cardio = createGeneratedCardiometabolicMockTest();
  const adv = createGeneratedAdvancedMasteryMockTest();
  const generated = [inf, cardio, adv];

  const difficulties = generated.map((t) => t.difficulty).sort();
  assert.deepEqual(difficulties, ['hard', 'medium', 'medium']);

  for (const exam of generated) {
    assert.equal(exam.isPublished, true, `${exam.title} must be published`);
    assert.equal(exam.isPaid, true, `${exam.title} must be paid`);
    assert.equal(exam.isTimed, true, `${exam.title} must be timed`);
    assert.ok(
      exam.questionCount >= 50 && exam.questionCount <= 70,
      `${exam.title} questionCount=${exam.questionCount} must be between 50 and 70`,
    );
    assert.equal(exam.questions.length, exam.questionCount);
    assert.equal(
      exam.creditCost,
      calculatePracticeTestCreditCost(exam.questionCount, exam.difficulty),
    );

    const answerBuckets = [0, 0, 0, 0];
    for (const q of exam.questions) {
      assert.equal(q.options.length, 4, `${q.id} must have 4 options`);
      const lowerSet = new Set(q.options.map((o) => o.trim().toLowerCase()));
      assert.equal(lowerSet.size, 4, `${q.id} options must be distinct`);
      assert.ok(
        typeof q.correctIndex === 'number' &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex <= 3,
        `${q.id} must have valid correctIndex`,
      );
      answerBuckets[q.correctIndex] += 1;
      assert.ok(q.explanation && q.explanation.trim().length > 20, `${q.id} needs rationale`);
    }

    for (let idx = 0; idx < 4; idx += 1) {
      assert.ok(
        answerBuckets[idx] >= 10,
        `${exam.title} option ${idx} appears only ${answerBuckets[idx]} times — keep A/B/C/D balanced`,
      );
    }

    // Verify comprehensive multi-topic coverage inside EVERY single test (not topic-siloed)
    const combinedText = exam.questions.map((q) => q.question.toLowerCase()).join(' ');
    const requiredTopicSignals: Array<[string, RegExp]> = [
      ['infectious', /(malaria|tuberculosis|hiv|vancomycin|syphilis|schistosoma|dolutegravir|sepsis)/],
      ['cardiology', /(hypertension|hfref|warfarin|angina|apixaban|aortic|heparin|amiodarone|digoxin)/],
      ['endocrine', /(metformin|insulin|levothyroxine|carbimazole|gestation|thyroid|adrenal|pheochromocytoma)/],
      ['respiratory/GI', /(asthma|copd|omeprazole|ulcer|cirrhosis|crohn|variceal)/],
      ['renal', /(egfr|ckd|creatinine|furosemide|dialysis|nitrofurantoin|hyponatremia|phosphate)/],
      ['cns/msk', /(epilepsy|valproate|gout|allopurinol|sickle cell|methotrexate|parkinson|myasthenia|cisplatin)/],
      ['otc/derm/eye', /(glaucoma|conjunctivitis|impetigo|scabies|xylometazoline|tinea|stevens-johnson|cauda equina|saddle anesthesia|blistering mouth ulcers|colored halos)/],
      ['calculations', /(mg\/kg|alligation|milliliters|mEq|osmolarity|bsa|drip rate|pka|dilution|1:\d+)/i],
      ['pk/tdm', /(bioavailability|half-life|steady state|trough|first-pass|winter-tozer|michaelis-menten|autoinduction)/],
      ['law/ethics', /(act 857|act 851|pharmacy council|fda|otcms|fefo|vvm|dangerous drugs|controlled)/],
    ];
    for (const [topicName, regex] of requiredTopicSignals) {
      assert.ok(
        regex.test(combinedText),
        `${exam.title} must cover "${topicName}" so all exams span all topics`,
      );
    }
  }
});

test('all 3 generated exams have zero near-duplicate questions against all 9 existing library tests, cross-test, and intra-test', () => {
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
  ];

  const seenStems: Array<{ source: string; stem: string }> = [];
  for (const paper of existingLibrary) {
    for (const q of paper.questions) {
      seenStems.push({ source: paper.id, stem: q.question });
    }
  }

  const generated = [
    createGeneratedInfectiousMockTest(),
    createGeneratedCardiometabolicMockTest(),
    createGeneratedAdvancedMasteryMockTest(),
  ];

  const collisions: string[] = [];
  for (const exam of generated) {
    for (const q of exam.questions) {
      if (isNearDuplicateQuestion(q.question, seenStems.map((s) => s.stem), 0.72)) {
        const matched = seenStems.find((s) =>
          isNearDuplicateQuestion(q.question, [s.stem], 0.72),
        );
        collisions.push(
          `[${exam.id} ${q.id}] "${q.question.slice(0, 70)}..." near-matches [${matched?.source}] "${matched?.stem.slice(0, 70)}..."`,
        );
      }
      seenStems.push({ source: `${exam.id}:${q.id}`, stem: q.question });
    }
  }

  assert.deepEqual(collisions, []);
});
