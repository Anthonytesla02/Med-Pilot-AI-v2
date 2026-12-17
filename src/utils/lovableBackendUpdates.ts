import type {
  AdminAiUsageEntry,
  AdminAuditLogEntry,
  AdminCasePoolItem,
  AdminDrugRecord,
  AdminGenerationCompleteEvent,
  AdminGenerationErrorEvent,
  AdminGenerationJob,
  AdminGenerationProgressEvent,
  AdminGenerationTopic,
  AdminGenerationTopicsResponse,
  AdminSettingRecord,
  ClinicalCaseRecord,
  CreditPack,
  KnowledgeChunkRecord,
  LearnerCasePoolSummary,
  ProviderKeyCheckResult,
  TestDifficulty,
  TestGenerationMode,
} from '../types/medpilot';
import { normalizeClinicalCaseRecord, normalizeClinicalList } from './caseNormalizer';

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = typeof item === 'string' ? item.trim() : String(item ?? '').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export type ParsedAdminGenerationSseFrame =
  | { type: 'progress'; payload: AdminGenerationProgressEvent }
  | { type: 'complete'; payload: AdminGenerationCompleteEvent }
  | { type: 'error'; payload: AdminGenerationErrorEvent }
  | { type: 'ignored' };

export const KNOWN_ADMIN_SETTING_META: Array<{
  key: string;
  label: string;
  hint: string;
  type: 'number' | 'string' | 'json';
}> = [
  {
    key: 'chat_credit_cost',
    label: 'Chat Credit Cost',
    hint: 'Credits charged per AI chat message (default: 1)',
    type: 'number',
  },
  {
    key: 'case_credit_cost',
    label: 'Personal Case Credit Cost',
    hint: 'Credits charged per personal cases.generate call (default: 1)',
    type: 'number',
  },
  {
    key: 'signup_bonus_credits',
    label: 'Signup Bonus Credits',
    hint: 'Free starter credits granted on email confirmation (default: 10)',
    type: 'number',
  },
  {
    key: 'module_quiz_pass_mark',
    label: 'Module Quiz Pass Mark (%)',
    hint: 'Minimum score to pass module quiz (default: 70)',
    type: 'number',
  },
  {
    key: 'max_case_gradings',
    label: 'Max Gradings Per Case',
    hint: 'Maximum free gradings allowed per case (default: 3)',
    type: 'number',
  },
  {
    key: 'rag_min_similarity',
    label: 'RAG Min Similarity',
    hint: 'Minimum NVIDIA cosine similarity threshold (default: 0.40)',
    type: 'number',
  },
  {
    key: 'rag_max_passages',
    label: 'RAG Max Passages',
    hint: 'Maximum retrieved STG passages per query (default: 8)',
    type: 'number',
  },
  {
    key: 'groq_chat_model',
    label: 'Groq Chat Model',
    hint: 'Active Groq chat completion model (e.g., openai/gpt-oss-120b)',
    type: 'string',
  },
  {
    key: 'nvidia_embedding_model',
    label: 'NVIDIA Embedding Model',
    hint: 'Must output 1,024 dims via dimensions parameter (e.g., nvidia/nemotron-3.5-embed-8b)',
    type: 'string',
  },
  {
    key: 'cors_allowed_origins',
    label: 'CORS Allowed Origins',
    hint: 'JSON array of allowed frontend origins (e.g., ["https://your-frontend.app"])',
    type: 'json',
  },
];

export const DRUG_PRACTICE_CATEGORIES = [
  'Analgesics',
  'Antibiotics',
  'Antidiabetics',
  'Antihistamines',
  'Antispasmodics',
  'Other',
] as const;

