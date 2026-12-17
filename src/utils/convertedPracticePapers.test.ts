import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CALC_001_TEST_ID,
  OTC2_TEST_ID,
  Q2_TEST_ID,
  R3_TEST_ID,
  R4_TEST_ID,
  R5_TEST_ID,
  createSeededCalc001PracticeTest,
  createSeededOtc2PracticeTest,
  createSeededQ2PracticeTest,
  createSeededR3PracticeTest,
  createSeededR4PracticeTest,
  createSeededR5PracticeTest,
} from './convertedPracticePapers';
import { calculatePracticeTestCreditCost } from './testPricing';

test('converted Q2, R3, R4, R5, OTC2, and Calculation 001 papers parse with complete question banks, answers, and explanations', () => {
  const q2 = createSeededQ2PracticeTest();
  const r3 = createSeededR3PracticeTest();
  const r4 = createSeededR4PracticeTest();
  const r5 = createSeededR5PracticeTest();
  const otc2 = createSeededOtc2PracticeTest();
  const calc001 = createSeededCalc001PracticeTest();

  const specs = [
    { paper: q2, id: Q2_TEST_ID, count: 50, difficulty: 'medium', isPaid: true, creditCost: 5 },
    { paper: r3, id: R3_TEST_ID, count: 50, difficulty: 'easy', isPaid: false, creditCost: 0 },
    { paper: r4, id: R4_TEST_ID, count: 58, difficulty: 'hard', isPaid: true, creditCost: 7 },
    { paper: r5, id: R5_TEST_ID, count: 60, difficulty: 'medium', isPaid: true, creditCost: 5 },
    { paper: otc2, id: OTC2_TEST_ID, count: 48, difficulty: 'easy', isPaid: false, creditCost: 0 },
    { paper: calc001, id: CALC_001_TEST_ID, count: 43, difficulty: 'hard', isPaid: true, creditCost: 7 },
  ] as const;

  for (const spec of specs) {
    assert.equal(spec.paper.id, spec.id);
    assert.equal(spec.paper.isPublished, true);
    assert.equal(spec.paper.isTimed, false);
    assert.equal(spec.paper.questions.length, spec.count);
    assert.equal(spec.paper.questionCount, spec.count);
    assert.equal(spec.paper.difficulty, spec.difficulty);
    assert.equal(spec.paper.isPaid, spec.isPaid);
    assert.equal(spec.paper.creditCost, spec.creditCost);

    if (spec.isPaid) {
      assert.equal(
        spec.paper.creditCost,
        calculatePracticeTestCreditCost(spec.count, spec.difficulty),
      );
    }

    for (const [idx, q] of spec.paper.questions.entries()) {
      assert.ok(q.question.trim().length > 0, `${spec.id} Q${idx + 1} missing prompt`);
      assert.ok(
        q.options.length >= 2 && q.options.every((opt) => opt.trim().length > 0),
        `${spec.id} Q${idx + 1} invalid options`,
      );
      assert.ok(
        typeof q.correctIndex === 'number' &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
        `${spec.id} Q${idx + 1} invalid correctIndex (${q.correctIndex})`,
      );
      assert.ok(
        typeof q.explanation === 'string' && q.explanation.trim().length > 10,
        `${spec.id} Q${idx + 1} missing explanation`,
      );
    }
  }
});

