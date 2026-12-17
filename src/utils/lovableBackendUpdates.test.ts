import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminDrugStatusUpdatePayload,
  buildAdminTestGeneratePayload,
  clampLovableTestQuestionCount,
  clampLovableTestTimeLimit,
  classifyAdminTestGenerationError,
  computeMixedTopicsEstimate,
  findRecoverableGenerationJob,
  formatAdminGenerationJobTitle,
  mergeLocalAndRemoteCases,
  normalizeAdminAiUsageLogs,
  normalizeAdminAuditLogs,
  normalizeAdminCasePoolList,
  normalizeAdminDrugRecord,
  normalizeAdminGenerationJobsList,
  normalizeAdminGenerationTopics,
  normalizeAdminSettingsList,
  normalizeKnowledgeChunksResponse,
  normalizeLearnerCasePoolList,
  parseAdminGenerationSseFrame,
  parseAdminSettingInputValue,
  summarizeProviderKeyCheck,
  validateLovableTestGenerationParams,
} from './lovableBackendUpdates';

test('parseAdminGenerationSseFrame parses progress, complete, and error events', () => {
  const prog = parseAdminGenerationSseFrame(
    'progress',
    JSON.stringify({ jobId: 'job-1', stage: 'writing_case', topic: 'Malaria', characters: 420 }),
  );
  assert.equal(prog.type, 'progress');
  if (prog.type === 'progress') {
    assert.equal(prog.payload.jobId, 'job-1');
    assert.equal(prog.payload.stage, 'writing_case');
    assert.equal(prog.payload.topic, 'Malaria');
    assert.equal(prog.payload.characters, 420);
  }

  const done = parseAdminGenerationSseFrame(
    'complete',
    JSON.stringify({
      jobId: 'job-1',
      status: 'completed',
      result: { poolCaseId: 'pc-9', title: 'Acute Uncomplicated Malaria', topic: 'Malaria' },
    }),
  );
  assert.equal(done.type, 'complete');
  if (done.type === 'complete') {
    assert.equal(done.payload.result.poolCaseId, 'pc-9');
    assert.equal(done.payload.result.title, 'Acute Uncomplicated Malaria');
  }

  const err = parseAdminGenerationSseFrame(
    'error',
    JSON.stringify({ jobId: 'job-1', status: 'failed', message: 'Insufficient STG evidence' }),
  );
  assert.equal(err.type, 'error');
  if (err.type === 'error') {
    assert.equal(err.payload.message, 'Insufficient STG evidence');
  }
});

test('findRecoverableGenerationJob matches idempotencyKey first or active generating/unknown job', () => {
  const jobs = normalizeAdminGenerationJobsList({
    jobs: [
      { id: 'j1', action: 'admin.tests.generate', status: 'completed', idempotency_key: 'k1' },
      { id: 'j2', action: 'admin.cases.generate', status: 'generating', idempotency_key: 'k2' },
    ],
  });
  assert.equal(findRecoverableGenerationJob(jobs, 'k1')?.id, 'j1');
  assert.equal(findRecoverableGenerationJob(jobs, null)?.id, 'j2');
});

test('buildAdminDrugStatusUpdatePayload sets review_status and is_active cleanly', () => {
  assert.deepEqual(buildAdminDrugStatusUpdatePayload('approved'), {
    review_status: 'approved',
    is_active: true,
  });
  assert.deepEqual(buildAdminDrugStatusUpdatePayload('rejected'), {
    review_status: 'rejected',
    is_active: false,
  });

  const normalized = normalizeAdminDrugRecord({
    id: 'd1',
    brand_name: 'Lonart',
    active_ingredient: 'Artemether-Lumefantrine',
    drug_category: 'Antimalarials',
    review_status: 'approved',
    is_active: true,
  });
  assert.equal(normalized.brand_name, 'Lonart');
  assert.equal(normalized.active_ingredient, 'Artemether-Lumefantrine');
  assert.equal(normalized.is_active, true);
});

