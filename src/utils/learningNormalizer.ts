import type {
  AdminLearningModule,
  LearningModuleDetailResponse,
  LearningModuleProgress,
  LearningModuleSummary,
  LearningSubtopic,
  LearningTopic,
  ModuleQuizQuestion,
  TestDifficulty,
} from '../types/medpilot';
import { resolveEffectiveModuleCreditCost } from './modulePricing.ts';
import { normalizeTestDifficulty } from './testPricing.ts';

export const MODULE_QUIZ_PASS_PERCENT = 70;

export interface FlattenedModuleSubtopic {
  topicId: string;
  topicTitle: string;
  subtopic: LearningSubtopic;
  index: number;
  total: number;
}

export interface ModuleQuizSummary {
  correctCount: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function toBooleanOrUndefined(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return undefined;
}

export function normalizeModuleSummary(rawInput: unknown): LearningModuleSummary {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const subtopicCount =
    toFiniteNumber(raw.subtopicCount ?? raw.subtopic_count ?? raw.totalSubtopics ?? raw.total_subtopics) ??
    0;
  const completedSubtopics =
    toFiniteNumber(
      raw.completedSubtopics ?? raw.completed_subtopics ?? raw.subtopicsCompleted ?? raw.subtopics_completed,
    ) ?? 0;

  const topicCount = toFiniteNumber(
    raw.topicCount ?? raw.topic_count ?? raw.totalTopics ?? raw.total_topics,
  );
  const completedTopics = toFiniteNumber(
    raw.completedTopics ?? raw.completed_topics ?? raw.topicsCompleted ?? raw.topics_completed,
  );

  const explicitPercent = toFiniteNumber(
    raw.completionPercent ??
      raw.completion_percent ??
      raw.progressPercent ??
      raw.progress_percent ??
      raw.progress,
  );

  const fallbackTotal = topicCount ?? subtopicCount;
  const fallbackCompleted = completedTopics ?? completedSubtopics;
  const computedPercent =
    fallbackTotal > 0 ? Math.round((fallbackCompleted / fallbackTotal) * 100) : 0;

  const difficulty: TestDifficulty = normalizeTestDifficulty(raw.difficulty);
  const explicitCost = toFiniteNumber(
    raw.creditCost ?? raw.credit_cost ?? raw.priceCredits ?? raw.price_credits ?? raw.price,
  );
  const isPaidFlag = toBooleanOrUndefined(raw.isPaid ?? raw.is_paid);
  const isPaid = isPaidFlag !== undefined ? isPaidFlag : Boolean(explicitCost && explicitCost > 0);
  const creditCost = isPaid
    ? resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: explicitCost,
        topicCount,
        subtopicCount,
        quizQuestionCount:
          toFiniteNumber(raw.quizQuestionCount ?? raw.quiz_question_count ?? raw.questionCount) ?? 0,
        difficulty,
      })
    : 0;
  const isPurchasedFlag = toBooleanOrUndefined(
    raw.isPurchased ?? raw.is_purchased ?? raw.purchased ?? raw.unlocked,
  );
  const isPurchased = !isPaid || creditCost <= 0 ? true : Boolean(isPurchasedFlag);
  const rawSourceFile = raw.sourceFileName ?? raw.source_file_name;
  const sourceFileName =
    typeof rawSourceFile === 'string' && rawSourceFile.trim() ? rawSourceFile.trim() : undefined;

  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? raw.name ?? 'Learning Module'),
    description: String(raw.description ?? raw.summary ?? ''),
    ...(sourceFileName ? { sourceFileName } : {}),
    sort_order: toFiniteNumber(raw.sort_order ?? raw.sortOrder),
    difficulty,
    isPaid,
    creditCost,
    isPurchased,
    topicCount,
    completedTopics,
    subtopicCount,
    completedSubtopics,
    completionPercent: clampPercent(explicitPercent ?? computedPercent),
    quizQuestionCount:
      toFiniteNumber(raw.quizQuestionCount ?? raw.quiz_question_count ?? raw.questionCount) ?? 0,
    bestQuizScore:
      raw.bestQuizScore === null || raw.best_quiz_score === null
        ? null
        : toFiniteNumber(raw.bestQuizScore ?? raw.best_quiz_score),
    quizPassed:
      typeof raw.quizPassed === 'boolean'
        ? raw.quizPassed
        : typeof raw.quiz_passed === 'boolean'
        ? raw.quiz_passed
        : undefined,
  };
}

