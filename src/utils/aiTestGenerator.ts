import type {
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  TestDifficulty,
} from '../types/medpilot';
import {
  normalizeTestDifficulty,
  resolveEffectiveTestCreditCost,
} from './testPricing.ts';

export interface InspirationTestSummary {
  title: string;
  description: string;
  difficulty: TestDifficulty;
  questionCount: number;
  sampleQuestions: string[];
}

export interface TestInspirationContext {
  inspirationSummary: string;
  avoidTitles: string[];
  avoidQuestionStems: string[];
  inspiredCount: number;
  sampleStemCount: number;
}

export interface RawGeneratedQuestionCandidate {
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  explanation?: unknown;
}

export interface GeneratedTestDraft {
  draftId: string;
  title: string;
  description: string;
  difficulty: TestDifficulty;
  isPaid: boolean;
  creditCost: number;
  isTimed: boolean;
  timeLimitMinutes: number | null;
  questions: AdminPracticeTestQuestion[];
  sourceInspirationCount: number;
  generatedAt: string;
  sourceType?: 'lovable' | 'firestoreModules';
  sampledModuleIds?: string[];
  sampledLessonIds?: string[];
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'which',
  'what',
  'when',
  'where',
  'who',
  'whom',
  'into',
  'most',
  'best',
  'following',
  'except',
  'patient',
  'presents',
  'pharmacy',
  'pharmacist',
  'medication',
  'drug',
  'dose',
  'should',
  'would',
  'could',
  'are',
  'was',
  'were',
  'been',
  'have',
  'has',
  'not',
  'all',
  'one',
  'two',
  'each',
  'only',
  'correct',
  'true',
  'false',
  'option',
  'none',
]);

export function normalizeComparisonText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSignificantTokens(text: string): Set<string> {
  const normalized = normalizeComparisonText(text);
  const tokens = normalized
    .split(' ')
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  return new Set(tokens);
}

/**
 * Checks whether two question stems are exact or near-duplicates using
 * normalized string matching and Jaccard token overlap.
 */
export function isNearDuplicateQuestion(
  candidateStem: string,
  existingStems: ReadonlyArray<string>,
  threshold = 0.72,
): boolean {
  const normCandidate = normalizeComparisonText(candidateStem);
  if (!normCandidate) return true;

  const candidateTokens = extractSignificantTokens(candidateStem);

  for (const existing of existingStems) {
    const normExisting = normalizeComparisonText(existing);
    if (!normExisting) continue;
    if (normCandidate === normExisting) return true;

    if (
      normCandidate.length >= 24 &&
      normExisting.length >= 24 &&
      (normCandidate.includes(normExisting) || normExisting.includes(normCandidate))
    ) {
      return true;
    }

    const existingTokens = extractSignificantTokens(existing);
    if (candidateTokens.size < 3 || existingTokens.size < 3) {
      continue;
    }

    let intersection = 0;
    for (const token of candidateTokens) {
      if (existingTokens.has(token)) {
        intersection += 1;
      }
    }
    const unionSize = candidateTokens.size + existingTokens.size - intersection;
    const jaccard = unionSize > 0 ? intersection / unionSize : 0;
    if (jaccard >= threshold) {
      return true;
    }
  }

  return false;
}

/**
 * Summarizes existing database tests as style/domain inspiration while extracting
 * titles and representative question stems to strictly exclude from AI outputs.
 */
