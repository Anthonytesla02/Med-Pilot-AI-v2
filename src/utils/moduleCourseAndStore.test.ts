import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFERENTIAL_DIAGNOSIS_COURSE_MARKDOWN,
  DIFFERENTIAL_DIAGNOSIS_MODULE_ID,
  DIFFERENTIAL_DIAGNOSIS_SOURCE_FILE,
  createSeededDifferentialDiagnosisModule,
} from './differentialDiagnosisCourseSeed';
import {
  PRACTICAL_PHARMACY_COURSE_MARKDOWN,
  PRACTICAL_PHARMACY_MODULE_ID,
  PRACTICAL_PHARMACY_SOURCE_FILE,
  createSeededPracticalPharmacyModule,
} from './practicalPharmacyCourseSeed';
import {
  CLINICAL_COURSE_SPECS,
  COURSE_02_RESPIRATORY_MODULE_ID,
  COURSE_03_GASTROINTESTINAL_MODULE_ID,
  COURSE_04_CARDIOVASCULAR_MODULE_ID,
  COURSE_05_ENDOCRINE_MODULE_ID,
  COURSE_06_INFECTIOUS_MODULE_ID,
  createSeededClinicalSystemsCourses,
} from './clinicalSystemsCoursesSeed';
import {
  COURSE_07_GENERAL_PHARMACOLOGY_MODULE_ID,
  COURSE_08_DRUG_CLASSIFICATION_MODULE_ID,
  COURSE_09_ADR_SAFETY_MODULE_ID,
  COURSE_10_DRUG_INTERACTIONS_MODULE_ID,
  COURSE_11_ANTIBIOTIC_STEWARDSHIP_MODULE_ID,
  COURSE_12_SPECIAL_POPULATIONS_MODULE_ID,
  PHARMACOLOGY_COURSE_SPECS,
  createSeededPharmacologyCourses,
} from './pharmacologyCoursesSeed';
import { parseMarkdownCourse } from './moduleMarkdownParser';
import {
  calculateModuleCreditCost,
  resolveEffectiveModuleCreditCost,
} from './modulePricing';
import {
  ModulePaymentRequiredError,
  buildLocalModuleSummary,
  clearModulesStoreMemoryForTesting,
  completeModuleSubtopicLocally,
  getLocalModuleDetail,
  getLocalModuleQuiz,
  getModulePricingOverride,
  getUserModuleCreditDeduction,
  hasUserPurchasedModule,
  listUserLocalModuleTransactions,
  mergeServerModulePricingOverrides,
  purchaseModuleLocally,
  readAllLocalModules,
  saveLocalModuleRecord,
  setModulePricingOverride,
  submitLocalModuleQuiz,
} from './modulesStore';

test('calculateModuleCreditCost scales by subtopic scope and difficulty and respects admin override', () => {
  const shortEasy = calculateModuleCreditCost({
    topicCount: 1,
    subtopicCount: 8,
    quizQuestionCount: 5,
    difficulty: 'easy',
  });
  const shortHard = calculateModuleCreditCost({
    topicCount: 1,
    subtopicCount: 8,
    quizQuestionCount: 5,
    difficulty: 'hard',
  });
  const flagshipHard = calculateModuleCreditCost({
    topicCount: 14,
    subtopicCount: 97,
    quizQuestionCount: 15,
    difficulty: 'hard',
  });

  assert.ok(shortHard > shortEasy);
  assert.equal(flagshipHard, 27);
  assert.equal(
    resolveEffectiveModuleCreditCost({
      isPaid: false,
      explicitCreditCost: 27,
      topicCount: 14,
      subtopicCount: 97,
      quizQuestionCount: 15,
      difficulty: 'hard',
    }),
    0,
  );
  assert.equal(
    resolveEffectiveModuleCreditCost({
      isPaid: true,
      explicitCreditCost: 35,
      topicCount: 14,
      subtopicCount: 97,
      quizQuestionCount: 15,
      difficulty: 'hard',
    }),
    35,
  );
});

