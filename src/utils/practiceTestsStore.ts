import type {
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  CreditTransaction,
  PaidTestPurchaseRecord,
  PracticeTestAttemptStart,
  PracticeTestSubmitResponse,
  PracticeTestSummary,
  TestDifficulty,
  TestHistoryRecord,
} from '../types/medpilot';
import { createSeededA4PracticeTest } from './a4PharmacyTestSeed';
import {
  createSeededCalc001PracticeTest,
  createSeededOtc2PracticeTest,
  createSeededQ2PracticeTest,
  createSeededR3PracticeTest,
  createSeededR4PracticeTest,
  createSeededR5PracticeTest,
} from './convertedPracticePapers';
import {
  createSeededA6PracticeTest,
  createSeededFairfieldPracticeTest,
} from './seededPracticePapers';
import { createGeneratedInfectiousMockTest } from './generatedMockInfectious';
import { createGeneratedCardiometabolicMockTest } from './generatedMockCardiometabolic';
import { createGeneratedAdvancedMasteryMockTest } from './generatedMockAdvancedMastery';
import { createAllGeneratedMediumUntimedTests } from './generatedMediumTests';
import {
  normalizeTestDifficulty,
  resolveEffectiveTestCreditCost,
} from './testPricing';
import { awardPracticeTestCompletionRewards } from './streakAndReputationStore';

const TESTS_STORAGE_KEY = 'medpilot-practice-tests-v1';
const HISTORY_STORAGE_KEY = 'medpilot-practice-test-history-v1';
const USER_COMPLETIONS_KEY = 'medpilot-user-test-completions-v1';
const SEED_INITIALIZED_KEY = 'medpilot-practice-tests-seeded-v1';
const SEED_VERSION_KEY = 'medpilot-practice-tests-seed-version';
const SEED_CATALOG_VERSION = '2026-12-medium-untimed-5tests-v6';
const PURCHASES_STORAGE_KEY = 'medpilot-test-purchases-v1';
const CREDIT_LEDGER_STORAGE_KEY = 'medpilot-local-credit-ledger-v1';
const LOCAL_TRANSACTIONS_KEY = 'medpilot-local-credit-transactions-v1';

export class PracticeTestPaymentRequiredError extends Error {
  readonly code = 'TEST_PAYMENT_REQUIRED';
  readonly testSummary: PracticeTestSummary;
  readonly creditCost: number;

  constructor(testSummary: PracticeTestSummary, creditCost: number) {
    super(`Unlock "${testSummary.title}" for ${creditCost} ${creditCost === 1 ? 'credit' : 'credits'} to open and complete it.`);
    this.name = 'PracticeTestPaymentRequiredError';
    this.testSummary = testSummary;
    this.creditCost = creditCost;
  }
}

interface StoredAttemptSession {
  attemptId: string;
  userId?: string | null;
  testId: string;
  testTitle: string;
  isPaid: boolean;
  difficulty: TestDifficulty;
  questionCount: number;
  startedAt: string;
  expiresAt: string | null;
  questions: AdminPracticeTestQuestion[];
}

interface UserTestCompletionRecord {
  attempts: number;
  bestScore: number;
  lastScore: number;
  completedAt: string;
}

const memoryStorage = new Map<string, string>();
const activeLocalAttempts = new Map<string, StoredAttemptSession>();

function getStorageValue(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to in-memory storage
  }
  return memoryStorage.get(key) ?? null;
}

