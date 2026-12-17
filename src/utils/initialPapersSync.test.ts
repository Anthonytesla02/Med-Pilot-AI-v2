import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearAutoSyncedInitialPapersForTesting,
  findMissingInitialPapers,
  findOutdatedComprehensivePapers,
  getInitialPracticePaperSeeds,
  hasAutoSyncedInitialPapers,
  markAutoSyncedInitialPapers,
  matchesInitialPaper,
} from './initialPapersSync';

test('getInitialPracticePaperSeeds preserves exact initial config and credit pricing for all 17 papers', () => {
  const seeds = getInitialPracticePaperSeeds();
  assert.equal(seeds.length, 17);

  const a4 = seeds.find((s) => s.key === 'a4')?.seed;
  const fairfield = seeds.find((s) => s.key === 'fairfield')?.seed;
  const a6 = seeds.find((s) => s.key === 'a6')?.seed;
  const q2 = seeds.find((s) => s.key === 'q2')?.seed;
  const r3 = seeds.find((s) => s.key === 'r3')?.seed;
  const r4 = seeds.find((s) => s.key === 'r4')?.seed;
  const r5 = seeds.find((s) => s.key === 'r5')?.seed;
  const otc2 = seeds.find((s) => s.key === 'otc2')?.seed;
  const calc001 = seeds.find((s) => s.key === 'calc001')?.seed;
  const infectiousMock = seeds.find((s) => s.key === 'infectiousMock')?.seed;
  const cardiometabolicMock = seeds.find((s) => s.key === 'cardiometabolicMock')?.seed;
  const advancedMasteryMock = seeds.find((s) => s.key === 'advancedMasteryMock')?.seed;

  assert.ok(
    a4 &&
      fairfield &&
      a6 &&
      q2 &&
      r3 &&
      r4 &&
      r5 &&
      otc2 &&
      calc001 &&
      infectiousMock &&
      cardiometabolicMock &&
      advancedMasteryMock,
  );
  assert.equal(a4.questions.length, 69);
  assert.equal(a4.isPaid, false);
  assert.equal(a4.creditCost, 0);
  assert.equal(a4.isTimed, false);

  assert.equal(fairfield.questions.length, 50);
  assert.equal(fairfield.isPaid, true);
  assert.equal(fairfield.creditCost, 5);
  assert.equal(fairfield.isTimed, true);
  assert.equal(fairfield.timeLimitMinutes, 60);

  assert.equal(a6.questions.length, 94);
  assert.equal(a6.isPaid, false);
  assert.equal(a6.creditCost, 0);
  assert.equal(a6.isTimed, false);
  assert.equal(
    a6.questions.every((q) => typeof q.correctIndex === 'number' && q.correctIndex >= 0),
    true,
  );

  assert.equal(q2.questions.length, 50);
  assert.equal(q2.difficulty, 'medium');
  assert.equal(q2.isPaid, true);
  assert.equal(q2.creditCost, 5);

  assert.equal(r3.questions.length, 50);
  assert.equal(r3.difficulty, 'easy');
  assert.equal(r3.isPaid, false);
  assert.equal(r3.creditCost, 0);

  assert.equal(r4.questions.length, 58);
  assert.equal(r4.difficulty, 'hard');
  assert.equal(r4.isPaid, true);
  assert.equal(r4.creditCost, 7);

  assert.equal(r5.questions.length, 60);
  assert.equal(r5.difficulty, 'medium');
  assert.equal(r5.isPaid, true);
  assert.equal(r5.creditCost, 5);

  assert.equal(otc2.questions.length, 48);
  assert.equal(otc2.difficulty, 'easy');
  assert.equal(otc2.isPaid, false);
  assert.equal(otc2.creditCost, 0);

  assert.equal(calc001.questions.length, 43);
  assert.equal(calc001.difficulty, 'hard');
  assert.equal(calc001.isPaid, true);
  assert.equal(calc001.creditCost, 7);

  assert.equal(infectiousMock.questions.length, 56);
  assert.equal(infectiousMock.difficulty, 'medium');
  assert.equal(infectiousMock.isPaid, true);
  assert.equal(infectiousMock.creditCost, 5);
  assert.equal(infectiousMock.isPublished, true);

  assert.equal(cardiometabolicMock.questions.length, 64);
  assert.equal(cardiometabolicMock.difficulty, 'medium');
  assert.equal(cardiometabolicMock.isPaid, true);
  assert.equal(cardiometabolicMock.creditCost, 6);
  assert.equal(cardiometabolicMock.isPublished, true);

  assert.equal(advancedMasteryMock.questions.length, 68);
  assert.equal(advancedMasteryMock.difficulty, 'hard');
  assert.equal(advancedMasteryMock.isPaid, true);
  assert.equal(advancedMasteryMock.creditCost, 9);
  assert.equal(advancedMasteryMock.isPublished, true);
});