export function parseAdminGenerationSseFrame(
  eventName: string,
  rawData: string,
): ParsedAdminGenerationSseFrame {
  const evt = (eventName || '').trim().toLowerCase();
  if (!rawData || rawData.trim() === '[DONE]') {
    return { type: 'ignored' };
  }

  let parsed: Record<string, unknown> = {};
  try {
    const candidate = JSON.parse(rawData);
    if (candidate && typeof candidate === 'object') {
      parsed = candidate as Record<string, unknown>;
    }
  } catch {
    if (evt === 'error') {
      return {
        type: 'error',
        payload: { message: rawData.trim() || 'Generation stream failed.' },
      };
    }
    return { type: 'ignored' };
  }

  if (evt === 'progress') {
    const topics = normalizeStringList(parsed.topics);
    const generationModeRaw = parsed.generationMode ?? parsed.generation_mode;
    const generationMode =
      typeof generationModeRaw === 'string' && generationModeRaw.trim()
        ? generationModeRaw.trim()
        : undefined;
    return {
      type: 'progress',
      payload: {
        jobId: String(parsed.jobId ?? parsed.job_id ?? ''),
        stage: String(parsed.stage ?? 'generating'),
        ...(typeof parsed.topic === 'string' && parsed.topic.trim()
          ? { topic: parsed.topic.trim() }
          : {}),
        ...(topics.length > 0 ? { topics } : {}),
        ...(generationMode ? { generationMode } : {}),
        ...(typeof parsed.characters === 'number' && Number.isFinite(parsed.characters)
          ? { characters: parsed.characters }
          : {}),
      },
    };
  }

  if (evt === 'complete') {
    const rawResult =
      parsed.result && typeof parsed.result === 'object'
        ? (parsed.result as Record<string, unknown>)
        : {};
    const resultTopics = normalizeStringList(rawResult.topics);
    const resultModeRaw = rawResult.generationMode ?? rawResult.generation_mode;
    const resultMode =
      typeof resultModeRaw === 'string' && resultModeRaw.trim()
        ? resultModeRaw.trim()
        : undefined;
    return {
      type: 'complete',
      payload: {
        jobId: String(parsed.jobId ?? parsed.job_id ?? ''),
        status: String(parsed.status ?? 'completed'),
        result: {
          ...(rawResult.poolCaseId || rawResult.pool_case_id
            ? { poolCaseId: String(rawResult.poolCaseId ?? rawResult.pool_case_id) }
            : {}),
          ...(rawResult.testId || rawResult.test_id
            ? { testId: String(rawResult.testId ?? rawResult.test_id) }
            : {}),
          ...(typeof rawResult.title === 'string' ? { title: rawResult.title } : {}),
          ...(typeof rawResult.topic === 'string' ? { topic: rawResult.topic } : {}),
          ...(resultTopics.length > 0 ? { topics: resultTopics } : {}),
          ...(resultMode ? { generationMode: resultMode } : {}),
          ...(typeof rawResult.questionCount === 'number'
            ? { questionCount: rawResult.questionCount }
            : typeof rawResult.question_count === 'number'
              ? { questionCount: rawResult.question_count }
              : {}),
          ...(typeof rawResult.creditCost === 'number'
            ? { creditCost: rawResult.creditCost }
            : typeof rawResult.credit_cost === 'number'
              ? { creditCost: rawResult.credit_cost }
              : {}),
        },
      },
    };
  }

  if (evt === 'error') {
    return {
      type: 'error',
      payload: {
        ...(parsed.jobId || parsed.job_id
          ? { jobId: String(parsed.jobId ?? parsed.job_id) }
          : {}),
        ...(typeof parsed.status === 'string' ? { status: parsed.status } : {}),
        ...(typeof parsed.code === 'string' ? { code: parsed.code } : {}),
        message: String(parsed.message ?? parsed.error ?? 'Generation failed.'),
      },
    };
  }

  return { type: 'ignored' };
}

export function normalizeAdminGenerationTopics(raw: unknown): AdminGenerationTopicsResponse {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.topics) ? obj.topics : Array.isArray(raw) ? raw : [];
  const topics: AdminGenerationTopic[] = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      name: String(item.name ?? item.topic ?? '').trim(),
      weight: Math.max(1, Number(item.weight ?? 1) || 1),
    }))
    .filter((item) => item.name.length > 0);
  const rawModes = obj.generationModes ?? obj.generation_modes;
  const generationModes = Array.isArray(rawModes)
    ? rawModes
        .map((m) => String(m ?? '').trim().toLowerCase())
        .filter((m): m is TestGenerationMode => m === 'topic' || m === 'mixed')
    : undefined;
  const rawMaxMixed = obj.maxMixedTopics ?? obj.max_mixed_topics;
  const maxMixedTopics =
    typeof rawMaxMixed === 'number' && Number.isFinite(rawMaxMixed) && rawMaxMixed >= 1
      ? Math.round(rawMaxMixed)
      : undefined;
  return {
    topics,
    ...(typeof obj.model === 'string' && obj.model.trim() ? { model: obj.model.trim() } : {}),
    ...(generationModes && generationModes.length > 0 ? { generationModes } : {}),
    ...(maxMixedTopics !== undefined ? { maxMixedTopics } : {}),
  };
}