export function getModuleTopicDisplayCounts(mod: LearningModuleSummary): {
  completedTopics: number;
  totalTopics: number;
} {
  if (typeof mod.topicCount === 'number') {
    return {
      completedTopics: Math.max(0, Math.min(mod.topicCount, mod.completedTopics ?? 0)),
      totalTopics: Math.max(0, mod.topicCount),
    };
  }
  return {
    completedTopics: Math.max(0, mod.completedSubtopics),
    totalTopics: Math.max(0, mod.subtopicCount),
  };
}

export function computeTopicProgressFromTopics(topics: LearningTopic[]): LearningModuleProgress {
  let subtopicCount = 0;
  let completedSubtopics = 0;
  let completedTopics = 0;

  for (const topic of topics) {
    const subs = Array.isArray(topic.subtopics) ? topic.subtopics : [];
    subtopicCount += subs.length;
    const topicCompletedCount = subs.filter((s) => Boolean(s.completed)).length;
    completedSubtopics += topicCompletedCount;
    if (subs.length > 0 && topicCompletedCount === subs.length) {
      completedTopics += 1;
    }
  }

  return {
    completedTopics,
    topicCount: topics.length,
    completedSubtopics,
    subtopicCount,
    completionPercent:
      subtopicCount > 0 ? clampPercent((completedSubtopics / subtopicCount) * 100) : 0,
  };
}

export function normalizeModuleDetail(rawInput: unknown): LearningModuleDetailResponse {
  const root =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const rawModule =
    root.module && typeof root.module === 'object'
      ? (root.module as Record<string, unknown>)
      : root;

  const rawTopics = Array.isArray(root.topics) ? root.topics : [];
  const topics: LearningTopic[] = rawTopics
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t, tIdx) => {
      const rawSubs = Array.isArray(t.subtopics) ? t.subtopics : [];
      const subtopics: LearningSubtopic[] = rawSubs
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, sIdx) => ({
          id: String(s.id ?? `subtopic-${tIdx}-${sIdx}`),
          title: String(s.title ?? s.name ?? `Lesson ${sIdx + 1}`),
          content: String(s.content ?? s.body ?? s.lesson ?? ''),
          completed: Boolean(s.completed ?? s.isCompleted ?? s.is_completed),
        }));

      return {
        id: String(t.id ?? `topic-${tIdx}`),
        title: String(t.title ?? t.name ?? `Topic ${tIdx + 1}`),
        subtopics,
      };
    });

  const computedProgress = computeTopicProgressFromTopics(topics);
  const rawProgress =
    root.progress && typeof root.progress === 'object'
      ? (root.progress as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const progress: LearningModuleProgress = {
    completedTopics:
      toFiniteNumber(rawProgress.completedTopics ?? rawProgress.completed_topics) ??
      computedProgress.completedTopics,
    topicCount:
      toFiniteNumber(rawProgress.topicCount ?? rawProgress.topic_count ?? rawProgress.totalTopics) ??
      computedProgress.topicCount,
    completedSubtopics:
      toFiniteNumber(rawProgress.completedSubtopics ?? rawProgress.completed_subtopics) ??
      computedProgress.completedSubtopics,
    subtopicCount:
      toFiniteNumber(rawProgress.subtopicCount ?? rawProgress.subtopic_count) ??
      computedProgress.subtopicCount,
    completionPercent: clampPercent(
      toFiniteNumber(rawProgress.completionPercent ?? rawProgress.completion_percent) ??
        computedProgress.completionPercent,
    ),
  };

  const rawQuiz =
    root.quiz && typeof root.quiz === 'object'
      ? (root.quiz as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const modDifficulty = normalizeTestDifficulty(rawModule.difficulty);
  const modExplicitCost = toFiniteNumber(
    rawModule.creditCost ?? rawModule.credit_cost ?? rawModule.priceCredits ?? rawModule.price_credits ?? rawModule.price,
  );
  const modIsPaidFlag = toBooleanOrUndefined(rawModule.isPaid ?? rawModule.is_paid);
  const modIsPaid =
    modIsPaidFlag !== undefined ? modIsPaidFlag : Boolean(modExplicitCost && modExplicitCost > 0);
  const modCreditCost = modIsPaid
    ? resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: modExplicitCost,
        topicCount: progress.topicCount,
        subtopicCount: progress.subtopicCount,
        difficulty: modDifficulty,
      })
    : 0;
  const modIsPurchasedFlag = toBooleanOrUndefined(
    rawModule.isPurchased ?? rawModule.is_purchased ?? rawModule.purchased ?? rawModule.unlocked,
  );

  return {
    module: {
      id: String(rawModule.id ?? ''),
      title: String(rawModule.title ?? rawModule.name ?? 'Learning Module'),
      description: String(rawModule.description ?? rawModule.summary ?? ''),
      difficulty: modDifficulty,
      isPaid: modIsPaid,
      creditCost: modCreditCost,
      isPurchased: !modIsPaid || modCreditCost <= 0 ? true : Boolean(modIsPurchasedFlag),
    },
    topics,
    progress,
    quiz: {
      passMark: toFiniteNumber(rawQuiz.passMark ?? rawQuiz.pass_mark) ?? MODULE_QUIZ_PASS_PERCENT,
      attempts: Array.isArray(rawQuiz.attempts)
        ? (rawQuiz.attempts as LearningModuleDetailResponse['quiz']['attempts'])
        : [],
    },
  };
}