test('Differential Diagnosis in Pharmacy seed retains original markdown verbatim and all case studies & quiz keys', () => {
  const diskPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio',
    DIFFERENTIAL_DIAGNOSIS_SOURCE_FILE,
  );
  const diskMarkdown = fs.readFileSync(diskPath, 'utf8');
  assert.equal(DIFFERENTIAL_DIAGNOSIS_COURSE_MARKDOWN, diskMarkdown);

  const seeded = createSeededDifferentialDiagnosisModule();
  assert.equal(seeded.id, DIFFERENTIAL_DIAGNOSIS_MODULE_ID);
  assert.equal(seeded.isPaid, true);
  assert.equal(seeded.difficulty, 'hard');
  assert.equal(seeded.creditCost, 27);
  assert.equal(seeded.preserveVerbatim, true);
  assert.equal(seeded.topicCount, 14);
  assert.equal(seeded.subtopicCount, 97);
  assert.equal(seeded.quizQuestionCount, 15);

  const allSubtopics = seeded.topics.flatMap((t) => t.subtopics);
  assert.equal(allSubtopics.length, 97);

  // Verify Module 8 retains all 15 worked pharmacy case studies verbatim
  const module8 = seeded.topics.find((t) => t.title.includes('Module 8'));
  assert.ok(module8, 'Module 8 topic should be present');
  assert.equal(module8.subtopics.length, 16); // Intro + Case 1..15
  for (let i = 1; i <= 15; i += 1) {
    assert.ok(
      module8.subtopics.some((sub) => new RegExp(`^Case\\s+${i}\\b`).test(sub.title)),
      `Expected Case ${i} subtopic in Module 8`,
    );
  }

  // Verify original English prose, tables, and referral template are retained verbatim
  const combinedContent = allSubtopics.map((s) => s.content).join('\n');
  assert.ok(combinedContent.includes('PHARMACY REFERRAL NOTE'));
  assert.ok(combinedContent.includes('SOCRATES'));
  assert.ok(combinedContent.includes('Ghana Standard Treatment Guidelines'));

  // Verify all 15 extracted quiz questions have valid answers & Section 9.3 rationales
  const questions = seeded.quizQuestions ?? [];
  assert.equal(questions.length, 15);
  for (const q of questions) {
    assert.ok(q.options.length >= 4, `Question ${q.id} should have 4 options`);
    assert.ok(
      typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `Question ${q.id} must have valid correctIndex`,
    );
    assert.ok(q.explanation && q.explanation.length > 15, `Question ${q.id} must retain rationale`);
  }
});