export function buildInspirationContext(
  testsList: ReadonlyArray<AdminPracticeTest>,
  options?: {
    extraAvoidTitles?: ReadonlyArray<string>;
    extraAvoidQuestions?: ReadonlyArray<string>;
    maxSampleStems?: number;
  },
): TestInspirationContext {
  const maxSampleStems = options?.maxSampleStems ?? 60;
  const avoidTitleSet = new Set<string>();
  const avoidTitles: string[] = [];

  const pushTitle = (rawTitle: string) => {
    const clean = rawTitle.trim();
    if (!clean) return;
    const key = normalizeComparisonText(clean);
    if (!key || avoidTitleSet.has(key)) return;
    avoidTitleSet.add(key);
    avoidTitles.push(clean);
  };

  for (const t of testsList) {
    pushTitle(t.title);
  }
  for (const extra of options?.extraAvoidTitles ?? []) {
    pushTitle(extra);
  }

  const avoidStemSet = new Set<string>();
  const avoidQuestionStems: string[] = [];
  const pushStem = (rawStem: string) => {
    const clean = rawStem.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const key = normalizeComparisonText(clean);
    if (!key || avoidStemSet.has(key)) return;
    avoidStemSet.add(key);
    avoidQuestionStems.push(clean);
  };

  const summaries: InspirationTestSummary[] = [];
  for (const t of testsList) {
    const pickedSamples: string[] = [];
    for (let i = 0; i < t.questions.length; i += 1) {
      const qText = t.questions[i]?.question ?? '';
      if (!qText.trim()) continue;
      if (pickedSamples.length < 3) {
        pickedSamples.push(qText.trim().slice(0, 180));
      }
      if (avoidQuestionStems.length < maxSampleStems) {
        pushStem(qText);
      }
    }

    summaries.push({
      title: t.title,
      description: t.description,
      difficulty: t.difficulty,
      questionCount: t.questionCount || t.questions.length,
      sampleQuestions: pickedSamples,
    });
  }

  for (const extraStem of options?.extraAvoidQuestions ?? []) {
    if (avoidQuestionStems.length >= maxSampleStems + 40) break;
    pushStem(extraStem);
  }

  const lines: string[] = [];
  if (summaries.length === 0) {
    lines.push(
      'No existing practice tests in the database yet. Follow Ghana pharmacy / clinical practice exam standards (Ghana STG, Act 857, Act 851, clinical pharmacology, pharmaceutical calculations).',
    );
  } else {
    lines.push(
      `Existing Practice Tests in Database (${summaries.length} papers — use ONLY as thematic, clinical rigor, and MCQ style inspiration; NEVER copy or lightly rephrase any title, vignette, numbers, or question):`,
    );
    for (const s of summaries.slice(0, 18)) {
      const desc = s.description ? ` — ${s.description.slice(0, 140)}` : '';
      lines.push(`- ${s.title} (${s.difficulty}, ${s.questionCount} Qs)${desc}`);
      for (const sample of s.sampleQuestions.slice(0, 2)) {
        lines.push(`    • Sample style: ${sample}`);
      }
    }
  }

  return {
    inspirationSummary: lines.join('\n'),
    avoidTitles,
    avoidQuestionStems,
    inspiredCount: summaries.length,
    sampleStemCount: avoidQuestionStems.length,
  };
}