export function flattenModuleSubtopics(topics: LearningTopic[]): FlattenedModuleSubtopic[] {
  const items: Array<{ topicId: string; topicTitle: string; subtopic: LearningSubtopic }> = [];
  for (const topic of topics) {
    for (const subtopic of topic.subtopics) {
      items.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subtopic,
      });
    }
  }
  return items.map((item, index) => ({
    ...item,
    index,
    total: items.length,
  }));
}

export function normalizeModuleQuizQuestions(rawInput: unknown): ModuleQuizQuestion[] {
  const arr = Array.isArray(rawInput)
    ? rawInput
    : rawInput && typeof rawInput === 'object' && Array.isArray((rawInput as Record<string, unknown>).questions)
    ? ((rawInput as Record<string, unknown>).questions as unknown[])
    : [];

  return arr
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((q, idx) => {
      const options = Array.isArray(q.options)
        ? q.options.map((opt) => String(opt ?? ''))
        : [];

      let correctIndex = toFiniteNumber(
        q.correctIndex ??
          q.correct_index ??
          q.correctAnswerIndex ??
          q.correct_answer_index ??
          q.answerIndex ??
          q.answer_index ??
          q.correctOptionIndex ??
          q.correct_option_index,
      );

      if (correctIndex === undefined) {
        const candidateAnswer = q.correctOption ?? q.correct_option ?? q.correctAnswer ?? q.correct_answer ?? q.answer;
        if (typeof candidateAnswer === 'number' && Number.isInteger(candidateAnswer)) {
          correctIndex = candidateAnswer;
        } else if (typeof candidateAnswer === 'string') {
          const matchedIndex = options.findIndex(
            (opt) => opt.trim().toLowerCase() === candidateAnswer.trim().toLowerCase(),
          );
          if (matchedIndex >= 0) {
            correctIndex = matchedIndex;
          }
        }
      }

      if (
        correctIndex !== undefined &&
        (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length)
      ) {
        correctIndex = undefined;
      }

      const rawExplanation =
        q.explanation ?? q.rationale ?? q.feedback ?? q.stgReference ?? q.stg_reference;

      return {
        id: String(q.id ?? `question-${idx}`),
        question: String(q.question ?? q.prompt ?? ''),
        options,
        ...(correctIndex !== undefined ? { correctIndex } : {}),
        ...(typeof rawExplanation === 'string' && rawExplanation.trim()
          ? { explanation: rawExplanation.trim() }
          : {}),
      };
    });
}

export function calculateModuleQuizSummary(
  totalQuestions: number,
  correctCount: number,
): ModuleQuizSummary {
  const safeTotal = Math.max(0, Math.floor(totalQuestions));
  const safeCorrect = Math.max(0, Math.min(safeTotal, Math.floor(correctCount)));
  const percentage = safeTotal > 0 ? Math.round((safeCorrect / safeTotal) * 100) : 0;

  return {
    correctCount: safeCorrect,
    totalQuestions: safeTotal,
    percentage,
    passed: safeTotal > 0 && percentage >= MODULE_QUIZ_PASS_PERCENT,
  };
}