export function normalizeAdminGenerationJob(raw: unknown): AdminGenerationJob {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawResult =
    obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const rawPayload =
    obj.payload && typeof obj.payload === 'object' ? (obj.payload as Record<string, unknown>) : null;
  const rawType = String(obj.jobType ?? obj.job_type ?? obj.type ?? '').trim().toLowerCase();
  const normalizedAction = String(
    obj.action ??
      (rawType === 'test' || rawType === 'tests'
        ? 'admin.tests.generate'
        : rawType === 'case' || rawType === 'cases'
          ? 'admin.cases.generate'
          : ''),
  ).trim();
  const jobTopics = normalizeStringList(obj.topics ?? rawPayload?.topics);
  const resultTopics = rawResult ? normalizeStringList(rawResult.topics) : [];
  const jobModeRaw =
    obj.generationMode ??
    obj.generation_mode ??
    rawPayload?.generationMode ??
    rawPayload?.generation_mode;
  const resultModeRaw = rawResult ? (rawResult.generationMode ?? rawResult.generation_mode) : undefined;
  const resolvedTopic =
    typeof obj.topic === 'string' && obj.topic.trim()
      ? obj.topic.trim()
      : typeof rawPayload?.topic === 'string' && rawPayload.topic.trim()
        ? rawPayload.topic.trim()
        : undefined;
  return {
    id: String(obj.id ?? obj.jobId ?? obj.job_id ?? ''),
    action: normalizedAction,
    status: String(obj.status ?? 'unknown'),
    ...(obj.idempotencyKey || obj.idempotency_key
      ? { idempotencyKey: String(obj.idempotencyKey ?? obj.idempotency_key) }
      : {}),
    ...(typeof (obj.difficulty ?? rawPayload?.difficulty) === 'string'
      ? { difficulty: String(obj.difficulty ?? rawPayload?.difficulty) }
      : {}),
    ...(typeof jobModeRaw === 'string' && jobModeRaw.trim()
      ? { generationMode: jobModeRaw.trim() }
      : {}),
    ...(resolvedTopic ? { topic: resolvedTopic } : {}),
    ...(jobTopics.length > 0 ? { topics: jobTopics } : {}),
    result: rawResult
      ? {
          ...(rawResult.poolCaseId || rawResult.pool_case_id
            ? { poolCaseId: String(rawResult.poolCaseId ?? rawResult.pool_case_id) }
            : {}),
          ...(rawResult.testId || rawResult.test_id
            ? { testId: String(rawResult.testId ?? rawResult.test_id) }
            : {}),
          ...(typeof rawResult.title === 'string' ? { title: rawResult.title } : {}),
          ...(typeof rawResult.topic === 'string' ? { topic: rawResult.topic } : {}),
          ...(resultTopics.length > 0 ? { topics: resultTopics } : {}),
          ...(typeof resultModeRaw === 'string' && resultModeRaw.trim()
            ? { generationMode: resultModeRaw.trim() }
            : {}),
          ...(typeof rawResult.questionCount === 'number'
            ? { questionCount: rawResult.questionCount }
            : typeof rawResult.question_count === 'number'
              ? { questionCount: rawResult.question_count }
              : {}),
          ...(typeof rawResult.creditCost === 'number'
            ? { creditCost: rawResult.creditCost }
            : typeof rawResult.credit_cost === 'number'
              ? { creditCost: rawResult.credit_cost }
              : {}),
        }
      : null,
    error: typeof obj.error === 'string' ? obj.error : obj.error ? String(obj.error) : null,
    createdAt: typeof (obj.createdAt ?? obj.created_at) === 'string'
      ? String(obj.createdAt ?? obj.created_at)
      : undefined,
    updatedAt: typeof (obj.updatedAt ?? obj.updated_at) === 'string'
      ? String(obj.updatedAt ?? obj.updated_at)
      : undefined,
  };
}

export function formatAdminGenerationJobTitle(job: AdminGenerationJob): string {
  const resultTitle = typeof job.result?.title === 'string' ? job.result.title.trim() : '';
  if (resultTitle) return resultTitle;

  const jobTopic = typeof job.topic === 'string' ? job.topic.trim() : '';
  if (jobTopic) return jobTopic;

  const resultTopic = typeof job.result?.topic === 'string' ? job.result.topic.trim() : '';
  if (resultTopic) return resultTopic;

  const mode = (job.result?.generationMode || job.generationMode || '').toLowerCase();
  if (mode === 'mixed') return 'Mixed STG Topics Test';
  if (job.action === 'admin.tests.generate' || mode === 'topic') return 'STG Practice Test';
  if (job.action === 'admin.cases.generate') return 'STG Clinical Case';
  return 'STG Generation Job';
}

export interface ClassifiedTestGenerationError {
  kind: 'insufficient_evidence' | 'conflict_duplicate' | 'stream_interrupted' | 'generic';
  headline: string;
  guidance: string;
  topicName?: string;
  isTocOrCrossRef: boolean;
}