test('normalizeAdminCasePoolList & normalizeLearnerCasePoolList handle pool fields', () => {
  const adminRes = normalizeAdminCasePoolList({
    total: 1,
    cases: [
      {
        poolCaseId: 'pc-1',
        difficulty: 'medium',
        topic: 'Malaria',
        title: 'Febrile Child',
        isPublished: false,
        expectedDiagnosis: 'Uncomplicated Malaria',
        expectedTreatment: ['Artemether-Lumefantrine'],
        case: { presentingComplaint: 'Fever for 2 days' },
      },
    ],
  });
  assert.equal(adminRes.total, 1);
  assert.equal(adminRes.cases[0].poolCaseId, 'pc-1');
  assert.equal(adminRes.cases[0].isPublished, false);
  assert.equal(adminRes.cases[0].expectedDiagnosis, 'Uncomplicated Malaria');

  const learnerList = normalizeLearnerCasePoolList({
    cases: [
      {
        poolCaseId: 'pc-1',
        caseId: 'c-owned-7',
        difficulty: 'medium',
        topic: 'Malaria',
        title: 'Febrile Child',
      },
    ],
  });
  assert.equal(learnerList[0].alreadyStarted, true);
  assert.equal(learnerList[0].caseId, 'c-owned-7');
});

test('knowledge chunks, settings parsing, clamping, and logs normalize cleanly', () => {
  assert.equal(clampLovableTestQuestionCount(0), 1);
  assert.equal(clampLovableTestQuestionCount(35), 20);
  assert.equal(clampLovableTestTimeLimit(900), 600);

  const chunks = normalizeKnowledgeChunksResponse({
    chunks: [
      {
        id: 'ch-1',
        document_id: 'doc-1',
        chapter: 'Chapter 4',
        content: 'Treat uncomplicated malaria with AL.',
        is_active: false,
      },
    ],
    total: 42,
  });
  assert.equal(chunks.total, 42);
  assert.equal(chunks.chunks[0].isActive, false);

  const settings = normalizeAdminSettingsList({
    settings: { chat_credit_cost: 2, cors_allowed_origins: ['https://medpilot.app'] },
  });
  assert.equal(settings.length, 2);
  const badCors = parseAdminSettingInputValue('cors_allowed_origins', 'not-json');
  assert.equal(badCors.ok, false);
  const goodCors = parseAdminSettingInputValue('cors_allowed_origins', '["https://medpilot.app"]');
  assert.equal(goodCors.ok, true);

  const audit = normalizeAdminAuditLogs({
    logs: [{ id: 'a1', action: 'admin.settings.update', admin_email: 'admin@test.com' }],
  });
  assert.equal(audit.logs[0].action, 'admin.settings.update');

  const usage = normalizeAdminAiUsageLogs({
    logs: [{ id: 'u1', action: 'chat.send', model: 'openai/gpt-oss-120b', credits_charged: 1 }],
  });
  assert.equal(usage.logs[0].creditsCharged, 1);

  const healthCheck = summarizeProviderKeyCheck({ ok: true, latencyMs: 145 }, true);
  assert.equal(healthCheck.ok, true);
  assert.equal(healthCheck.label, 'Live Verified');
});

test('mergeLocalAndRemoteCases merges unstarted shared pool, started remote cases, and local pool cases without duplicates', () => {
  const merged = mergeLocalAndRemoteCases({
    localAvailable: [
      {
        id: 'local-1',
        difficulty: 'easy',
        topic: 'Headache',
        title: 'Local Tension Headache',
        case: { presentingComplaint: 'Frontal headache' },
        isUnlocked: false,
      },
    ],
    localSolved: [],
    sharedPool: [
      {
        poolCaseId: 'pc-unstarted',
        caseId: null,
        difficulty: 'medium',
        topic: 'Malaria',
        title: 'Febrile Adult',
        presentingComplaint: 'Fever and chills',
        alreadyStarted: false,
      },
      {
        poolCaseId: 'pc-started',
        caseId: 'remote-owned-2',
        difficulty: 'hard',
        topic: 'Pneumonia',
        title: 'Severe CAP',
        alreadyStarted: true,
      },
    ],
    remoteCasesRaw: [
      {
        id: 'remote-owned-2',
        difficulty: 'hard',
        topic: 'Pneumonia',
        title: 'Severe CAP',
        attempts: [{ id: 'a1', score: 88 }],
        case: { presentingComplaint: 'Productive cough' },
      },
    ],
  });

  assert.equal(merged.availableCases.length, 2);
  assert.equal(merged.availableCases[0].id, 'pool:pc-unstarted');
  assert.equal(merged.solvedCases.length, 1);
  assert.equal(merged.solvedCases[0].id, 'remote-owned-2');
  assert.ok(merged.remoteCaseIds.includes('remote-owned-2'));
  assert.equal(merged.sharedPoolByRecordId['pool:pc-unstarted']?.poolCaseId, 'pc-unstarted');
});

