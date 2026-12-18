import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminKnownUsers,
  adminUserOverrides,
  analyticsEvents,
  appStoreMeta,
  creditEmailAliases,
  creditLedgerEntries,
  deletedUsers,
  learningModulesCatalog,
  modulePricingOverrides,
  moduleQuizAttempts,
  moduleSubtopicProgress,
  pharmacyCases,
  practiceTestAttempts,
  practiceTestsCatalog,
  releaseNoticeDismissals,
  releaseNotices,
  reputationBuckets,
  reputationEmailAliases,
  selarOrders,
  selarProcessedReceipts,
  userActivityBuckets,
  userCaseStates,
  userEntitlements,
} from './schema.ts';
import type {
  AdminLearningModule,
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  AdminUserRecord,
  CaseDifficulty,
  ClinicalCaseAttempt,
  DailyStreakState,
  LearningModuleDetailResponse,
  LearningModuleProgress,
  LearningModuleSummary,
  LearningTopic,
  ModuleQuizQuestion,
  ModuleQuizResultItem,
  PracticeTestAttemptStart,
  PracticeTestSummary,
  ReputationLedgerEntry,
  ReputationSummary,
  StreakCheckInLocation,
  TestCompletionRewardSummary,
  TestDifficulty,
  TestHistoryRecord,
} from '../types/medpilot.ts';
import {
  isReputationBucketEmpty,
  mergeReputationBuckets,
  normalizeReputationBucket,
  type UserReputationBucket,
} from '../utils/reputationSync.ts';
import {
  PAID_TEST_MASTERY_PASS_PERCENT,
  RARE_CURRENCY_NAME,
  REGULAR_CURRENCY_NAME,
  REPUTATION_WEIGHT_LONGEST_STREAK,
  REPUTATION_WEIGHT_RARE_MERIT,
  REPUTATION_WEIGHT_STUDY_MARK,
  calculateReputationScore,
  canClaimDailyStreak,
  computeFreeTestCompletionMarks,
  computeNextStreakCount,
  computePaidTestCompletionMerits,
  formatLocalDateKey,
  getDailyStreakRewardPreview,
  resolveReputationTier,
} from '../utils/reputationEngine.ts';
import {
  createEmptySelarStore,
  normalizeSelarStore,
  type SelarPaymentStoreState,
  type StoredSelarOrderRecord,
} from '../utils/selarPayments.ts';
import {
  createEmptyCreditLedgerStore,
  normalizeCreditLedgerStore,
  type CreditLedgerStoreState,
  type CreditSpendEntry,
} from '../utils/creditLedger.ts';
import {
  createEmptyAdminUsersStore,
  createEmptyUserActivityStore,
  normalizeAdminUsersStore,
  normalizeUserActivityStore,
  type AdminUsersStoreState,
  type StoredAdminUserOverride,
  type UserActivityStoreState,
} from '../utils/adminUsersStore.ts';
import {
  buildSeededPoolCases,
  normalizeCaseDifficultyValue,
  type CasePoolStoreState,
  type PoolCaseEntry,
  type UserCaseVisibilityState,
} from '../utils/casePoolEngine.ts';
import {
  createEmptyAnalyticsLedgerStore,
  normalizeAnalyticsLedgerStore,
  recordAnalyticsEvent,
  type AnalyticsLedgerStoreState,
} from '../utils/adminAnalyticsEngine.ts';
import {
  createEmptyReleaseNoticeStore,
  normalizeReleaseNoticeStore,
  type ReleaseNoticeRecord,
  type ReleaseNoticeStoreState,
} from '../utils/releaseNotices.ts';
import {
  normalizeTestDifficulty,
  resolveEffectiveTestCreditCost,
} from '../utils/testPricing.ts';
import { resolveEffectiveModuleCreditCost } from '../utils/modulePricing.ts';
import {
  MODULE_QUIZ_PASS_PERCENT,
  calculateModuleQuizSummary,
  computeTopicProgressFromTopics,
} from '../utils/learningNormalizer.ts';
import { getInitialPracticePaperSeeds } from '../utils/initialPapersSync.ts';
import { createSeededDifferentialDiagnosisModule } from '../utils/differentialDiagnosisCourseSeed.ts';
import { createSeededPracticalPharmacyModule } from '../utils/practicalPharmacyCourseSeed.ts';
import { createSeededClinicalSystemsCourses } from '../utils/clinicalSystemsCoursesSeed.ts';
import { createSeededPharmacologyCourses } from '../utils/pharmacologyCoursesSeed.ts';

export interface ServerModulePricingEntry {
  isPaid: boolean;
  creditCost: number;
  difficulty: TestDifficulty;
  updatedAt: string;
}

export interface StoredReputationCache {
  buckets: Record<string, UserReputationBucket>;
  emailAliases: Record<string, string>;
}

export interface PracticeTestQuestionResult {
  questionId: string;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation?: string;
}

export interface TestSubmissionResult {
  attempt: {
    id: string;
    testId: string;
    testTitle: string;
    score: number;
    correctCount: number;
    totalQuestions: number;
    timeExpired: boolean;
    submittedAt: string;
  };
  results: PracticeTestQuestionResult[];
  summary: {
    percentage: number;
    correctCount: number;
    totalQuestions: number;
    timeExpired: boolean;
  };
  rewardsEarned?: TestCompletionRewardSummary;
}

export interface HydratableServerCaches {
  pricingCache: Record<string, ServerModulePricingEntry>;
  reputationCache: StoredReputationCache;
  selarCache: SelarPaymentStoreState;
  creditLedgerCache: CreditLedgerStoreState;
  adminUsersCache: AdminUsersStoreState;
  userActivityCache: UserActivityStoreState;
  analyticsLedgerCache: AnalyticsLedgerStoreState;
  casePoolCache: CasePoolStoreState;
  releaseNoticeCache: ReleaseNoticeStoreState;
}

export class PgHttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'PgHttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// =========================================================================
// Pure Security, Gating & Grading Helpers (Deterministically Unit-Testable)
// =========================================================================

export function assertAdminUser(
  user: { id: string; isAdmin?: boolean } | null | undefined,
): { allowed: true } | { allowed: false; status: 401 | 403; error: string } {
  if (!user || !user.id) {
    return { allowed: false, status: 401, error: 'Authentication required.' };
  }
  if (!user.isAdmin) {
    return { allowed: false, status: 403, error: 'Administrator access required.' };
  }
  return { allowed: true };
}

export function resolvePaywallGate(input: {
  isPaid: boolean;
  creditCost: number;
  isPurchased: boolean;
  isAdmin: boolean;
}): { allowed: true } | { allowed: false; status: 402; creditCost: number } {
  const safeCost = Math.max(0, Math.round(Number(input.creditCost) || 0));
  if (!input.isPaid || safeCost <= 0 || input.isAdmin || input.isPurchased) {
    return { allowed: true };
  }
  return { allowed: false, status: 402, creditCost: safeCost };
}

export function stripPracticeTestQuestionSecrets(
  questions: ReadonlyArray<AdminPracticeTestQuestion | Record<string, unknown>>,
): Array<{
  id: string;
  questionNumber: number;
  question: string;
  options: string[];
}> {
  return (questions || []).map((raw, idx) => {
    const q = raw as Record<string, unknown>;
    return {
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q-${idx + 1}`,
      questionNumber:
        typeof q.questionNumber === 'number' && Number.isFinite(q.questionNumber)
          ? q.questionNumber
          : idx + 1,
      question: String(q.question ?? ''),
      options: Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [],
    };
  });
}

export function stripModuleQuizQuestionSecrets(
  questions: ReadonlyArray<ModuleQuizQuestion | Record<string, unknown>>,
): Array<{
  id: string;
  question: string;
  options: string[];
}> {
  return (questions || []).map((raw, idx) => {
    const q = raw as Record<string, unknown>;
    return {
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `mq-${idx + 1}`,
      question: String(q.question ?? ''),
      options: Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [],
    };
  });
}

export function gradePracticeTestAnswers(input: {
  questions: ReadonlyArray<AdminPracticeTestQuestion>;
  answers: ReadonlyArray<{ questionId: string; selectedIndex: number | null }>;
  revealedQuestions?: Record<string, { selectedIndex: number; correctIndex: number; isCorrect: boolean }>;
}): {
  results: PracticeTestQuestionResult[];
  correctCount: number;
  totalQuestions: number;
  score: number;
} {
  const answerMap = new Map<string, number | null>();
  for (const ans of input.answers || []) {
    if (!ans || typeof ans.questionId !== 'string') continue;
    answerMap.set(ans.questionId, typeof ans.selectedIndex === 'number' ? ans.selectedIndex : null);
  }

  let correctCount = 0;
  const totalQuestions = input.questions.length;

  const results: PracticeTestQuestionResult[] = input.questions.map((q) => {
    const revealed = input.revealedQuestions?.[q.id];
    const selectedIndex = revealed
      ? revealed.selectedIndex
      : answerMap.get(q.id) ?? null;
    const correctIndex =
      typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex) ? q.correctIndex : -1;
    const isCorrect =
      correctIndex >= 0 && selectedIndex !== null && selectedIndex === correctIndex;
    if (isCorrect) correctCount += 1;

    return {
      questionId: q.id,
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
      isCorrect,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });

  const score =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return { results, correctCount, totalQuestions, score };
}

export function gradeModuleQuizAnswers(input: {
  questions: ReadonlyArray<ModuleQuizQuestion>;
  answers: ReadonlyArray<{ questionId: string; selectedIndex: number | null }>;
}): {
  score: number;
  passed: boolean;
  results: ModuleQuizResultItem[];
  isSingleQuestionCheck: boolean;
} {
  const answerMap = new Map<string, number | null>();
  for (const ans of input.answers || []) {
    if (!ans || typeof ans.questionId !== 'string') continue;
    answerMap.set(ans.questionId, typeof ans.selectedIndex === 'number' ? ans.selectedIndex : null);
  }

  const isSingleQuestionCheck =
    input.answers.length === 1 && input.questions.length > 1;

  if (isSingleQuestionCheck) {
    const targetAnswer = input.answers[0];
    const matched = input.questions.find((q) => q.id === targetAnswer.questionId);
    if (!matched) {
      return { score: 0, passed: false, results: [], isSingleQuestionCheck: true };
    }
    const correctIndex =
      typeof matched.correctIndex === 'number' && Number.isInteger(matched.correctIndex)
        ? matched.correctIndex
        : -1;
    const isCorrect =
      correctIndex >= 0 &&
      targetAnswer.selectedIndex !== null &&
      targetAnswer.selectedIndex === correctIndex;
    const summary = calculateModuleQuizSummary(1, isCorrect ? 1 : 0);
    return {
      score: summary.percentage,
      passed: summary.passed,
      results: [
        {
          questionId: matched.id,
          correctIndex,
          isCorrect,
          ...(matched.explanation ? { explanation: matched.explanation } : {}),
        },
      ],
      isSingleQuestionCheck: true,
    };
  }

  let correctCount = 0;
  const results: ModuleQuizResultItem[] = input.questions.map((q) => {
    const selected = answerMap.get(q.id) ?? null;
    const correctIndex =
      typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex) ? q.correctIndex : -1;
    const isCorrect = correctIndex >= 0 && selected === correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      correctIndex,
      isCorrect,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });

  const summary = calculateModuleQuizSummary(input.questions.length, correctCount);
  return {
    score: summary.percentage,
    passed: summary.passed,
    results,
    isSingleQuestionCheck: false,
  };
}

export function normalizePricingTitleKey(title?: unknown): string {
  if (typeof title !== 'string') return '';
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return cleaned ? `title:${cleaned}` : '';
}

export function normalizePricingSourceKey(sourceFileName?: unknown): string {
  if (typeof sourceFileName !== 'string') return '';
  const cleaned = sourceFileName.trim().toLowerCase();
  return cleaned ? `src:${cleaned}` : '';
}

export function toReputationSummaryFromBucket(
  bucket: UserReputationBucket,
  now: Date = new Date(),
): ReputationSummary {
  const claimedToday = !canClaimDailyStreak(bucket.lastClaimDateKey, now);
  const reputationScore = calculateReputationScore({
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    longestStreak: bucket.longestStreak,
  });
  const tier = resolveReputationTier(reputationScore);

  const streak: DailyStreakState = {
    currentStreak: bucket.currentStreak,
    longestStreak: bucket.longestStreak,
    lastClaimDateKey: bucket.lastClaimDateKey,
    lastClaimAt: bucket.lastClaimAt,
    lastLocation: bucket.lastLocation,
    claimedToday,
    totalCheckIns: bucket.totalCheckIns,
    recentCheckIns: bucket.recentCheckIns,
  };

  return {
    rareCredits: bucket.rareCredits,
    regularCredits: bucket.regularCredits,
    reputationScore,
    reputationTier: tier.tierLabel,
    nextTierLabel: tier.nextTierLabel,
    nextTierMinScore: tier.nextTierMinScore,
    streak,
    ledger: bucket.ledger,
  };
}

// =========================================================================
// Internal Normalization & Legacy JSON Import Helpers
// =========================================================================

function logAndThrowPgError(context: string, err: unknown): never {
  console.error(`[Cloud SQL Error] ${context}:`, err);
  if (err instanceof PgHttpError) {
    throw err;
  }
  throw new PgHttpError(
    500,
    'DATABASE_ERROR',
    err instanceof Error ? `${context}: ${err.message}` : `${context}: Database operation failed.`,
  );
}

function readJsonFileIfPresent(filePath: string): unknown | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[Migration] Failed parsing legacy file ${filePath}:`, err);
    return null;
  }
}

function getAllInitialSeededModules(): AdminLearningModule[] {
  return [
    createSeededDifferentialDiagnosisModule(),
    createSeededPracticalPharmacyModule(),
    ...createSeededClinicalSystemsCourses(),
    ...createSeededPharmacologyCourses(),
  ];
}

function resolveModuleEffectiveConfig(
  mod: {
    id: string;
    title: string;
    sourceFileName?: string | null;
    difficulty?: string | null;
    isPaid?: boolean;
    creditCost?: number;
    topicCount?: number;
    subtopicCount?: number;
    quizQuestionCount?: number;
  },
  overrides: Record<string, ServerModulePricingEntry>,
): {
  difficulty: TestDifficulty;
  isPaid: boolean;
  creditCost: number;
} {
  const keys = [
    mod.id ? `id:${mod.id.trim()}` : '',
    normalizePricingSourceKey(mod.sourceFileName),
    normalizePricingTitleKey(mod.title),
  ].filter(Boolean);

  let matchedOverride: ServerModulePricingEntry | null = null;
  for (const key of keys) {
    if (overrides[key]) {
      matchedOverride = overrides[key];
      break;
    }
  }

  const difficulty = normalizeTestDifficulty(
    matchedOverride?.difficulty ?? mod.difficulty,
  );
  const isPaid = matchedOverride ? Boolean(matchedOverride.isPaid) : Boolean(mod.isPaid);
  const creditCost = isPaid
    ? resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: matchedOverride?.creditCost ?? mod.creditCost,
        topicCount: mod.topicCount ?? 1,
        subtopicCount: mod.subtopicCount ?? 1,
        quizQuestionCount: mod.quizQuestionCount ?? 0,
        difficulty,
      })
    : 0;

  return { difficulty, isPaid, creditCost };
}

function isSelarOrderMatchingUser(
  order: { userId: string; userEmail: string },
  userId: string,
  email?: string | null,
): boolean {
  if (order.userId === userId) return true;
  const cleanEmail = (email || '').trim().toLowerCase();
  if (cleanEmail && order.userEmail && order.userEmail.trim().toLowerCase() === cleanEmail) {
    return true;
  }
  return false;
}

// =========================================================================
// Lazy Cloud SQL Hydration + Catalog Seeding
// =========================================================================

let pgHydrationPromise: Promise<void> | null = null;
let catalogsSeeded = false;

export function resetPgHydrationStateForTesting(): void {
  pgHydrationPromise = null;
  catalogsSeeded = false;
}

export async function ensurePgStoresHydrated(
  rootDir: string,
  caches: HydratableServerCaches,
): Promise<void> {
  if (pgHydrationPromise) {
    return pgHydrationPromise;
  }

  pgHydrationPromise = (async () => {
    try {
      await hydratePricingOverridesPg(rootDir, caches.pricingCache);
      await hydrateReputationStorePg(rootDir, caches.reputationCache);
      await hydrateSelarStorePg(rootDir, caches.selarCache);
      await hydrateCreditLedgerPg(rootDir, caches.creditLedgerCache);
      await hydrateAdminUsersPg(rootDir, caches.adminUsersCache);
      await hydrateUserActivityPg(rootDir, caches.userActivityCache);
      await hydrateAnalyticsEventsPg(rootDir, caches.analyticsLedgerCache);
      await hydrateCasePoolPg(rootDir, caches.casePoolCache);
      await hydrateReleaseNoticesPg(rootDir, caches.releaseNoticeCache);
      await ensureCatalogsSeededPg(caches.pricingCache);
    } catch (err) {
      pgHydrationPromise = null;
      logAndThrowPgError('Failed hydrating application stores from Cloud SQL', err);
    }
  })();

  return pgHydrationPromise;
}