export function classifyAdminTestGenerationError(
  rawMessage: string,
  code?: string,
): ClassifiedTestGenerationError {
  const message = (rawMessage || '').trim();
  const lowerCode = (code || '').trim().toLowerCase();

  const isTocOrCrossRef =
    /table[- ]of[- ]contents|cross[- ]reference|index entries/i.test(message);
  const isInsufficientEvidence =
    lowerCode === 'insufficient_evidence' ||
    /do not contain sufficient clinical evidence|insufficient (?:clinical |stg )?evidence|supply the substantive.*passage|without fabricating facts/i.test(
      message,
    ) ||
    isTocOrCrossRef;

  if (isInsufficientEvidence) {
    const topicMatch =
      message.match(/question on ([A-Z][^.;\n]+?)(?:\.|;|,|$)/i) ||
      message.match(/passage on ([A-Z][^.;\n]+?)(?:\sto\s|\.|;|,|$)/i) ||
      message.match(/topic ["']([^"']+)["']/i);
    const topicName = topicMatch?.[1]?.trim();

    return {
      kind: 'insufficient_evidence',
      ...(topicName ? { topicName } : {}),
      isTocOrCrossRef,
      headline: topicName
        ? isTocOrCrossRef
          ? `Matched STG passages for "${topicName}" were only Table of Contents / cross-references.`
          : `Insufficient clinical STG passages retrieved for "${topicName}".`
        : isTocOrCrossRef
          ? 'Matched STG passages were only Table of Contents / cross-references.'
          : 'Insufficient clinical STG evidence for one of the sampled topics.',
      guidance: isTocOrCrossRef
        ? 'No test was saved. Retry a new mixed topics draw to sample other conditions, switch to Custom Draft (which filters out TOC stubs), or deactivate Table-of-Contents chunks under STG Docs.'
        : 'No test was saved. Try a new mixed topics draw, pick a specific well-covered topic, or use Custom Draft.',
    };
  }

  if (
    lowerCode === 'conflict' ||
    lowerCode === '409' ||
    /similar|near-identical|already exists|idempotency|conflict/i.test(message)
  ) {
    return {
      kind: 'conflict_duplicate',
      isTocOrCrossRef: false,
      headline: 'Generation rejected due to duplicate wording or conflicting request key.',
      guidance:
        'No test was saved. Start a fresh generation click (new UUID) or switch difficulty/coverage.',
    };
  }

  if (
    lowerCode === 'generation_stream_disconnected' ||
    lowerCode === 'generation_incomplete' ||
    lowerCode === 'generation_aborted'
  ) {
    return {
      kind: 'stream_interrupted',
      isTocOrCrossRef: false,
      headline: 'Stream interrupted before completion.',
      guidance:
        'Click Check Generation Jobs or Retry Same Job to inspect or replay the same request without double-charging.',
    };
  }

  return {
    kind: 'generic',
    isTocOrCrossRef: false,
    headline: message || 'Unable to generate practice test.',
    guidance: '',
  };
}

export function normalizeAdminGenerationJobsList(raw: unknown): AdminGenerationJob[] {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.jobs) ? obj.jobs : Array.isArray(raw) ? raw : [];
  return list.map(normalizeAdminGenerationJob).filter((j) => Boolean(j.id));
}

export function findRecoverableGenerationJob(
  jobs: AdminGenerationJob[],
  idempotencyKey?: string | null,
): AdminGenerationJob | null {
  if (idempotencyKey) {
    const byKey = jobs.find((j) => j.idempotencyKey === idempotencyKey);
    if (byKey) return byKey;
  }
  return (
    jobs.find((j) => {
      const s = (j.status || '').toLowerCase();
      return s === 'generating' || s === 'unknown';
    }) ?? null
  );
}

export function clampLovableTestQuestionCount(
  value: number,
  generationMode: TestGenerationMode = 'topic',
): number {
  const minCount = generationMode === 'mixed' ? 2 : 1;
  if (!Number.isFinite(value)) return 10;
  return Math.max(minCount, Math.min(20, Math.round(value)));
}

export function clampLovableTestTimeLimit(value: number): number {
  if (!Number.isFinite(value)) return 20;
  return Math.max(1, Math.min(600, Math.round(value)));
}

export function computeMixedTopicsEstimate(questionCount: number, maxMixedTopics = 6): number {
  const normalizedCount = Number.isFinite(questionCount) ? Math.max(2, Math.round(questionCount)) : 2;
  const normalizedMax = Number.isFinite(maxMixedTopics) ? Math.max(1, Math.round(maxMixedTopics)) : 6;
  return Math.min(normalizedCount, normalizedMax);
}

export function validateLovableTestGenerationParams(params: {
  generationMode?: TestGenerationMode;
  questionCount: number;
  isTimed?: boolean;
  timeLimitMinutes?: number | null;
}): string | null {
  const mode: TestGenerationMode = params.generationMode === 'mixed' ? 'mixed' : 'topic';
  const minQuestions = mode === 'mixed' ? 2 : 1;
  if (
    !Number.isFinite(params.questionCount) ||
    params.questionCount < minQuestions ||
    params.questionCount > 20
  ) {
    return mode === 'mixed'
      ? 'Mixed-topic tests require 2 to 20 questions.'
      : 'Topic-based tests require 1 to 20 questions.';
  }
  if (
    params.isTimed &&
    params.timeLimitMinutes !== undefined &&
    params.timeLimitMinutes !== null &&
    (!Number.isFinite(params.timeLimitMinutes) ||
      params.timeLimitMinutes < 1 ||
      params.timeLimitMinutes > 600)
  ) {
    return 'Time limit must be between 1 and 600 minutes.';
  }
  return null;
}

