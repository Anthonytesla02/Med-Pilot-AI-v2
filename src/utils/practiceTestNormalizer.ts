import type {
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  PracticeTestAttemptStart,
  PracticeTestQuestion,
  PracticeTestSubmitResponse,
  PracticeTestSummary,
  TestDifficulty,
  TestHistoryRecord,
} from '../types/medpilot';
import {
  normalizeTestDifficulty,
  resolveEffectiveTestCreditCost,
} from './testPricing';

export interface LocalCompletionMeta {
  attempts: number;
  bestScore: number;
  lastScore: number;
  completedAt: string;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function toBooleanOrUndefined(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return undefined;
}

function resolveCorrectIndex(raw: Record<string, unknown>, options: string[]): number | null {
  const numericCandidate = toFiniteNumber(
    raw.correctIndex ??
      raw.correct_index ??
      raw.answerIndex ??
      raw.answer_index ??
      raw.correctOptionIndex ??
      raw.correct_option_index,
  );

  if (
    numericCandidate !== undefined &&
    Number.isInteger(numericCandidate) &&
    numericCandidate >= 0 &&
    (options.length === 0 || numericCandidate < options.length)
  ) {
    return numericCandidate;
  }

  const textCandidate =
    raw.correctOption ?? raw.correct_option ?? raw.correctAnswer ?? raw.correct_answer ?? raw.answer;

  if (typeof textCandidate === 'number' && Number.isInteger(textCandidate)) {
    if (textCandidate >= 0 && (options.length === 0 || textCandidate < options.length)) {
      return textCandidate;
    }
  }

  if (typeof textCandidate === 'string' && textCandidate.trim()) {
    const trimmed = textCandidate.trim();
    if (/^[A-H]$/i.test(trimmed)) {
      const idx = trimmed.toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && (options.length === 0 || idx < options.length)) {
        return idx;
      }
    }
    const matched = options.findIndex((opt) => opt.trim().toLowerCase() === trimmed.toLowerCase());
    if (matched >= 0) return matched;
  }

  return null;
}

export function normalizeAdminPracticeQuestion(
  rawInput: unknown,
  idx: number,
): AdminPracticeTestQuestion {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const options = Array.isArray(raw.options)
    ? raw.options.map((opt) => String(opt ?? '').trim()).filter(Boolean)
    : [];

  const explanationRaw = raw.explanation ?? raw.rationale ?? raw.feedback;
  const questionNumber = toFiniteNumber(raw.questionNumber ?? raw.question_number);

  return {
    id: String(raw.id ?? raw.question_id ?? `q-${idx + 1}`),
    ...(questionNumber !== undefined ? { questionNumber } : {}),
    question: String(raw.question ?? raw.prompt ?? raw.stem ?? '').trim(),
    options,
    correctIndex: resolveCorrectIndex(raw, options),
    ...(typeof explanationRaw === 'string' && explanationRaw.trim()
      ? { explanation: explanationRaw.trim() }
      : {}),
  };
}

export function normalizeAdminPracticeTest(rawInput: unknown): AdminPracticeTest {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions = rawQuestions
    .map((q, idx) => normalizeAdminPracticeQuestion(q, idx))
    .filter((q) => q.question && q.options.length >= 2);

  const questionCount =
    toFiniteNumber(raw.questionCount ?? raw.question_count) ?? questions.length;
  const difficulty: TestDifficulty = normalizeTestDifficulty(raw.difficulty);
  const explicitCost = toFiniteNumber(
    raw.creditCost ?? raw.credit_cost ?? raw.priceCredits ?? raw.price_credits ?? raw.price,
  );
  const isPaidFlag = toBooleanOrUndefined(raw.isPaid ?? raw.is_paid);
  const isPaid = isPaidFlag !== undefined ? isPaidFlag : Boolean(explicitCost && explicitCost > 0);
  const creditCost = isPaid
    ? explicitCost && explicitCost > 0
      ? Math.round(explicitCost)
      : resolveEffectiveTestCreditCost({ isPaid: true, questionCount, difficulty })
    : 0;

  const isTimedFlag = toBooleanOrUndefined(raw.isTimed ?? raw.is_timed) ?? false;
  const timeLimitRaw = toFiniteNumber(raw.timeLimitMinutes ?? raw.time_limit_minutes);
  const timeLimitMinutes =
    isTimedFlag && timeLimitRaw !== undefined && timeLimitRaw > 0
      ? Math.round(timeLimitRaw)
      : isTimedFlag
      ? 30
      : null;

  const isPublished = toBooleanOrUndefined(raw.isPublished ?? raw.is_published) ?? true;
  const sourceFileRaw = raw.sourceFileName ?? raw.source_file_name;

  return {
    id: String(raw.id ?? raw.test_id ?? raw.testId ?? ''),
    title: String(raw.title ?? raw.name ?? 'Untitled Practice Test'),
    description: String(raw.description ?? raw.summary ?? ''),
    sourceFileName:
      typeof sourceFileRaw === 'string' && sourceFileRaw.trim() ? sourceFileRaw.trim() : null,
    difficulty,
    isPaid,
    creditCost,
    isTimed: isTimedFlag,
    timeLimitMinutes,
    isPublished,
    questionCount,
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    ...(typeof (raw.updatedAt ?? raw.updated_at) === 'string'
      ? { updatedAt: String(raw.updatedAt ?? raw.updated_at) }
      : {}),
    questions,
  };
}