async function hydratePricingOverridesPg(
  rootDir: string,
  cache: Record<string, ServerModulePricingEntry>,
): Promise<void> {
  const existingRows = await db.select().from(modulePricingOverrides);
  if (existingRows.length === 0) {
    const legacy = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-module-pricing.json'));
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      const inserts: Array<typeof modulePricingOverrides.$inferInsert> = [];
      for (const [pricingKey, rawVal] of Object.entries(legacy as Record<string, unknown>)) {
        if (!rawVal || typeof rawVal !== 'object') continue;
        const rec = rawVal as Record<string, unknown>;
        const isPaid = Boolean(rec.isPaid);
        const difficulty = normalizeTestDifficulty(rec.difficulty);
        const creditCost = isPaid
          ? Math.max(1, Math.round(Number(rec.creditCost ?? 10) || 10))
          : 0;
        const updatedAtStr =
          typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : new Date().toISOString();
        inserts.push({
          pricingKey,
          moduleId: pricingKey.startsWith('id:') ? pricingKey.slice(3) : null,
          sourceFileName: pricingKey.startsWith('src:') ? pricingKey.slice(4) : null,
          title: pricingKey.startsWith('title:') ? pricingKey.slice(6) : null,
          isPaid,
          creditCost,
          difficulty,
          updatedBy: 'migration',
          updatedAt: new Date(updatedAtStr),
        });
      }
      if (inserts.length > 0) {
        await db.insert(modulePricingOverrides).values(inserts).onConflictDoNothing();
      }
    }
  }

  const rows = await db.select().from(modulePricingOverrides);
  for (const k of Object.keys(cache)) {
    delete cache[k];
  }
  for (const row of rows) {
    cache[row.pricingKey] = {
      isPaid: Boolean(row.isPaid),
      creditCost: row.isPaid ? Math.max(1, row.creditCost) : 0,
      difficulty: normalizeTestDifficulty(row.difficulty),
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
    };
  }
}

async function hydrateReputationStorePg(
  rootDir: string,
  cache: StoredReputationCache,
): Promise<void> {
  const existing = await db.select().from(reputationBuckets);
  if (existing.length === 0) {
    const legacy = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-reputation-streak.json'));
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      const obj = legacy as Record<string, unknown>;
      const rawBuckets =
        obj.buckets && typeof obj.buckets === 'object' && !Array.isArray(obj.buckets)
          ? (obj.buckets as Record<string, unknown>)
          : {};
      const rawAliases =
        obj.emailAliases &&
        typeof obj.emailAliases === 'object' &&
        !Array.isArray(obj.emailAliases)
          ? (obj.emailAliases as Record<string, unknown>)
          : {};

      const aliasReverse = new Map<string, string>();
      const aliasInserts: Array<typeof reputationEmailAliases.$inferInsert> = [];
      for (const [email, userId] of Object.entries(rawAliases)) {
        if (typeof userId === 'string' && userId.trim() && email.trim()) {
          const cleanEmail = email.trim().toLowerCase();
          aliasReverse.set(userId.trim(), cleanEmail);
          aliasInserts.push({ email: cleanEmail, userId: userId.trim() });
        }
      }

      const bucketInserts: Array<typeof reputationBuckets.$inferInsert> = [];
      for (const [key, rawBucket] of Object.entries(rawBuckets)) {
        const b = normalizeReputationBucket(rawBucket);
        const derivedEmail = key.startsWith('email:')
          ? key.slice(6).toLowerCase()
          : aliasReverse.get(key) ?? null;
        bucketInserts.push({
          userId: key,
          email: derivedEmail,
          rareCredits: b.rareCredits,
          regularCredits: b.regularCredits,
          currentStreak: b.currentStreak,
          longestStreak: b.longestStreak,
          lastClaimDateKey: b.lastClaimDateKey,
          lastClaimAt: b.lastClaimAt,
          totalCheckIns: b.totalCheckIns,
          adminOverrideAt: b.adminOverrideAt ?? null,
          bucketData: b as unknown as Record<string, unknown>,
        });
      }

      if (bucketInserts.length > 0) {
        await db.insert(reputationBuckets).values(bucketInserts).onConflictDoNothing();
      }
      if (aliasInserts.length > 0) {
        await db.insert(reputationEmailAliases).values(aliasInserts).onConflictDoNothing();
      }
    }
  }

  const [bucketRows, aliasRows] = await Promise.all([
    db.select().from(reputationBuckets),
    db.select().from(reputationEmailAliases),
  ]);
  cache.buckets = {};
  for (const row of bucketRows) {
    const merged = normalizeReputationBucket({
      ...(row.bucketData || {}),
      rareCredits: row.rareCredits,
      regularCredits: row.regularCredits,
      currentStreak: row.currentStreak,
      longestStreak: row.longestStreak,
      lastClaimDateKey: row.lastClaimDateKey,
      lastClaimAt: row.lastClaimAt,
      totalCheckIns: row.totalCheckIns,
      ...(row.adminOverrideAt ? { adminOverrideAt: row.adminOverrideAt } : {}),
    });
    cache.buckets[row.userId] = merged;
  }
  cache.emailAliases = {};
  for (const a of aliasRows) {
    cache.emailAliases[a.email.toLowerCase()] = a.userId;
  }
}

async function hydrateSelarStorePg(
  rootDir: string,
  cache: SelarPaymentStoreState,
): Promise<void> {
  const existingOrders = await db.select().from(selarOrders);
  if (existingOrders.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-selar-payments.json'));
    if (legacyRaw) {
      const legacy = normalizeSelarStore(legacyRaw);
      const orderInserts: Array<typeof selarOrders.$inferInsert> = Object.values(legacy.orders).map(
        (order) => ({
          clientReference: order.clientReference,
          userId: order.userId,
          userEmail: order.userEmail || '',
          customerName: order.customerName ?? null,
          packId: order.packId,
          packCode: order.packCode,
          packName: order.packName,
          credits: Math.max(0, Math.floor(order.credits)),
          amountGhs: Math.round(order.amountGhs),
          amountPesewas: Math.round(order.amountPesewas),
          paidAmountPesewas:
            typeof order.paidAmountPesewas === 'number'
              ? Math.round(order.paidAmountPesewas)
              : null,
          currency: order.currency || 'GHS',
          status: order.status,
          mode: order.mode,
          selarOrderId: order.selarOrderId ?? null,
          selarTransactionRef: order.selarTransactionRef ?? null,
          creditsAwarded: Boolean(order.creditsAwarded),
          syncedToUpstream: Boolean(order.syncedToUpstream),
          orderData: order as unknown as Record<string, unknown>,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        }),
      );
      if (orderInserts.length > 0) {
        await db.insert(selarOrders).values(orderInserts).onConflictDoNothing();
      }
      const receiptInserts = Object.entries(legacy.processedSelarReceipts).map(
        ([receiptId, receiptRec]) => ({
          receiptId,
          clientReference: receiptRec.clientReference,
        }),
      );
      if (receiptInserts.length > 0) {
        await db.insert(selarProcessedReceipts).values(receiptInserts).onConflictDoNothing();
      }
    }
  }

  const [orderRows, receiptRows] = await Promise.all([
    db.select().from(selarOrders),
    db.select().from(selarProcessedReceipts),
  ]);
  const rebuilt = createEmptySelarStore();
  for (const row of orderRows) {
    const order = {
      ...(row.orderData || {}),
      clientReference: row.clientReference,
      userId: row.userId,
      userEmail: row.userEmail,
      customerName: row.customerName ?? undefined,
      packId: row.packId,
      packCode: row.packCode as StoredSelarOrderRecord['packCode'],
      packName: row.packName,
      credits: row.credits,
      amountGhs: row.amountGhs,
      amountPesewas: row.amountPesewas,
      paidAmountPesewas: row.paidAmountPesewas,
      currency: row.currency,
      status: row.status as StoredSelarOrderRecord['status'],
      mode: row.mode as StoredSelarOrderRecord['mode'],
      provider: 'selar' as const,
      selarOrderId: row.selarOrderId,
      selarTransactionRef: row.selarTransactionRef,
      creditsAwarded: row.creditsAwarded,
      syncedToUpstream: row.syncedToUpstream,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    } as StoredSelarOrderRecord;
    rebuilt.orders[row.clientReference] = order;
    if (order.idempotencyKey) {
      rebuilt.idempotencyIndex[`${row.userId}:${order.idempotencyKey}`] = row.clientReference;
    }
    if (row.userEmail && row.userId && !row.userId.startsWith('email:')) {
      rebuilt.emailAliases[row.userEmail.toLowerCase()] = row.userId;
    }
  }
  for (const r of receiptRows) {
    const matchedOrder = rebuilt.orders[r.clientReference];
    rebuilt.processedSelarReceipts[r.receiptId] = {
      clientReference: r.clientReference,
      selarOrderId: matchedOrder?.selarOrderId ?? r.receiptId,
      userId: matchedOrder?.userId ?? '',
      userEmail: matchedOrder?.userEmail ?? '',
      packCode: matchedOrder?.packCode ?? 'basic',
      creditsAwarded: matchedOrder?.credits ?? 0,
      settledAt: matchedOrder?.creditedAt ?? matchedOrder?.updatedAt ?? new Date().toISOString(),
    };
  }
  cache.orders = rebuilt.orders;
  cache.processedSelarReceipts = rebuilt.processedSelarReceipts;
  cache.idempotencyIndex = rebuilt.idempotencyIndex;
  cache.emailAliases = rebuilt.emailAliases;
}

async function hydrateCreditLedgerPg(
  rootDir: string,
  cache: CreditLedgerStoreState,
): Promise<void> {
  const existingEntries = await db.select().from(creditLedgerEntries);
  if (existingEntries.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-credit-ledger.json'));
    if (legacyRaw) {
      const legacy = normalizeCreditLedgerStore(legacyRaw);
      if (legacy.spends.length > 0) {
        const inserts: Array<typeof creditLedgerEntries.$inferInsert> = legacy.spends.map((s) => ({
          id: s.id,
          userId: s.userId,
          entryType: s.type,
          amount: Math.max(0, Math.floor(s.amount)),
          referenceId: s.caseId ?? s.chargeKey ?? s.id,
          description: s.description,
          createdAt: new Date(s.createdAt),
        }));
        await db.insert(creditLedgerEntries).values(inserts).onConflictDoNothing();
      }
      const aliasInserts = Object.entries(legacy.emailAliases).map(([email, userId]) => ({
        email: email.toLowerCase(),
        userId,
      }));
      if (aliasInserts.length > 0) {
        await db.insert(creditEmailAliases).values(aliasInserts).onConflictDoNothing();
      }
    }
  }

  const [entryRows, aliasRows] = await Promise.all([
    db.select().from(creditLedgerEntries).orderBy(desc(creditLedgerEntries.createdAt)),
    db.select().from(creditEmailAliases),
  ]);
  const fresh = createEmptyCreditLedgerStore();
  fresh.spends = entryRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    type: row.entryType as CreditSpendEntry['type'],
    amount: row.amount,
    ...(row.entryType === 'case_unlock' && row.referenceId ? { caseId: row.referenceId } : {}),
    ...(row.entryType === 'chat_message' && row.referenceId ? { chargeKey: row.referenceId } : {}),
    description: row.description,
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
  }));
  for (const a of aliasRows) {
    fresh.emailAliases[a.email.toLowerCase()] = a.userId;
  }
  cache.spends = fresh.spends;
  cache.emailAliases = fresh.emailAliases;
}

async function hydrateAdminUsersPg(
  rootDir: string,
  cache: AdminUsersStoreState,
): Promise<void> {
  const [existingKnown, existingOverrides, existingDeleted] = await Promise.all([
    db.select().from(adminKnownUsers),
    db.select().from(adminUserOverrides),
    db.select().from(deletedUsers),
  ]);

  if (existingKnown.length === 0 && existingOverrides.length === 0 && existingDeleted.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-admin-users.json'));
    if (legacyRaw) {
      const legacy = normalizeAdminUsersStore(legacyRaw);
      const knownInserts = Object.values(legacy.knownUsers).map((u) => ({
        id: u.id,
        email: (u.email || '').toLowerCase(),
        userData: u as unknown as Record<string, unknown>,
      }));
      if (knownInserts.length > 0) {
        await db.insert(adminKnownUsers).values(knownInserts).onConflictDoNothing();
      }
      const overrideInserts = Object.values(legacy.overrides).map((ov) => ({
        userId: ov.userId,
        email: ov.email?.toLowerCase() ?? null,
        creditDelta: Math.round(Number(ov.creditDelta ?? 0) || 0),
        deleted: Boolean(ov.deleted),
        overrideData: ov as unknown as Record<string, unknown>,
      }));
      if (overrideInserts.length > 0) {
        await db.insert(adminUserOverrides).values(overrideInserts).onConflictDoNothing();
      }
      const deletedInserts: Array<typeof deletedUsers.$inferInsert> = [];
      for (const ov of Object.values(legacy.overrides)) {
        if (!ov.deleted) continue;
        const cleanUid = ov.userId.trim();
        const cleanEmail = ov.email ? ov.email.trim().toLowerCase() : null;
        const deletedAt = ov.deletedAt || new Date().toISOString();
        deletedInserts.push({
          key: `id:${cleanUid}`,
          userId: cleanUid,
          email: cleanEmail,
          deletedBy: ov.deletedBy ?? null,
          deletedAt,
        });
        if (cleanEmail) {
          deletedInserts.push({
            key: `email:${cleanEmail}`,
            userId: cleanUid,
            email: cleanEmail,
            deletedBy: ov.deletedBy ?? null,
            deletedAt,
          });
        }
      }
      if (deletedInserts.length > 0) {
        await db.insert(deletedUsers).values(deletedInserts).onConflictDoNothing();
      }
    }
  }

  const [knownRows, overrideRows, deletedRows] = await Promise.all([
    db.select().from(adminKnownUsers),
    db.select().from(adminUserOverrides),
    db.select().from(deletedUsers),
  ]);
  const rebuilt = createEmptyAdminUsersStore();
  for (const row of knownRows) {
    const data = row.userData as unknown as AdminUsersStoreState['knownUsers'][string];
    rebuilt.knownUsers[row.id] = {
      ...data,
      id: row.id,
      email: (data?.email || row.email || '').toLowerCase(),
    };
    if (rebuilt.knownUsers[row.id].email) {
      rebuilt.emailAliases[rebuilt.knownUsers[row.id].email] = row.id;
    }
  }
  for (const row of overrideRows) {
    const ov = {
      ...(row.overrideData || {}),
      userId: row.userId,
      ...(row.email ? { email: row.email.toLowerCase() } : {}),
      ...(row.creditDelta ? { creditDelta: row.creditDelta } : {}),
      deleted: Boolean(row.deleted),
    } as StoredAdminUserOverride;
    rebuilt.overrides[row.userId] = ov;
    if (ov.email && !ov.deleted) {
      rebuilt.emailAliases[ov.email.toLowerCase()] = row.userId;
    }
  }
  for (const row of deletedRows) {
    const uid = row.userId?.trim();
    if (!uid) continue;
    const prev = rebuilt.overrides[uid];
    rebuilt.overrides[uid] = {
      ...(prev ?? { userId: uid }),
      userId: uid,
      ...(row.email ? { email: row.email.toLowerCase() } : {}),
      deleted: true,
      deletedAt: row.deletedAt,
      deletedBy: row.deletedBy ?? prev?.deletedBy ?? null,
    };
    if (row.email) {
      delete rebuilt.emailAliases[row.email.toLowerCase()];
    }
  }
  cache.knownUsers = rebuilt.knownUsers;
  cache.overrides = rebuilt.overrides;
  cache.emailAliases = rebuilt.emailAliases;
}

async function hydrateUserActivityPg(
  rootDir: string,
  cache: UserActivityStoreState,
): Promise<void> {
  const existing = await db.select().from(userActivityBuckets);
  if (existing.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-user-activity.json'));
    if (legacyRaw) {
      const legacy = normalizeUserActivityStore(legacyRaw);
      const inserts = Object.values(legacy.users).map((bucket) => ({
        userId: bucket.userId,
        email: bucket.email ?? null,
        modules: bucket.modules as unknown as Record<string, unknown>,
        testsCompleted: bucket.testsCompleted as unknown as Record<string, unknown>,
        updatedAt: bucket.updatedAt || new Date().toISOString(),
      }));
      if (inserts.length > 0) {
        await db.insert(userActivityBuckets).values(inserts).onConflictDoNothing();
      }
    }
  }

  const rows = await db.select().from(userActivityBuckets);
  cache.users = {};
  for (const row of rows) {
    cache.users[row.userId] = {
      userId: row.userId,
      ...(row.email ? { email: row.email } : {}),
      modules: (row.modules || {}) as UserActivityStoreState['users'][string]['modules'],
      testsCompleted: (row.testsCompleted || {}) as UserActivityStoreState['users'][string]['testsCompleted'],
      updatedAt: row.updatedAt,
    };
  }
}