export function buildAdminTestGeneratePayload(params: {
  generationMode?: TestGenerationMode;
  topic?: string;
  difficulty?: TestDifficulty;
  questionCount?: number;
  isPaid?: boolean;
  isTimed?: boolean;
  timeLimitMinutes?: number;
}): {
  generationMode: TestGenerationMode;
  topic?: string;
  difficulty: TestDifficulty;
  questionCount: number;
  isPaid: boolean;
  isTimed: boolean;
  timeLimitMinutes?: number;
} {
  const generationMode: TestGenerationMode = params.generationMode === 'mixed' ? 'mixed' : 'topic';
  const cleanTopic = generationMode === 'topic' ? (params.topic || '').trim() : '';
  return {
    generationMode,
    ...(cleanTopic ? { topic: cleanTopic } : {}),
    difficulty: params.difficulty ?? 'medium',
    questionCount: clampLovableTestQuestionCount(params.questionCount ?? 10, generationMode),
    isPaid: Boolean(params.isPaid),
    isTimed: Boolean(params.isTimed),
    ...(params.isTimed
      ? { timeLimitMinutes: clampLovableTestTimeLimit(params.timeLimitMinutes ?? 20) }
      : {}),
  };
}

export function normalizeAdminCasePoolItem(raw: unknown): AdminCasePoolItem {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const base = normalizeClinicalCaseRecord(raw);
  const poolCaseId = String(obj.poolCaseId ?? obj.pool_case_id ?? obj.id ?? base.id ?? '');
  const isPublished =
    obj.isPublished !== undefined
      ? Boolean(obj.isPublished)
      : obj.is_published !== undefined
        ? Boolean(obj.is_published)
        : true;
  const expectedDiagnosis =
    typeof (obj.expectedDiagnosis ?? obj.expected_diagnosis) === 'string'
      ? String(obj.expectedDiagnosis ?? obj.expected_diagnosis)
      : undefined;
  const expectedTreatmentRaw = obj.expectedTreatment ?? obj.expected_treatment;
  const expectedTreatment =
    expectedTreatmentRaw !== undefined ? normalizeClinicalList(expectedTreatmentRaw) : undefined;
  return {
    ...base,
    id: poolCaseId || base.id,
    poolCaseId: poolCaseId || base.id,
    isPublished,
    ...(expectedDiagnosis ? { expectedDiagnosis } : {}),
    ...(expectedTreatment && expectedTreatment.length > 0 ? { expectedTreatment } : {}),
  };
}

export function normalizeAdminCasePoolList(raw: unknown): {
  cases: AdminCasePoolItem[];
  total: number;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.cases) ? obj.cases : Array.isArray(raw) ? raw : [];
  const cases = list.map(normalizeAdminCasePoolItem);
  const total =
    typeof obj.total === 'number' && Number.isFinite(obj.total) ? obj.total : cases.length;
  return { cases, total };
}

export function normalizeLearnerCasePoolSummary(raw: unknown): LearnerCasePoolSummary {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const poolCaseId = String(obj.poolCaseId ?? obj.pool_case_id ?? obj.id ?? '');
  const caseIdRaw = obj.caseId ?? obj.case_id;
  const caseId = typeof caseIdRaw === 'string' && caseIdRaw.trim() ? caseIdRaw.trim() : null;
  const nestedCase =
    obj.case && typeof obj.case === 'object' ? (obj.case as Record<string, unknown>) : {};
  const complaint = String(
    obj.presentingComplaint ??
      obj.presenting_complaint ??
      nestedCase.presentingComplaint ??
      nestedCase.presenting_complaint ??
      obj.teaser ??
      '',
  ).trim();

  return {
    poolCaseId,
    caseId,
    difficulty: String(obj.difficulty ?? 'medium').toLowerCase(),
    topic: String(obj.topic ?? ''),
    title: String(obj.title ?? obj.topic ?? 'Clinical Case Study'),
    ...(typeof obj.teaser === 'string' ? { teaser: obj.teaser } : {}),
    ...(complaint ? { presentingComplaint: complaint } : {}),
    alreadyStarted: Boolean(caseId || obj.alreadyStarted || obj.already_started),
    ...(typeof (obj.createdAt ?? obj.created_at) === 'string'
      ? { createdAt: String(obj.createdAt ?? obj.created_at) }
      : {}),
  };
}

export function normalizeLearnerCasePoolList(raw: unknown): LearnerCasePoolSummary[] {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.cases) ? obj.cases : Array.isArray(raw) ? raw : [];
  return list.map(normalizeLearnerCasePoolSummary).filter((item) => Boolean(item.poolCaseId));
}

