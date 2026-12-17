import test from 'node:test';
import assert from 'node:assert/strict';
import type { AdminPracticeTest } from '../types/medpilot';
import {
  buildInspirationContext,
  ensureUniqueTestTitle,
  findMatchingPracticeTest,
  inspectRawUploadedTestSyncNeed,
  isNearDuplicateQuestion,
  normalizeGeneratedTestDraft,
  parseJsonFromAiResponse,
  sanitizeAndDeduplicateGeneratedQuestions,
} from './aiTestGenerator';

const SAMPLE_LIBRARY: AdminPracticeTest[] = [
  {
    id: 'test-1',
    title: 'Fairfield College Mock Paper 6',
    description: 'Timed calculation and pharmacy practice mock exam.',
    sourceFileName: 'fairfield.md',
    difficulty: 'hard',
    isPaid: true,
    creditCost: 7,
    isTimed: true,
    timeLimitMinutes: 45,
    isPublished: true,
    questionCount: 50,
    createdAt: '2026-11-20T10:00:00Z',
    questions: [
      {
        id: 'q1',
        questionNumber: 1,
        question: 'What is the first-line artemisinin-based combination therapy for uncomplicated malaria in adults under Ghana STG?',
        options: ['Artesunate-amodiaquine', 'Quinine sulfate', 'Chloroquine', 'Sulfadoxine-pyrimethamine'],
        correctIndex: 0,
        explanation: 'Ghana STG recommends ACTs such as artemether-lumefantrine or artesunate-amodiaquine.',
      },
      {
        id: 'q2',
        question: 'A pharmacist dissolves 25 g of dextrose in 500 mL of water. Calculate the percentage w/v strength.',
        options: ['2.5% w/v', '5% w/v', '10% w/v', '12.5% w/v'],
        correctIndex: 1,
      },
    ],
  },
];

test('buildInspirationContext extracts library style summaries and exclusion lists without duplicating entries', () => {
  const ctx = buildInspirationContext(SAMPLE_LIBRARY, {
    extraAvoidTitles: ['Fairfield College Mock Paper 6', 'AI Generated Series 1'],
    extraAvoidQuestions: [
      'A pharmacist dissolves 25 g of dextrose in 500 mL of water. Calculate the percentage w/v strength.',
      'Which storage temperature range applies to reconstituted amoxicillin suspension?',
    ],
  });

  assert.equal(ctx.inspiredCount, 1);
  assert.ok(ctx.inspirationSummary.includes('Fairfield College Mock Paper 6'));
  assert.ok(ctx.inspirationSummary.includes('Sample style:'));
  assert.deepEqual(ctx.avoidTitles, ['Fairfield College Mock Paper 6', 'AI Generated Series 1']);
  assert.equal(ctx.avoidQuestionStems.length, 3);
});

test('isNearDuplicateQuestion flags exact matches and close paraphrases while allowing distinct clinical questions', () => {
  const existing = [
    'What is the first-line artemisinin-based combination therapy for uncomplicated malaria in adults under Ghana STG?',
    'A pharmacist dissolves 25 g of dextrose in 500 mL of water. Calculate the percentage w/v strength.',
  ];

  // Exact or punctuation/case variant
  assert.equal(
    isNearDuplicateQuestion(
      'what is the first line artemisinin based combination therapy for uncomplicated malaria in adults under ghana stg',
      existing,
    ),
    true,
  );

  // Near-duplicate rephrase sharing nearly identical clinical tokens
  assert.equal(
    isNearDuplicateQuestion(
      'Under Ghana STG, what is the first-line artemisinin-based combination therapy for uncomplicated malaria in adults?',
      existing,
    ),
    true,
  );

  // Distinct clinical scenario on malaria (severe malaria in pregnancy) must NOT be flagged
  assert.equal(
    isNearDuplicateQuestion(
      'Which parenteral antimalarial is preferred for severe Plasmodium falciparum malaria during the first trimester of pregnancy?',
      existing,
    ),
    false,
  );
});

test('sanitizeAndDeduplicateGeneratedQuestions drops duplicates, invalid indices, and incomplete options', () => {
  const rawCandidates = [
    // Duplicate of existing DB question
    {
      question: 'What is the first-line artemisinin-based combination therapy for uncomplicated malaria in adults under Ghana STG?',
      options: ['Artemether-lumefantrine', 'Quinine', 'Chloroquine', 'Doxycycline'],
      correctIndex: 0,
      explanation: 'Duplicate stem.',
    },
    // Invalid correctIndex out of range
    {
      question: 'Which diuretic causes hypokalemia and hyperuricemia via NKCC2 inhibition?',
      options: ['Furosemide', 'Spironolactone', 'Amiloride', 'Eplerenone'],
      correctIndex: 7,
      explanation: 'Out of bounds.',
    },
    // Valid distinct question #1
    {
      question: 'Which loop diuretic inhibits the Na-K-2Cl cotransporter in the thick ascending limb of Henle?',
      options: ['Furosemide', 'Hydrochlorothiazide', 'Spironolactone', 'Acetazolamide'],
      correctIndex: 0,
      explanation: 'Furosemide blocks NKCC2 in the thick ascending limb.',
    },
    // Intra-batch duplicate of question #1
    {
      question: 'Which loop diuretic inhibits the Na K 2Cl cotransporter in the thick ascending limb of Henle',
      options: ['Furosemide', 'Bendroflumethiazide', 'Amiloride', 'Mannitol'],
      correctIndex: 0,
      explanation: 'Duplicate within batch.',
    },
    // Valid distinct question #2
    {
      question: 'Under Ghana Health Professions Regulatory Bodies Act 857, which body registers pharmacists and pharmacy technicians?',
      options: ['Pharmacy Council', 'Food and Drugs Authority', 'Medical and Dental Council', 'HeFRA'],
      correctIndex: 0,
      explanation: 'Act 857 Part Four vests pharmacist and premises regulation in the Pharmacy Council.',
    },
  ];

  const clean = sanitizeAndDeduplicateGeneratedQuestions(rawCandidates, {
    existingStems: [SAMPLE_LIBRARY[0].questions[0].question],
    targetCount: 5,
    idPrefix: 'unit-ai',
  });

  assert.equal(clean.length, 2);
  assert.equal(clean[0].id, 'unit-ai-1');
  assert.equal(clean[0].questionNumber, 1);
  assert.equal(clean[0].correctIndex, 0);
  assert.equal(clean[1].id, 'unit-ai-2');
  assert.equal(clean[1].questionNumber, 2);
  assert.ok(clean[1].question.includes('Act 857'));
});