export function normalizeAdminPracticeTestsList(rawInput: unknown): AdminPracticeTest[] {
  const arr = Array.isArray(rawInput)
    ? rawInput
    : rawInput && typeof rawInput === 'object' && Array.isArray((rawInput as Record<string, unknown>).tests)
    ? ((rawInput as Record<string, unknown>).tests as unknown[])
    : [];

  return arr.map(normalizeAdminPracticeTest).filter((t) => Boolean(t.id));
}

export function normalizePracticeTestSummary(
  rawInput: unknown,
  localCompletion?: LocalCompletionMeta | null,
): PracticeTestSummary {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const id = String(raw.id ?? raw.test_id ?? raw.testId ?? '');
  const questionCount =
    toFiniteNumber(raw.questionCount ?? raw.question_count ?? raw.totalQuestions) ?? 0;
  const difficulty = normalizeTestDifficulty(raw.difficulty);
  const explicitCost = toFiniteNumber(
    raw.creditCost ?? raw.credit_cost ?? raw.priceCredits ?? raw.price_credits ?? raw.price,
  );
  const isPaidFlag = toBooleanOrUndefined(raw.isPaid ?? raw.is_paid);
  const isPaid = isPaidFlag !== undefined ? isPaidFlag : Boolean(explicitCost && explicitCost > 0);
  const creditCost = isPaid
    ? explicitCost && explicitCost > 0
      ? Math.round(explicitCost)
      : resolveEffectiveTestCreditCost({ isPaid: true, questionCount, difficulty })
    : 0;

  const isPurchasedFlag = toBooleanOrUndefined(
    raw.isPurchased ?? raw.is_purchased ?? raw.purchased ?? raw.unlocked,
  );
  const isPurchased = !isPaid || creditCost <= 0 ? true : Boolean(isPurchasedFlag);

  const remoteAttempts = toFiniteNumber(raw.attempts ?? raw.attemptCount ?? raw.attempt_count);
  const attempts = Math.max(remoteAttempts ?? 0, localCompletion?.attempts ?? 0);

  const remoteBest = toFiniteNumber(raw.bestScore ?? raw.best_score);
  const bestScore =
    remoteBest !== undefined && localCompletion
      ? Math.max(remoteBest, localCompletion.bestScore)
      : remoteBest ?? localCompletion?.bestScore ?? null;

  const remoteLast = toFiniteNumber(raw.lastScore ?? raw.last_score);
  const lastScore = remoteLast ?? localCompletion?.lastScore ?? null;

  const remoteCompleted = toBooleanOrUndefined(raw.isCompleted ?? raw.is_completed);
  const isCompleted = Boolean(remoteCompleted || attempts > 0 || localCompletion);

  const completedAtRaw = raw.completedAt ?? raw.completed_at;
  const completedAt =
    typeof completedAtRaw === 'string' && completedAtRaw.trim()
      ? completedAtRaw.trim()
      : localCompletion?.completedAt ?? null;

  const isTimed = toBooleanOrUndefined(raw.is_timed ?? raw.isTimed) ?? false;
  const timeLimitMinutes = toFiniteNumber(raw.time_limit_minutes ?? raw.timeLimitMinutes) ?? null;

  return {
    id,
    title: String(raw.title ?? raw.name ?? 'Practice Test'),
    description: String(raw.description ?? raw.summary ?? ''),
    is_timed: isTimed,
    time_limit_minutes: isTimed ? timeLimitMinutes : null,
    difficulty,
    isPaid,
    creditCost,
    isPurchased,
    questionCount,
    attempts,
    bestScore,
    isCompleted,
    completedAt,
    lastScore,
  };
}