export function normalizeAdminDrugRecord(raw: unknown): AdminDrugRecord {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const reviewStatus = String(
    obj.review_status ?? obj.reviewStatus ?? obj.status ?? 'pending',
  ).toLowerCase();
  const isActive =
    obj.is_active !== undefined
      ? Boolean(obj.is_active)
      : obj.isActive !== undefined
        ? Boolean(obj.isActive)
        : reviewStatus === 'approved';
  return {
    id: String(obj.id ?? ''),
    brand_name: String(obj.brand_name ?? obj.brandName ?? ''),
    active_ingredient: String(
      obj.active_ingredient ??
        obj.activeIngredient ??
        obj.generic_name ??
        obj.genericName ??
        '',
    ),
    drug_category: String(obj.drug_category ?? obj.drugCategory ?? obj.category ?? 'Other'),
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : null,
    review_status: reviewStatus,
    is_active: isActive,
    ...(typeof obj.created_at === 'string' ? { created_at: obj.created_at } : {}),
    ...(typeof obj.updated_at === 'string' ? { updated_at: obj.updated_at } : {}),
  };
}

export function buildAdminDrugStatusUpdatePayload(status: 'approved' | 'rejected'): {
  review_status: 'approved' | 'rejected';
  is_active: boolean;
} {
  return {
    review_status: status,
    is_active: status === 'approved',
  };
}

export function normalizeKnowledgeChunk(raw: unknown): KnowledgeChunkRecord {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    id: String(obj.id ?? obj.chunkId ?? ''),
    documentId: String(obj.documentId ?? obj.document_id ?? ''),
    ...(typeof (obj.chunkIndex ?? obj.chunk_index) === 'number'
      ? { chunkIndex: Number(obj.chunkIndex ?? obj.chunk_index) }
      : {}),
    chapter:
      typeof obj.chapter === 'string' && obj.chapter.trim() ? obj.chapter.trim() : null,
    section:
      typeof obj.section === 'string' && obj.section.trim() ? obj.section.trim() : null,
    subsection:
      typeof obj.subsection === 'string' && obj.subsection.trim()
        ? obj.subsection.trim()
        : null,
    pageStart:
      typeof (obj.pageStart ?? obj.page_start) === 'number'
        ? Number(obj.pageStart ?? obj.page_start)
        : null,
    pageEnd:
      typeof (obj.pageEnd ?? obj.page_end) === 'number'
        ? Number(obj.pageEnd ?? obj.page_end)
        : null,
    content: String(obj.content ?? obj.excerpt ?? ''),
    isActive:
      obj.isActive !== undefined
        ? Boolean(obj.isActive)
        : obj.is_active !== undefined
          ? Boolean(obj.is_active)
          : true,
    tokenCount:
      typeof (obj.tokenCount ?? obj.token_count) === 'number'
        ? Number(obj.tokenCount ?? obj.token_count)
        : null,
    hasEmbedding:
      obj.hasEmbedding !== undefined
        ? Boolean(obj.hasEmbedding)
        : obj.has_embedding !== undefined
          ? Boolean(obj.has_embedding)
          : undefined,
  };
}

export function normalizeKnowledgeChunksResponse(raw: unknown): {
  chunks: KnowledgeChunkRecord[];
  total: number;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.chunks) ? obj.chunks : Array.isArray(raw) ? raw : [];
  const chunks = list.map(normalizeKnowledgeChunk).filter((c) => Boolean(c.id));
  const total =
    typeof obj.total === 'number' && Number.isFinite(obj.total) ? obj.total : chunks.length;
  return { chunks, total };
}

export function normalizeAdminSettingsList(raw: unknown): AdminSettingRecord[] {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (Array.isArray(obj.settings)) {
    return obj.settings
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        key: String(item.key ?? ''),
        value: item.value,
        ...(typeof item.description === 'string' ? { description: item.description } : {}),
        ...(typeof item.updated_at === 'string' ? { updated_at: item.updated_at } : {}),
      }))
      .filter((item) => Boolean(item.key));
  }
  const mapSource =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Record<string, unknown>)
      : obj;
  return Object.entries(mapSource)
    .filter(([k]) => !['requestId', 'success'].includes(k))
    .map(([key, val]) => {
      if (val && typeof val === 'object' && !Array.isArray(val) && 'value' in val) {
        const rec = val as Record<string, unknown>;
        return {
          key,
          value: rec.value,
          ...(typeof rec.description === 'string' ? { description: rec.description } : {}),
          ...(typeof rec.updated_at === 'string' ? { updated_at: rec.updated_at } : {}),
        };
      }
      return { key, value: val };
    });
}

export function formatAdminSettingForInput(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function parseAdminSettingInputValue(
  key: string,
  rawInput: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  const meta = KNOWN_ADMIN_SETTING_META.find((m) => m.key === key);
  if (meta?.type === 'number') {
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isFinite(parsed)) {
      return { ok: false, error: `${key} must be a valid number.` };
    }
    return { ok: true, value: parsed };
  }
  if (meta?.type === 'json') {
    if (!trimmed) return { ok: true, value: [] };
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) {
        return { ok: false, error: `${key} must be a valid JSON array.` };
      }
      return { ok: true, value: parsed };
    } catch {
      return { ok: false, error: `${key} must be valid JSON (e.g., ["https://example.com"]).` };
    }
  }
  if (!trimmed) {
    return { ok: false, error: `${key} cannot be empty.` };
  }
  return { ok: true, value: trimmed };
}