test('normalizeGeneratedTestDraft enforces unique title, preserves explicit custom credits, and configures timed settings', () => {
  const uniqueTitle = ensureUniqueTestTitle('Fairfield College Mock Paper 6', [
    'Fairfield College Mock Paper 6',
  ]);
  assert.notEqual(uniqueTitle.toLowerCase(), 'fairfield college mock paper 6');

  const draft = normalizeGeneratedTestDraft(
    {
      title: 'Fairfield College Mock Paper 6',
      description: 'Original Ghana STG clinical therapeutics and calculations mock exam.',
      questions: [
        {
          question: 'Which antihypertensive is contraindicated in pregnancy due to fetal renal dysplasia risk?',
          options: ['Methyldopa', 'Nifedipine', 'Lisinopril', 'Labetalol'],
          correctIndex: 2,
          explanation: 'ACE inhibitors such as lisinopril are teratogenic in pregnancy.',
        },
        {
          question: 'How many milligrams of potassium permanganate are needed to prepare 400 mL of a 1 in 4000 solution?',
          options: ['50 mg', '100 mg', '200 mg', '400 mg'],
          correctIndex: 1,
          explanation: '1 g in 4000 mL equals 0.1 g (100 mg) in 400 mL.',
        },
        {
          question: 'Which enzyme is irreversibly inhibited by aspirin in platelets?',
          options: ['Cyclooxygenase-1', 'Lipoxygenase', 'Phosphodiesterase', 'Thrombin'],
          correctIndex: 0,
          explanation: 'Low-dose aspirin irreversibly acetylates platelet COX-1.',
        },
      ],
    },
    {
      questionCount: 3,
      difficulty: 'hard',
      isPaid: true,
      explicitCreditCost: 14,
      isTimed: true,
      timeLimitMinutes: 25,
      avoidTitles: ['Fairfield College Mock Paper 6'],
      avoidQuestionStems: SAMPLE_LIBRARY[0].questions.map((q) => q.question),
      sourceInspirationCount: 1,
    },
  );

  assert.notEqual(draft.title, 'Fairfield College Mock Paper 6');
  assert.equal(draft.difficulty, 'hard');
  assert.equal(draft.isPaid, true);
  assert.equal(draft.creditCost, 14);
  assert.equal(draft.isTimed, true);
  assert.equal(draft.timeLimitMinutes, 25);
  assert.equal(draft.questions.length, 3);
  assert.equal(draft.sourceInspirationCount, 1);
});

test('parseJsonFromAiResponse strips markdown json fences and parses clean payloads', () => {
  const fenced = '```json\n{"title":"Ghana Clinical Exam","questions":[]}\n```';
  const parsed = parseJsonFromAiResponse(fenced) as { title: string; questions: unknown[] };
  assert.equal(parsed.title, 'Ghana Clinical Exam');
  assert.deepEqual(parsed.questions, []);
});

test('inspectRawUploadedTestSyncNeed flags omitted or draft isPublished even before normalizer defaults', () => {
  // Backend omits isPublished -> must still trigger follow-up update to ensure publication!
  assert.equal(
    inspectRawUploadedTestSyncNeed(
      { id: 't-1', title: 'Mock A', difficulty: 'medium', isPaid: false },
      { difficulty: 'medium', isPaid: false, creditCost: 0, isTimed: false, isPublished: true },
    ),
    true,
  );

  // Backend returns snake_case is_published: false when publish=true was requested -> must trigger update
  assert.equal(
    inspectRawUploadedTestSyncNeed(
      { id: 't-2', title: 'Mock B', difficulty: 'hard', is_paid: true, credit_cost: 8, is_published: false },
      { difficulty: 'hard', isPaid: true, creditCost: 8, isTimed: false, isPublished: true },
    ),
    true,
  );

  // Backend explicitly confirms all expected metadata -> no follow-up update needed
  assert.equal(
    inspectRawUploadedTestSyncNeed(
      {
        id: 't-3',
        title: 'Mock C',
        difficulty: 'hard',
        isPaid: true,
        creditCost: 8,
        isTimed: true,
        isPublished: true,
      },
      { difficulty: 'hard', isPaid: true, creditCost: 8, isTimed: true, isPublished: true },
    ),
    false,
  );
});

test('findMatchingPracticeTest matches by id first and falls back to normalized title', () => {
  const list = [
    { id: 'db-101', title: 'Ghana STG Antimalarial Mastery' },
    { id: 'db-102', title: 'Act 857 Regulatory Mock' },
  ];

  assert.equal(findMatchingPracticeTest(list, { id: 'db-102', title: 'Anything' })?.id, 'db-102');
  assert.equal(
    findMatchingPracticeTest(list, { id: 'missing-id', title: 'ghana stg antimalarial mastery!' })?.id,
    'db-101',
  );
  assert.equal(findMatchingPracticeTest(list, { id: 'missing', title: 'Unlisted Exam' }), undefined);
});