test('findMissingInitialPapers matches backend UUID records by title or sourceFileName', () => {
  const missingWhenEmpty = findMissingInitialPapers([
    { id: 'uuid-sample', title: 'Cardiovascular Basics Quiz', sourceFileName: null },
  ]);
  assert.deepEqual(
    missingWhenEmpty.map((m) => m.key),
    [
      'a4',
      'fairfield',
      'a6',
      'q2',
      'r3',
      'r4',
      'r5',
      'otc2',
      'calc001',
      'infectiousMock',
      'cardiometabolicMock',
      'advancedMasteryMock',
      'mediumMockA',
      'mediumMockB',
      'mediumMockC',
      'mediumMockD',
      'mediumMockE',
    ],
  );

  const partial = findMissingInitialPapers([
    {
      id: 'uuid-1',
      title: 'Fairfield College Mock Paper 6 – Pharmacy Practice & Calculations',
      sourceFileName: null,
    },
    {
      id: 'uuid-2',
      title: 'Custom Uploaded Name',
      sourceFileName: 'a4-pharmacy-training-questions-1_dc79f1eb.md',
    },
    {
      id: 'uuid-3',
      title: 'A6 – Pharmacy Practice Mock Questions',
      sourceFileName: null,
    },
    {
      id: 'uuid-4',
      title: 'Q2: Pharmacy Ethics, Act 857 & Dispensing Practice',
      sourceFileName: null,
    },
  ]);
  assert.deepEqual(
    partial.map((m) => m.key),
    [
      'r3',
      'r4',
      'r5',
      'otc2',
      'calc001',
      'infectiousMock',
      'cardiometabolicMock',
      'advancedMasteryMock',
      'mediumMockA',
      'mediumMockB',
      'mediumMockC',
      'mediumMockD',
      'mediumMockE',
    ],
  );

  const calcSeed = getInitialPracticePaperSeeds().find((s) => s.key === 'calc001')!;
  assert.equal(
    matchesInitialPaper(
      { id: 'uuid-calc', title: 'Uploaded Calc', sourceFileName: 'CALCULATION_001_db77f712.pdf' },
      calcSeed,
    ),
    true,
  );
});

test('findOutdatedComprehensivePapers detects legacy v4 topic-based titles for upgrade and ignores up-to-date v5 titles', () => {
  const outdated = findOutdatedComprehensivePapers([
    {
      id: 'db-id-1',
      title: 'Ghana STG Infectious Diseases & Antimicrobial Stewardship Mock',
      sourceFileName: null,
    },
    {
      id: 'db-id-2',
      title: 'Cardiometabolic, Endocrine & Chronic Care Therapeutics Exam',
      sourceFileName: null,
    },
    {
      id: 'db-id-3',
      title: 'Advanced Clinical PK, Calculations & Act 857 Mastery Exam',
      sourceFileName: null,
    },
  ]);

  assert.equal(outdated.length, 3);
  assert.deepEqual(
    outdated.map((entry) => entry.existing.id),
    ['db-id-1', 'db-id-2', 'db-id-3'],
  );
  assert.deepEqual(
    outdated.map((entry) => entry.descriptor.seed.title),
    [
      'Comprehensive Pharmacy Licensure Mock Exam I — Clinical, Dispensing & STG',
      'Comprehensive Pharmacy Licensure Mock Exam II — Therapeutics, Law & Care',
      'Comprehensive Pharmacy Licensure Mastery Exam III — Advanced Practice',
    ],
  );

  const upToDate = findOutdatedComprehensivePapers([
    {
      id: 'db-id-1',
      title: 'Comprehensive Pharmacy Licensure Mock Exam I — Clinical, Dispensing & STG',
      sourceFileName: null,
    },
    {
      id: 'db-id-2',
      title: 'Comprehensive Pharmacy Licensure Mock Exam II — Therapeutics, Law & Care',
      sourceFileName: null,
    },
    {
      id: 'db-id-3',
      title: 'Comprehensive Pharmacy Licensure Mastery Exam III — Advanced Practice',
      sourceFileName: null,
    },
  ]);
  assert.deepEqual(upToDate, []);
});

test('auto-sync marker tracks completion per admin user', () => {
  clearAutoSyncedInitialPapersForTesting();
  assert.equal(hasAutoSyncedInitialPapers('admin-1'), false);
  markAutoSyncedInitialPapers('admin-1');
  assert.equal(hasAutoSyncedInitialPapers('admin-1'), true);
  assert.equal(hasAutoSyncedInitialPapers('admin-2'), false);
});