test('Practical Pharmacy Skills and Dispensing seed retains original markdown verbatim, 20 cases, quiz keys, and paid status', () => {
  const diskPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio',
    PRACTICAL_PHARMACY_SOURCE_FILE,
  );
  const diskMarkdown = fs.readFileSync(diskPath, 'utf8');
  assert.equal(PRACTICAL_PHARMACY_COURSE_MARKDOWN, diskMarkdown);

  const seeded = createSeededPracticalPharmacyModule();
  assert.equal(seeded.id, PRACTICAL_PHARMACY_MODULE_ID);
  assert.equal(seeded.isPaid, true);
  assert.equal(seeded.isPublished, true);
  assert.equal(seeded.difficulty, 'hard');
  assert.equal(seeded.creditCost, 37);
  assert.equal(seeded.preserveVerbatim, true);
  assert.equal(seeded.topicCount, 18);
  assert.equal(seeded.subtopicCount, 146);
  assert.equal(seeded.quizQuestionCount, 15);

  const module10 = seeded.topics.find((t) => t.title.includes('Module 10'));
  assert.ok(module10 && module10.title.includes('OTC Medication Management'));

  // Verify Module 11 retains all 20 practical simulation cases verbatim
  const module11 = seeded.topics.find((t) => t.title.includes('Module 11'));
  assert.ok(module11, 'Module 11 topic should be present');
  assert.equal(module11.subtopics.length, 21); // Intro + Case 1..20
  for (let i = 1; i <= 20; i += 1) {
    assert.ok(
      module11.subtopics.some((sub) => new RegExp(`^Case\\s+${i}\\b`).test(sub.title)),
      `Expected Case ${i} subtopic in Module 11`,
    );
  }

  // Verify Module 5 calculation practice questions & end sections remain verbatim
  assert.ok(
    seeded.topics[0]?.subtopics.some((s) =>
      s.title.includes('Important professional and safety notice'),
    ),
  );
  const combinedContent = seeded.topics
    .flatMap((t) => t.subtopics)
    .map((s) => s.content)
    .join('\n');
  assert.ok(combinedContent.includes('Health Professions Regulatory Bodies Act, 2013 (Act 857)'));
  assert.ok(combinedContent.includes('Active pharmaceutical ingredient (API)'));
  assert.ok(combinedContent.includes('Patient safety comes before speed.'));
  assert.ok(combinedContent.includes('Pharmacy Council Ghana'));

  // Verify all 15 quiz questions from Section 12.1 + inline ### Answer key parsed cleanly without stray **
  const questions = seeded.quizQuestions ?? [];
  assert.equal(questions.length, 15);
  for (const q of questions) {
    assert.ok(!q.question.includes('**'), `Question ${q.id} should not contain stray **`);
    assert.equal(q.options.length, 4, `Question ${q.id} should have 4 options`);
    assert.ok(
      typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `Question ${q.id} must have valid correctIndex`,
    );
  }
  assert.equal(questions[0]?.correctIndex, 2); // 1. C
  assert.equal(questions[2]?.correctIndex, 1); // 3. B
  assert.equal(questions[8]?.correctIndex, 0); // 9. A
  assert.equal(questions[14]?.correctIndex, 2); // 15. C
});

test('parseMarkdownCourse parses custom markdown with heading topics, bold questions, and inline ### Answer key', () => {
  const sample = `# Ghana Clinical Pharmacy Mini Course
Concise overview sentence for pharmacists.

# Module 1: Triage Fundamentals
## 1.1 Red Flag Screening
Always screen for tachypnoea and hypoxia first.

## 1.2 Referral Communication
Send vitals and duration clearly.

# Module 2: Assessment Quiz
## 2.1 Written knowledge assessment
**1. Which sign requires urgent referral?**
A. Mild dry cough for 1 day
B. Silent chest and cyanosis
C. Mild sore throat
D. Seasonal sneezing

### Answer key
1. B
`;
  const parsed = parseMarkdownCourse(sample, { fileName: 'sample-course.md' });
  assert.equal(parsed.title, 'Ghana Clinical Pharmacy Mini Course');
  // Cover heading merges into first topic's course guide; Quiz-only H1 extracts directly into quizQuestions
  assert.equal(parsed.topics.length, 1);
  assert.equal(parsed.topics[0]?.subtopics.length, 3);
  assert.equal(parsed.quizQuestions.length, 1);
  assert.equal(parsed.quizQuestions[0]?.question, 'Which sign requires urgent referral?');
  assert.equal(parsed.quizQuestions[0]?.correctIndex, 1);
});