async function hydrateAnalyticsEventsPg(
  rootDir: string,
  cache: AnalyticsLedgerStoreState,
): Promise<void> {
  const existing = await db.select({ id: analyticsEvents.id }).from(analyticsEvents).limit(1);
  if (existing.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-analytics-events.json'));
    if (legacyRaw) {
      const legacy = normalizeAnalyticsLedgerStore(legacyRaw);
      if (legacy.events.length > 0) {
        const inserts = legacy.events.slice(-2000).map((evt) => ({
          id: evt.id,
          event: evt.event,
          userId: evt.userId,
          userEmail: evt.userEmail ?? null,
          userName: evt.userName ?? null,
          timestamp: evt.timestamp,
          properties: (evt.properties || {}) as Record<string, unknown>,
        }));
        for (let i = 0; i < inserts.length; i += 200) {
          await db.insert(analyticsEvents).values(inserts.slice(i, i + 200)).onConflictDoNothing();
        }
      }
    }
  }

  const rows = await db
    .select()
    .from(analyticsEvents)
    .orderBy(desc(analyticsEvents.timestamp))
    .limit(4000);
  let rebuilt = createEmptyAnalyticsLedgerStore();
  // Replay oldest -> newest into memory buckets cleanly
  const chronological = rows.slice().reverse();
  for (const row of chronological) {
    const res = recordAnalyticsEvent(rebuilt, {
      id: row.id,
      event: row.event,
      userId: row.userId,
      userEmail: row.userEmail ?? undefined,
      userName: row.userName ?? undefined,
      timestamp: row.timestamp,
      properties: row.properties || {},
    });
    rebuilt = res.store;
  }
  cache.events = rebuilt.events;
  cache.userBuckets = rebuilt.userBuckets;
}

async function hydrateCasePoolPg(
  rootDir: string,
  cache: CasePoolStoreState,
): Promise<void> {
  const existingCases = await db.select().from(pharmacyCases);
  if (existingCases.length === 0) {
    const seeded = buildSeededPoolCases();
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-pharmacy-cases.json')) as
      | Record<string, unknown>
      | null;

    const poolToInsert = new Map<string, PoolCaseEntry>();
    for (const s of seeded) {
      poolToInsert.set(s.id, s);
    }
    const userStatesToInsert: Array<typeof userCaseStates.$inferInsert> = [];
    let metaDropKey: string | null = null;
    let metaDropAt: string | null = null;

    if (legacyRaw && typeof legacyRaw === 'object' && Array.isArray(legacyRaw.pool)) {
      for (const item of legacyRaw.pool as PoolCaseEntry[]) {
        if (item && item.id) {
          poolToInsert.set(item.id, item);
        }
      }
      if (legacyRaw.userStates && typeof legacyRaw.userStates === 'object') {
        for (const [uid, casesMap] of Object.entries(
          legacyRaw.userStates as Record<string, Record<string, UserCaseVisibilityState>>,
        )) {
          if (!casesMap || typeof casesMap !== 'object') continue;
          for (const [caseId, st] of Object.entries(casesMap)) {
            if (!st || typeof st !== 'object') continue;
            userStatesToInsert.push({
              id: `${uid}::${caseId}`,
              userId: uid,
              caseId,
              unlocked: Boolean(st.unlocked),
              solved: Boolean(st.solved),
              stateData: st as unknown as Record<string, unknown>,
            });
          }
        }
      }
      if (typeof legacyRaw.lastDailyDropDateKey === 'string') {
        metaDropKey = legacyRaw.lastDailyDropDateKey;
      }
      if (typeof legacyRaw.lastDailyDropAt === 'string') {
        metaDropAt = legacyRaw.lastDailyDropAt;
      }
    }

    const caseInserts = Array.from(poolToInsert.values()).map((c) => ({
      id: c.id,
      difficulty: normalizeCaseDifficultyValue(c.difficulty),
      topic: c.topic,
      title: c.title,
      caseData: c as unknown as Record<string, unknown>,
      createdAt: c.created_at || new Date().toISOString(),
    }));
    if (caseInserts.length > 0) {
      await db.insert(pharmacyCases).values(caseInserts).onConflictDoNothing();
    }
    if (userStatesToInsert.length > 0) {
      for (let i = 0; i < userStatesToInsert.length; i += 200) {
        await db.insert(userCaseStates).values(userStatesToInsert.slice(i, i + 200)).onConflictDoNothing();
      }
    }
    if (metaDropKey || metaDropAt) {
      await db
        .insert(appStoreMeta)
        .values({
          key: 'case_pool_daily_drop',
          value: { lastDailyDropDateKey: metaDropKey, lastDailyDropAt: metaDropAt },
        })
        .onConflictDoNothing();
    }
  }

  const [caseRows, stateRows, metaRows] = await Promise.all([
    db.select().from(pharmacyCases),
    db.select().from(userCaseStates),
    db.select().from(appStoreMeta).where(eq(appStoreMeta.key, 'case_pool_daily_drop')),
  ]);

  const loadedPool: PoolCaseEntry[] = caseRows.map((row) => ({
    ...(row.caseData as unknown as PoolCaseEntry),
    id: row.id,
    difficulty: normalizeCaseDifficultyValue(row.difficulty),
    topic: row.topic,
    title: row.title,
    created_at: row.createdAt,
  }));
  const seeded = buildSeededPoolCases();
  const seenIds = new Set(loadedPool.map((c) => c.id));
  const missingSeeded = seeded.filter((s) => !seenIds.has(s.id));
  if (missingSeeded.length > 0) {
    await db
      .insert(pharmacyCases)
      .values(
        missingSeeded.map((c) => ({
          id: c.id,
          difficulty: normalizeCaseDifficultyValue(c.difficulty),
          topic: c.topic,
          title: c.title,
          caseData: c as unknown as Record<string, unknown>,
          createdAt: c.created_at,
        })),
      )
      .onConflictDoNothing();
    loadedPool.push(...missingSeeded);
  }

  loadedPool.sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  const userStates: Record<string, Record<string, UserCaseVisibilityState>> = {};
  for (const row of stateRows) {
    if (!userStates[row.userId]) userStates[row.userId] = {};
    userStates[row.userId][row.caseId] = {
      ...(row.stateData as unknown as UserCaseVisibilityState),
      unlocked: Boolean(row.unlocked),
      solved: Boolean(row.solved),
    };
  }
  const metaVal = metaRows[0]?.value ?? {};
  cache.pool = loadedPool;
  cache.userStates = userStates;
  cache.lastDailyDropDateKey =
    typeof metaVal.lastDailyDropDateKey === 'string' ? metaVal.lastDailyDropDateKey : null;
  cache.lastDailyDropAt =
    typeof metaVal.lastDailyDropAt === 'string' ? metaVal.lastDailyDropAt : null;
}

async function hydrateReleaseNoticesPg(
  rootDir: string,
  cache: ReleaseNoticeStoreState,
): Promise<void> {
  const existing = await db.select().from(releaseNotices);
  if (existing.length === 0) {
    const legacyRaw = readJsonFileIfPresent(path.resolve(rootDir, '.medpilot-release-notices.json'));
    if (legacyRaw) {
      const legacy = normalizeReleaseNoticeStore(legacyRaw);
      if (legacy.notices.length > 0) {
        await db
          .insert(releaseNotices)
          .values(
            legacy.notices.map((n) => ({
              id: n.id,
              kind: n.kind,
              itemId: n.itemId,
              title: n.title,
              publishedAt: n.publishedAt,
              noticeData: n as unknown as Record<string, unknown>,
            })),
          )
          .onConflictDoNothing();
      }
      const dismissalInserts: Array<typeof releaseNoticeDismissals.$inferInsert> = [];
      for (const [uid, noticeIds] of Object.entries(legacy.dismissedByUser)) {
        for (const noticeId of noticeIds) {
          dismissalInserts.push({
            id: `${uid}::${noticeId}`,
            userId: uid,
            noticeId,
            dismissedAt: new Date().toISOString(),
          });
        }
      }
      if (dismissalInserts.length > 0) {
        await db.insert(releaseNoticeDismissals).values(dismissalInserts).onConflictDoNothing();
      }
    }
  }

  const [noticeRows, dismissalRows] = await Promise.all([
    db.select().from(releaseNotices),
    db.select().from(releaseNoticeDismissals),
  ]);
  const rebuilt = createEmptyReleaseNoticeStore();
  rebuilt.notices = noticeRows
    .map((r) => ({
      ...(r.noticeData as unknown as ReleaseNoticeRecord),
      id: r.id,
      kind: r.kind as ReleaseNoticeRecord['kind'],
      itemId: r.itemId,
      title: r.title,
      publishedAt: r.publishedAt,
    }))
    .sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  for (const d of dismissalRows) {
    if (!rebuilt.dismissedByUser[d.userId]) {
      rebuilt.dismissedByUser[d.userId] = [];
    }
    if (!rebuilt.dismissedByUser[d.userId].includes(d.noticeId)) {
      rebuilt.dismissedByUser[d.userId].push(d.noticeId);
    }
  }
  cache.notices = rebuilt.notices;
  cache.dismissedByUser = rebuilt.dismissedByUser;
}

export async function ensureCatalogsSeededPg(
  pricingOverrides: Record<string, ServerModulePricingEntry>,
): Promise<void> {
  if (catalogsSeeded) return;

  const existingModCount = await db
    .select({ id: learningModulesCatalog.id })
    .from(learningModulesCatalog)
    .limit(1);

  if (existingModCount.length === 0) {
    const modSeeds = getAllInitialSeededModules();
    for (const mod of modSeeds) {
      const cfg = resolveModuleEffectiveConfig(mod, pricingOverrides);
      await db
        .insert(learningModulesCatalog)
        .values({
          id: mod.id,
          title: mod.title,
          description: mod.description || '',
          sourceFileName: mod.sourceFileName ?? null,
          sortOrder: mod.sortOrder ?? 0,
          isPublished: mod.isPublished !== false,
          difficulty: cfg.difficulty,
          isPaid: cfg.isPaid,
          creditCost: cfg.creditCost,
          preserveVerbatim: Boolean(mod.preserveVerbatim),
          topicCount: mod.topicCount ?? mod.topics.length,
          subtopicCount: mod.subtopicCount,
          quizQuestionCount: mod.quizQuestionCount ?? (mod.quizQuestions?.length ?? 0),
          topics: mod.topics as unknown as Array<Record<string, unknown>>,
          quizQuestions: (mod.quizQuestions ?? []) as unknown as Array<Record<string, unknown>>,
        })
        .onConflictDoNothing();
    }
  }

  const existingTestCount = await db
    .select({ id: practiceTestsCatalog.id })
    .from(practiceTestsCatalog)
    .limit(1);

  if (existingTestCount.length === 0) {
    const testSeeds = getInitialPracticePaperSeeds();
    for (const descriptor of testSeeds) {
      const t = descriptor.seed;
      const difficulty = normalizeTestDifficulty(t.difficulty);
      const creditCost = resolveEffectiveTestCreditCost({
        isPaid: Boolean(t.isPaid),
        explicitCreditCost: t.creditCost,
        questionCount: t.questions.length,
        difficulty,
      });
      await db
        .insert(practiceTestsCatalog)
        .values({
          id: t.id,
          title: t.title,
          description: t.description || '',
          sourceFileName: t.sourceFileName ?? null,
          difficulty,
          isPaid: Boolean(t.isPaid),
          creditCost,
          isTimed: Boolean(t.isTimed),
          timeLimitMinutes: t.isTimed ? t.timeLimitMinutes ?? 30 : null,
          isPublished: t.isPublished !== false,
          questionCount: t.questions.length,
          questions: t.questions as unknown as Array<Record<string, unknown>>,
        })
        .onConflictDoNothing();
    }
  }

  catalogsSeeded = true;
}

// =========================================================================
// Direct PostgreSQL Persistence Helpers (Loud Errors — Never Silent!)
// =========================================================================

export async function persistModulePricingOverridePg(params: {
  moduleId?: string;
  title?: string | null;
  sourceFileName?: string | null;
  entry: ServerModulePricingEntry;
  updatedBy: string;
}): Promise<void> {
  try {
    const keys: Array<{ pricingKey: string; moduleId: string | null; title: string | null; sourceFileName: string | null }> = [];
    if (params.moduleId) {
      keys.push({
        pricingKey: `id:${params.moduleId}`,
        moduleId: params.moduleId,
        title: params.title ?? null,
        sourceFileName: params.sourceFileName ?? null,
      });
    }
    const srcKey = normalizePricingSourceKey(params.sourceFileName);
    if (srcKey) {
      keys.push({
        pricingKey: srcKey,
        moduleId: params.moduleId ?? null,
        title: params.title ?? null,
        sourceFileName: params.sourceFileName ?? null,
      });
    }
    const titleKey = normalizePricingTitleKey(params.title);
    if (titleKey) {
      keys.push({
        pricingKey: titleKey,
        moduleId: params.moduleId ?? null,
        title: params.title ?? null,
        sourceFileName: params.sourceFileName ?? null,
      });
    }

    const updatedAt = new Date(params.entry.updatedAt || new Date().toISOString());
    for (const k of keys) {
      await db
        .insert(modulePricingOverrides)
        .values({
          pricingKey: k.pricingKey,
          moduleId: k.moduleId,
          title: k.title,
          sourceFileName: k.sourceFileName,
          isPaid: params.entry.isPaid,
          creditCost: params.entry.creditCost,
          difficulty: params.entry.difficulty,
          updatedBy: params.updatedBy,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: modulePricingOverrides.pricingKey,
          set: {
            moduleId: k.moduleId,
            title: k.title,
            sourceFileName: k.sourceFileName,
            isPaid: params.entry.isPaid,
            creditCost: params.entry.creditCost,
            difficulty: params.entry.difficulty,
            updatedBy: params.updatedBy,
            updatedAt,
          },
        });
    }

    if (params.moduleId) {
      await db
        .update(learningModulesCatalog)
        .set({
          isPaid: params.entry.isPaid,
          creditCost: params.entry.creditCost,
          difficulty: params.entry.difficulty,
          updatedAt,
        })
        .where(eq(learningModulesCatalog.id, params.moduleId));
    }
  } catch (err) {
    logAndThrowPgError('Failed saving module pricing override', err);
  }
}

export async function deleteModulePricingOverridePg(moduleId: string): Promise<void> {
  try {
    await db
      .delete(modulePricingOverrides)
      .where(eq(modulePricingOverrides.pricingKey, `id:${moduleId}`));
  } catch (err) {
    logAndThrowPgError('Failed deleting module pricing override', err);
  }
}