test('mixed-topic and topic-based SSE frames, topics metadata, and jobs normalize properly', () => {
  const mixedProg = parseAdminGenerationSseFrame(
    'progress',
    JSON.stringify({
      jobId: 'job-mixed-1',
      stage: 'generating_questions',
      generationMode: 'mixed',
      topics: ['Malaria', 'Typhoid fever', 'Pneumonia'],
      characters: 910,
    }),
  );
  assert.equal(mixedProg.type, 'progress');
  if (mixedProg.type === 'progress') {
    assert.equal(mixedProg.payload.generationMode, 'mixed');
    assert.deepEqual(mixedProg.payload.topics, ['Malaria', 'Typhoid fever', 'Pneumonia']);
    assert.equal(mixedProg.payload.characters, 910);
  }

  const mixedDone = parseAdminGenerationSseFrame(
    'complete',
    JSON.stringify({
      jobId: 'job-mixed-1',
      status: 'completed',
      result: {
        testId: 'test-mixed-99',
        title: 'Ghana STG Acute Infections Mixed Mock',
        generationMode: 'mixed',
        topic: 'Mixed STG topics',
        topics: ['Malaria', 'Typhoid fever', 'Pneumonia'],
        questionCount: 10,
        creditCost: 3,
      },
    }),
  );
  assert.equal(mixedDone.type, 'complete');
  if (mixedDone.type === 'complete') {
    assert.equal(mixedDone.payload.result.testId, 'test-mixed-99');
    assert.equal(mixedDone.payload.result.generationMode, 'mixed');
    assert.equal(mixedDone.payload.result.topic, 'Mixed STG topics');
    assert.deepEqual(mixedDone.payload.result.topics, ['Malaria', 'Typhoid fever', 'Pneumonia']);
    assert.equal(mixedDone.payload.result.questionCount, 10);
    assert.equal(mixedDone.payload.result.creditCost, 3);
  }

  const conflictErr = parseAdminGenerationSseFrame(
    'error',
    JSON.stringify({
      jobId: 'job-mixed-2',
      status: 'failed',
      code: 'CONFLICT',
      message: 'Generated questions were too similar to existing tests.',
    }),
  );
  assert.equal(conflictErr.type, 'error');
  if (conflictErr.type === 'error') {
    assert.equal(conflictErr.payload.code, 'CONFLICT');
  }

  const topicsMeta = normalizeAdminGenerationTopics({
    model: 'openai/gpt-oss-120b',
    generationModes: ['topic', 'mixed'],
    maxMixedTopics: 6,
    topics: [
      { name: 'Malaria', weight: 5 },
      { name: 'Hypertension', weight: 4 },
    ],
  });
  assert.equal(topicsMeta.model, 'openai/gpt-oss-120b');
  assert.deepEqual(topicsMeta.generationModes, ['topic', 'mixed']);
  assert.equal(topicsMeta.maxMixedTopics, 6);
  assert.equal(topicsMeta.topics.length, 2);

  const jobs = normalizeAdminGenerationJobsList({
    jobs: [
      {
        id: 'j-mix',
        action: 'admin.tests.generate',
        status: 'completed',
        generation_mode: 'mixed',
        topics: ['Malaria', 'Hypertension'],
        result: {
          test_id: 't-1',
          title: 'Mixed Mock',
          generation_mode: 'mixed',
          topics: ['Malaria', 'Hypertension'],
          question_count: 10,
        },
      },
    ],
  });
  assert.equal(jobs[0].generationMode, 'mixed');
  assert.deepEqual(jobs[0].topics, ['Malaria', 'Hypertension']);
  assert.equal(jobs[0].result?.testId, 't-1');
  assert.equal(jobs[0].result?.questionCount, 10);
});