test('Practical Pharmacy course requires payment before reading/quiz and unlocks once purchased', () => {
  clearModulesStoreMemoryForTesting();

  const modules = readAllLocalModules();
  const ppsd = modules.find((m) => m.id === PRACTICAL_PHARMACY_MODULE_ID);
  assert.ok(ppsd, 'Practical Pharmacy module should be pre-seeded');

  const userId = 'learner-ppsd-1';
  const summary = buildLocalModuleSummary(ppsd, userId);
  assert.equal(summary.isPaid, true);
  assert.equal(summary.creditCost, 37);
  assert.equal(summary.isPurchased, false);

  assert.throws(
    () => getLocalModuleDetail(ppsd.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 37,
  );
  assert.throws(
    () => getLocalModuleQuiz(ppsd.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 37,
  );

  assert.throws(
    () =>
      purchaseModuleLocally({
        module: summary,
        userId,
        availableCredits: 20,
      }),
    /Insufficient credits:.*37 credits/,
  );

  const unlocked = purchaseModuleLocally({
    module: summary,
    userId,
    availableCredits: 50,
  });
  assert.equal(unlocked.alreadyPurchased, false);
  assert.equal(unlocked.creditsSpent, 37);
  assert.equal(unlocked.remainingCredits, 13);
  assert.equal(unlocked.module.isPurchased, true);

  const detail = getLocalModuleDetail(ppsd.id, userId);
  assert.ok(detail);
  assert.equal(detail.topics.length, 18);

  const firstSub = detail.topics[0]!.subtopics[0]!;
  const progress = completeModuleSubtopicLocally(userId, firstSub.id, true);
  assert.ok(progress);
  assert.equal(progress.completedSubtopics, 1);
  assert.equal(progress.subtopicCount, 146);

  const quiz = getLocalModuleQuiz(ppsd.id, userId)!;
  assert.equal(quiz.length, 15);
  const quizResult = submitLocalModuleQuiz(
    ppsd.id,
    quiz.map((q) => ({ questionId: q.id, selectedIndex: q.correctIndex ?? 0 })),
    userId,
  );
  assert.equal(quizResult.score, 100);
  assert.equal(quizResult.passed, true);

  // Saving an extra custom module preserves all pre-seeded courses
  saveLocalModuleRecord({
    ...ppsd,
    id: 'local-mod:custom-extra',
    title: 'Custom Extra Check',
    sortOrder: 9,
  });
  const afterSave = readAllLocalModules();
  assert.ok(afterSave.some((m) => m.id === PRACTICAL_PHARMACY_MODULE_ID));
  assert.ok(afterSave.some((m) => m.id === DIFFERENTIAL_DIAGNOSIS_MODULE_ID));
});

test('modulesStore enforces one-time payment gate, credit deduction, progress, and admin pricing overrides', () => {
  clearModulesStoreMemoryForTesting();

  const modules = readAllLocalModules();
  const ddx = modules.find((m) => m.id === DIFFERENTIAL_DIAGNOSIS_MODULE_ID);
  assert.ok(ddx, 'Differential Diagnosis module should be pre-seeded');

  const userId = 'learner-user-1';
  const lockedSummary = buildLocalModuleSummary(ddx, userId);
  assert.equal(lockedSummary.isPaid, true);
  assert.equal(lockedSummary.creditCost, 27);
  assert.equal(lockedSummary.isPurchased, false);

  assert.throws(
    () => getLocalModuleDetail(ddx.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 27,
  );
  assert.throws(
    () => getLocalModuleQuiz(ddx.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 27,
  );

  // Admin preview can bypass payment gate without spending credits
  const adminPreview = getLocalModuleDetail(ddx.id, 'admin-user-1', {
    bypassPaymentGate: true,
    includeDrafts: true,
  });
  assert.ok(adminPreview);
  assert.equal(adminPreview.topics.length, 14);

  // Insufficient balance fails cleanly
  assert.throws(
    () =>
      purchaseModuleLocally({
        module: lockedSummary,
        userId,
        availableCredits: 10,
      }),
    /Insufficient credits:.*27 credits/,
  );
  assert.equal(hasUserPurchasedModule(userId, ddx.id), false);

  // Successful one-time purchase deducts 27 credits and unlocks detail + quiz
  const purchaseRes = purchaseModuleLocally({
    module: lockedSummary,
    userId,
    availableCredits: 30,
  });
  assert.equal(purchaseRes.alreadyPurchased, false);
  assert.equal(purchaseRes.creditsSpent, 27);
  assert.equal(purchaseRes.remainingCredits, 3);
  assert.equal(purchaseRes.module.isPurchased, true);
  assert.equal(getUserModuleCreditDeduction(userId), 27);
  assert.equal(listUserLocalModuleTransactions(userId).length, 1);

  // Repeating purchase does not double-charge
  const repeatRes = purchaseModuleLocally({
    module: purchaseRes.module,
    userId,
    availableCredits: 3,
  });
  assert.equal(repeatRes.alreadyPurchased, true);
  assert.equal(repeatRes.creditsSpent, 0);
  assert.equal(getUserModuleCreditDeduction(userId), 27);

  // Detail & quiz now open, and lesson completion updates progress
  const unlockedDetail = getLocalModuleDetail(ddx.id, userId);
  assert.ok(unlockedDetail);
  const firstSub = unlockedDetail.topics[0]!.subtopics[0]!;
  const progressAfterOne = completeModuleSubtopicLocally(userId, firstSub.id, true);
  assert.ok(progressAfterOne);
  assert.equal(progressAfterOne.completedSubtopics, 1);
  assert.equal(progressAfterOne.subtopicCount, 97);

  // Submitting all 15 correct answers passes with 100%
  const quizQuestions = getLocalModuleQuiz(ddx.id, userId)!;
  const quizResult = submitLocalModuleQuiz(
    ddx.id,
    quizQuestions.map((q) => ({ questionId: q.id, selectedIndex: q.correctIndex ?? 0 })),
    userId,
  );
  assert.equal(quizResult.score, 100);
  assert.equal(quizResult.passed, true);

  // Admin pricing override adjusts cost / free tier cleanly
  setModulePricingOverride(ddx.id, {
    isPaid: true,
    creditCost: 35,
    difficulty: 'hard',
    title: ddx.title,
    sourceFileName: ddx.sourceFileName,
  });
  const override = getModulePricingOverride({ id: ddx.id, title: ddx.title });
  assert.ok(override);
  assert.equal(override.creditCost, 35);
});

test('module pricing overrides match by id, sourceFileName, and title independently and merge newer server overrides', () => {
  clearModulesStoreMemoryForTesting();

  // Set pricing override using remote ID + sourceFileName + title
  setModulePricingOverride('remote-mod-101', {
    isPaid: true,
    creditCost: 14,
    difficulty: 'hard',
    title: 'Ghana STG Clinical Orientation',
    sourceFileName: 'stg_orientation.md',
  });

  // Lookup succeeds even if caller only has title (no sourceFileName, different id)
  const byTitleOnly = getModulePricingOverride({
    id: 'other-id',
    title: 'Ghana STG Clinical Orientation',
  });
  assert.ok(byTitleOnly);
  assert.equal(byTitleOnly.isPaid, true);
  assert.equal(byTitleOnly.creditCost, 14);
  assert.equal(byTitleOnly.difficulty, 'hard');

  // Lookup succeeds by sourceFileName alone
  const bySourceOnly = getModulePricingOverride({
    id: 'other-id',
    sourceFileName: 'STG_ORIENTATION.MD',
  });
  assert.ok(bySourceOnly);
  assert.equal(bySourceOnly.creditCost, 14);

  // Server merge updates older local override with newer server timestamp
  mergeServerModulePricingOverrides({
    'id:remote-mod-101': {
      isPaid: true,
      creditCost: 22,
      difficulty: 'hard',
      updatedAt: '2099-01-01T00:00:00.000Z',
    },
    'title:ghana stg clinical orientation': {
      isPaid: true,
      creditCost: 22,
      difficulty: 'hard',
      updatedAt: '2099-01-01T00:00:00.000Z',
    },
  });

  const merged = getModulePricingOverride({ title: 'Ghana STG Clinical Orientation' });
  assert.ok(merged);
  assert.equal(merged.creditCost, 22);
});

test('Courses 02-06 retain original markdown verbatim, medium difficulty & medium credit pricing, and all exam questions', () => {
  const expectedSpecs = [
    {
      id: COURSE_02_RESPIRATORY_MODULE_ID,
      topics: 9,
      subtopics: 21,
      quiz: 20,
      creditCost: 12,
      keyPhrase: 'pMDI with spacer',
    },
    {
      id: COURSE_03_GASTROINTESTINAL_MODULE_ID,
      topics: 9,
      subtopics: 21,
      quiz: 20,
      creditCost: 12,
      keyPhrase: 'Helicobacter pylori',
    },
    {
      id: COURSE_04_CARDIOVASCULAR_MODULE_ID,
      topics: 9,
      subtopics: 20,
      quiz: 20,
      creditCost: 10,
      keyPhrase: 'last-known-well time',
    },
    {
      id: COURSE_05_ENDOCRINE_MODULE_ID,
      topics: 9,
      subtopics: 20,
      quiz: 20,
      creditCost: 10,
      keyPhrase: 'Diabetic ketoacidosis',
    },
    {
      id: COURSE_06_INFECTIOUS_MODULE_ID,
      topics: 9,
      subtopics: 24,
      quiz: 25,
      creditCost: 12,
      keyPhrase: 'AWaRe',
    },
  ];

  const seededCourses = createSeededClinicalSystemsCourses();
  assert.equal(seededCourses.length, 5);
  assert.equal(CLINICAL_COURSE_SPECS.length, 5);

  for (let i = 0; i < CLINICAL_COURSE_SPECS.length; i += 1) {
    const spec = CLINICAL_COURSE_SPECS[i]!;
    const seeded = seededCourses[i]!;
    const expected = expectedSpecs[i]!;

    const diskPath = path.resolve(process.cwd(), 'public/assets/aistudio', spec.sourceFileName);
    const diskMarkdown = fs.readFileSync(diskPath, 'utf8');
    assert.equal(spec.markdown, diskMarkdown, `${spec.id} must match disk markdown verbatim`);

    assert.equal(seeded.id, expected.id);
    assert.equal(seeded.isPublished, true);
    assert.equal(seeded.isPaid, true);
    assert.equal(seeded.difficulty, 'medium');
    assert.equal(seeded.creditCost, expected.creditCost);
    assert.ok(seeded.creditCost! >= 8 && seeded.creditCost! <= 15, `${seeded.id} should be medium cost`);
    assert.equal(seeded.preserveVerbatim, true);
    assert.equal(seeded.topicCount, expected.topics);
    assert.equal(seeded.subtopicCount, expected.subtopics);
    assert.equal(seeded.quizQuestionCount, expected.quiz);

    const combined = seeded.topics.flatMap((t) => t.subtopics).map((s) => s.content).join('\n');
    assert.ok(combined.includes(expected.keyPhrase), `${seeded.id} should preserve ${expected.keyPhrase}`);
    assert.ok(seeded.topics.some((t) => t.title.includes('Clinical')));
    assert.ok(seeded.topics.some((t) => t.title.includes('Practical')));
    assert.ok(seeded.topics.some((t) => t.title === 'Glossary'));

    const questions = seeded.quizQuestions ?? [];
    assert.equal(questions.length, expected.quiz);
    for (const q of questions) {
      assert.ok(!q.question.includes('**'), `Question ${q.id} should not contain stray **`);
      assert.equal(q.options.length, 4, `Question ${q.id} should have 4 options`);
      assert.ok(q.options.every((opt) => opt.length > 0 && !opt.includes('**')));
      assert.ok(
        typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
        `Question ${q.id} must have valid correctIndex`,
      );
    }
  }

  // Course 06 Q1 Option B must stay 'E. coli' intact
  const c06 = seededCourses.find((c) => c.id === COURSE_06_INFECTIOUS_MODULE_ID)!;
  assert.equal(c06.quizQuestions?.[0]?.options[1], 'E. coli');
});

test('Courses 02-06 are pre-seeded as paid medium courses and unlock cleanly once purchased', () => {
  clearModulesStoreMemoryForTesting();

  const modules = readAllLocalModules();
  assert.ok(modules.length >= 7, 'All 7 seeded courses should be loaded');

  const userId = 'learner-medium-courses';
  const c04 = modules.find((m) => m.id === COURSE_04_CARDIOVASCULAR_MODULE_ID);
  assert.ok(c04);

  const summary = buildLocalModuleSummary(c04, userId);
  assert.equal(summary.isPaid, true);
  assert.equal(summary.difficulty, 'medium');
  assert.equal(summary.creditCost, 10);
  assert.equal(summary.isPurchased, false);

  assert.throws(
    () => getLocalModuleDetail(c04.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 10,
  );

  const unlocked = purchaseModuleLocally({
    module: summary,
    userId,
    availableCredits: 25,
  });
  assert.equal(unlocked.creditsSpent, 10);
  assert.equal(unlocked.remainingCredits, 15);
  assert.equal(unlocked.module.isPurchased, true);

  const detail = getLocalModuleDetail(c04.id, userId)!;
  assert.equal(detail.topics.length, 9);
  const progress = completeModuleSubtopicLocally(userId, detail.topics[0]!.subtopics[0]!.id, true)!;
  assert.equal(progress.completedSubtopics, 1);
  assert.equal(progress.subtopicCount, 20);

  const quiz = getLocalModuleQuiz(c04.id, userId)!;
  assert.equal(quiz.length, 20);
  const quizResult = submitLocalModuleQuiz(
    c04.id,
    quiz.map((q) => ({ questionId: q.id, selectedIndex: q.correctIndex ?? 0 })),
    userId,
  );
  assert.equal(quizResult.score, 100);
  assert.equal(quizResult.passed, true);
});

test('Courses 07-12 retain original markdown verbatim, medium difficulty & 10-credit pricing, and all exam questions/keys', () => {
  const expectedSpecs = [
    {
      id: COURSE_07_GENERAL_PHARMACOLOGY_MODULE_ID,
      title: 'Course 07: General Pharmacology',
      topics: 6,
      subtopics: 17,
      quiz: 20,
      creditCost: 10,
      keyPhrase: 'First-pass metabolism',
    },
    {
      id: COURSE_08_DRUG_CLASSIFICATION_MODULE_ID,
      title: 'Course 08: Drug Classification and Mechanisms of Action',
      topics: 6,
      subtopics: 16,
      quiz: 25,
      creditCost: 10,
      keyPhrase: 'renin-angiotensin-aldosterone system',
    },
    {
      id: COURSE_09_ADR_SAFETY_MODULE_ID,
      title: 'Course 09: Adverse Drug Reactions and Medication Safety',
      topics: 6,
      subtopics: 16,
      quiz: 25,
      creditCost: 10,
      keyPhrase: 'SafetyWatch System',
    },
    {
      id: COURSE_10_DRUG_INTERACTIONS_MODULE_ID,
      title: 'Course 10: Drug Interactions and Contraindications',
      topics: 6,
      subtopics: 16,
      quiz: 20,
      creditCost: 10,
      keyPhrase: 'triple whammy',
    },
    {
      id: COURSE_11_ANTIBIOTIC_STEWARDSHIP_MODULE_ID,
      title: 'Course 11: Antibiotic Pharmacology and Antimicrobial Stewardship',
      topics: 6,
      subtopics: 16,
      quiz: 25,
      creditCost: 10,
      keyPhrase: 'WHO AWaRe classification',
    },
    {
      id: COURSE_12_SPECIAL_POPULATIONS_MODULE_ID,
      title: 'Course 12: Special Populations and Medication Use',
      topics: 6,
      subtopics: 16,
      quiz: 25,
      creditCost: 10,
      keyPhrase: 'Relative infant dose',
    },
  ];

  const seededCourses = createSeededPharmacologyCourses();
  assert.equal(seededCourses.length, 6);
  assert.equal(PHARMACOLOGY_COURSE_SPECS.length, 6);

  for (let i = 0; i < PHARMACOLOGY_COURSE_SPECS.length; i += 1) {
    const spec = PHARMACOLOGY_COURSE_SPECS[i]!;
    const seeded = seededCourses[i]!;
    const expected = expectedSpecs[i]!;

    const diskPath = path.resolve(process.cwd(), 'public/assets/aistudio', spec.sourceFileName);
    const diskMarkdown = fs.readFileSync(diskPath, 'utf8');
    assert.equal(spec.markdown, diskMarkdown, `${spec.id} must match disk markdown verbatim`);

    assert.equal(seeded.id, expected.id);
    assert.equal(seeded.title, expected.title);
    assert.equal(seeded.isPublished, true);
    assert.equal(seeded.isPaid, true);
    assert.equal(seeded.difficulty, 'medium');
    assert.equal(seeded.creditCost, expected.creditCost);
    assert.equal(seeded.preserveVerbatim, true);
    assert.equal(seeded.topicCount, expected.topics);
    assert.equal(seeded.subtopicCount, expected.subtopics);
    assert.equal(seeded.quizQuestionCount, expected.quiz);

    const combined = seeded.topics.flatMap((t) => t.subtopics).map((s) => s.content).join('\n');
    assert.ok(combined.includes(expected.keyPhrase), `${seeded.id} should preserve ${expected.keyPhrase}`);
    assert.ok(seeded.topics.some((t) => t.title === 'End-of-Course Practice'));

    const questions = seeded.quizQuestions ?? [];
    assert.equal(questions.length, expected.quiz);
    for (const q of questions) {
      assert.ok(!q.question.includes('**'), `Question ${q.id} should not contain stray **`);
      assert.ok(q.options.length >= 2 && q.options.length <= 4, `Question ${q.id} options check`);
      assert.ok(q.options.every((opt) => opt.length > 0 && !opt.includes('**')));
      assert.ok(
        typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < q.options.length,
        `Question ${q.id} must have valid correctIndex`,
      );
    }
  }

  // Spot check parsed answers from space-separated keys
  const c07 = seededCourses[0]!;
  assert.equal(c07.quizQuestions?.[0]?.correctIndex, 1); // 1. B
  assert.equal(c07.quizQuestions?.[3]?.options.length, 4); // Q4 inline options
  assert.equal(c07.quizQuestions?.[19]?.correctIndex, 1); // 20. B
  const c12 = seededCourses[5]!;
  assert.deepEqual(c12.quizQuestions?.[8]?.options, ['True', 'False']); // Q9 True/False
  assert.equal(c12.quizQuestions?.[8]?.correctIndex, 1); // 9. B
});

test('Courses 07-12 are pre-seeded alongside Courses 01-06 and enforce medium credit payment gate', () => {
  clearModulesStoreMemoryForTesting();

  const modules = readAllLocalModules();
  assert.ok(modules.length >= 13, 'All 13 seeded courses should be loaded');

  const userId = 'learner-pharm-courses';
  const c11 = modules.find((m) => m.id === COURSE_11_ANTIBIOTIC_STEWARDSHIP_MODULE_ID);
  assert.ok(c11);

  const summary = buildLocalModuleSummary(c11, userId);
  assert.equal(summary.isPaid, true);
  assert.equal(summary.difficulty, 'medium');
  assert.equal(summary.creditCost, 10);
  assert.equal(summary.isPurchased, false);

  assert.throws(
    () => getLocalModuleDetail(c11.id, userId),
    (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 10,
  );

  const unlocked = purchaseModuleLocally({
    module: summary,
    userId,
    availableCredits: 20,
  });
  assert.equal(unlocked.creditsSpent, 10);
  assert.equal(unlocked.remainingCredits, 10);
  assert.equal(unlocked.module.isPurchased, true);

  const detail = getLocalModuleDetail(c11.id, userId)!;
  assert.equal(detail.topics.length, 6);
  const progress = completeModuleSubtopicLocally(userId, detail.topics[0]!.subtopics[0]!.id, true)!;
  assert.equal(progress.completedSubtopics, 1);
  assert.equal(progress.subtopicCount, 16);

  const quiz = getLocalModuleQuiz(c11.id, userId)!;
  assert.equal(quiz.length, 25);
  const quizResult = submitLocalModuleQuiz(
    c11.id,
    quiz.map((q) => ({ questionId: q.id, selectedIndex: q.correctIndex ?? 0 })),
    userId,
  );
  assert.equal(quizResult.score, 100);
  assert.equal(quizResult.passed, true);
});