export async function persistReputationBucketPg(params: {
  userId: string;
  email?: string | null;
  bucket: UserReputationBucket;
}): Promise<void> {
  try {
    const userId = params.userId.trim();
    const email = params.email ? params.email.trim().toLowerCase() : null;
    const normalized = normalizeReputationBucket(params.bucket);

    await db.transaction(async (tx) => {
      await tx
        .insert(reputationBuckets)
        .values({
          userId,
          email,
          rareCredits: normalized.rareCredits,
          regularCredits: normalized.regularCredits,
          currentStreak: normalized.currentStreak,
          longestStreak: normalized.longestStreak,
          lastClaimDateKey: normalized.lastClaimDateKey,
          lastClaimAt: normalized.lastClaimAt,
          totalCheckIns: normalized.totalCheckIns,
          adminOverrideAt: normalized.adminOverrideAt ?? null,
          bucketData: normalized as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: reputationBuckets.userId,
          set: {
            email,
            rareCredits: normalized.rareCredits,
            regularCredits: normalized.regularCredits,
            currentStreak: normalized.currentStreak,
            longestStreak: normalized.longestStreak,
            lastClaimDateKey: normalized.lastClaimDateKey,
            lastClaimAt: normalized.lastClaimAt,
            totalCheckIns: normalized.totalCheckIns,
            adminOverrideAt: normalized.adminOverrideAt ?? null,
            bucketData: normalized as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });

      if (email && !userId.startsWith('email:')) {
        await tx
          .insert(reputationEmailAliases)
          .values({ email, userId, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: reputationEmailAliases.email,
            set: { userId, updatedAt: new Date() },
          });
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting reputation bucket', err);
  }
}

export async function getAuthoritativeReputationBucketPg(params: {
  userId: string;
  email?: string | null;
}): Promise<UserReputationBucket | null> {
  try {
    const userId = params.userId.trim();
    const email = params.email ? params.email.trim().toLowerCase() : '';
    const candidateKeys = new Set<string>();
    if (userId) candidateKeys.add(userId);
    if (email) {
      candidateKeys.add(`email:${email}`);
      candidateKeys.add(email);
      const aliasRow = await db
        .select()
        .from(reputationEmailAliases)
        .where(eq(reputationEmailAliases.email, email))
        .limit(1);
      if (aliasRow[0]?.userId) candidateKeys.add(aliasRow[0].userId);
    }

    let merged = normalizeReputationBucket(null);
    let foundAny = false;
    for (const k of candidateKeys) {
      const rows = await db
        .select()
        .from(reputationBuckets)
        .where(eq(reputationBuckets.userId, k))
        .limit(1);
      if (rows[0]) {
        foundAny = true;
        const row = rows[0];
        const b = normalizeReputationBucket({
          ...(row.bucketData || {}),
          rareCredits: row.rareCredits,
          regularCredits: row.regularCredits,
          currentStreak: row.currentStreak,
          longestStreak: row.longestStreak,
          lastClaimDateKey: row.lastClaimDateKey,
          lastClaimAt: row.lastClaimAt,
          totalCheckIns: row.totalCheckIns,
          ...(row.adminOverrideAt ? { adminOverrideAt: row.adminOverrideAt } : {}),
        });
        merged = mergeReputationBuckets(merged, b);
      }
    }
    return foundAny && !isReputationBucketEmpty(merged) ? merged : null;
  } catch (err) {
    logAndThrowPgError('Failed loading reputation bucket', err);
  }
}

export async function claimDailyStreakServerTx(params: {
  userId: string;
  email?: string | null;
  location: StreakCheckInLocation;
  now?: Date;
  reputationCache?: StoredReputationCache;
}): Promise<{
  alreadyClaimed: boolean;
  streakDay: number;
  meritsAwarded: number;
  milestoneBonus: number;
  reputationDelta: number;
  bucket: UserReputationBucket;
  summary: ReputationSummary;
}> {
  try {
    const userId = params.userId.trim();
    const email = params.email ? params.email.trim().toLowerCase() : '';
    const now = params.now ?? new Date();
    const todayKey =
      typeof params.location?.localDateKey === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(params.location.localDateKey)
        ? params.location.localDateKey
        : formatLocalDateKey(now);

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'rep:' + userId}))`);

      const candidateKeys = new Set<string>([userId]);
      if (email) {
        candidateKeys.add(`email:${email}`);
        candidateKeys.add(email);
        const aliasRows = await tx
          .select()
          .from(reputationEmailAliases)
          .where(eq(reputationEmailAliases.email, email))
          .limit(1);
        if (aliasRows[0]?.userId) candidateKeys.add(aliasRows[0].userId);
      }

      let current = normalizeReputationBucket(null);
      for (const k of candidateKeys) {
        const rows = await tx
          .select()
          .from(reputationBuckets)
          .where(eq(reputationBuckets.userId, k))
          .limit(1);
        if (rows[0]) {
          const r = rows[0];
          current = mergeReputationBuckets(
            current,
            normalizeReputationBucket({
              ...(r.bucketData || {}),
              rareCredits: r.rareCredits,
              regularCredits: r.regularCredits,
              currentStreak: r.currentStreak,
              longestStreak: r.longestStreak,
              lastClaimDateKey: r.lastClaimDateKey,
              lastClaimAt: r.lastClaimAt,
              totalCheckIns: r.totalCheckIns,
              ...(r.adminOverrideAt ? { adminOverrideAt: r.adminOverrideAt } : {}),
            }),
          );
        }
      }

      if (!canClaimDailyStreak(current.lastClaimDateKey, now) || current.lastClaimDateKey === todayKey) {
        return {
          alreadyClaimed: true,
          streakDay: Math.max(1, current.currentStreak),
          meritsAwarded: 0,
          milestoneBonus: 0,
          reputationDelta: 0,
          bucket: current,
          summary: toReputationSummaryFromBucket(current, now),
        };
      }

      const prevScore = calculateReputationScore({
        rareCredits: current.rareCredits,
        regularCredits: current.regularCredits,
        longestStreak: current.longestStreak,
      });

      const nextStreak = computeNextStreakCount(
        current.currentStreak,
        current.lastClaimDateKey,
        todayKey,
      );
      const nextLongest = Math.max(current.longestStreak, nextStreak);
      const preview = getDailyStreakRewardPreview(nextStreak);

      const safeLocation: StreakCheckInLocation = {
        source: params.location?.source === 'gps' ? 'gps' : 'timezone_fallback',
        latitude:
          typeof params.location?.latitude === 'number' && Number.isFinite(params.location.latitude)
            ? Number(params.location.latitude.toFixed(4))
            : null,
        longitude:
          typeof params.location?.longitude === 'number' && Number.isFinite(params.location.longitude)
            ? Number(params.location.longitude.toFixed(4))
            : null,
        accuracyMeters:
          typeof params.location?.accuracyMeters === 'number' &&
          Number.isFinite(params.location.accuracyMeters)
            ? Math.round(params.location.accuracyMeters)
            : null,
        timezone: String(params.location?.timezone || 'UTC').slice(0, 80),
        locationLabel: String(params.location?.locationLabel || 'Device check-in verified').slice(
          0,
          160,
        ),
        capturedAtIso: now.toISOString(),
        localDateKey: todayKey,
        localTimeLabel: String(params.location?.localTimeLabel || '').slice(0, 32),
      };

      const nextRareCredits = current.rareCredits + preview.totalMerits;
      const nextScore = calculateReputationScore({
        rareCredits: nextRareCredits,
        regularCredits: current.regularCredits,
        longestStreak: nextLongest,
      });
      const reputationDelta = Math.max(0, nextScore - prevScore);

      const ledgerEntry: ReputationLedgerEntry = {
        id: `streak-${todayKey}-${now.getTime()}`,
        currency: 'clinical_merit',
        amount: preview.totalMerits,
        reputationDelta,
        source: preview.milestoneBonus > 0 ? 'streak_milestone' : 'daily_streak',
        description:
          preview.milestoneBonus > 0
            ? `Day ${nextStreak} Streak Check-In (+${preview.milestoneBonus} milestone bonus ${RARE_CURRENCY_NAME})`
            : `Day ${nextStreak} Daily Streak Check-In (${safeLocation.locationLabel})`,
        createdAt: now.toISOString(),
      };

      const nextBucket: UserReputationBucket = {
        ...current,
        rareCredits: nextRareCredits,
        currentStreak: nextStreak,
        longestStreak: nextLongest,
        lastClaimDateKey: todayKey,
        lastClaimAt: now.toISOString(),
        lastLocation: safeLocation,
        totalCheckIns: current.totalCheckIns + 1,
        recentCheckIns: [safeLocation, ...current.recentCheckIns].slice(0, 15),
        ledger: [ledgerEntry, ...current.ledger].slice(0, 60),
      };

      await tx
        .insert(reputationBuckets)
        .values({
          userId,
          email: email || null,
          rareCredits: nextBucket.rareCredits,
          regularCredits: nextBucket.regularCredits,
          currentStreak: nextBucket.currentStreak,
          longestStreak: nextBucket.longestStreak,
          lastClaimDateKey: nextBucket.lastClaimDateKey,
          lastClaimAt: nextBucket.lastClaimAt,
          totalCheckIns: nextBucket.totalCheckIns,
          adminOverrideAt: nextBucket.adminOverrideAt ?? null,
          bucketData: nextBucket as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: reputationBuckets.userId,
          set: {
            email: email || null,
            rareCredits: nextBucket.rareCredits,
            regularCredits: nextBucket.regularCredits,
            currentStreak: nextBucket.currentStreak,
            longestStreak: nextBucket.longestStreak,
            lastClaimDateKey: nextBucket.lastClaimDateKey,
            lastClaimAt: nextBucket.lastClaimAt,
            totalCheckIns: nextBucket.totalCheckIns,
            bucketData: nextBucket as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });

      if (email) {
        await tx
          .insert(reputationEmailAliases)
          .values({ email, userId, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: reputationEmailAliases.email,
            set: { userId, updatedAt: new Date() },
          });
      }

      return {
        alreadyClaimed: false,
        streakDay: nextStreak,
        meritsAwarded: preview.totalMerits,
        milestoneBonus: preview.milestoneBonus,
        reputationDelta,
        bucket: nextBucket,
        summary: toReputationSummaryFromBucket(nextBucket, now),
      };
    });

    if (params.reputationCache) {
      params.reputationCache.buckets[userId] = outcome.bucket;
      if (email) {
        params.reputationCache.buckets[`email:${email}`] = outcome.bucket;
        params.reputationCache.emailAliases[email] = userId;
      }
    }

    return outcome;
  } catch (err) {
    logAndThrowPgError('Failed claiming daily streak', err);
  }
}

export async function recordTestRewardsServerTx(
  tx: DbTx,
  params: {
    userId: string;
    email?: string | null;
    testId: string;
    testTitle: string;
    isPaid: boolean;
    difficulty: TestDifficulty;
    questionCount: number;
    score: number;
    now?: Date;
    reputationCache?: StoredReputationCache;
  },
): Promise<{
  rewardsEarned: TestCompletionRewardSummary;
  bucket: UserReputationBucket;
}> {
  const userId = params.userId.trim();
  const email = params.email ? params.email.trim().toLowerCase() : '';
  const now = params.now ?? new Date();
  const todayKey = formatLocalDateKey(now);

  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'rep:' + userId}))`);

  const rows = await tx
    .select()
    .from(reputationBuckets)
    .where(eq(reputationBuckets.userId, userId))
    .limit(1);
  const current = rows[0]
    ? normalizeReputationBucket({
        ...(rows[0].bucketData || {}),
        rareCredits: rows[0].rareCredits,
        regularCredits: rows[0].regularCredits,
        currentStreak: rows[0].currentStreak,
        longestStreak: rows[0].longestStreak,
        lastClaimDateKey: rows[0].lastClaimDateKey,
        lastClaimAt: rows[0].lastClaimAt,
        totalCheckIns: rows[0].totalCheckIns,
        ...(rows[0].adminOverrideAt ? { adminOverrideAt: rows[0].adminOverrideAt } : {}),
      })
    : normalizeReputationBucket(null);

  const prevScore = calculateReputationScore({
    rareCredits: current.rareCredits,
    regularCredits: current.regularCredits,
    longestStreak: current.longestStreak,
  });

  if (params.isPaid) {
    const prevClaim = current.paidRewardClaims[params.testId] ?? {
      completion: false,
      mastery: false,
    };
    const merits = computePaidTestCompletionMerits({
      difficulty: params.difficulty,
      questionCount: params.questionCount,
      score: params.score,
      alreadyClaimedCompletion: prevClaim.completion,
      alreadyClaimedMastery: prevClaim.mastery,
    });

    const nextRareCredits = current.rareCredits + merits.totalMerits;
    const nextScore = calculateReputationScore({
      rareCredits: nextRareCredits,
      regularCredits: current.regularCredits,
      longestStreak: current.longestStreak,
    });
    const reputationDelta = Math.max(0, nextScore - prevScore);

    const newLedgerEntries: ReputationLedgerEntry[] = [];
    if (merits.completionMerits > 0) {
      newLedgerEntries.push({
        id: `paid-complete-${params.testId}-${now.getTime()}`,
        currency: 'clinical_merit',
        amount: merits.completionMerits,
        reputationDelta: merits.completionMerits * REPUTATION_WEIGHT_RARE_MERIT,
        source: 'paid_test_completion',
        description: `Completed ${params.difficulty.toUpperCase()} paid exam: ${params.testTitle}`,
        createdAt: now.toISOString(),
      });
    }
    if (merits.masteryMerits > 0) {
      newLedgerEntries.push({
        id: `paid-mastery-${params.testId}-${now.getTime()}`,
        currency: 'clinical_merit',
        amount: merits.masteryMerits,
        reputationDelta: merits.masteryMerits * REPUTATION_WEIGHT_RARE_MERIT,
        source: 'paid_test_mastery',
        description: `Mastery Bonus (>=${PAID_TEST_MASTERY_PASS_PERCENT}%): ${params.testTitle}`,
        createdAt: now.toISOString(),
      });
    }

    const nextBucket: UserReputationBucket = {
      ...current,
      rareCredits: nextRareCredits,
      paidRewardClaims: {
        ...current.paidRewardClaims,
        [params.testId]: {
          completion: prevClaim.completion || merits.claimCompletion,
          mastery: prevClaim.mastery || merits.claimMastery,
        },
      },
      ledger: [...newLedgerEntries, ...current.ledger].slice(0, 60),
    };

    if (merits.totalMerits > 0) {
      await tx
        .insert(reputationBuckets)
        .values({
          userId,
          email: email || null,
          rareCredits: nextBucket.rareCredits,
          regularCredits: nextBucket.regularCredits,
          currentStreak: nextBucket.currentStreak,
          longestStreak: nextBucket.longestStreak,
          lastClaimDateKey: nextBucket.lastClaimDateKey,
          lastClaimAt: nextBucket.lastClaimAt,
          totalCheckIns: nextBucket.totalCheckIns,
          adminOverrideAt: nextBucket.adminOverrideAt ?? null,
          bucketData: nextBucket as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: reputationBuckets.userId,
          set: {
            rareCredits: nextBucket.rareCredits,
            bucketData: nextBucket as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });
    }

    if (params.reputationCache) {
      params.reputationCache.buckets[userId] = nextBucket;
    }

    return {
      rewardsEarned: {
        earnedCurrency: merits.totalMerits > 0 ? 'clinical_merit' : 'none',
        earnedCurrencyLabel: RARE_CURRENCY_NAME,
        earnedAmount: merits.totalMerits,
        reputationDelta,
        newReputationScore: nextScore,
        newRareBalance: nextRareCredits,
        newRegularBalance: current.regularCredits,
        reason:
          merits.totalMerits > 0
            ? `Earned +${merits.totalMerits} ${RARE_CURRENCY_NAME}${
                merits.masteryMerits > 0 ? ' (including Mastery Bonus!)' : ''
              }`
            : 'Rewards already claimed for this paid test.',
      },
      bucket: nextBucket,
    };
  }

  const prevFreeClaim = current.freeRewardClaims[params.testId];
  const freeOutcome = computeFreeTestCompletionMarks({
    questionCount: params.questionCount,
    alreadyCompletedBefore: Boolean(prevFreeClaim),
    lastRewardDateKey: prevFreeClaim?.lastRewardDateKey ?? null,
    todayDateKey: todayKey,
  });

  const nextRegularCredits = current.regularCredits + freeOutcome.studyMarks;
  const nextScore = calculateReputationScore({
    rareCredits: current.rareCredits,
    regularCredits: nextRegularCredits,
    longestStreak: current.longestStreak,
  });
  const reputationDelta = Math.max(0, nextScore - prevScore);

  const ledgerEntry: ReputationLedgerEntry | null =
    freeOutcome.studyMarks > 0
      ? {
          id: `free-complete-${params.testId}-${todayKey}-${now.getTime()}`,
          currency: 'study_mark',
          amount: freeOutcome.studyMarks,
          reputationDelta,
          source: 'free_test_completion',
          description: freeOutcome.isFirstCompletion
            ? `First Completion: ${params.testTitle}`
            : `Daily Practice Repeat: ${params.testTitle}`,
          createdAt: now.toISOString(),
        }
      : null;

  const nextBucket: UserReputationBucket = {
    ...current,
    regularCredits: nextRegularCredits,
    freeRewardClaims: {
      ...current.freeRewardClaims,
      [params.testId]: { lastRewardDateKey: todayKey },
    },
    ledger: ledgerEntry ? [ledgerEntry, ...current.ledger].slice(0, 60) : current.ledger,
  };

  if (freeOutcome.studyMarks > 0) {
    await tx
      .insert(reputationBuckets)
      .values({
        userId,
        email: email || null,
        rareCredits: nextBucket.rareCredits,
        regularCredits: nextBucket.regularCredits,
        currentStreak: nextBucket.currentStreak,
        longestStreak: nextBucket.longestStreak,
        lastClaimDateKey: nextBucket.lastClaimDateKey,
        lastClaimAt: nextBucket.lastClaimAt,
        totalCheckIns: nextBucket.totalCheckIns,
        adminOverrideAt: nextBucket.adminOverrideAt ?? null,
        bucketData: nextBucket as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: reputationBuckets.userId,
        set: {
          regularCredits: nextBucket.regularCredits,
          bucketData: nextBucket as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      });
  }

  if (params.reputationCache) {
    params.reputationCache.buckets[userId] = nextBucket;
  }

  return {
    rewardsEarned: {
      earnedCurrency: freeOutcome.studyMarks > 0 ? 'study_mark' : 'none',
      earnedCurrencyLabel: REGULAR_CURRENCY_NAME,
      earnedAmount: freeOutcome.studyMarks,
      reputationDelta,
      newReputationScore: nextScore,
      newRareBalance: current.rareCredits,
      newRegularBalance: nextRegularCredits,
      reason:
        freeOutcome.studyMarks > 0
          ? `Earned +${freeOutcome.studyMarks} ${REGULAR_CURRENCY_NAME}`
          : 'Daily Study Marks already collected for this free test today.',
    },
    bucket: nextBucket,
  };
}

// =========================================================================
// Atomic Credits, Selar & Other Store Persisters
// =========================================================================

export async function computeAuthoritativeBalanceInTx(
  tx: DbTx,
  params: {
    userId: string;
    email?: string | null;
    remoteCredits: number;
  },
): Promise<{
  verifiedPurchasedCredits: number;
  serverSpentCredits: number;
  creditDelta: number;
  availableBalance: number;
}> {
  const userId = params.userId.trim();
  const cleanEmail = (params.email || '').trim().toLowerCase();

  const [orderRows, ledgerRows, overrideRows] = await Promise.all([
    cleanEmail
      ? tx
          .select()
          .from(selarOrders)
          .where(sql`${selarOrders.userId} = ${userId} OR lower(${selarOrders.userEmail}) = ${cleanEmail}`)
      : tx.select().from(selarOrders).where(eq(selarOrders.userId, userId)),
    tx.select().from(creditLedgerEntries).where(eq(creditLedgerEntries.userId, userId)),
    tx.select().from(adminUserOverrides).where(eq(adminUserOverrides.userId, userId)).limit(1),
  ]);

  let verifiedPurchasedCredits = 0;
  for (const ord of orderRows) {
    if (
      ord.mode === 'live' &&
      ord.status === 'paid' &&
      ord.creditsAwarded &&
      !ord.syncedToUpstream &&
      isSelarOrderMatchingUser(ord, userId, cleanEmail)
    ) {
      verifiedPurchasedCredits += Math.max(0, Math.floor(ord.credits));
    }
  }

  let serverSpentCredits = 0;
  for (const entry of ledgerRows) {
    if (entry.amount > 0) {
      serverSpentCredits += Math.floor(entry.amount);
    }
  }

  const creditDelta = overrideRows[0]?.creditDelta ?? 0;
  const base = Math.max(
    0,
    Math.max(0, Math.floor(params.remoteCredits)) + verifiedPurchasedCredits - serverSpentCredits,
  );
  const availableBalance = Math.max(0, base + creditDelta);

  return {
    verifiedPurchasedCredits,
    serverSpentCredits,
    creditDelta,
    availableBalance,
  };
}

export async function atomicSpendCreditsTx(
  tx: DbTx,
  params: {
    userId: string;
    email?: string | null;
    remoteCredits: number;
    entryType: 'case_unlock' | 'chat_message' | 'module_unlock' | 'test_unlock';
    referenceId: string;
    cost: number;
    description: string;
    creditLedgerCache?: CreditLedgerStoreState;
  },
): Promise<
  | {
      ok: true;
      alreadyCharged: boolean;
      creditsSpent: number;
      remainingCredits: number;
      entry?: CreditSpendEntry;
    }
  | {
      ok: false;
      statusCode: 402;
      requiredCredits: number;
      availableBalance: number;
      error: string;
    }
> {
  const userId = params.userId.trim();
  const safeCost = Math.max(1, Math.floor(params.cost));
  const refId = params.referenceId.trim();

  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'credit:' + userId}))`);

  const existing = await tx
    .select()
    .from(creditLedgerEntries)
    .where(
      and(
        eq(creditLedgerEntries.userId, userId),
        eq(creditLedgerEntries.entryType, params.entryType),
        eq(creditLedgerEntries.referenceId, refId),
      ),
    )
    .limit(1);

  const bal = await computeAuthoritativeBalanceInTx(tx, {
    userId,
    email: params.email,
    remoteCredits: params.remoteCredits,
  });

  if (existing[0]) {
    return {
      ok: true,
      alreadyCharged: true,
      creditsSpent: 0,
      remainingCredits: bal.availableBalance,
    };
  }

  if (bal.availableBalance < safeCost) {
    return {
      ok: false,
      statusCode: 402,
      requiredCredits: safeCost,
      availableBalance: bal.availableBalance,
      error: `Insufficient credits. This action costs ${safeCost} ${
        safeCost === 1 ? 'credit' : 'credits'
      } (you have ${bal.availableBalance}).`,
    };
  }

  const now = new Date();
  const entryId = `${params.entryType}-${Date.now().toString(36)}-${crypto
    .randomBytes(4)
    .toString('hex')}`;

  await tx.insert(creditLedgerEntries).values({
    id: entryId,
    userId,
    entryType: params.entryType,
    amount: safeCost,
    referenceId: refId,
    description: params.description,
    createdAt: now,
  });

  const entry: CreditSpendEntry = {
    id: entryId,
    userId,
    type: params.entryType as CreditSpendEntry['type'],
    amount: safeCost,
    ...(params.entryType === 'case_unlock' ? { caseId: refId } : {}),
    ...(params.entryType === 'chat_message' ? { chargeKey: refId } : {}),
    description: params.description,
    createdAt: now.toISOString(),
  };

  if (params.creditLedgerCache) {
    params.creditLedgerCache.spends = [entry, ...params.creditLedgerCache.spends];
  }

  return {
    ok: true,
    alreadyCharged: false,
    creditsSpent: safeCost,
    remainingCredits: Math.max(0, bal.availableBalance - safeCost),
    entry,
  };
}

export async function recordAtomicChatChargePg(params: {
  userId: string;
  email?: string | null;
  remoteCredits: number;
  chargeKey: string;
  creditLedgerCache?: CreditLedgerStoreState;
}) {
  try {
    return await db.transaction((tx) =>
      atomicSpendCreditsTx(tx, {
        userId: params.userId,
        email: params.email,
        remoteCredits: params.remoteCredits,
        entryType: 'chat_message',
        referenceId: params.chargeKey,
        cost: 1,
        description: 'STG Clinical Chat Message',
        creditLedgerCache: params.creditLedgerCache,
      }),
    );
  } catch (err) {
    logAndThrowPgError('Failed charging chat message credit', err);
  }
}

export async function persistCreditLedgerStorePg(store: CreditLedgerStoreState): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const s of store.spends) {
        await tx
          .insert(creditLedgerEntries)
          .values({
            id: s.id,
            userId: s.userId,
            entryType: s.type,
            amount: Math.max(0, Math.floor(s.amount)),
            referenceId: s.caseId ?? s.chargeKey ?? s.id,
            description: s.description,
            createdAt: new Date(s.createdAt),
          })
          .onConflictDoNothing();
      }
      for (const [email, userId] of Object.entries(store.emailAliases)) {
        await tx
          .insert(creditEmailAliases)
          .values({ email: email.toLowerCase(), userId, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: creditEmailAliases.email,
            set: { userId, updatedAt: new Date() },
          });
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting credit ledger store', err);
  }
}

export async function persistSelarOrderPg(
  order: StoredSelarOrderRecord,
  receiptId?: string | null,
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(selarOrders)
        .values({
          clientReference: order.clientReference,
          userId: order.userId,
          userEmail: order.userEmail || '',
          customerName: order.customerName ?? null,
          packId: order.packId,
          packCode: order.packCode,
          packName: order.packName,
          credits: Math.max(0, Math.floor(order.credits)),
          amountGhs: Math.round(order.amountGhs),
          amountPesewas: Math.round(order.amountPesewas),
          paidAmountPesewas:
            typeof order.paidAmountPesewas === 'number'
              ? Math.round(order.paidAmountPesewas)
              : null,
          currency: order.currency || 'GHS',
          status: order.status,
          mode: order.mode,
          selarOrderId: order.selarOrderId ?? null,
          selarTransactionRef: order.selarTransactionRef ?? null,
          creditsAwarded: Boolean(order.creditsAwarded),
          syncedToUpstream: Boolean(order.syncedToUpstream),
          orderData: order as unknown as Record<string, unknown>,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        })
        .onConflictDoUpdate({
          target: selarOrders.clientReference,
          set: {
            userId: order.userId,
            userEmail: order.userEmail || '',
            customerName: order.customerName ?? null,
            credits: Math.max(0, Math.floor(order.credits)),
            paidAmountPesewas:
              typeof order.paidAmountPesewas === 'number'
                ? Math.round(order.paidAmountPesewas)
                : null,
            status: order.status,
            selarOrderId: order.selarOrderId ?? null,
            selarTransactionRef: order.selarTransactionRef ?? null,
            creditsAwarded: Boolean(order.creditsAwarded),
            syncedToUpstream: Boolean(order.syncedToUpstream),
            orderData: order as unknown as Record<string, unknown>,
            updatedAt: order.updatedAt,
          },
        });

      if (receiptId) {
        await tx
          .insert(selarProcessedReceipts)
          .values({ receiptId, clientReference: order.clientReference })
          .onConflictDoNothing();
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting Selar order', err);
  }
}

export async function persistFullSelarStorePg(store: SelarPaymentStoreState): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const order of Object.values(store.orders)) {
        await tx
          .insert(selarOrders)
          .values({
            clientReference: order.clientReference,
            userId: order.userId,
            userEmail: order.userEmail || '',
            customerName: order.customerName ?? null,
            packId: order.packId,
            packCode: order.packCode,
            packName: order.packName,
            credits: Math.max(0, Math.floor(order.credits)),
            amountGhs: Math.round(order.amountGhs),
            amountPesewas: Math.round(order.amountPesewas),
            paidAmountPesewas:
              typeof order.paidAmountPesewas === 'number'
                ? Math.round(order.paidAmountPesewas)
                : null,
            currency: order.currency || 'GHS',
            status: order.status,
            mode: order.mode,
            selarOrderId: order.selarOrderId ?? null,
            selarTransactionRef: order.selarTransactionRef ?? null,
            creditsAwarded: Boolean(order.creditsAwarded),
            syncedToUpstream: Boolean(order.syncedToUpstream),
            orderData: order as unknown as Record<string, unknown>,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
          })
          .onConflictDoUpdate({
            target: selarOrders.clientReference,
            set: {
              userId: order.userId,
              userEmail: order.userEmail || '',
              status: order.status,
              selarOrderId: order.selarOrderId ?? null,
              selarTransactionRef: order.selarTransactionRef ?? null,
              creditsAwarded: Boolean(order.creditsAwarded),
              syncedToUpstream: Boolean(order.syncedToUpstream),
              orderData: order as unknown as Record<string, unknown>,
              updatedAt: order.updatedAt,
            },
          });
      }
      for (const [receiptId, receiptRec] of Object.entries(store.processedSelarReceipts)) {
        await tx
          .insert(selarProcessedReceipts)
          .values({ receiptId, clientReference: receiptRec.clientReference })
          .onConflictDoNothing();
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting Selar payment store', err);
  }
}

export async function persistAdminUsersStorePg(store: AdminUsersStoreState): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const u of Object.values(store.knownUsers)) {
        await tx
          .insert(adminKnownUsers)
          .values({
            id: u.id,
            email: (u.email || '').toLowerCase(),
            userData: u as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: adminKnownUsers.id,
            set: {
              email: (u.email || '').toLowerCase(),
              userData: u as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            },
          });
      }
      for (const ov of Object.values(store.overrides)) {
        await tx
          .insert(adminUserOverrides)
          .values({
            userId: ov.userId,
            email: ov.email?.toLowerCase() ?? null,
            creditDelta: Math.round(Number(ov.creditDelta ?? 0) || 0),
            deleted: Boolean(ov.deleted),
            overrideData: ov as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: adminUserOverrides.userId,
            set: {
              email: ov.email?.toLowerCase() ?? null,
              creditDelta: Math.round(Number(ov.creditDelta ?? 0) || 0),
              deleted: Boolean(ov.deleted),
              overrideData: ov as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            },
          });
      }
      for (const ov of Object.values(store.overrides)) {
        if (!ov.deleted) continue;
        const cleanUid = ov.userId.trim();
        const cleanEmail = ov.email ? ov.email.trim().toLowerCase() : null;
        const deletedAt = ov.deletedAt || new Date().toISOString();
        await tx
          .insert(deletedUsers)
          .values({
            key: `id:${cleanUid}`,
            userId: cleanUid,
            email: cleanEmail,
            deletedBy: ov.deletedBy ?? null,
            deletedAt,
          })
          .onConflictDoNothing();
        if (cleanEmail) {
          await tx
            .insert(deletedUsers)
            .values({
              key: `email:${cleanEmail}`,
              userId: cleanUid,
              email: cleanEmail,
              deletedBy: ov.deletedBy ?? null,
              deletedAt,
            })
            .onConflictDoNothing();
        }
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting admin users store', err);
  }
}

export async function purgeDeletedUserPg(params: {
  targetUserId: string;
  targetEmail?: string | null;
  deletedBy: string;
  deletedAt: string;
}): Promise<void> {
  try {
    const uid = params.targetUserId.trim();
    const cleanEmail = params.targetEmail ? params.targetEmail.trim().toLowerCase() : '';
    await db.transaction(async (tx) => {
      await tx.delete(adminKnownUsers).where(eq(adminKnownUsers.id, uid));
      await tx.delete(adminUserOverrides).where(eq(adminUserOverrides.userId, uid));
      await tx.delete(userActivityBuckets).where(eq(userActivityBuckets.userId, uid));
      await tx.delete(reputationBuckets).where(eq(reputationBuckets.userId, uid));
      if (cleanEmail) {
        await tx.delete(reputationBuckets).where(eq(reputationBuckets.userId, `email:${cleanEmail}`));
        await tx.delete(reputationEmailAliases).where(eq(reputationEmailAliases.email, cleanEmail));
      }
      await tx.delete(userCaseStates).where(eq(userCaseStates.userId, uid));
      await tx.delete(creditLedgerEntries).where(eq(creditLedgerEntries.userId, uid));
      await tx.delete(userEntitlements).where(eq(userEntitlements.userId, uid));
      await tx.delete(practiceTestAttempts).where(eq(practiceTestAttempts.userId, uid));
      await tx.delete(moduleSubtopicProgress).where(eq(moduleSubtopicProgress.userId, uid));
      await tx.delete(moduleQuizAttempts).where(eq(moduleQuizAttempts.userId, uid));
      await tx.delete(releaseNoticeDismissals).where(eq(releaseNoticeDismissals.userId, uid));
      await tx.delete(analyticsEvents).where(eq(analyticsEvents.userId, uid));
      await tx
        .insert(deletedUsers)
        .values({
          key: `id:${uid}`,
          userId: uid,
          email: cleanEmail || null,
          deletedBy: params.deletedBy,
          deletedAt: params.deletedAt,
        })
        .onConflictDoNothing();
      if (cleanEmail) {
        await tx
          .insert(deletedUsers)
          .values({
            key: `email:${cleanEmail}`,
            userId: uid,
            email: cleanEmail,
            deletedBy: params.deletedBy,
            deletedAt: params.deletedAt,
          })
          .onConflictDoNothing();
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed purging deleted user from Cloud SQL', err);
  }
}

export async function persistUserActivityBucketPg(
  txOrDb: DbTx | typeof db,
  bucket: UserActivityStoreState['users'][string],
): Promise<void> {
  await txOrDb
    .insert(userActivityBuckets)
    .values({
      userId: bucket.userId,
      email: bucket.email ?? null,
      modules: bucket.modules as unknown as Record<string, unknown>,
      testsCompleted: bucket.testsCompleted as unknown as Record<string, unknown>,
      updatedAt: bucket.updatedAt || new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: userActivityBuckets.userId,
      set: {
        email: bucket.email ?? null,
        modules: bucket.modules as unknown as Record<string, unknown>,
        testsCompleted: bucket.testsCompleted as unknown as Record<string, unknown>,
        updatedAt: bucket.updatedAt || new Date().toISOString(),
      },
    });
}

export async function persistAnalyticsEventPg(evt: {
  id: string;
  event: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  timestamp: string;
  properties: Record<string, unknown>;
}): Promise<void> {
  try {
    await db
      .insert(analyticsEvents)
      .values({
        id: evt.id,
        event: evt.event,
        userId: evt.userId,
        userEmail: evt.userEmail ?? null,
        userName: evt.userName ?? null,
        timestamp: evt.timestamp,
        properties: evt.properties || {},
      })
      .onConflictDoNothing();
  } catch (err) {
    logAndThrowPgError('Failed persisting analytics event', err);
  }
}

export async function persistCasePoolStorePg(store: CasePoolStoreState): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const c of store.pool) {
        await tx
          .insert(pharmacyCases)
          .values({
            id: c.id,
            difficulty: normalizeCaseDifficultyValue(c.difficulty),
            topic: c.topic,
            title: c.title,
            caseData: c as unknown as Record<string, unknown>,
            createdAt: c.created_at || new Date().toISOString(),
          })
          .onConflictDoUpdate({
            target: pharmacyCases.id,
            set: {
              difficulty: normalizeCaseDifficultyValue(c.difficulty),
              topic: c.topic,
              title: c.title,
              caseData: c as unknown as Record<string, unknown>,
            },
          });
      }
      for (const [uid, casesMap] of Object.entries(store.userStates)) {
        for (const [caseId, st] of Object.entries(casesMap)) {
          await tx
            .insert(userCaseStates)
            .values({
              id: `${uid}::${caseId}`,
              userId: uid,
              caseId,
              unlocked: Boolean(st.unlocked),
              solved: Boolean(st.solved),
              stateData: st as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: userCaseStates.id,
              set: {
                unlocked: Boolean(st.unlocked),
                solved: Boolean(st.solved),
                stateData: st as unknown as Record<string, unknown>,
                updatedAt: new Date(),
              },
            });
        }
      }
      if (store.lastDailyDropDateKey || store.lastDailyDropAt) {
        await tx
          .insert(appStoreMeta)
          .values({
            key: 'case_pool_daily_drop',
            value: {
              lastDailyDropDateKey: store.lastDailyDropDateKey,
              lastDailyDropAt: store.lastDailyDropAt,
            },
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: appStoreMeta.key,
            set: {
              value: {
                lastDailyDropDateKey: store.lastDailyDropDateKey,
                lastDailyDropAt: store.lastDailyDropAt,
              },
              updatedAt: new Date(),
            },
          });
      }
    });
  } catch (err) {
    logAndThrowPgError('Failed persisting case pool store', err);
  }
}

export async function deletePharmacyCasePg(caseId: string): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(pharmacyCases).where(eq(pharmacyCases.id, caseId));
      await tx.delete(userCaseStates).where(eq(userCaseStates.caseId, caseId));
    });
  } catch (err) {
    logAndThrowPgError('Failed deleting pharmacy case', err);
  }
}

export async function persistReleaseNoticePg(notice: ReleaseNoticeRecord): Promise<void> {
  try {
    await db
      .insert(releaseNotices)
      .values({
        id: notice.id,
        kind: notice.kind,
        itemId: notice.itemId,
        title: notice.title,
        publishedAt: notice.publishedAt,
        noticeData: notice as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();
  } catch (err) {
    logAndThrowPgError('Failed persisting release notice', err);
  }
}

export async function persistReleaseNoticeDismissalPg(
  userId: string,
  noticeId: string,
): Promise<void> {
  try {
    await db
      .insert(releaseNoticeDismissals)
      .values({
        id: `${userId}::${noticeId}`,
        userId,
        noticeId,
        dismissedAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  } catch (err) {
    logAndThrowPgError('Failed persisting release notice dismissal', err);
  }
}

// =========================================================================
// Server-Side Practice Tests Catalog, Gating, Attempt & Grading (Vuln #3 & #4)
// =========================================================================

function rowToAdminPracticeTest(
  row: typeof practiceTestsCatalog.$inferSelect,
): AdminPracticeTest {
  const difficulty = normalizeTestDifficulty(row.difficulty);
  const questions = Array.isArray(row.questions)
    ? (row.questions as unknown as AdminPracticeTestQuestion[])
    : [];
  const questionCount = questions.length > 0 ? questions.length : row.questionCount;
  const creditCost = row.isPaid
    ? resolveEffectiveTestCreditCost({
        isPaid: true,
        explicitCreditCost: row.creditCost,
        questionCount,
        difficulty,
      })
    : 0;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    sourceFileName: row.sourceFileName,
    difficulty,
    isPaid: Boolean(row.isPaid),
    creditCost,
    isTimed: Boolean(row.isTimed),
    timeLimitMinutes: row.isTimed ? row.timeLimitMinutes ?? 30 : null,
    isPublished: Boolean(row.isPublished),
    questionCount,
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
    questions,
  };
}

export async function listPracticeTestsForUserPg(params: {
  userId: string;
  isAdmin: boolean;
}): Promise<PracticeTestSummary[]> {
  try {
    const [catalogRows, entitlements, attempts] = await Promise.all([
      db.select().from(practiceTestsCatalog).where(eq(practiceTestsCatalog.isPublished, true)),
      db
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'test'),
          ),
        ),
      db
        .select()
        .from(practiceTestAttempts)
        .where(eq(practiceTestAttempts.userId, params.userId)),
    ]);

    const entitledIds = new Set(entitlements.map((e) => e.itemId));
    const statsByTest = new Map<string, { count: number; bestScore: number | null; lastScore: number | null }>();
    for (const att of attempts) {
      if (!att.submittedAt || att.score === null) continue;
      const prev = statsByTest.get(att.testId);
      if (!prev) {
        statsByTest.set(att.testId, {
          count: 1,
          bestScore: att.score,
          lastScore: att.score,
        });
      } else {
        statsByTest.set(att.testId, {
          count: prev.count + 1,
          bestScore: prev.bestScore !== null ? Math.max(prev.bestScore, att.score) : att.score,
          lastScore: att.score,
        });
      }
    }

    return catalogRows
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0))
      .map((row) => {
        const difficulty = normalizeTestDifficulty(row.difficulty);
        const qCount = Array.isArray(row.questions) && row.questions.length > 0
          ? row.questions.length
          : row.questionCount;
        const creditCost = row.isPaid
          ? resolveEffectiveTestCreditCost({
              isPaid: true,
              explicitCreditCost: row.creditCost,
              questionCount: qCount,
              difficulty,
            })
          : 0;
        const isPurchased =
          !row.isPaid || creditCost <= 0 || params.isAdmin || entitledIds.has(row.id);
        const st = statsByTest.get(row.id);

        return {
          id: row.id,
          title: row.title,
          description: row.description,
          is_timed: Boolean(row.isTimed),
          time_limit_minutes: row.isTimed ? row.timeLimitMinutes ?? 30 : null,
          difficulty,
          isPaid: Boolean(row.isPaid),
          creditCost,
          isPurchased,
          questionCount: qCount,
          attemptCount: st?.count ?? 0,
          bestScore: st?.bestScore ?? null,
          lastScore: st?.lastScore ?? null,
        };
      });
  } catch (err) {
    logAndThrowPgError('Failed listing practice tests catalog', err);
  }
}

export async function getSeededPracticeTestsSummaryPg(params: {
  seededIds: ReadonlyArray<string>;
  userId: string;
  isAdmin: boolean;
}): Promise<PracticeTestSummary[]> {
  const all = await listPracticeTestsForUserPg({
    userId: params.userId,
    isAdmin: params.isAdmin,
  });
  const allowedSet = new Set(params.seededIds);
  return all.filter((t) => allowedSet.has(t.id));
}

export async function getSecureTestDetailWithoutAnswersPg(params: {
  testId: string;
  userId: string;
  isAdmin: boolean;
}) {
  try {
    const rows = await db
      .select()
      .from(practiceTestsCatalog)
      .where(eq(practiceTestsCatalog.id, params.testId))
      .limit(1);
    const row = rows[0];
    if (!row || (!row.isPublished && !params.isAdmin)) {
      throw new PgHttpError(404, 'NOT_FOUND', 'Practice test not found.');
    }

    const difficulty = normalizeTestDifficulty(row.difficulty);
    const questions = Array.isArray(row.questions)
      ? (row.questions as unknown as AdminPracticeTestQuestion[])
      : [];
    const qCount = questions.length > 0 ? questions.length : row.questionCount;
    const creditCost = row.isPaid
      ? resolveEffectiveTestCreditCost({
          isPaid: true,
          explicitCreditCost: row.creditCost,
          questionCount: qCount,
          difficulty,
        })
      : 0;

    const entRows = await db
      .select()
      .from(userEntitlements)
      .where(
        and(
          eq(userEntitlements.userId, params.userId),
          eq(userEntitlements.itemType, 'test'),
          eq(userEntitlements.itemId, row.id),
        ),
      )
      .limit(1);
    const isPurchased = !row.isPaid || creditCost <= 0 || params.isAdmin || Boolean(entRows[0]);

    const gate = resolvePaywallGate({
      isPaid: Boolean(row.isPaid),
      creditCost,
      isPurchased,
      isAdmin: params.isAdmin,
    });
    if (!gate.allowed) {
      throw new PgHttpError(
        402,
        'PAYMENT_REQUIRED',
        `Unlock "${row.title}" for ${gate.creditCost} ${
          gate.creditCost === 1 ? 'credit' : 'credits'
        } to access its questions.`,
        { requiredCredits: gate.creditCost },
      );
    }

    return {
      test: {
        id: row.id,
        title: row.title,
        description: row.description,
        is_timed: Boolean(row.isTimed),
        time_limit_minutes: row.isTimed ? row.timeLimitMinutes ?? 30 : null,
        difficulty,
        isPaid: Boolean(row.isPaid),
        creditCost,
        isPurchased: true,
        questionCount: qCount,
      },
      questions: stripPracticeTestQuestionSecrets(questions),
    };
  } catch (err) {
    logAndThrowPgError('Failed loading practice test detail', err);
  }
}

export async function unlockPracticeTestTx(params: {
  testId: string;
  userId: string;
  email?: string | null;
  remoteCredits: number;
  isAdmin: boolean;
  creditLedgerCache?: CreditLedgerStoreState;
}) {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(practiceTestsCatalog)
        .where(eq(practiceTestsCatalog.id, params.testId))
        .limit(1);
      const row = rows[0];
      if (!row || (!row.isPublished && !params.isAdmin)) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Practice test not found.');
      }

      const difficulty = normalizeTestDifficulty(row.difficulty);
      const questions = Array.isArray(row.questions)
        ? (row.questions as unknown as AdminPracticeTestQuestion[])
        : [];
      const qCount = questions.length > 0 ? questions.length : row.questionCount;
      const creditCost = row.isPaid
        ? resolveEffectiveTestCreditCost({
            isPaid: true,
            explicitCreditCost: row.creditCost,
            questionCount: qCount,
            difficulty,
          })
        : 0;

      const summary: PracticeTestSummary = {
        id: row.id,
        title: row.title,
        description: row.description,
        is_timed: Boolean(row.isTimed),
        time_limit_minutes: row.isTimed ? row.timeLimitMinutes ?? 30 : null,
        difficulty,
        isPaid: Boolean(row.isPaid),
        creditCost,
        isPurchased: true,
        questionCount: qCount,
      };

      const existingEnt = await tx
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'test'),
            eq(userEntitlements.itemId, row.id),
          ),
        )
        .limit(1);

      if (!row.isPaid || creditCost <= 0 || params.isAdmin || existingEnt[0]) {
        if (!existingEnt[0] && row.isPaid && params.isAdmin) {
          await tx
            .insert(userEntitlements)
            .values({
              id: `ent-test-${params.userId}-${row.id}`,
              userId: params.userId,
              itemType: 'test',
              itemId: row.id,
              itemTitle: row.title,
              creditsSpent: 0,
              metadata: { difficulty, questionCount: qCount, adminGrant: true },
            })
            .onConflictDoNothing();
        }
        const bal = await computeAuthoritativeBalanceInTx(tx, {
          userId: params.userId,
          email: params.email,
          remoteCredits: params.remoteCredits,
        });
        return {
          test: summary,
          alreadyPurchased: true,
          creditsSpent: 0,
          remainingCredits: bal.availableBalance,
        };
      }

      const charge = await atomicSpendCreditsTx(tx, {
        userId: params.userId,
        email: params.email,
        remoteCredits: params.remoteCredits,
        entryType: 'test_unlock',
        referenceId: row.id,
        cost: creditCost,
        description: `Unlocked Practice Test: ${row.title}`,
        creditLedgerCache: params.creditLedgerCache,
      });

      if (!charge.ok) {
        throw new PgHttpError(402, 'INSUFFICIENT_CREDITS', charge.error, {
          requiredCredits: charge.requiredCredits,
          availableCredits: charge.availableBalance,
        });
      }

      await tx
        .insert(userEntitlements)
        .values({
          id: `ent-test-${params.userId}-${row.id}`,
          userId: params.userId,
          itemType: 'test',
          itemId: row.id,
          itemTitle: row.title,
          creditsSpent: creditCost,
          metadata: { difficulty, questionCount: qCount },
        })
        .onConflictDoNothing();

      return {
        test: summary,
        alreadyPurchased: charge.alreadyCharged,
        creditsSpent: charge.creditsSpent,
        remainingCredits: charge.remainingCredits,
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed unlocking practice test', err);
  }
}

export async function startPracticeTestAttemptTx(params: {
  testId: string;
  userId: string;
  isAdmin: boolean;
}): Promise<PracticeTestAttemptStart> {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(practiceTestsCatalog)
        .where(eq(practiceTestsCatalog.id, params.testId))
        .limit(1);
      const row = rows[0];
      if (!row || (!row.isPublished && !params.isAdmin)) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Practice test not found.');
      }

      const difficulty = normalizeTestDifficulty(row.difficulty);
      const fullQuestions = Array.isArray(row.questions)
        ? (row.questions as unknown as AdminPracticeTestQuestion[])
        : [];
      const qCount = fullQuestions.length > 0 ? fullQuestions.length : row.questionCount;
      const creditCost = row.isPaid
        ? resolveEffectiveTestCreditCost({
            isPaid: true,
            explicitCreditCost: row.creditCost,
            questionCount: qCount,
            difficulty,
          })
        : 0;

      const entRows = await tx
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'test'),
            eq(userEntitlements.itemId, row.id),
          ),
        )
        .limit(1);

      const gate = resolvePaywallGate({
        isPaid: Boolean(row.isPaid),
        creditCost,
        isPurchased: Boolean(entRows[0]),
        isAdmin: params.isAdmin,
      });
      if (!gate.allowed) {
        throw new PgHttpError(
          402,
          'PAYMENT_REQUIRED',
          `This practice test requires a one-time unlock (${gate.creditCost} ${
            gate.creditCost === 1 ? 'credit' : 'credits'
          }).`,
          { requiredCredits: gate.creditCost },
        );
      }

      const attemptId = `att-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
      const startedAt = new Date();
      const timeLimitMinutes = row.isTimed ? row.timeLimitMinutes ?? 30 : null;
      const expiresAt =
        row.isTimed && timeLimitMinutes
          ? new Date(startedAt.getTime() + timeLimitMinutes * 60_000)
          : null;

      const strippedQuestions = stripPracticeTestQuestionSecrets(fullQuestions);

      await tx.insert(practiceTestAttempts).values({
        attemptId,
        userId: params.userId,
        testId: row.id,
        testTitle: row.title,
        isPaid: Boolean(row.isPaid),
        isTimed: Boolean(row.isTimed),
        difficulty,
        questionCount: strippedQuestions.length,
        questions: strippedQuestions as unknown as Array<Record<string, unknown>>,
        revealedQuestions: {},
        startedAt,
        expiresAt,
      });

      return {
        attemptId,
        testId: row.id,
        title: row.title,
        isTimed: Boolean(row.isTimed),
        timeLimitMinutes,
        difficulty,
        isPaid: Boolean(row.isPaid),
        questionCount: strippedQuestions.length,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        questions: strippedQuestions,
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed starting practice test attempt', err);
  }
}