export function normalizeAdminCreditPack(raw: unknown): CreditPack {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pricePesewas = Number(obj.pricePesewas ?? obj.price_pesewas ?? 0) || 0;
  const price =
    typeof obj.price === 'number' && Number.isFinite(obj.price)
      ? obj.price
      : Math.round(pricePesewas) / 100;
  return {
    id: String(obj.id ?? obj.code ?? ''),
    code: String(obj.code ?? ''),
    name: String(obj.name ?? obj.code ?? 'Pack'),
    price,
    pricePesewas: pricePesewas || Math.round(price * 100),
    currency: String(obj.currency ?? 'GHS'),
    credits: Number(obj.credits ?? 0) || 0,
    isActive:
      obj.isActive !== undefined
        ? Boolean(obj.isActive)
        : obj.is_active !== undefined
          ? Boolean(obj.is_active)
          : true,
    sortOrder: Number(obj.sortOrder ?? obj.sort_order ?? 0) || 0,
  };
}

export function normalizeAdminAuditLogs(raw: unknown): {
  logs: AdminAuditLogEntry[];
  total: number;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.logs)
    ? obj.logs
    : Array.isArray(obj.auditLogs)
      ? obj.auditLogs
      : Array.isArray(obj.entries)
        ? obj.entries
        : Array.isArray(raw)
          ? raw
          : [];
  const logs: AdminAuditLogEntry[] = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `audit-${idx}`),
      ...(item.adminUserId || item.admin_user_id
        ? { adminUserId: String(item.adminUserId ?? item.admin_user_id) }
        : {}),
      ...(item.adminEmail || item.admin_email
        ? { adminEmail: String(item.adminEmail ?? item.admin_email) }
        : {}),
      action: String(item.action ?? 'unknown'),
      ...(item.targetType || item.target_type
        ? { targetType: String(item.targetType ?? item.target_type) }
        : {}),
      ...(item.targetId || item.target_id
        ? { targetId: String(item.targetId ?? item.target_id) }
        : {}),
      details:
        item.details && typeof item.details === 'object'
          ? (item.details as Record<string, unknown>)
          : item.metadata && typeof item.metadata === 'object'
            ? (item.metadata as Record<string, unknown>)
            : null,
      created_at: String(item.created_at ?? item.createdAt ?? new Date().toISOString()),
    }));
  const total =
    typeof obj.total === 'number' && Number.isFinite(obj.total) ? obj.total : logs.length;
  return { logs, total };
}

export function normalizeAdminAiUsageLogs(raw: unknown): {
  logs: AdminAiUsageEntry[];
  total: number;
} {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.logs)
    ? obj.logs
    : Array.isArray(obj.usage)
      ? obj.usage
      : Array.isArray(obj.entries)
        ? obj.entries
        : Array.isArray(raw)
          ? raw
          : [];
  const logs: AdminAiUsageEntry[] = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `ai-${idx}`),
      ...(item.userId || item.user_id ? { userId: String(item.userId ?? item.user_id) } : {}),
      ...(item.userEmail || item.user_email
        ? { userEmail: String(item.userEmail ?? item.user_email) }
        : {}),
      action: String(item.action ?? item.feature ?? 'ai'),
      ...(typeof item.model === 'string' ? { model: item.model } : {}),
      ...(typeof item.provider === 'string' ? { provider: item.provider } : {}),
      ...(typeof (item.creditsCharged ?? item.credits_charged) === 'number'
        ? { creditsCharged: Number(item.creditsCharged ?? item.credits_charged) }
        : {}),
      ...(typeof (item.tokensUsed ?? item.tokens_used ?? item.total_tokens) === 'number'
        ? { tokensUsed: Number(item.tokensUsed ?? item.tokens_used ?? item.total_tokens) }
        : {}),
      ...(typeof item.status === 'string' ? { status: item.status } : {}),
      ...(typeof (item.latencyMs ?? item.latency_ms) === 'number'
        ? { latencyMs: Number(item.latencyMs ?? item.latency_ms) }
        : {}),
      created_at: String(item.created_at ?? item.createdAt ?? new Date().toISOString()),
    }));
  const total =
    typeof obj.total === 'number' && Number.isFinite(obj.total) ? obj.total : logs.length;
  return { logs, total };
}