export function sanitizeAndDeduplicateGeneratedQuestions(
  rawQuestions: ReadonlyArray<RawGeneratedQuestionCandidate>,
  options?: {
    existingStems?: ReadonlyArray<string>;
    targetCount?: number;
    idPrefix?: string;
  },
): AdminPracticeTestQuestion[] {
  const existingStems = [...(options?.existingStems ?? [])];
  const accepted: AdminPracticeTestQuestion[] = [];
  const prefix = options?.idPrefix?.trim() || 'ai-q';
  const maxCount =
    typeof options?.targetCount === 'number' && options.targetCount > 0
      ? Math.round(options.targetCount)
      : rawQuestions.length;

  for (const item of rawQuestions) {
    if (accepted.length >= maxCount) break;
    if (!item || typeof item !== 'object') continue;

    const stem = typeof item.question === 'string' ? item.question.replace(/\s+/g, ' ').trim() : '';
    if (stem.length < 12) continue;

    const rawOpts = Array.isArray(item.options) ? item.options : [];
    const seenOpts = new Set<string>();
    const cleanOptions: string[] = [];
    for (const opt of rawOpts) {
      const text = String(opt ?? '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const optKey = text.toLowerCase();
      if (seenOpts.has(optKey)) continue;
      seenOpts.add(optKey);
      cleanOptions.push(text);
    }

    if (cleanOptions.length < 4) continue;

    const rawCorrect =
      typeof item.correctIndex === 'number' ? item.correctIndex : Number(item.correctIndex);
    if (!Number.isInteger(rawCorrect) || rawCorrect < 0 || rawCorrect >= cleanOptions.length) {
      continue;
    }

    if (isNearDuplicateQuestion(stem, existingStems)) {
      continue;
    }

    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.replace(/\s+/g, ' ').trim()
        : undefined;

    existingStems.push(stem);
    const questionNumber = accepted.length + 1;
    accepted.push({
      id: `${prefix}-${questionNumber}`,
      questionNumber,
      question: stem,
      options: cleanOptions,
      correctIndex: rawCorrect,
      ...(explanation ? { explanation } : {}),
    });
  }

  return accepted;
}

export function ensureUniqueTestTitle(
  proposedTitle: string,
  avoidTitles: ReadonlyArray<string>,
  fallbackIndex = 1,
): string {
  const base = proposedTitle.replace(/\s+/g, ' ').trim() || `Ghana Pharmacy Mock Assessment`;
  const existingKeys = new Set(avoidTitles.map((t) => normalizeComparisonText(t)).filter(Boolean));
  if (!existingKeys.has(normalizeComparisonText(base))) {
    return base;
  }

  const candidateSuffixes = [
    `Series ${fallbackIndex}`,
    `Edition ${fallbackIndex + 1}`,
    `Set ${String.fromCharCode(65 + (fallbackIndex % 26))}`,
    `Form ${Date.now().toString().slice(-3)}`,
  ];

  for (const suffix of candidateSuffixes) {
    const candidate = `${base} — ${suffix}`;
    if (!existingKeys.has(normalizeComparisonText(candidate))) {
      return candidate;
    }
  }

  return `${base} — ${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function normalizeGeneratedTestDraft(
  raw: {
    title?: unknown;
    description?: unknown;
    questions?: ReadonlyArray<RawGeneratedQuestionCandidate>;
  },
  params: {
    questionCount: number;
    difficulty: TestDifficulty;
    isPaid: boolean;
    explicitCreditCost?: number | null;
    isTimed: boolean;
    timeLimitMinutes?: number | null;
    avoidTitles?: ReadonlyArray<string>;
    avoidQuestionStems?: ReadonlyArray<string>;
    sourceInspirationCount?: number;
  },
): GeneratedTestDraft {
  const difficulty = normalizeTestDifficulty(params.difficulty);
  const questions = sanitizeAndDeduplicateGeneratedQuestions(raw.questions ?? [], {
    existingStems: params.avoidQuestionStems,
    targetCount: params.questionCount,
    idPrefix: `ai-${Date.now().toString(36)}`,
  });

  if (questions.length === 0) {
    throw new Error(
      'AI could not generate valid unique multiple-choice questions. Please adjust the prompt or try generating again.',
    );
  }

  const title = ensureUniqueTestTitle(
    typeof raw.title === 'string' ? raw.title : '',
    params.avoidTitles ?? [],
    (params.avoidTitles?.length ?? 0) + 1,
  );

  const descriptionRaw =
    typeof raw.description === 'string' ? raw.description.replace(/\s+/g, ' ').trim() : '';
  const description =
    descriptionRaw ||
    `${questions.length}-question ${difficulty} clinical & pharmacy practice assessment with Ghana STG rationales.`;

  const isPaid = Boolean(params.isPaid);
  const creditCost = resolveEffectiveTestCreditCost({
    isPaid,
    explicitCreditCost: params.explicitCreditCost,
    questionCount: questions.length,
    difficulty,
  });

  const isTimed = Boolean(params.isTimed);
  const timeLimitMinutes =
    isTimed && typeof params.timeLimitMinutes === 'number' && params.timeLimitMinutes > 0
      ? Math.round(params.timeLimitMinutes)
      : isTimed
      ? Math.max(15, Math.round(questions.length * 1.2))
      : null;

  return {
    draftId: `ai-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    description,
    difficulty,
    isPaid,
    creditCost,
    isTimed,
    timeLimitMinutes,
    questions,
    sourceInspirationCount: params.sourceInspirationCount ?? 0,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Safely parses JSON returned from AI even if wrapped in prose, citations, or Markdown fences.
 */
export function parseJsonFromAiResponse(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new SyntaxError('Empty AI response.');
  }

  // 1) Try direct parse first
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    // Continue to fenced/balanced extraction
  }

  // 2) Try any fenced ```json ... ``` or ``` ... ``` block inside prose
  const fencedRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fencedRegex.exec(trimmed)) !== null) {
    const inner = fenceMatch[1]?.trim();
    if (!inner) continue;
    try {
      return JSON.parse(inner) as unknown;
    } catch {
      // Keep scanning other blocks
    }
  }

  // 3) Balanced bracket scan for top-level JSON object or array
  const firstObj = trimmed.indexOf('{');
  const firstArr = trimmed.indexOf('[');
  const candidates: Array<{ open: string; close: string; start: number }> = [];
  if (firstObj !== -1) candidates.push({ open: '{', close: '}', start: firstObj });
  if (firstArr !== -1) candidates.push({ open: '[', close: ']', start: firstArr });
  candidates.sort((a, b) => a.start - b.start);

  for (const cand of candidates) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = cand.start; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === cand.open) {
        depth += 1;
      } else if (ch === cand.close) {
        depth -= 1;
        if (depth === 0) {
          const slice = trimmed.slice(cand.start, i + 1);
          try {
            return JSON.parse(slice) as unknown;
          } catch {
            break;
          }
        }
      }
    }
  }

  throw new SyntaxError('Could not locate valid JSON payload in AI response.');
}

function toRawBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return undefined;
}

function toRawFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Checks raw backend upload response fields BEFORE normalizer defaults are applied.
 * Ensures omitted or mismatched `isPublished` / pricing / timing flags trigger an explicit
 * follow-up `admin.tests.update` call so newly uploaded tests never stay silently unpublished.
 */
export function inspectRawUploadedTestSyncNeed(
  rawRecord: unknown,
  expected: {
    difficulty: TestDifficulty;
    isPaid: boolean;
    creditCost: number;
    isTimed: boolean;
    isPublished: boolean;
  },
): boolean {
  if (!rawRecord || typeof rawRecord !== 'object') {
    return true;
  }
  const rec = rawRecord as Record<string, unknown>;

  const rawPublished = toRawBoolean(rec.isPublished ?? rec.is_published);
  if (rawPublished === undefined || rawPublished !== expected.isPublished) {
    return true;
  }

  const rawPaid = toRawBoolean(rec.isPaid ?? rec.is_paid);
  if (rawPaid === undefined || rawPaid !== expected.isPaid) {
    return true;
  }

  const rawCost = toRawFiniteNumber(
    rec.creditCost ?? rec.credit_cost ?? rec.priceCredits ?? rec.price_credits ?? rec.price,
  );
  if (expected.isPaid) {
    if (rawCost === undefined || Math.round(rawCost) !== expected.creditCost) {
      return true;
    }
  } else if (rawCost !== undefined && rawCost > 0) {
    return true;
  }

  const rawTimed = toRawBoolean(rec.isTimed ?? rec.is_timed);
  if (expected.isTimed && rawTimed !== true) {
    return true;
  }

  const rawDifficulty =
    typeof rec.difficulty === 'string' ? rec.difficulty.toLowerCase().trim() : undefined;
  if (rawDifficulty !== expected.difficulty) {
    return true;
  }

  return false;
}

export function findMatchingPracticeTest<T extends { id: string; title: string }>(
  list: ReadonlyArray<T>,
  target: { id?: string | null; title?: string | null },
): T | undefined {
  const cleanId = target.id?.trim() || '';
  if (cleanId) {
    const byId = list.find((item) => item.id === cleanId);
    if (byId) return byId;
  }

  const normTitle = target.title ? normalizeComparisonText(target.title) : '';
  if (normTitle) {
    return list.find((item) => normalizeComparisonText(item.title) === normTitle);
  }

  return undefined;
}