export function normalizePracticeTestsList(
  rawInput: unknown,
  localCompletions?: Record<string, LocalCompletionMeta>,
): PracticeTestSummary[] {
  const arr = Array.isArray(rawInput)
    ? rawInput
    : rawInput && typeof rawInput === 'object' && Array.isArray((rawInput as Record<string, unknown>).tests)
    ? ((rawInput as Record<string, unknown>).tests as unknown[])
    : [];

  return arr
    .map((item) => {
      const rec =
        item && typeof item === 'object' ? (item as Record<string, unknown>) : ({} as Record<string, unknown>);
      const id = String(rec.id ?? rec.test_id ?? rec.testId ?? '');
      return normalizePracticeTestSummary(item, id && localCompletions ? localCompletions[id] : null);
    })
    .filter((t) => Boolean(t.id));
}

export function normalizePracticeTestQuestion(rawInput: unknown, idx: number): PracticeTestQuestion {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);
  const options = Array.isArray(raw.options) ? raw.options.map((o) => String(o ?? '')) : [];
  const correctIndex = resolveCorrectIndex(raw, options);
  const rawExplanation = raw.explanation ?? raw.rationale ?? raw.feedback;

  return {
    id: String(raw.id ?? raw.question_id ?? `q-${idx + 1}`),
    question: String(raw.question ?? raw.prompt ?? raw.stem ?? ''),
    options,
    ...(correctIndex !== null ? { correctIndex } : {}),
    ...(typeof rawExplanation === 'string' && rawExplanation.trim()
      ? { explanation: rawExplanation.trim() }
      : {}),
  };
}

export function normalizePracticeTestAttemptStart(rawInput: unknown): PracticeTestAttemptStart {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions = rawQuestions.map((q, idx) => normalizePracticeTestQuestion(q, idx));

  const normalizedTest =
    raw.test && typeof raw.test === 'object'
      ? normalizePracticeTestSummary(raw.test)
      : undefined;

  return {
    attemptId: String(raw.attemptId ?? raw.attempt_id ?? ''),
    ...(normalizedTest ? { test: normalizedTest } : {}),
    startedAt: String(raw.startedAt ?? raw.started_at ?? new Date().toISOString()),
    expiresAt: (raw.expiresAt ?? raw.expires_at ?? null) as string | null,
    questions,
  };
}

export function normalizePracticeTestSubmitResponse(rawInput: unknown): PracticeTestSubmitResponse {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const rawResults = Array.isArray(raw.results) ? raw.results : [];
  const results = rawResults
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((r) => {
      const correctIndex =
        toFiniteNumber(r.correctIndex ?? r.correct_index ?? r.answerIndex ?? r.answer_index) ?? -1;
      const explanationRaw = r.explanation ?? r.rationale ?? r.feedback;
      return {
        questionId: String(r.questionId ?? r.question_id ?? ''),
        correctIndex,
        isCorrect: Boolean(r.isCorrect ?? r.is_correct),
        ...(typeof explanationRaw === 'string' && explanationRaw.trim()
          ? { explanation: explanationRaw.trim() }
          : {}),
      };
    });

  const total = toFiniteNumber(raw.total) ?? results.length;
  const correct =
    toFiniteNumber(raw.correct) ?? results.filter((r) => r.isCorrect).length;
  const score =
    toFiniteNumber(raw.score) ?? (total > 0 ? Math.round((correct / total) * 100) : 0);
  const timeTakenSeconds = toFiniteNumber(raw.timeTakenSeconds ?? raw.time_taken_seconds);
  const timeExpired = toBooleanOrUndefined(raw.timeExpired ?? raw.time_expired);

  return {
    total,
    correct,
    score,
    ...(timeTakenSeconds !== undefined ? { timeTakenSeconds } : {}),
    ...(timeExpired !== undefined ? { timeExpired } : {}),
    results,
  };
}