export async function checkUntimedQuestionTx(params: {
  attemptId: string;
  userId: string;
  questionId: string;
  selectedIndex: number;
}): Promise<{
  questionId: string;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation?: string;
}> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'att:' + params.attemptId}))`);

      const attRows = await tx
        .select()
        .from(practiceTestAttempts)
        .where(eq(practiceTestAttempts.attemptId, params.attemptId))
        .limit(1);
      const attempt = attRows[0];
      if (!attempt) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Practice test attempt not found.');
      }
      if (attempt.userId !== params.userId) {
        throw new PgHttpError(403, 'FORBIDDEN', 'You do not own this test attempt.');
      }
      if (attempt.submittedAt) {
        throw new PgHttpError(400, 'ALREADY_SUBMITTED', 'This test attempt has already been submitted.');
      }
      if (attempt.isTimed) {
        throw new PgHttpError(
          400,
          'TIMED_MODE_DISALLOWED',
          'Answers cannot be revealed individually during a timed examination.',
        );
      }

      const testRows = await tx
        .select()
        .from(practiceTestsCatalog)
        .where(eq(practiceTestsCatalog.id, attempt.testId))
        .limit(1);
      const catalog = testRows[0];
      if (!catalog) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Underlying practice test no longer exists.');
      }

      const questions = Array.isArray(catalog.questions)
        ? (catalog.questions as unknown as AdminPracticeTestQuestion[])
        : [];
      const q = questions.find((item) => item.id === params.questionId);
      if (!q) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Question not found in this attempt.');
      }

      const revealedMap = { ...(attempt.revealedQuestions || {}) };
      const existingCheck = revealedMap[q.id];
      if (existingCheck) {
        return {
          questionId: q.id,
          selectedIndex: existingCheck.selectedIndex,
          correctIndex: existingCheck.correctIndex,
          isCorrect: existingCheck.isCorrect,
          ...(q.explanation ? { explanation: q.explanation } : {}),
        };
      }

      if (
        !Number.isInteger(params.selectedIndex) ||
        params.selectedIndex < 0 ||
        params.selectedIndex >= q.options.length
      ) {
        throw new PgHttpError(400, 'INVALID_OPTION', 'Invalid option index supplied.');
      }

      const correctIndex =
        typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex)
          ? q.correctIndex
          : 0;
      const isCorrect = params.selectedIndex === correctIndex;

      revealedMap[q.id] = {
        selectedIndex: params.selectedIndex,
        correctIndex,
        isCorrect,
      };

      await tx
        .update(practiceTestAttempts)
        .set({ revealedQuestions: revealedMap })
        .where(eq(practiceTestAttempts.attemptId, attempt.attemptId));

      return {
        questionId: q.id,
        selectedIndex: params.selectedIndex,
        correctIndex,
        isCorrect,
        ...(q.explanation ? { explanation: q.explanation } : {}),
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed checking question answer', err);
  }
}

export async function submitPracticeTestAttemptTx(params: {
  attemptId: string;
  userId: string;
  email?: string | null;
  answers: Array<{ questionId: string; selectedIndex: number | null }>;
  timeTakenSeconds?: number | null;
  reputationCache?: StoredReputationCache;
  userActivityCache?: UserActivityStoreState;
}): Promise<TestSubmissionResult> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'att:' + params.attemptId}))`);

      const attRows = await tx
        .select()
        .from(practiceTestAttempts)
        .where(eq(practiceTestAttempts.attemptId, params.attemptId))
        .limit(1);
      const attempt = attRows[0];
      if (!attempt) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Practice test attempt not found.');
      }
      if (attempt.userId !== params.userId) {
        throw new PgHttpError(403, 'FORBIDDEN', 'You do not own this test attempt.');
      }

      const testRows = await tx
        .select()
        .from(practiceTestsCatalog)
        .where(eq(practiceTestsCatalog.id, attempt.testId))
        .limit(1);
      const catalog = testRows[0];
      const fullQuestions = catalog && Array.isArray(catalog.questions)
        ? (catalog.questions as unknown as AdminPracticeTestQuestion[])
        : (attempt.questions as unknown as AdminPracticeTestQuestion[]);

      if (attempt.submittedAt && attempt.score !== null) {
        const regraded = gradePracticeTestAnswers({
          questions: fullQuestions,
          answers: params.answers,
          revealedQuestions: attempt.revealedQuestions,
        });
        return {
          attempt: {
            id: attempt.attemptId,
            testId: attempt.testId,
            testTitle: attempt.testTitle,
            score: attempt.score,
            correctCount: attempt.correctCount ?? regraded.correctCount,
            totalQuestions: attempt.questionCount,
            timeExpired: Boolean(attempt.timeExpired),
            submittedAt: attempt.submittedAt.toISOString(),
          },
          results: regraded.results,
          summary: {
            percentage: attempt.score,
            correctCount: attempt.correctCount ?? regraded.correctCount,
            totalQuestions: attempt.questionCount,
            timeExpired: Boolean(attempt.timeExpired),
          },
          rewardsEarned: attempt.rewardsAwarded as unknown as TestCompletionRewardSummary | undefined,
        };
      }

      const submittedAt = new Date();
      const timeExpired = Boolean(
        attempt.isTimed &&
          attempt.expiresAt &&
          submittedAt.getTime() > attempt.expiresAt.getTime() + 15_000,
      );

      const graded = gradePracticeTestAnswers({
        questions: fullQuestions,
        answers: params.answers,
        revealedQuestions: attempt.revealedQuestions,
      });

      const rewardOutcome = await recordTestRewardsServerTx(tx, {
        userId: params.userId,
        email: params.email,
        testId: attempt.testId,
        testTitle: attempt.testTitle,
        isPaid: Boolean(attempt.isPaid),
        difficulty: normalizeTestDifficulty(attempt.difficulty),
        questionCount: graded.totalQuestions,
        score: graded.score,
        now: submittedAt,
        reputationCache: params.reputationCache,
      });

      await tx
        .update(practiceTestAttempts)
        .set({
          submittedAt,
          score: graded.score,
          correctCount: graded.correctCount,
          timeExpired,
          rewardsAwarded: rewardOutcome.rewardsEarned as unknown as Record<string, unknown>,
        })
        .where(eq(practiceTestAttempts.attemptId, attempt.attemptId));

      // Persist test completion to user_activity_buckets atomically
      const actRows = await tx
        .select()
        .from(userActivityBuckets)
        .where(eq(userActivityBuckets.userId, params.userId))
        .limit(1);
      const existingModules =
        (actRows[0]?.modules as UserActivityStoreState['users'][string]['modules']) ?? {};
      const existingTests =
        (actRows[0]?.testsCompleted as UserActivityStoreState['users'][string]['testsCompleted']) ?? {};
      const prevTest = existingTests[attempt.testId];
      const nextTests = {
        ...existingTests,
        [attempt.testId]: {
          testId: attempt.testId,
          testTitle: attempt.testTitle,
          attempts: (prevTest?.attempts ?? 0) + 1,
          bestScore: Math.max(prevTest?.bestScore ?? 0, graded.score),
          lastScore: graded.score,
          passed: graded.score >= 70,
          difficulty: attempt.difficulty,
          completedAt: submittedAt.toISOString(),
          isPurchased: Boolean(attempt.isPaid || prevTest?.isPurchased),
        },
      };
      const updatedBucket: UserActivityStoreState['users'][string] = {
        userId: params.userId,
        ...(params.email ? { email: params.email } : {}),
        modules: existingModules,
        testsCompleted: nextTests,
        updatedAt: submittedAt.toISOString(),
      };
      await persistUserActivityBucketPg(tx, updatedBucket);
      if (params.userActivityCache) {
        params.userActivityCache.users[params.userId] = updatedBucket;
      }

      return {
        attempt: {
          id: attempt.attemptId,
          testId: attempt.testId,
          testTitle: attempt.testTitle,
          score: graded.score,
          correctCount: graded.correctCount,
          totalQuestions: graded.totalQuestions,
          timeExpired,
          submittedAt: submittedAt.toISOString(),
        },
        results: graded.results,
        summary: {
          percentage: graded.score,
          correctCount: graded.correctCount,
          totalQuestions: graded.totalQuestions,
          timeExpired,
        },
        rewardsEarned: rewardOutcome.rewardsEarned,
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed submitting practice test attempt', err);
  }
}