test('converted papers preserve specific typo, phrasing, and mathematical key corrections', () => {
  const q2 = createSeededQ2PracticeTest();
  const r3 = createSeededR3PracticeTest();
  const r4 = createSeededR4PracticeTest();
  const r5 = createSeededR5PracticeTest();
  const otc2 = createSeededOtc2PracticeTest();
  const calc001 = createSeededCalc001PracticeTest();

  // Q2: fixed 'm1' OCR artifact to 'ml' in dropper questions
  const q2Q24 = q2.questions.find((q) => q.questionNumber === 24);
  const q2Q27 = q2.questions.find((q) => q.questionNumber === 27);
  assert.ok(q2Q24 && q2Q27);
  assert.match(q2Q24.question, /\d+\s*ml\b/i);
  assert.doesNotMatch(q2Q24.question, /\dm1\b/i);
  assert.ok(q2Q27.options.every((opt) => /\d+\s*ml\b/i.test(opt) && !/\dm1\b/i.test(opt)));

  // R3 Q23: fixed double negative so bolded Diloci virus is coherent
  const r3Q23 = r3.questions.find((q) => q.questionNumber === 23);
  assert.ok(r3Q23);
  assert.doesNotMatch(r3Q23.question, /\bnot caused\b/i);
  assert.equal(r3Q23.options[r3Q23.correctIndex!], 'Diloci virus');

  // R4: Q3 & Q4 skipped in original numbering -> 58 total ending at #60
  assert.equal(r4.questions[0]?.questionNumber, 1);
  assert.equal(r4.questions[1]?.questionNumber, 2);
  assert.equal(r4.questions[2]?.questionNumber, 5);
  assert.equal(r4.questions[r4.questions.length - 1]?.questionNumber, 60);

  // R4 Q29 math correction: 300 mg monthly x 8 months = 2,400 mg / 150 mg = 16 caps (option C)
  const r4Q29 = r4.questions.find((q) => q.questionNumber === 29);
  assert.ok(r4Q29);
  assert.equal(r4Q29.correctIndex, 2);
  assert.equal(r4Q29.options[2], '16');

  // R4 Q49 math correction: 250 mg single dose using 0.5 g (500 mg) tab = 1/2 tab (option A)
  const r4Q49 = r4.questions.find((q) => q.questionNumber === 49);
  assert.ok(r4Q49);
  assert.equal(r4Q49.correctIndex, 0);
  assert.match(r4Q49.options[0], /½|1\/2/);

  // R5 Q16 Latin a.u. abbreviation preserved as standalone question #16
  const r5Q16 = r5.questions.find((q) => q.questionNumber === 16);
  assert.ok(r5Q16);
  assert.match(r5Q16.question, /2gtt a\.u\. TID/);
  assert.equal(r5Q16.correctIndex, 1);

  // R5 Q28 Prednisolone taper schedule: 5mg tabs = 60 tabs (option D)
  const r5Q28 = r5.questions.find((q) => q.questionNumber === 28);
  assert.ok(r5Q28);
  assert.equal(r5Q28.correctIndex, 3);
  assert.equal(r5Q28.options[3], '60');

  // R5 Q37 liquid volume calculation: 5mL x 3 x 10 = 150ml (option B)
  const r5Q37 = r5.questions.find((q) => q.questionNumber === 37);
  assert.ok(r5Q37);
  assert.equal(r5Q37.correctIndex, 1);
  assert.equal(r5Q37.options[1], '150ml');

  // OTC2 Q3 typo fix (Praziquantel) & Q35-Q39 shared options converted to standalone 5-option MCQs
  const otc2Q3 = otc2.questions.find((q) => q.questionNumber === 3);
  const otc2Q35 = otc2.questions.find((q) => q.questionNumber === 35);
  const otc2Q39 = otc2.questions.find((q) => q.questionNumber === 39);
  const otc2Q40 = otc2.questions.find((q) => q.questionNumber === 40);
  assert.ok(otc2Q3 && otc2Q35 && otc2Q39 && otc2Q40);
  assert.equal(otc2Q3.options[1], 'Praziquantel');
  assert.equal(otc2Q35.options.length, 5);
  assert.equal(otc2Q35.options[otc2Q35.correctIndex!], 'Ciprofloxacin');
  assert.equal(otc2Q39.options[otc2Q39.correctIndex!], 'Lactulose');
  assert.equal(otc2Q40.correctIndex, 3);

  // Calculation 001 key math & typo repairs
  const calcQ4 = calc001.questions.find((q) => q.questionNumber === 4);
  const calcQ7 = calc001.questions.find((q) => q.questionNumber === 7);
  const calcQ22 = calc001.questions.find((q) => q.questionNumber === 22);
  const calcQ39 = calc001.questions.find((q) => q.questionNumber === 39);
  const calcQ42 = calc001.questions.find((q) => q.questionNumber === 42);
  const calcQ43 = calc001.questions.find((q) => q.questionNumber === 43);
  assert.ok(calcQ4 && calcQ7 && calcQ22 && calcQ39 && calcQ42 && calcQ43);
  assert.match(calcQ4.question, /250mg\/5ml/i);
  assert.equal(calcQ4.options[calcQ4.correctIndex!], '2cc syringe');
  assert.equal(calcQ7.options[calcQ7.correctIndex!], 'None of the above');
  assert.match(calcQ22.question, /1\.69m/);
  assert.equal(calcQ22.options[calcQ22.correctIndex!], '71.1kg, 52.8kg');
  assert.match(calcQ39.question, /54kg child/);
  assert.equal(calcQ39.options[calcQ39.correctIndex!], '54 micrograms');
  assert.equal(calcQ42.options[calcQ42.correctIndex!], '560tabs');
  assert.equal(calcQ43.options[calcQ43.correctIndex!], '900mls');
});