export function normalizeTestHistoryList(rawInput: unknown): TestHistoryRecord[] {
  const root =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);
  const arr = Array.isArray(rawInput)
    ? rawInput
    : Array.isArray(root.history)
    ? root.history
    : Array.isArray(root.results)
    ? root.results
    : [];

  return arr
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((r, idx) => ({
      id: String(r.id ?? `hist-${idx}`),
      ...(typeof (r.user_id ?? r.userId) === 'string'
        ? { user_id: String(r.user_id ?? r.userId) }
        : {}),
      ...(typeof (r.test_id ?? r.testId) === 'string'
        ? { test_id: String(r.test_id ?? r.testId) }
        : {}),
      ...(typeof (r.test_title ?? r.testTitle) === 'string'
        ? { test_title: String(r.test_title ?? r.testTitle) }
        : {}),
      ...(typeof r.title === 'string' ? { title: r.title } : {}),
      score: toFiniteNumber(r.score) ?? 0,
      ...(toFiniteNumber(r.total) !== undefined ? { total: toFiniteNumber(r.total) } : {}),
      ...(toFiniteNumber(r.correct) !== undefined ? { correct: toFiniteNumber(r.correct) } : {}),
      ...(toBooleanOrUndefined(r.time_expired ?? r.timeExpired) !== undefined
        ? { time_expired: toBooleanOrUndefined(r.time_expired ?? r.timeExpired) }
        : {}),
      created_at: String(r.created_at ?? r.createdAt ?? new Date().toISOString()),
    }));
}

export function normalizeTestPurchaseResponse(rawInput: unknown): {
  alreadyPurchased: boolean;
  creditsSpent: number;
  remainingCredits?: number;
  test?: PracticeTestSummary;
} {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const creditsRaw = raw.credits;
  let remainingCredits = toFiniteNumber(
    raw.remainingCredits ?? raw.remaining_credits ?? raw.balance ?? raw.newBalance,
  );
  if (remainingCredits === undefined && typeof creditsRaw === 'number') {
    remainingCredits = creditsRaw;
  } else if (remainingCredits === undefined && creditsRaw && typeof creditsRaw === 'object') {
    const cObj = creditsRaw as Record<string, unknown>;
    remainingCredits = toFiniteNumber(cObj.available ?? cObj.balance);
  }

  return {
    alreadyPurchased: Boolean(raw.alreadyPurchased ?? raw.already_purchased),
    creditsSpent:
      toFiniteNumber(raw.creditsSpent ?? raw.credits_spent ?? raw.charged ?? raw.cost) ?? 0,
    ...(remainingCredits !== undefined ? { remainingCredits } : {}),
    ...(raw.test && typeof raw.test === 'object'
      ? { test: normalizePracticeTestSummary(raw.test) }
      : {}),
  };
}

export function extractPaymentRequiredFromError(err: unknown): {
  isPaymentRequired: boolean;
  creditCost?: number;
  testSummary?: PracticeTestSummary;
} {
  if (!err || typeof err !== 'object') {
    return { isPaymentRequired: false };
  }

  const candidate = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };

  const status = typeof candidate.status === 'number' ? candidate.status : 0;
  const code = typeof candidate.code === 'string' ? candidate.code.toUpperCase() : '';
  const message = typeof candidate.message === 'string' ? candidate.message : '';
  const details =
    candidate.details && typeof candidate.details === 'object'
      ? (candidate.details as Record<string, unknown>)
      : null;

  const isKnownCode =
    code === 'TEST_PAYMENT_REQUIRED' ||
    code === 'PAYMENT_REQUIRED' ||
    code === 'PURCHASE_REQUIRED' ||
    code === 'TEST_LOCKED' ||
    code === 'PAYMENT_NEEDED';

  const isStatusLock =
    status === 402 ||
    (status === 403 && /paid|purchase|unlock|credit|payment/i.test(message));

  const isMessageLock =
    /test.*(locked|requires? purchase|must be purchased)|purchase.*test.*to|unlock.*test.*credit/i.test(
      message,
    );

  if (!isKnownCode && !isStatusLock && !isMessageLock) {
    return { isPaymentRequired: false };
  }

  let creditCost = details
    ? toFiniteNumber(
        details.creditCost ??
          details.credit_cost ??
          details.priceCredits ??
          details.price_credits ??
          details.cost,
      )
    : undefined;

  if (creditCost === undefined) {
    const match = message.match(/(\d+)\s+credits?/i);
    if (match) {
      creditCost = Number(match[1]);
    }
  }

  const testSummary =
    details?.test && typeof details.test === 'object'
      ? normalizePracticeTestSummary(details.test)
      : undefined;

  if (creditCost === undefined && testSummary?.creditCost) {
    creditCost = testSummary.creditCost;
  }

  return {
    isPaymentRequired: true,
    ...(creditCost !== undefined ? { creditCost } : {}),
    ...(testSummary ? { testSummary } : {}),
  };
}