export async function listPracticeTestHistoryPg(params: {
  userId: string;
  testId?: string;
  limit?: number;
}): Promise<TestHistoryRecord[]> {
  try {
    const safeLimit = Math.max(1, Math.min(100, params.limit ?? 20));
    const conditions = [eq(practiceTestAttempts.userId, params.userId)];
    if (params.testId) {
      conditions.push(eq(practiceTestAttempts.testId, params.testId));
    }

    const rows = await db
      .select()
      .from(practiceTestAttempts)
      .where(and(...conditions))
      .orderBy(desc(practiceTestAttempts.startedAt))
      .limit(safeLimit * 2);

    return rows
      .filter((r) => Boolean(r.submittedAt && r.score !== null))
      .slice(0, safeLimit)
      .map((r) => ({
        id: r.attemptId,
        test_id: r.testId,
        test_title: r.testTitle,
        score: r.score ?? 0,
        correct_count: r.correctCount ?? 0,
        total_questions: r.questionCount,
        time_expired: Boolean(r.timeExpired),
        created_at: r.submittedAt ? r.submittedAt.toISOString() : r.startedAt.toISOString(),
      }));
  } catch (err) {
    logAndThrowPgError('Failed listing practice test history', err);
  }
}

export async function listAllPracticeTestsAdminPg(): Promise<AdminPracticeTest[]> {
  try {
    const rows = await db
      .select()
      .from(practiceTestsCatalog)
      .orderBy(desc(practiceTestsCatalog.createdAt));
    return rows.map(rowToAdminPracticeTest);
  } catch (err) {
    logAndThrowPgError('Failed listing admin practice tests', err);
  }
}