export function normalizeAdminModule(rawInput: unknown): AdminLearningModule {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const rawTopics = Array.isArray(raw.topics) ? raw.topics : [];
  const topics: LearningTopic[] = rawTopics
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t, tIdx) => {
      const rawSubs = Array.isArray(t.subtopics) ? t.subtopics : [];
      const subtopics: LearningSubtopic[] = rawSubs
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, sIdx) => ({
          id: String(s.id ?? `subtopic-${tIdx}-${sIdx}`),
          title: String(s.title ?? s.name ?? `Lesson ${sIdx + 1}`),
          content: String(s.content ?? s.body ?? s.lesson ?? ''),
          completed: Boolean(s.completed ?? s.isCompleted ?? s.is_completed),
        }));

      return {
        id: String(t.id ?? `topic-${tIdx}`),
        title: String(t.title ?? t.name ?? `Topic ${tIdx + 1}`),
        subtopics,
      };
    });

  const computedSubtopics = topics.reduce((sum, t) => sum + t.subtopics.length, 0);
  const rawSourceFile = raw.sourceFileName ?? raw.source_file_name;
  const topicCount = toFiniteNumber(raw.topicCount ?? raw.topic_count) ?? topics.length;
  const subtopicCount = toFiniteNumber(raw.subtopicCount ?? raw.subtopic_count) ?? computedSubtopics;
  const quizQuestionCount =
    toFiniteNumber(raw.quizQuestionCount ?? raw.quiz_question_count ?? raw.questionCount) ?? 0;
  const difficulty = normalizeTestDifficulty(raw.difficulty);
  const explicitCost = toFiniteNumber(
    raw.creditCost ?? raw.credit_cost ?? raw.priceCredits ?? raw.price_credits ?? raw.price,
  );
  const isPaidFlag = toBooleanOrUndefined(raw.isPaid ?? raw.is_paid);
  const isPaid = isPaidFlag !== undefined ? isPaidFlag : Boolean(explicitCost && explicitCost > 0);
  const creditCost = isPaid
    ? resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: explicitCost,
        topicCount,
        subtopicCount,
        quizQuestionCount,
        difficulty,
      })
    : 0;

  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? raw.name ?? 'Untitled Module'),
    description: String(raw.description ?? raw.summary ?? ''),
    sourceFileName: typeof rawSourceFile === 'string' && rawSourceFile.trim() ? rawSourceFile.trim() : null,
    sortOrder: toFiniteNumber(raw.sortOrder ?? raw.sort_order) ?? 0,
    isPublished:
      typeof raw.isPublished === 'boolean'
        ? raw.isPublished
        : typeof raw.is_published === 'boolean'
        ? raw.is_published
        : true,
    difficulty,
    isPaid,
    creditCost,
    preserveVerbatim: Boolean(raw.preserveVerbatim ?? raw.preserve_verbatim),
    topicCount,
    subtopicCount,
    quizQuestionCount,
    createdAt: typeof (raw.createdAt ?? raw.created_at) === 'string'
      ? String(raw.createdAt ?? raw.created_at)
      : undefined,
    topics,
  };
}

export function normalizeAdminModulesList(rawInput: unknown): AdminLearningModule[] {
  const arr = Array.isArray(rawInput)
    ? rawInput
    : rawInput && typeof rawInput === 'object' && Array.isArray((rawInput as Record<string, unknown>).modules)
    ? ((rawInput as Record<string, unknown>).modules as unknown[])
    : [];

  return arr.map(normalizeAdminModule).filter((m) => Boolean(m.id));
}

export function normalizeModulePurchaseResponse(rawInput: unknown): {
  alreadyPurchased: boolean;
  creditsSpent: number;
  remainingCredits?: number;
  module?: LearningModuleSummary;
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
    ...(raw.module && typeof raw.module === 'object'
      ? { module: normalizeModuleSummary(raw.module) }
      : {}),
  };
}

export function extractModulePaymentRequiredFromError(err: unknown): {
  isPaymentRequired: boolean;
  creditCost?: number;
  moduleSummary?: LearningModuleSummary;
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
    code === 'MODULE_PAYMENT_REQUIRED' ||
    code === 'PAYMENT_REQUIRED' ||
    code === 'PURCHASE_REQUIRED' ||
    code === 'MODULE_LOCKED' ||
    code === 'PAYMENT_NEEDED';

  const isStatusLock =
    status === 402 ||
    (status === 403 && /paid|purchase|unlock|credit|payment/i.test(message));

  const isMessageLock =
    /module.*(locked|requires? purchase|must be purchased)|purchase.*module.*to|unlock.*module.*credit/i.test(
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

  const moduleSummary =
    details?.module && typeof details.module === 'object'
      ? normalizeModuleSummary(details.module)
      : undefined;

  if (creditCost === undefined && moduleSummary?.creditCost) {
    creditCost = moduleSummary.creditCost;
  }

  return {
    isPaymentRequired: true,
    ...(creditCost !== undefined ? { creditCost } : {}),
    ...(moduleSummary ? { moduleSummary } : {}),
  };
}