export function summarizeProviderKeyCheck(
  check: ProviderKeyCheckResult | boolean | null | undefined,
  configured: boolean,
): { label: string; ok: boolean | null; detail?: string } {
  if (check === undefined || check === null) {
    return {
      label: configured ? 'Configured' : 'Missing',
      ok: configured ? null : false,
    };
  }
  if (typeof check === 'boolean') {
    return { label: check ? 'Live Verified' : 'Key Failed', ok: check };
  }
  const ok =
    check.ok !== undefined
      ? Boolean(check.ok)
      : check.valid !== undefined
        ? Boolean(check.valid)
        : check.status === 'ok' || check.status === 'healthy';
  const detail = [
    check.model ? String(check.model) : '',
    typeof check.latencyMs === 'number' ? `${check.latencyMs}ms` : '',
    check.error ? String(check.error) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    label: ok ? 'Live Verified' : 'Check Failed',
    ok,
    ...(detail ? { detail } : {}),
  };
}

export function mergeLocalAndRemoteCases(input: {
  localAvailable: ClinicalCaseRecord[];
  localSolved: ClinicalCaseRecord[];
  sharedPool: LearnerCasePoolSummary[];
  remoteCasesRaw: unknown[];
}): {
  availableCases: ClinicalCaseRecord[];
  solvedCases: ClinicalCaseRecord[];
  remoteCaseIds: string[];
  sharedPoolByRecordId: Record<string, { poolCaseId: string; caseId: string | null }>;
} {
  const localIds = new Set<string>([
    ...input.localAvailable.map((c) => c.id),
    ...input.localSolved.map((c) => c.id),
  ]);

  const remoteById = new Map<string, ClinicalCaseRecord>();
  for (const raw of input.remoteCasesRaw) {
    const normalized = normalizeClinicalCaseRecord(raw);
    if (!normalized.id) continue;
    remoteById.set(normalized.id, {
      ...normalized,
      isUnlocked: true,
      isSolved: Boolean(normalized.isSolved || (normalized.attempts && normalized.attempts.length > 0)),
    });
  }

  const remoteCaseIds = new Set<string>();
  const sharedPoolByRecordId: Record<string, { poolCaseId: string; caseId: string | null }> = {};
  const remoteAvailable: ClinicalCaseRecord[] = [];
  const remoteSolved: ClinicalCaseRecord[] = [];
  const seenRemoteIds = new Set<string>();

  for (const summary of input.sharedPool) {
    if (summary.caseId) {
      if (localIds.has(summary.caseId) || seenRemoteIds.has(summary.caseId)) continue;
      seenRemoteIds.add(summary.caseId);
      remoteCaseIds.add(summary.caseId);
      const full = remoteById.get(summary.caseId);
      const record: ClinicalCaseRecord = full
        ? {
            ...full,
            isUnlocked: true,
          }
        : normalizeClinicalCaseRecord({
            id: summary.caseId,
            difficulty: summary.difficulty,
            topic: summary.topic,
            title: summary.title,
            teaser: summary.teaser || summary.presentingComplaint,
            case: summary.presentingComplaint
              ? { presentingComplaint: summary.presentingComplaint }
              : {},
            created_at: summary.createdAt,
            isUnlocked: true,
            isSolved: false,
          });
      sharedPoolByRecordId[summary.caseId] = {
        poolCaseId: summary.poolCaseId,
        caseId: summary.caseId,
      };
      if (record.isSolved || (record.attempts && record.attempts.length > 0)) {
        remoteSolved.push({ ...record, isSolved: true });
      } else {
        remoteAvailable.push(record);
      }
    } else {
      const syntheticId = `pool:${summary.poolCaseId}`;
      if (seenRemoteIds.has(syntheticId)) continue;
      seenRemoteIds.add(syntheticId);
      const record = normalizeClinicalCaseRecord({
        id: syntheticId,
        difficulty: summary.difficulty,
        topic: summary.topic,
        title: summary.title,
        teaser: summary.teaser || summary.presentingComplaint,
        case: summary.presentingComplaint
          ? { presentingComplaint: summary.presentingComplaint }
          : {},
        created_at: summary.createdAt,
        isUnlocked: true,
        isSolved: false,
        unlockCost: 0,
      });
      sharedPoolByRecordId[syntheticId] = {
        poolCaseId: summary.poolCaseId,
        caseId: null,
      };
      remoteAvailable.push(record);
    }
  }

  for (const remote of remoteById.values()) {
    if (localIds.has(remote.id) || seenRemoteIds.has(remote.id)) continue;
    seenRemoteIds.add(remote.id);
    remoteCaseIds.add(remote.id);
    if (remote.isSolved || (remote.attempts && remote.attempts.length > 0)) {
      remoteSolved.push({ ...remote, isSolved: true });
    } else {
      remoteAvailable.push(remote);
    }
  }

  return {
    availableCases: [...remoteAvailable, ...input.localAvailable],
    solvedCases: [...remoteSolved, ...input.localSolved],
    remoteCaseIds: Array.from(remoteCaseIds),
    sharedPoolByRecordId,
  };
}