export async function upsertPracticeTestAdminPg(input: {
  id?: string;
  title: string;
  description?: string;
  sourceFileName?: string | null;
  difficulty?: TestDifficulty;
  isPaid?: boolean;
  creditCost?: number;
  isTimed?: boolean;
  timeLimitMinutes?: number | null;
  isPublished?: boolean;
  questions?: AdminPracticeTestQuestion[];
}): Promise<{ test: AdminPracticeTest; wasPublishedBefore: boolean }> {
  try {
    const existing = input.id
      ? await db
          .select()
          .from(practiceTestsCatalog)
          .where(eq(practiceTestsCatalog.id, input.id))
          .limit(1)
      : [];
    const prev = existing[0] ?? null;
    const wasPublishedBefore = Boolean(prev?.isPublished);

    const id =
      prev?.id ||
      (input.id && input.id.trim()) ||
      `test-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const questions = Array.isArray(input.questions)
      ? input.questions
      : prev && Array.isArray(prev.questions)
      ? (prev.questions as unknown as AdminPracticeTestQuestion[])
      : [];
    const difficulty = normalizeTestDifficulty(input.difficulty ?? prev?.difficulty);
    const isPaid =
      input.isPaid !== undefined ? Boolean(input.isPaid) : Boolean(prev?.isPaid);
    const creditCost = isPaid
      ? resolveEffectiveTestCreditCost({
          isPaid: true,
          explicitCreditCost:
            input.creditCost !== undefined ? input.creditCost : prev?.creditCost,
          questionCount: Math.max(1, questions.length || prev?.questionCount || 1),
          difficulty,
        })
      : 0;
    const isTimed =
      input.isTimed !== undefined ? Boolean(input.isTimed) : Boolean(prev?.isTimed);
    const timeLimitMinutes = isTimed
      ? input.timeLimitMinutes ?? prev?.timeLimitMinutes ?? 30
      : null;
    const isPublished =
      input.isPublished !== undefined
        ? Boolean(input.isPublished)
        : prev
        ? Boolean(prev.isPublished)
        : true;
    const title = input.title ?? prev?.title ?? 'Practice Test';
    const description = input.description ?? prev?.description ?? '';
    const sourceFileName =
      input.sourceFileName !== undefined
        ? input.sourceFileName
        : prev?.sourceFileName ?? null;
    const now = new Date();

    const [saved] = await db
      .insert(practiceTestsCatalog)
      .values({
        id,
        title,
        description,
        sourceFileName,
        difficulty,
        isPaid,
        creditCost,
        isTimed,
        timeLimitMinutes,
        isPublished,
        questionCount: questions.length,
        questions: questions as unknown as Array<Record<string, unknown>>,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: practiceTestsCatalog.id,
        set: {
          title,
          description,
          sourceFileName,
          difficulty,
          isPaid,
          creditCost,
          isTimed,
          timeLimitMinutes,
          isPublished,
          questionCount: questions.length,
          questions: questions as unknown as Array<Record<string, unknown>>,
          updatedAt: now,
        },
      })
      .returning();

    return {
      test: rowToAdminPracticeTest(saved),
      wasPublishedBefore,
    };
  } catch (err) {
    logAndThrowPgError('Failed saving practice test', err);
  }
}

export async function deletePracticeTestAdminPg(testId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(practiceTestsCatalog)
      .where(eq(practiceTestsCatalog.id, testId))
      .returning({ id: practiceTestsCatalog.id });
    return deleted.length > 0;
  } catch (err) {
    logAndThrowPgError('Failed deleting practice test', err);
  }
}

// =========================================================================
// Server-Side Learning Modules Catalog, Gating, Progress & Quiz (Vuln #4 & #5)
// =========================================================================

function rowToAdminLearningModule(
  row: typeof learningModulesCatalog.$inferSelect,
  pricingOverrides: Record<string, ServerModulePricingEntry>,
): AdminLearningModule {
  const topics = Array.isArray(row.topics) ? (row.topics as unknown as LearningTopic[]) : [];
  const quizQuestions = Array.isArray(row.quizQuestions)
    ? (row.quizQuestions as unknown as ModuleQuizQuestion[])
    : [];
  const topicCount = topics.length > 0 ? topics.length : row.topicCount;
  const subtopicCount =
    topics.length > 0
      ? topics.reduce((sum, t) => sum + (Array.isArray(t.subtopics) ? t.subtopics.length : 0), 0)
      : row.subtopicCount;
  const quizQuestionCount =
    quizQuestions.length > 0 ? quizQuestions.length : row.quizQuestionCount;
  const cfg = resolveModuleEffectiveConfig(
    {
      id: row.id,
      title: row.title,
      sourceFileName: row.sourceFileName,
      difficulty: row.difficulty,
      isPaid: row.isPaid,
      creditCost: row.creditCost,
      topicCount,
      subtopicCount,
      quizQuestionCount,
    },
    pricingOverrides,
  );

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    sourceFileName: row.sourceFileName,
    sortOrder: row.sortOrder,
    isPublished: Boolean(row.isPublished),
    difficulty: cfg.difficulty,
    isPaid: cfg.isPaid,
    creditCost: cfg.creditCost,
    preserveVerbatim: Boolean(row.preserveVerbatim),
    topicCount,
    subtopicCount,
    quizQuestionCount,
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
    topics,
    ...(quizQuestions.length > 0 ? { quizQuestions } : {}),
  };
}

export async function listLearningModulesForUserPg(params: {
  userId: string;
  isAdmin: boolean;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
}): Promise<LearningModuleSummary[]> {
  try {
    const [catalogRows, entitlements, progressRows, quizRows] = await Promise.all([
      db
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.isPublished, true)),
      db
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
          ),
        ),
      db
        .select()
        .from(moduleSubtopicProgress)
        .where(eq(moduleSubtopicProgress.userId, params.userId)),
      db
        .select()
        .from(moduleQuizAttempts)
        .where(eq(moduleQuizAttempts.userId, params.userId)),
    ]);

    const entitledIds = new Set(entitlements.map((e) => e.itemId));
    const completedSet = new Set(progressRows.filter((p) => p.completed).map((p) => p.subtopicId));
    const attemptsByMod = new Map<string, Array<{ score: number; passed: boolean }>>();
    for (const q of quizRows) {
      const arr = attemptsByMod.get(q.moduleId) ?? [];
      arr.push({ score: q.score, passed: Boolean(q.passed) });
      attemptsByMod.set(q.moduleId, arr);
    }

    return catalogRows
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((row) => {
        const mod = rowToAdminLearningModule(row, params.pricingOverrides);
        const topicsWithProgress = mod.topics.map((t) => ({
          ...t,
          subtopics: t.subtopics.map((s) => ({
            ...s,
            completed: Boolean(s.completed || completedSet.has(s.id)),
          })),
        }));
        const progress = computeTopicProgressFromTopics(topicsWithProgress);
        const modAttempts = attemptsByMod.get(mod.id) ?? [];
        const bestQuizScore =
          modAttempts.length > 0 ? Math.max(...modAttempts.map((a) => a.score)) : null;
        const quizPassed = modAttempts.some((a) => a.passed);
        const isPurchased =
          !mod.isPaid || (mod.creditCost ?? 0) <= 0 || params.isAdmin || entitledIds.has(mod.id);

        return {
          id: mod.id,
          title: mod.title,
          description: mod.description,
          sort_order: mod.sortOrder,
          difficulty: mod.difficulty,
          isPaid: Boolean(mod.isPaid),
          creditCost: mod.creditCost ?? 0,
          isPurchased,
          topicCount: progress.topicCount ?? mod.topicCount,
          completedTopics: progress.completedTopics ?? 0,
          subtopicCount: progress.subtopicCount || mod.subtopicCount,
          completedSubtopics: progress.completedSubtopics,
          completionPercent: progress.completionPercent,
          quizQuestionCount: mod.quizQuestionCount,
          bestQuizScore,
          quizPassed,
        };
      });
  } catch (err) {
    logAndThrowPgError('Failed listing learning modules', err);
  }
}

export async function unlockLearningModuleTx(params: {
  moduleId: string;
  userId: string;
  email?: string | null;
  remoteCredits: number;
  isAdmin: boolean;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
  creditLedgerCache?: CreditLedgerStoreState;
}) {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.id, params.moduleId))
        .limit(1);
      const row = rows[0];
      if (!row || (!row.isPublished && !params.isAdmin)) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Learning module not found.');
      }

      const mod = rowToAdminLearningModule(row, params.pricingOverrides);
      const creditCost = mod.isPaid ? Math.max(1, mod.creditCost ?? 10) : 0;

      const summary: LearningModuleSummary = {
        id: mod.id,
        title: mod.title,
        description: mod.description,
        sort_order: mod.sortOrder,
        difficulty: mod.difficulty,
        isPaid: Boolean(mod.isPaid),
        creditCost,
        isPurchased: true,
        topicCount: mod.topicCount,
        completedTopics: 0,
        subtopicCount: mod.subtopicCount,
        completedSubtopics: 0,
        completionPercent: 0,
        quizQuestionCount: mod.quizQuestionCount,
      };

      const existingEnt = await tx
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
            eq(userEntitlements.itemId, mod.id),
          ),
        )
        .limit(1);

      if (!mod.isPaid || creditCost <= 0 || params.isAdmin || existingEnt[0]) {
        if (!existingEnt[0] && mod.isPaid && params.isAdmin) {
          await tx
            .insert(userEntitlements)
            .values({
              id: `ent-mod-${params.userId}-${mod.id}`,
              userId: params.userId,
              itemType: 'module',
              itemId: mod.id,
              itemTitle: mod.title,
              creditsSpent: 0,
              metadata: { adminGrant: true },
            })
            .onConflictDoNothing();
        }
        const bal = await computeAuthoritativeBalanceInTx(tx, {
          userId: params.userId,
          email: params.email,
          remoteCredits: params.remoteCredits,
        });
        return {
          module: summary,
          alreadyPurchased: true,
          creditsSpent: 0,
          remainingCredits: bal.availableBalance,
        };
      }

      const charge = await atomicSpendCreditsTx(tx, {
        userId: params.userId,
        email: params.email,
        remoteCredits: params.remoteCredits,
        entryType: 'module_unlock',
        referenceId: mod.id,
        cost: creditCost,
        description: `One-time module unlock: ${mod.title}`,
        creditLedgerCache: params.creditLedgerCache,
      });

      if (!charge.ok) {
        throw new PgHttpError(402, 'INSUFFICIENT_CREDITS', charge.error, {
          requiredCredits: charge.requiredCredits,
          availableCredits: charge.availableBalance,
        });
      }

      await tx
        .insert(userEntitlements)
        .values({
          id: `ent-mod-${params.userId}-${mod.id}`,
          userId: params.userId,
          itemType: 'module',
          itemId: mod.id,
          itemTitle: mod.title,
          creditsSpent: creditCost,
          metadata: { difficulty: mod.difficulty, subtopicCount: mod.subtopicCount },
        })
        .onConflictDoNothing();

      return {
        module: summary,
        alreadyPurchased: charge.alreadyCharged,
        creditsSpent: charge.creditsSpent,
        remainingCredits: charge.remainingCredits,
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed unlocking learning module', err);
  }
}

export async function getLearningModuleDetailPg(params: {
  moduleId: string;
  userId: string;
  isAdmin: boolean;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
}): Promise<LearningModuleDetailResponse> {
  try {
    const [modRows, entRows, progressRows, quizRows] = await Promise.all([
      db
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.id, params.moduleId))
        .limit(1),
      db
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
            eq(userEntitlements.itemId, params.moduleId),
          ),
        )
        .limit(1),
      db
        .select()
        .from(moduleSubtopicProgress)
        .where(
          and(
            eq(moduleSubtopicProgress.userId, params.userId),
            eq(moduleSubtopicProgress.moduleId, params.moduleId),
          ),
        ),
      db
        .select()
        .from(moduleQuizAttempts)
        .where(
          and(
            eq(moduleQuizAttempts.userId, params.userId),
            eq(moduleQuizAttempts.moduleId, params.moduleId),
          ),
        )
        .orderBy(desc(moduleQuizAttempts.createdAt)),
    ]);

    const row = modRows[0];
    if (!row || (!row.isPublished && !params.isAdmin)) {
      throw new PgHttpError(404, 'NOT_FOUND', 'Learning module not found.');
    }

    const mod = rowToAdminLearningModule(row, params.pricingOverrides);
    const creditCost = mod.isPaid ? Math.max(1, mod.creditCost ?? 10) : 0;
    const isPurchased = !mod.isPaid || creditCost <= 0 || params.isAdmin || Boolean(entRows[0]);

    const gate = resolvePaywallGate({
      isPaid: Boolean(mod.isPaid),
      creditCost,
      isPurchased,
      isAdmin: params.isAdmin,
    });
    if (!gate.allowed) {
      throw new PgHttpError(
        402,
        'PAYMENT_REQUIRED',
        `Unlock "${mod.title}" for ${gate.creditCost} ${
          gate.creditCost === 1 ? 'credit' : 'credits'
        } to access its lessons and quiz.`,
        { requiredCredits: gate.creditCost },
      );
    }

    const completedSet = new Set(progressRows.filter((p) => p.completed).map((p) => p.subtopicId));
    const topics = mod.topics.map((t) => ({
      ...t,
      subtopics: t.subtopics.map((s) => ({
        ...s,
        completed: Boolean(s.completed || completedSet.has(s.id)),
      })),
    }));
    const progress = computeTopicProgressFromTopics(topics);
    const attempts = quizRows.map((a) => ({
      id: a.id,
      score: a.score,
      passed: Boolean(a.passed),
      created_at: a.createdAt.toISOString(),
    }));

    return {
      module: {
        id: mod.id,
        title: mod.title,
        description: mod.description,
        difficulty: mod.difficulty,
        isPaid: Boolean(mod.isPaid),
        creditCost,
        isPurchased: true,
      },
      topics,
      progress,
      quiz: {
        passMark: MODULE_QUIZ_PASS_PERCENT,
        attempts,
      },
      ...(entRows[0] ? { enrollment: { enrolledAt: entRows[0].purchasedAt.toISOString() } } : {}),
    };
  } catch (err) {
    logAndThrowPgError('Failed loading learning module detail', err);
  }
}

export async function completeSubtopicPg(params: {
  moduleId: string;
  subtopicId: string;
  completed: boolean;
  userId: string;
  email?: string | null;
  isAdmin: boolean;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
  userActivityCache?: UserActivityStoreState;
}): Promise<{ progress: LearningModuleProgress }> {
  try {
    return await db.transaction(async (tx) => {
      const modRows = await tx
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.id, params.moduleId))
        .limit(1);
      const row = modRows[0];
      if (!row || (!row.isPublished && !params.isAdmin)) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Learning module not found.');
      }

      const mod = rowToAdminLearningModule(row, params.pricingOverrides);
      const creditCost = mod.isPaid ? Math.max(1, mod.creditCost ?? 10) : 0;
      const entRows = await tx
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
            eq(userEntitlements.itemId, mod.id),
          ),
        )
        .limit(1);
      const gate = resolvePaywallGate({
        isPaid: Boolean(mod.isPaid),
        creditCost,
        isPurchased: Boolean(entRows[0]),
        isAdmin: params.isAdmin,
      });
      if (!gate.allowed) {
        throw new PgHttpError(402, 'PAYMENT_REQUIRED', 'Module must be unlocked first.', {
          requiredCredits: gate.creditCost,
        });
      }

      const now = new Date();
      await tx
        .insert(moduleSubtopicProgress)
        .values({
          id: `${params.userId}::${params.subtopicId}`,
          userId: params.userId,
          moduleId: mod.id,
          subtopicId: params.subtopicId,
          completed: params.completed,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: moduleSubtopicProgress.id,
          set: {
            completed: params.completed,
            updatedAt: now,
          },
        });

      const progressRows = await tx
        .select()
        .from(moduleSubtopicProgress)
        .where(
          and(
            eq(moduleSubtopicProgress.userId, params.userId),
            eq(moduleSubtopicProgress.moduleId, mod.id),
          ),
        );
      const completedSet = new Set(progressRows.filter((p) => p.completed).map((p) => p.subtopicId));
      const mergedTopics = mod.topics.map((t) => ({
        ...t,
        subtopics: t.subtopics.map((s) => ({
          ...s,
          completed: Boolean(s.completed || completedSet.has(s.id)),
        })),
      }));
      const progress = computeTopicProgressFromTopics(mergedTopics);

      // Update user_activity_buckets
      const actRows = await tx
        .select()
        .from(userActivityBuckets)
        .where(eq(userActivityBuckets.userId, params.userId))
        .limit(1);
      const existingMods =
        (actRows[0]?.modules as UserActivityStoreState['users'][string]['modules']) ?? {};
      const existingTests =
        (actRows[0]?.testsCompleted as UserActivityStoreState['users'][string]['testsCompleted']) ?? {};
      const prevMod = existingMods[mod.id];
      const nextBucket: UserActivityStoreState['users'][string] = {
        userId: params.userId,
        ...(params.email ? { email: params.email } : {}),
        modules: {
          ...existingMods,
          [mod.id]: {
            moduleId: mod.id,
            moduleTitle: mod.title,
            completedSubtopics: progress.completedSubtopics,
            subtopicCount: progress.subtopicCount,
            completionPercent: progress.completionPercent,
            bestQuizScore: prevMod?.bestQuizScore ?? null,
            quizPassed: Boolean(prevMod?.quizPassed),
            isPurchased: Boolean(mod.isPaid || prevMod?.isPurchased),
            updatedAt: now.toISOString(),
          },
        },
        testsCompleted: existingTests,
        updatedAt: now.toISOString(),
      };
      await persistUserActivityBucketPg(tx, nextBucket);
      if (params.userActivityCache) {
        params.userActivityCache.users[params.userId] = nextBucket;
      }

      return { progress };
    });
  } catch (err) {
    logAndThrowPgError('Failed updating subtopic progress', err);
  }
}

export async function getModuleQuizPg(params: {
  moduleId: string;
  userId: string;
  isAdmin: boolean;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
}) {
  try {
    const [modRows, entRows, quizRows] = await Promise.all([
      db
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.id, params.moduleId))
        .limit(1),
      db
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
            eq(userEntitlements.itemId, params.moduleId),
          ),
        )
        .limit(1),
      db
        .select()
        .from(moduleQuizAttempts)
        .where(
          and(
            eq(moduleQuizAttempts.userId, params.userId),
            eq(moduleQuizAttempts.moduleId, params.moduleId),
          ),
        )
        .orderBy(desc(moduleQuizAttempts.createdAt)),
    ]);

    const row = modRows[0];
    if (!row || (!row.isPublished && !params.isAdmin)) {
      throw new PgHttpError(404, 'NOT_FOUND', 'Learning module not found.');
    }

    const mod = rowToAdminLearningModule(row, params.pricingOverrides);
    const creditCost = mod.isPaid ? Math.max(1, mod.creditCost ?? 10) : 0;
    const gate = resolvePaywallGate({
      isPaid: Boolean(mod.isPaid),
      creditCost,
      isPurchased: Boolean(entRows[0]),
      isAdmin: params.isAdmin,
    });
    if (!gate.allowed) {
      throw new PgHttpError(
        402,
        'PAYMENT_REQUIRED',
        `Unlock "${mod.title}" for ${gate.creditCost} ${
          gate.creditCost === 1 ? 'credit' : 'credits'
        } to access its quiz.`,
        { requiredCredits: gate.creditCost },
      );
    }

    const rawQuestions = mod.quizQuestions ?? [];
    return {
      moduleId: mod.id,
      title: mod.title,
      passMark: MODULE_QUIZ_PASS_PERCENT,
      questions: stripModuleQuizQuestionSecrets(rawQuestions),
      attempts: quizRows.map((a) => ({
        id: a.id,
        score: a.score,
        passed: Boolean(a.passed),
        created_at: a.createdAt.toISOString(),
      })),
    };
  } catch (err) {
    logAndThrowPgError('Failed loading module quiz', err);
  }
}

export async function submitModuleQuizPg(params: {
  moduleId: string;
  userId: string;
  email?: string | null;
  isAdmin: boolean;
  answers: Array<{ questionId: string; selectedIndex: number | null }>;
  pricingOverrides: Record<string, ServerModulePricingEntry>;
  userActivityCache?: UserActivityStoreState;
}): Promise<{
  score: number;
  passed: boolean;
  results: ModuleQuizResultItem[];
  attemptNumber?: number;
}> {
  try {
    return await db.transaction(async (tx) => {
      const modRows = await tx
        .select()
        .from(learningModulesCatalog)
        .where(eq(learningModulesCatalog.id, params.moduleId))
        .limit(1);
      const row = modRows[0];
      if (!row || (!row.isPublished && !params.isAdmin)) {
        throw new PgHttpError(404, 'NOT_FOUND', 'Learning module not found.');
      }

      const mod = rowToAdminLearningModule(row, params.pricingOverrides);
      const creditCost = mod.isPaid ? Math.max(1, mod.creditCost ?? 10) : 0;
      const entRows = await tx
        .select()
        .from(userEntitlements)
        .where(
          and(
            eq(userEntitlements.userId, params.userId),
            eq(userEntitlements.itemType, 'module'),
            eq(userEntitlements.itemId, mod.id),
          ),
        )
        .limit(1);
      const gate = resolvePaywallGate({
        isPaid: Boolean(mod.isPaid),
        creditCost,
        isPurchased: Boolean(entRows[0]),
        isAdmin: params.isAdmin,
      });
      if (!gate.allowed) {
        throw new PgHttpError(402, 'PAYMENT_REQUIRED', 'Module must be unlocked first.', {
          requiredCredits: gate.creditCost,
        });
      }

      const questions = mod.quizQuestions ?? [];
      const graded = gradeModuleQuizAnswers({
        questions,
        answers: params.answers,
      });

      if (graded.isSingleQuestionCheck) {
        return {
          score: graded.score,
          passed: graded.passed,
          results: graded.results,
        };
      }

      const now = new Date();
      const attemptId = `mquiz-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      await tx.insert(moduleQuizAttempts).values({
        id: attemptId,
        userId: params.userId,
        moduleId: mod.id,
        score: graded.score,
        passed: graded.passed,
        createdAt: now,
      });

      const prevAttempts = await tx
        .select({ id: moduleQuizAttempts.id })
        .from(moduleQuizAttempts)
        .where(
          and(
            eq(moduleQuizAttempts.userId, params.userId),
            eq(moduleQuizAttempts.moduleId, mod.id),
          ),
        );

      const actRows = await tx
        .select()
        .from(userActivityBuckets)
        .where(eq(userActivityBuckets.userId, params.userId))
        .limit(1);
      const existingMods =
        (actRows[0]?.modules as UserActivityStoreState['users'][string]['modules']) ?? {};
      const existingTests =
        (actRows[0]?.testsCompleted as UserActivityStoreState['users'][string]['testsCompleted']) ?? {};
      const prevMod = existingMods[mod.id];
      const nextBucket: UserActivityStoreState['users'][string] = {
        userId: params.userId,
        ...(params.email ? { email: params.email } : {}),
        modules: {
          ...existingMods,
          [mod.id]: {
            moduleId: mod.id,
            moduleTitle: mod.title,
            completedSubtopics: prevMod?.completedSubtopics ?? 0,
            subtopicCount: prevMod?.subtopicCount ?? mod.subtopicCount,
            completionPercent: prevMod?.completionPercent ?? 0,
            bestQuizScore: Math.max(prevMod?.bestQuizScore ?? 0, graded.score),
            quizPassed: Boolean(prevMod?.quizPassed || graded.passed),
            isPurchased: Boolean(mod.isPaid || prevMod?.isPurchased),
            updatedAt: now.toISOString(),
          },
        },
        testsCompleted: existingTests,
        updatedAt: now.toISOString(),
      };
      await persistUserActivityBucketPg(tx, nextBucket);
      if (params.userActivityCache) {
        params.userActivityCache.users[params.userId] = nextBucket;
      }

      return {
        score: graded.score,
        passed: graded.passed,
        results: graded.results,
        attemptNumber: prevAttempts.length,
      };
    });
  } catch (err) {
    logAndThrowPgError('Failed submitting module quiz', err);
  }
}