function setStorageValue(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPracticeTestsMemoryForTesting(): void {
  memoryStorage.clear();
  activeLocalAttempts.clear();
}

function resolveUserBucketKey(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean || 'anonymous';
}

function readJsonMap<T>(key: string): Record<string, T> {
  const raw = getStorageValue(key);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'practice-test'}-${suffix}`;
}

function normalizeQuestion(
  q: AdminPracticeTestQuestion,
  idx: number,
): AdminPracticeTestQuestion {
  const options = Array.isArray(q.options)
    ? q.options.map((opt) => String(opt ?? '').trim()).filter(Boolean)
    : [];
  const validCorrectIndex =
    typeof q.correctIndex === 'number' &&
    Number.isInteger(q.correctIndex) &&
    q.correctIndex >= 0 &&
    q.correctIndex < options.length
      ? q.correctIndex
      : null;

  return {
    id: q.id || `q-${idx + 1}`,
    ...(typeof q.questionNumber === 'number' ? { questionNumber: q.questionNumber } : {}),
    question: String(q.question ?? '').trim(),
    options,
    correctIndex: validCorrectIndex,
    ...(q.explanation?.trim() ? { explanation: q.explanation.trim() } : {}),
  };
}

function normalizeStoredTestRecord(item: AdminPracticeTest): AdminPracticeTest {
  const questions = Array.isArray(item.questions)
    ? item.questions.map(normalizeQuestion).filter((q) => q.question && q.options.length >= 2)
    : [];
  const difficulty = normalizeTestDifficulty(item.difficulty);
  const isPaid = Boolean(item.isPaid);
  const creditCost = resolveEffectiveTestCreditCost({
    isPaid,
    explicitCreditCost: item.creditCost,
    questionCount: questions.length,
    difficulty,
  });
  return {
    ...item,
    title: String(item.title || 'Practice Test'),
    description: String(item.description || ''),
    difficulty,
    isPaid,
    creditCost,
    isTimed: Boolean(item.isTimed),
    timeLimitMinutes:
      item.isTimed && typeof item.timeLimitMinutes === 'number' && item.timeLimitMinutes > 0
        ? Math.round(item.timeLimitMinutes)
        : item.timeLimitMinutes ?? null,
    isPublished: Boolean(item.isPublished),
    questionCount: questions.length,
    questions,
  };
}

function readAllStoredTests(): AdminPracticeTest[] {
  const initialized = getStorageValue(SEED_INITIALIZED_KEY);
  const seedVersion = getStorageValue(SEED_VERSION_KEY);
  const raw = getStorageValue(TESTS_STORAGE_KEY);

  if (!initialized && !raw) {
    const seeded = [
      createSeededA4PracticeTest(),
      createSeededFairfieldPracticeTest(),
      createSeededA6PracticeTest(),
      createSeededQ2PracticeTest(),
      createSeededR3PracticeTest(),
      createSeededR4PracticeTest(),
      createSeededR5PracticeTest(),
      createSeededOtc2PracticeTest(),
      createSeededCalc001PracticeTest(),
      createGeneratedInfectiousMockTest(),
      createGeneratedCardiometabolicMockTest(),
      createGeneratedAdvancedMasteryMockTest(),
      ...createAllGeneratedMediumUntimedTests(),
    ];
    setStorageValue(TESTS_STORAGE_KEY, JSON.stringify(seeded));
    setStorageValue(SEED_INITIALIZED_KEY, '1');
    setStorageValue(SEED_VERSION_KEY, SEED_CATALOG_VERSION);
    return seeded;
  }

  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const existing = parsed
      .filter((item): item is AdminPracticeTest => Boolean(item && typeof item === 'object' && item.id))
      .map(normalizeStoredTestRecord);

    if (seedVersion !== SEED_CATALOG_VERSION) {
      const generatedSeeds = [
        createGeneratedInfectiousMockTest(),
        createGeneratedCardiometabolicMockTest(),
        createGeneratedAdvancedMasteryMockTest(),
        ...createAllGeneratedMediumUntimedTests(),
      ];
      const generatedMap = new Map(generatedSeeds.map((s) => [s.id, s]));

      const refreshedExisting = existing.map((item) => {
        const replacement = generatedMap.get(item.id);
        return replacement ?? item;
      });
      const existingIds = new Set(refreshedExisting.map((t) => t.id));
      const newSeeds = [
        createSeededFairfieldPracticeTest(),
        createSeededA6PracticeTest(),
        createSeededQ2PracticeTest(),
        createSeededR3PracticeTest(),
        createSeededR4PracticeTest(),
        createSeededR5PracticeTest(),
        createSeededOtc2PracticeTest(),
        createSeededCalc001PracticeTest(),
        ...generatedSeeds,
      ].filter((seed) => !existingIds.has(seed.id));

      const merged = newSeeds.length > 0 ? [...refreshedExisting, ...newSeeds] : refreshedExisting;
      setStorageValue(TESTS_STORAGE_KEY, JSON.stringify(merged));
      setStorageValue(SEED_VERSION_KEY, SEED_CATALOG_VERSION);
      return merged;
    }

    return existing;
  } catch {
    return [];
  }
}

function writeAllStoredTests(tests: AdminPracticeTest[]): void {
  setStorageValue(TESTS_STORAGE_KEY, JSON.stringify(tests));
  setStorageValue(SEED_INITIALIZED_KEY, '1');
  setStorageValue(SEED_VERSION_KEY, SEED_CATALOG_VERSION);
}

function readLocalHistory(): TestHistoryRecord[] {
  const raw = getStorageValue(HISTORY_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TestHistoryRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(records: TestHistoryRecord[]): void {
  setStorageValue(HISTORY_STORAGE_KEY, JSON.stringify(records));
}

export function listUserTestPurchases(
  userId?: string | null,
): Record<string, PaidTestPurchaseRecord> {
  const all = readJsonMap<Record<string, PaidTestPurchaseRecord>>(PURCHASES_STORAGE_KEY);
  const bucket = resolveUserBucketKey(userId);
  const userMap = all[bucket];
  return userMap && typeof userMap === 'object' ? userMap : {};
}

export function hasUserPurchasedTest(userId: string | null | undefined, testId: string): boolean {
  const purchases = listUserTestPurchases(userId);
  return Boolean(purchases[testId]);
}

export function getLocallySpentCredits(userId?: string | null): number {
  const ledger = readJsonMap<number>(CREDIT_LEDGER_STORAGE_KEY);
  const bucket = resolveUserBucketKey(userId);
  const val = ledger[bucket];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
}

export function applyLocalCreditDeduction(
  userId: string | null | undefined,
  remoteCredits: number,
): number {
  const spent = getLocallySpentCredits(userId);
  return Math.max(0, Math.round(remoteCredits) - spent);
}

export function listLocalCreditTransactions(userId?: string | null): CreditTransaction[] {
  const all = readJsonMap<CreditTransaction[]>(LOCAL_TRANSACTIONS_KEY);
  const bucket = resolveUserBucketKey(userId);
  return Array.isArray(all[bucket]) ? all[bucket] : [];
}

export function listUserTestCompletions(
  userId?: string | null,
): Record<string, UserTestCompletionRecord> {
  const all = readJsonMap<Record<string, UserTestCompletionRecord>>(USER_COMPLETIONS_KEY);
  const bucket = resolveUserBucketKey(userId);
  const map = all[bucket];
  return map && typeof map === 'object' ? map : {};
}

export function markUserTestCompleted(input: {
  userId?: string | null;
  testId: string;
  score: number;
  completedAt?: string;
}): void {
  const all = readJsonMap<Record<string, UserTestCompletionRecord>>(USER_COMPLETIONS_KEY);
  const bucket = resolveUserBucketKey(input.userId);
  const prevUserMap = all[bucket] && typeof all[bucket] === 'object' ? all[bucket] : {};
  const existing = prevUserMap[input.testId];
  const nowIso = input.completedAt || new Date().toISOString();

  all[bucket] = {
    ...prevUserMap,
    [input.testId]: {
      attempts: (existing?.attempts ?? 0) + 1,
      bestScore: existing ? Math.max(existing.bestScore, input.score) : input.score,
      lastScore: input.score,
      completedAt: nowIso,
    },
  };
  setStorageValue(USER_COMPLETIONS_KEY, JSON.stringify(all));
}

export function hydrateUserTestCompletionsFromHistory(
  userId: string | null | undefined,
  historyRecords: TestHistoryRecord[],
): void {
  if (!userId || !Array.isArray(historyRecords) || historyRecords.length === 0) return;
  const all = readJsonMap<Record<string, UserTestCompletionRecord>>(USER_COMPLETIONS_KEY);
  const bucket = resolveUserBucketKey(userId);
  const prevUserMap = all[bucket] && typeof all[bucket] === 'object' ? all[bucket] : {};
  let changed = false;

  const grouped = new Map<
    string,
    { count: number; bestScore: number; lastScore: number; completedAt: string }
  >();

  for (const item of historyRecords) {
    const tid = String(item.test_id || '').trim();
    if (!tid) continue;
    if (item.user_id && item.user_id !== userId) continue;
    const score = Math.max(0, Math.min(100, Math.round(Number(item.score) || 0)));
    const completedAt = String(item.created_at || '').trim() || new Date().toISOString();
    const prev = grouped.get(tid);
    if (!prev) {
      grouped.set(tid, { count: 1, bestScore: score, lastScore: score, completedAt });
    } else {
      const useNewer = Date.parse(completedAt) >= Date.parse(prev.completedAt);
      grouped.set(tid, {
        count: prev.count + 1,
        bestScore: Math.max(prev.bestScore, score),
        lastScore: useNewer ? score : prev.lastScore,
        completedAt: useNewer ? completedAt : prev.completedAt,
      });
    }
  }

  const nextUserMap = { ...prevUserMap };
  for (const [tid, agg] of grouped.entries()) {
    const existing = nextUserMap[tid];
    const nextAttempts = Math.max(existing?.attempts ?? 0, agg.count);
    const nextBest = Math.max(existing?.bestScore ?? 0, agg.bestScore);
    const useRemoteLatest =
      !existing?.completedAt || Date.parse(agg.completedAt) >= Date.parse(existing.completedAt);
    const nextLast = useRemoteLatest ? agg.lastScore : existing?.lastScore ?? agg.lastScore;
    const nextCompletedAt = useRemoteLatest ? agg.completedAt : existing?.completedAt ?? agg.completedAt;

    if (
      !existing ||
      existing.attempts !== nextAttempts ||
      existing.bestScore !== nextBest ||
      existing.lastScore !== nextLast ||
      existing.completedAt !== nextCompletedAt
    ) {
      nextUserMap[tid] = {
        attempts: nextAttempts,
        bestScore: nextBest,
        lastScore: nextLast,
        completedAt: nextCompletedAt,
      };
      changed = true;
    }
  }

  if (changed) {
    all[bucket] = nextUserMap;
    setStorageValue(USER_COMPLETIONS_KEY, JSON.stringify(all));
  }
}

function toSummary(
  test: AdminPracticeTest,
  userId?: string | null,
  history?: TestHistoryRecord[],
): PracticeTestSummary {
  const completions = listUserTestCompletions(userId);
  const completion = completions[test.id];
  const testHistory = history
    ? history.filter(
        (h) =>
          h.test_id === test.id &&
          (!h.user_id || !userId || h.user_id === userId),
      )
    : [];

  const bestScore = completion
    ? completion.bestScore
    : testHistory.length > 0
    ? Math.max(...testHistory.map((h) => h.score))
    : null;
  const attempts = completion ? completion.attempts : testHistory.length;
  const isCompleted = Boolean(completion || testHistory.length > 0);
  const completedAt = completion?.completedAt ?? testHistory[0]?.created_at ?? null;
  const lastScore = completion?.lastScore ?? testHistory[0]?.score ?? null;

  const creditCost = resolveEffectiveTestCreditCost({
    isPaid: test.isPaid,
    explicitCreditCost: test.creditCost,
    questionCount: test.questions.length,
    difficulty: test.difficulty,
  });
  const isPaid = Boolean(test.isPaid && creditCost > 0);
  const isPurchased = !isPaid || hasUserPurchasedTest(userId, test.id);

  return {
    id: test.id,
    title: test.title,
    description: test.description,
    is_timed: test.isTimed,
    time_limit_minutes: test.isTimed ? test.timeLimitMinutes : null,
    difficulty: test.difficulty,
    isPaid,
    creditCost,
    isPurchased,
    questionCount: test.questions.length,
    attempts,
    bestScore,
    isCompleted,
    completedAt,
    lastScore,
  };
}

export function listStoredAdminTests(): AdminPracticeTest[] {
  return readAllStoredTests();
}

export function getStoredAdminTestById(testId: string): AdminPracticeTest | null {
  return readAllStoredTests().find((t) => t.id === testId) ?? null;
}

export function saveNewStoredPracticeTest(input: {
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
  questions: AdminPracticeTestQuestion[];
}): AdminPracticeTest {
  const existing = readAllStoredTests();
  const normalizedQuestions = input.questions
    .map(normalizeQuestion)
    .filter((q) => q.question && q.options.length >= 2);

  if (normalizedQuestions.length === 0) {
    throw new Error('At least one valid question with 2+ options is required.');
  }

  const now = new Date().toISOString();
  const isTimed = Boolean(input.isTimed);
  const timeLimitMinutes =
    isTimed && input.timeLimitMinutes && input.timeLimitMinutes > 0
      ? Math.round(input.timeLimitMinutes)
      : isTimed
      ? 30
      : null;

  const difficulty = normalizeTestDifficulty(input.difficulty);
  const isPaid = Boolean(input.isPaid);
  const creditCost = resolveEffectiveTestCreditCost({
    isPaid,
    explicitCreditCost: input.creditCost,
    questionCount: normalizedQuestions.length,
    difficulty,
  });

  const newRecord: AdminPracticeTest = {
    id: input.id?.trim() || slugifyTitle(input.title),
    title: input.title.trim() || 'Untitled Practice Test',
    description:
      input.description?.trim() ||
      `Practice multiple-choice assessment (${normalizedQuestions.length} questions).`,
    sourceFileName: input.sourceFileName ?? null,
    difficulty,
    isPaid,
    creditCost,
    isTimed,
    timeLimitMinutes,
    isPublished: input.isPublished ?? true,
    questionCount: normalizedQuestions.length,
    createdAt: now,
    updatedAt: now,
    questions: normalizedQuestions,
  };

  const next = [newRecord, ...existing.filter((t) => t.id !== newRecord.id)];
  writeAllStoredTests(next);
  return newRecord;
}

export function updateStoredPracticeTest(
  testId: string,
  patch: {
    title?: string;
    description?: string;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
    isTimed?: boolean;
    timeLimitMinutes?: number | null;
    isPublished?: boolean;
    questions?: AdminPracticeTestQuestion[];
  },
): AdminPracticeTest {
  const existing = readAllStoredTests();
  const idx = existing.findIndex((t) => t.id === testId);
  if (idx === -1) {
    throw new Error(`Practice test "${testId}" not found.`);
  }

  const current = existing[idx];
  const nextQuestions = patch.questions
    ? patch.questions.map(normalizeQuestion).filter((q) => q.question && q.options.length >= 2)
    : current.questions;

  const nextIsTimed = patch.isTimed !== undefined ? patch.isTimed : current.isTimed;
  const nextTimeLimit =
    patch.timeLimitMinutes !== undefined
      ? patch.timeLimitMinutes
      : nextIsTimed
      ? current.timeLimitMinutes ?? 30
      : current.timeLimitMinutes;

  const nextDifficulty =
    patch.difficulty !== undefined ? normalizeTestDifficulty(patch.difficulty) : current.difficulty;
  const nextIsPaid = patch.isPaid !== undefined ? Boolean(patch.isPaid) : current.isPaid;
  const shouldAutoRecalc =
    patch.creditCost === undefined &&
    (patch.difficulty !== undefined ||
      patch.questions !== undefined ||
      (patch.isPaid === true && !current.isPaid));
  const nextCreditCost = resolveEffectiveTestCreditCost({
    isPaid: nextIsPaid,
    explicitCreditCost:
      patch.creditCost !== undefined
        ? patch.creditCost
        : shouldAutoRecalc
        ? undefined
        : current.creditCost,
    questionCount: nextQuestions.length,
    difficulty: nextDifficulty,
  });

  const updated: AdminPracticeTest = {
    ...current,
    ...(patch.title !== undefined ? { title: patch.title.trim() || current.title } : {}),
    ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
    difficulty: nextDifficulty,
    isPaid: nextIsPaid,
    creditCost: nextCreditCost,
    isTimed: nextIsTimed,
    timeLimitMinutes: nextTimeLimit,
    isPublished: patch.isPublished !== undefined ? patch.isPublished : current.isPublished,
    questions: nextQuestions,
    questionCount: nextQuestions.length,
    updatedAt: new Date().toISOString(),
  };

  const nextList = [...existing];
  nextList[idx] = updated;
  writeAllStoredTests(nextList);
  return updated;
}

export function deleteStoredPracticeTest(testId: string): boolean {
  const existing = readAllStoredTests();
  const filtered = existing.filter((t) => t.id !== testId);
  if (filtered.length === existing.length) return false;
  writeAllStoredTests(filtered);
  return true;
}

export function restoreSeededA4PracticeTest(): AdminPracticeTest {
  const existing = readAllStoredTests();
  const seeded = createSeededA4PracticeTest();
  const next = [seeded, ...existing.filter((t) => t.id !== seeded.id)];
  writeAllStoredTests(next);
  return seeded;
}

export function listStoredPublishedTestSummaries(userId?: string | null): PracticeTestSummary[] {
  const history = readLocalHistory();
  return readAllStoredTests()
    .filter((t) => t.isPublished)
    .map((t) => toSummary(t, userId, history));
}

export function getStoredPublishedTestSummary(
  testId: string,
  userId?: string | null,
): PracticeTestSummary | null {
  const test = readAllStoredTests().find((t) => t.id === testId && t.isPublished);
  if (!test) return null;
  return toSummary(test, userId, readLocalHistory());
}

export function purchaseStoredPracticeTest(input: {
  testId: string;
  userId?: string | null;
  availableCredits: number;
}): {
  test: PracticeTestSummary;
  alreadyPurchased: boolean;
  creditsSpent: number;
  remainingCredits: number;
  purchase?: PaidTestPurchaseRecord;
} {
  const test = readAllStoredTests().find((t) => t.id === input.testId && t.isPublished);
  if (!test) {
    throw new Error('Practice test not found or not published.');
  }

  const creditCost = resolveEffectiveTestCreditCost({
    isPaid: test.isPaid,
    explicitCreditCost: test.creditCost,
    questionCount: test.questions.length,
    difficulty: test.difficulty,
  });

  if (!test.isPaid || creditCost <= 0) {
    return {
      test: toSummary(test, input.userId, readLocalHistory()),
      alreadyPurchased: true,
      creditsSpent: 0,
      remainingCredits: input.availableCredits,
    };
  }

  const bucket = resolveUserBucketKey(input.userId);
  const allPurchases = readJsonMap<Record<string, PaidTestPurchaseRecord>>(PURCHASES_STORAGE_KEY);
  const userPurchases = allPurchases[bucket] || {};

  if (userPurchases[test.id]) {
    return {
      test: toSummary(test, input.userId, readLocalHistory()),
      alreadyPurchased: true,
      creditsSpent: 0,
      remainingCredits: input.availableCredits,
      purchase: userPurchases[test.id],
    };
  }

  const safeBalance = Math.max(0, Math.floor(input.availableCredits));
  if (safeBalance < creditCost) {
    throw new Error(
      `Insufficient credits: "${test.title}" costs ${creditCost} ${
        creditCost === 1 ? 'credit' : 'credits'
      }, and your balance is ${safeBalance}.`,
    );
  }

  const purchase: PaidTestPurchaseRecord = {
    testId: test.id,
    testTitle: test.title,
    creditsSpent: creditCost,
    difficulty: test.difficulty,
    questionCount: test.questions.length,
    purchasedAt: new Date().toISOString(),
  };

  allPurchases[bucket] = {
    ...userPurchases,
    [test.id]: purchase,
  };
  setStorageValue(PURCHASES_STORAGE_KEY, JSON.stringify(allPurchases));

  const ledger = readJsonMap<number>(CREDIT_LEDGER_STORAGE_KEY);
  ledger[bucket] = (typeof ledger[bucket] === 'number' ? ledger[bucket] : 0) + creditCost;
  setStorageValue(CREDIT_LEDGER_STORAGE_KEY, JSON.stringify(ledger));

  const txMap = readJsonMap<CreditTransaction[]>(LOCAL_TRANSACTIONS_KEY);
  const prevTx = Array.isArray(txMap[bucket]) ? txMap[bucket] : [];
  const nextTx: CreditTransaction = {
    id: `tx-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    amount: -creditCost,
    type: 'test_unlock',
    description: `One-time unlock: ${test.title} (${test.questionCount} Qs · ${test.difficulty})`,
    created_at: purchase.purchasedAt,
  };
  txMap[bucket] = [nextTx, ...prevTx].slice(0, 50);
  setStorageValue(LOCAL_TRANSACTIONS_KEY, JSON.stringify(txMap));

  return {
    test: toSummary(test, input.userId, readLocalHistory()),
    alreadyPurchased: false,
    creditsSpent: creditCost,
    remainingCredits: safeBalance - creditCost,
    purchase,
  };
}