test('buildAdminTestGeneratePayload, validation, and clamping enforce mixed vs topic rules', () => {
  const topicWithName = buildAdminTestGeneratePayload({
    generationMode: 'topic',
    topic: 'Malaria',
    difficulty: 'medium',
    questionCount: 10,
  });
  assert.deepEqual(topicWithName, {
    generationMode: 'topic',
    topic: 'Malaria',
    difficulty: 'medium',
    questionCount: 10,
    isPaid: false,
    isTimed: false,
  });

  const topicAuto = buildAdminTestGeneratePayload({
    generationMode: 'topic',
    topic: '   ',
    difficulty: 'easy',
    questionCount: 1,
  });
  assert.equal('topic' in topicAuto, false);
  assert.equal(topicAuto.questionCount, 1);

  const mixedPayload = buildAdminTestGeneratePayload({
    generationMode: 'mixed',
    topic: 'Malaria',
    difficulty: 'hard',
    questionCount: 1,
    isPaid: true,
    isTimed: true,
    timeLimitMinutes: 30,
  });
  assert.equal('topic' in mixedPayload, false);
  assert.equal(mixedPayload.generationMode, 'mixed');
  assert.equal(mixedPayload.questionCount, 2);
  assert.equal(mixedPayload.isPaid, true);
  assert.equal(mixedPayload.isTimed, true);
  assert.equal(mixedPayload.timeLimitMinutes, 30);

  assert.equal(clampLovableTestQuestionCount(1, 'mixed'), 2);
  assert.equal(clampLovableTestQuestionCount(1, 'topic'), 1);

  assert.ok(
    validateLovableTestGenerationParams({
      generationMode: 'mixed',
      questionCount: 1,
    }),
  );
  assert.equal(
    validateLovableTestGenerationParams({
      generationMode: 'topic',
      questionCount: 1,
    }),
    null,
  );
  assert.equal(
    validateLovableTestGenerationParams({
      generationMode: 'mixed',
      questionCount: 2,
      isTimed: true,
      timeLimitMinutes: 30,
    }),
    null,
  );
  assert.ok(
    validateLovableTestGenerationParams({
      generationMode: 'mixed',
      questionCount: 5,
      isTimed: true,
      timeLimitMinutes: 700,
    }),
  );

  assert.equal(computeMixedTopicsEstimate(3, 6), 3);
  assert.equal(computeMixedTopicsEstimate(20, 6), 6);
});

test('formatAdminGenerationJobTitle and classifyAdminTestGenerationError handle failed mixed jobs with missing action/result', () => {
  const jobs = normalizeAdminGenerationJobsList({
    jobs: [
      {
        id: 'j-fail-1',
        status: 'failed',
        result: null,
        error:
          'The supplied passages do not contain sufficient clinical evidence for the required medium-difficulty question on Diabetes in Pregnancy. S6 contains only a cross-reference, and S11 contains only table-of-contents entries; neither supports a clinical answer. Please supply the substantive Ghana STG passage on Diabetes in Pregnancy to complete the exact 10-question topic plan without fabricating facts.',
      },
      {
        id: 'j-fail-mixed',
        jobType: 'test',
        status: 'failed',
        payload: { generation_mode: 'mixed', difficulty: 'medium' },
        result: null,
        error: 'Insufficient STG evidence',
      },
    ],
  });

  assert.equal(formatAdminGenerationJobTitle(jobs[0]), 'STG Generation Job');
  assert.equal(jobs[1].action, 'admin.tests.generate');
  assert.equal(jobs[1].generationMode, 'mixed');
  assert.equal(formatAdminGenerationJobTitle(jobs[1]), 'Mixed STG Topics Test');

  const classifiedToc = classifyAdminTestGenerationError(jobs[0].error || '');
  assert.equal(classifiedToc.kind, 'insufficient_evidence');
  assert.equal(classifiedToc.isTocOrCrossRef, true);
  assert.equal(classifiedToc.topicName, 'Diabetes in Pregnancy');
  assert.match(classifiedToc.headline, /Diabetes in Pregnancy/);
  assert.match(classifiedToc.headline, /Table of Contents/i);

  const classifiedConflict = classifyAdminTestGenerationError(
    'Generated questions were too similar to existing tests.',
    'CONFLICT',
  );
  assert.equal(classifiedConflict.kind, 'conflict_duplicate');

  const classifiedDisconnect = classifyAdminTestGenerationError(
    'Connection closed early',
    'GENERATION_STREAM_DISCONNECTED',
  );
  assert.equal(classifiedDisconnect.kind, 'stream_interrupted');
});