export async function listAllLearningModulesAdminPg(
  pricingOverrides: Record<string, ServerModulePricingEntry>,
): Promise<AdminLearningModule[]> {
  try {
    const rows = await db.select().from(learningModulesCatalog);
    return rows
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((row) => rowToAdminLearningModule(row, pricingOverrides));
  } catch (err) {
    logAndThrowPgError('Failed listing admin learning modules', err);
  }
}

export async function upsertLearningModuleAdminPg(
  input: {
    id?: string;
    title?: string;
    description?: string;
    sourceFileName?: string | null;
    sortOrder?: number;
    isPublished?: boolean;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
    preserveVerbatim?: boolean;
    topics?: LearningTopic[];
    quizQuestions?: ModuleQuizQuestion[];
  },
  pricingOverrides: Record<string, ServerModulePricingEntry>,
): Promise<{ module: AdminLearningModule; wasPublishedBefore: boolean }> {
  try {
    const existingRows = input.id
      ? await db
          .select()
          .from(learningModulesCatalog)
          .where(eq(learningModulesCatalog.id, input.id))
          .limit(1)
      : [];
    const prev = existingRows[0] ?? null;
    const wasPublishedBefore = Boolean(prev?.isPublished);

    const id =
      prev?.id ||
      (input.id && input.id.trim()) ||
      `mod-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const topics = Array.isArray(input.topics)
      ? input.topics
      : prev && Array.isArray(prev.topics)
      ? (prev.topics as unknown as LearningTopic[])
      : [];
    const quizQuestions = Array.isArray(input.quizQuestions)
      ? input.quizQuestions
      : prev && Array.isArray(prev.quizQuestions)
      ? (prev.quizQuestions as unknown as ModuleQuizQuestion[])
      : [];

    const topicCount = topics.length > 0 ? topics.length : prev?.topicCount ?? 0;
    const subtopicCount =
      topics.length > 0
        ? topics.reduce((sum, t) => sum + (Array.isArray(t.subtopics) ? t.subtopics.length : 0), 0)
        : prev?.subtopicCount ?? 0;
    const quizQuestionCount =
      quizQuestions.length > 0 ? quizQuestions.length : prev?.quizQuestionCount ?? 0;

    const difficulty = normalizeTestDifficulty(input.difficulty ?? prev?.difficulty);
    const isPaid = input.isPaid !== undefined ? Boolean(input.isPaid) : Boolean(prev?.isPaid);
    const creditCost = isPaid
      ? resolveEffectiveModuleCreditCost({
          isPaid: true,
          explicitCreditCost:
            input.creditCost !== undefined ? input.creditCost : prev?.creditCost,
          topicCount,
          subtopicCount,
          quizQuestionCount,
          difficulty,
        })
      : 0;
    const title = input.title ?? prev?.title ?? 'Learning Module';
    const description = input.description ?? prev?.description ?? '';
    const sourceFileName =
      input.sourceFileName !== undefined
        ? input.sourceFileName
        : prev?.sourceFileName ?? null;
    const sortOrder = input.sortOrder ?? prev?.sortOrder ?? 1;
    const isPublished =
      input.isPublished !== undefined
        ? Boolean(input.isPublished)
        : prev
        ? Boolean(prev.isPublished)
        : true;
    const preserveVerbatim =
      input.preserveVerbatim !== undefined
        ? Boolean(input.preserveVerbatim)
        : Boolean(prev?.preserveVerbatim);
    const now = new Date();

    const [saved] = await db
      .insert(learningModulesCatalog)
      .values({
        id,
        title,
        description,
        sourceFileName,
        sortOrder,
        isPublished,
        difficulty,
        isPaid,
        creditCost,
        preserveVerbatim,
        topicCount,
        subtopicCount,
        quizQuestionCount,
        topics: topics as unknown as Array<Record<string, unknown>>,
        quizQuestions: quizQuestions as unknown as Array<Record<string, unknown>>,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: learningModulesCatalog.id,
        set: {
          title,
          description,
          sourceFileName,
          sortOrder,
          isPublished,
          difficulty,
          isPaid,
          creditCost,
          preserveVerbatim,
          topicCount,
          subtopicCount,
          quizQuestionCount,
          topics: topics as unknown as Array<Record<string, unknown>>,
          quizQuestions: quizQuestions as unknown as Array<Record<string, unknown>>,
          updatedAt: now,
        },
      })
      .returning();

    return {
      module: rowToAdminLearningModule(saved, pricingOverrides),
      wasPublishedBefore,
    };
  } catch (err) {
    logAndThrowPgError('Failed saving learning module', err);
  }
}

export async function deleteLearningModuleAdminPg(moduleId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(learningModulesCatalog)
      .where(eq(learningModulesCatalog.id, moduleId))
      .returning({ id: learningModulesCatalog.id });
    return deleted.length > 0;
  } catch (err) {
    logAndThrowPgError('Failed deleting learning module', err);
  }
}