export function isLocalAttemptId(attemptId: string): boolean {
  return attemptId.startsWith('local-attempt:') && activeLocalAttempts.has(attemptId);
}

export function startStoredTestAttempt(
  testId: string,
  userId?: string | null,
): PracticeTestAttemptStart | null {
  const test = readAllStoredTests().find((t) => t.id === testId && t.isPublished);
  if (!test) return null;

  const creditCost = resolveEffectiveTestCreditCost({
    isPaid: test.isPaid,
    explicitCreditCost: test.creditCost,
    questionCount: test.questions.length,
    difficulty: test.difficulty,
  });

  if (test.isPaid && creditCost > 0 && !hasUserPurchasedTest(userId, test.id)) {
    throw new PracticeTestPaymentRequiredError(
      toSummary(test, userId, readLocalHistory()),
      creditCost,
    );
  }

  const startedAt = new Date();
  const expiresAt =
    test.isTimed && test.timeLimitMinutes && test.timeLimitMinutes > 0
      ? new Date(startedAt.getTime() + test.timeLimitMinutes * 60_000).toISOString()
      : null;

  const attemptId = `local-attempt:${test.id}:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  activeLocalAttempts.set(attemptId, {
    attemptId,
    userId,
    testId: test.id,
    testTitle: test.title,
    isPaid: Boolean(test.isPaid && creditCost > 0),
    difficulty: test.difficulty,
    questionCount: test.questions.length,
    startedAt: startedAt.toISOString(),
    expiresAt,
    questions: test.questions,
  });

  return {
    attemptId,
    test: toSummary(test, userId, readLocalHistory()),
    startedAt: startedAt.toISOString(),
    expiresAt,
    questions: test.questions.map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options,
      ...(!test.isTimed
        ? {
            correctIndex: q.correctIndex,
            ...(q.explanation ? { explanation: q.explanation } : {}),
          }
        : {}),
    })),
  };
}

export function submitStoredTestAttempt(
  attemptId: string,
  answers: Array<{ questionId: string; selectedIndex: number | null }>,
): PracticeTestSubmitResponse {
  const session = activeLocalAttempts.get(attemptId);
  if (!session) {
    throw new Error('Practice test attempt session could not be found.');
  }

  const answerMap = new Map<string, number | null>();
  for (const ans of answers) {
    answerMap.set(ans.questionId, ans.selectedIndex);
  }

  const nowMs = Date.now();
  const startedMs = new Date(session.startedAt).getTime();
  const timeTakenSeconds = Math.max(0, Math.round((nowMs - startedMs) / 1000));
  const timeExpired = Boolean(
    session.expiresAt && nowMs > new Date(session.expiresAt).getTime() + 5000,
  );

  let correct = 0;
  let gradableTotal = 0;

  const results = session.questions.map((q) => {
    const selected = answerMap.get(q.id) ?? null;
    const correctIdx = typeof q.correctIndex === 'number' ? q.correctIndex : -1;
    if (correctIdx >= 0) {
      gradableTotal += 1;
    }
    const isCorrect = correctIdx >= 0 && selected === correctIdx;
    if (isCorrect) {
      correct += 1;
    }

    return {
      questionId: q.id,
      correctIndex: correctIdx,
      isCorrect,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });

  const denominator = gradableTotal > 0 ? gradableTotal : session.questions.length;
  const score = denominator > 0 ? Math.round((correct / denominator) * 100) : 0;
  const completedAtIso = new Date().toISOString();

  const historyEntry: TestHistoryRecord = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...(session.userId ? { user_id: session.userId } : {}),
    test_id: session.testId,
    test_title: session.testTitle,
    title: session.testTitle,
    score,
    total: denominator,
    correct,
    time_expired: timeExpired,
    created_at: completedAtIso,
  };

  const existingHistory = readLocalHistory();
  writeLocalHistory([historyEntry, ...existingHistory].slice(0, 100));

  markUserTestCompleted({
    userId: session.userId,
    testId: session.testId,
    score,
    completedAt: completedAtIso,
  });

  const rewardsEarned = awardPracticeTestCompletionRewards({
    userId: session.userId,
    testId: session.testId,
    testTitle: session.testTitle,
    isPaid: session.isPaid,
    difficulty: session.difficulty,
    questionCount: session.questionCount,
    score,
  });

  activeLocalAttempts.delete(attemptId);

  return {
    total: denominator,
    correct,
    score,
    timeTakenSeconds,
    timeExpired,
    rewardsEarned,
    results,
  };
}

export function listStoredTestHistory(testId?: string, limit = 20): TestHistoryRecord[] {
  const all = readLocalHistory();
  const filtered = testId ? all.filter((r) => r.test_id === testId) : all;
  return filtered.slice(0, limit);
}
