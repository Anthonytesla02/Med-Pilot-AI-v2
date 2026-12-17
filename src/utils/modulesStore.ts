import type {
  AdminLearningModule,
  CreditTransaction,
  LearningModuleDetailResponse,
  LearningModuleProgress,
  LearningModuleSummary,
  LearningTopic,
  ModuleQuizQuestion,
  ModuleQuizResultItem,
  PaidModulePurchaseRecord,
  TestDifficulty,
} from '../types/medpilot';
import { createSeededDifferentialDiagnosisModule } from './differentialDiagnosisCourseSeed';
import { createSeededPracticalPharmacyModule } from './practicalPharmacyCourseSeed';
import { createSeededClinicalSystemsCourses } from './clinicalSystemsCoursesSeed';
import { createSeededPharmacologyCourses } from './pharmacologyCoursesSeed';
import {
  MODULE_QUIZ_PASS_PERCENT,
  calculateModuleQuizSummary,
  computeTopicProgressFromTopics,
} from './learningNormalizer';
import { resolveEffectiveModuleCreditCost } from './modulePricing';
import { normalizeTestDifficulty } from './testPricing';

const MODULES_STORAGE_KEY = 'medpilot-learning-modules-v1';
const MODULES_SEED_VERSION_KEY = 'medpilot-learning-modules-seed-version';
const MODULES_SEED_VERSION = '2026-12-pharmacology-courses-07-12-v1';
const MODULE_PRICING_OVERRIDES_KEY = 'medpilot-module-pricing-v1';
const MODULE_PURCHASES_KEY = 'medpilot-module-purchases-v1';
const MODULE_CREDIT_LEDGER_KEY = 'medpilot-module-credit-ledger-v1';
const MODULE_TRANSACTIONS_KEY = 'medpilot-module-transactions-v1';
const MODULE_PROGRESS_KEY = 'medpilot-module-subtopic-progress-v1';
const MODULE_QUIZ_HISTORY_KEY = 'medpilot-module-quiz-history-v1';
const MODULE_AUTO_SYNC_KEY = 'medpilot-initial-modules-auto-synced-v1';

export class ModulePaymentRequiredError extends Error {
  readonly code = 'MODULE_PAYMENT_REQUIRED';
  readonly moduleSummary: LearningModuleSummary;
  readonly creditCost: number;

  constructor(moduleSummary: LearningModuleSummary, creditCost: number) {
    super(
      `Unlock "${moduleSummary.title}" for ${creditCost} ${
        creditCost === 1 ? 'credit' : 'credits'
      } to access its lessons and quiz.`,
    );
    this.name = 'ModulePaymentRequiredError';
    this.moduleSummary = moduleSummary;
    this.creditCost = creditCost;
  }
}

export interface ModulePricingOverride {
  isPaid: boolean;
  creditCost: number;
  difficulty: TestDifficulty;
  updatedAt: string;
}

interface StoredModuleQuizAttempt {
  id: string;
  score: number;
  passed: boolean;
  created_at: string;
}

const memoryStorage = new Map<string, string>();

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

export function clearModulesStoreMemoryForTesting(): void {
  memoryStorage.clear();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      [
        MODULES_STORAGE_KEY,
        MODULES_SEED_VERSION_KEY,
        MODULE_PRICING_OVERRIDES_KEY,
        MODULE_PURCHASES_KEY,
        MODULE_CREDIT_LEDGER_KEY,
        MODULE_TRANSACTIONS_KEY,
        MODULE_PROGRESS_KEY,
        MODULE_QUIZ_HISTORY_KEY,
        MODULE_AUTO_SYNC_KEY,
      ].forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // Ignore
  }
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

export function normalizeModuleSourceKey(sourceFileName?: string | null): string {
  const source = (sourceFileName || '').trim().toLowerCase();
  return source ? `src:${source}` : '';
}

export function normalizeModuleTitleKey(title?: string | null): string {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return cleaned ? `title:${cleaned}` : '';
}

export function normalizeModuleMatchKey(input: {
  title?: string | null;
  sourceFileName?: string | null;
}): string {
  return normalizeModuleSourceKey(input.sourceFileName) || normalizeModuleTitleKey(input.title);
}

function getAllModuleMatchKeys(input: {
  id?: string | null;
  title?: string | null;
  sourceFileName?: string | null;
}): string[] {
  const keys: string[] = [];
  if (input.id && input.id.trim()) keys.push(`id:${input.id.trim()}`);
  const srcKey = normalizeModuleSourceKey(input.sourceFileName);
  if (srcKey) keys.push(srcKey);
  const titleKey = normalizeModuleTitleKey(input.title);
  if (titleKey) keys.push(titleKey);
  return keys;
}

function normalizeStoredAdminModule(raw: AdminLearningModule): AdminLearningModule {
  const topics = Array.isArray(raw.topics) ? raw.topics : [];
  const subtopicCount =
    topics.length > 0
      ? topics.reduce((sum, t) => sum + (Array.isArray(t.subtopics) ? t.subtopics.length : 0), 0)
      : raw.subtopicCount ?? 0;
  const topicCount = topics.length > 0 ? topics.length : raw.topicCount ?? 0;
  const quizQuestions = Array.isArray(raw.quizQuestions) ? raw.quizQuestions : [];
  const quizQuestionCount =
    quizQuestions.length > 0 ? quizQuestions.length : raw.quizQuestionCount ?? 0;
  const difficulty = normalizeTestDifficulty(raw.difficulty);
  const isPaid = Boolean(raw.isPaid);
  const creditCost = resolveEffectiveModuleCreditCost({
    isPaid,
    explicitCreditCost: raw.creditCost,
    topicCount,
    subtopicCount,
    quizQuestionCount,
    difficulty,
  });

  return {
    ...raw,
    title: String(raw.title || 'Learning Module'),
    description: String(raw.description || ''),
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
    isPublished: raw.isPublished !== false,
    difficulty,
    isPaid,
    creditCost,
    preserveVerbatim: Boolean(raw.preserveVerbatim),
    topicCount,
    subtopicCount,
    quizQuestionCount,
    topics,
    ...(quizQuestions.length > 0 ? { quizQuestions } : {}),
  };
}

export function readAllLocalModules(): AdminLearningModule[] {
  const seedVersion = getStorageValue(MODULES_SEED_VERSION_KEY);
  const raw = getStorageValue(MODULES_STORAGE_KEY);

  if (!raw) {
    const seeded = getInitialModuleSeeds();
    setStorageValue(MODULES_STORAGE_KEY, JSON.stringify(seeded));
    setStorageValue(MODULES_SEED_VERSION_KEY, MODULES_SEED_VERSION);
    return seeded;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getInitialModuleSeeds();
    const existing = parsed
      .filter((item): item is AdminLearningModule => Boolean(item && typeof item === 'object' && item.id))
      .map(normalizeStoredAdminModule);

    if (seedVersion !== MODULES_SEED_VERSION) {
      const seeds = getInitialModuleSeeds();
      const missingSeeds = seeds.filter((seed) => {
        const seedMatchKey = normalizeModuleMatchKey({
          title: seed.title,
          sourceFileName: seed.sourceFileName,
        });
        return !existing.some(
          (m) =>
            m.id === seed.id ||
            normalizeModuleMatchKey({ title: m.title, sourceFileName: m.sourceFileName }) ===
              seedMatchKey,
        );
      });
      const merged =
        missingSeeds.length > 0
          ? [...existing, ...missingSeeds].sort(
              (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99),
            )
          : existing;
      setStorageValue(MODULES_STORAGE_KEY, JSON.stringify(merged));
      setStorageValue(MODULES_SEED_VERSION_KEY, MODULES_SEED_VERSION);
      return merged;
    }

    return existing;
  } catch {
    return getInitialModuleSeeds();
  }
}

function writeAllLocalModules(modules: AdminLearningModule[]): void {
  setStorageValue(MODULES_STORAGE_KEY, JSON.stringify(modules));
  setStorageValue(MODULES_SEED_VERSION_KEY, MODULES_SEED_VERSION);
}

export function saveLocalModuleRecord(module: AdminLearningModule): AdminLearningModule {
  const normalized = normalizeStoredAdminModule(module);
  const existing = readAllLocalModules();
  const next = [normalized, ...existing.filter((m) => m.id !== normalized.id)];
  writeAllLocalModules(next);
  setModulePricingOverride(normalized.id, {
    isPaid: Boolean(normalized.isPaid),
    creditCost: normalized.creditCost ?? 0,
    difficulty: normalized.difficulty ?? 'medium',
    title: normalized.title,
    sourceFileName: normalized.sourceFileName,
  });
  return normalized;
}

export function deleteLocalModuleRecord(moduleId: string): void {
  const existing = readAllLocalModules();
  const target = existing.find((m) => m.id === moduleId);
  const next = existing.filter((m) => m.id !== moduleId);
  writeAllLocalModules(next);

  const overrides = readJsonMap<ModulePricingOverride>(MODULE_PRICING_OVERRIDES_KEY);
  const keysToDelete = getAllModuleMatchKeys({
    id: moduleId,
    title: target?.title,
    sourceFileName: target?.sourceFileName,
  });
  let deletedAny = false;
  for (const key of keysToDelete) {
    if (overrides[key]) {
      delete overrides[key];
      deletedAny = true;
    }
  }
  if (deletedAny) {
    setStorageValue(MODULE_PRICING_OVERRIDES_KEY, JSON.stringify(overrides));
  }
}

export function setModulePricingOverride(
  moduleId: string,
  input: {
    isPaid: boolean;
    creditCost?: number;
    difficulty?: TestDifficulty;
    title?: string | null;
    sourceFileName?: string | null;
  },
): ModulePricingOverride {
  const all = readJsonMap<ModulePricingOverride>(MODULE_PRICING_OVERRIDES_KEY);
  const difficulty = normalizeTestDifficulty(input.difficulty);
  const entry: ModulePricingOverride = {
    isPaid: Boolean(input.isPaid),
    creditCost: input.isPaid ? Math.max(1, Math.round(input.creditCost ?? 10)) : 0,
    difficulty,
    updatedAt: new Date().toISOString(),
  };

  const keys = getAllModuleMatchKeys({
    id: moduleId,
    title: input.title,
    sourceFileName: input.sourceFileName,
  });
  for (const key of keys) {
    all[key] = entry;
  }
  setStorageValue(MODULE_PRICING_OVERRIDES_KEY, JSON.stringify(all));

  // Also keep matching local module records in sync if present
  const localModules = readAllLocalModules();
  const srcKey = normalizeModuleSourceKey(input.sourceFileName);
  const titleKey = normalizeModuleTitleKey(input.title);
  let changed = false;
  const updatedLocal = localModules.map((mod) => {
    const modSrc = normalizeModuleSourceKey(mod.sourceFileName);
    const modTitle = normalizeModuleTitleKey(mod.title);
    const matches =
      (moduleId && mod.id === moduleId) ||
      (srcKey && modSrc === srcKey) ||
      (titleKey && modTitle === titleKey);
    if (matches) {
      changed = true;
      return {
        ...mod,
        isPaid: entry.isPaid,
        creditCost: entry.creditCost,
        difficulty: entry.difficulty,
      };
    }
    return mod;
  });
  if (changed) {
    writeAllLocalModules(updatedLocal);
  }

  return entry;
}

export function mergeServerModulePricingOverrides(
  serverOverrides: Record<string, ModulePricingOverride> | null | undefined,
): void {
  if (!serverOverrides || typeof serverOverrides !== 'object') return;
  const localAll = readJsonMap<ModulePricingOverride>(MODULE_PRICING_OVERRIDES_KEY);
  let changed = false;

  for (const [key, srv] of Object.entries(serverOverrides)) {
    if (!srv || typeof srv !== 'object') continue;
    const existing = localAll[key];
    const srvTs = Date.parse(srv.updatedAt || '') || 0;
    const localTs = existing ? Date.parse(existing.updatedAt || '') || 0 : -1;
    if (!existing || srvTs >= localTs) {
      localAll[key] = {
        isPaid: Boolean(srv.isPaid),
        creditCost: srv.isPaid ? Math.max(1, Math.round(srv.creditCost ?? 10)) : 0,
        difficulty: normalizeTestDifficulty(srv.difficulty),
        updatedAt: srv.updatedAt || new Date().toISOString(),
      };
      changed = true;
    }
  }

  if (changed) {
    setStorageValue(MODULE_PRICING_OVERRIDES_KEY, JSON.stringify(localAll));
  }
}

export function getModulePricingOverride(input: {
  id?: string;
  title?: string | null;
  sourceFileName?: string | null;
}): ModulePricingOverride | null {
  const all = readJsonMap<ModulePricingOverride>(MODULE_PRICING_OVERRIDES_KEY);
  for (const key of getAllModuleMatchKeys(input)) {
    if (all[key]) {
      return all[key];
    }
  }
  return null;
}

export function findMatchingVerbatimModule(input: {
  id?: string;
  title?: string | null;
  sourceFileName?: string | null;
}): AdminLearningModule | null {
  const localModules = readAllLocalModules();
  if (input.id) {
    const byId = localModules.find((m) => m.id === input.id);
    if (byId) return byId;
  }
  const srcKey = normalizeModuleSourceKey(input.sourceFileName);
  if (srcKey) {
    const bySrc = localModules.find(
      (m) => normalizeModuleSourceKey(m.sourceFileName) === srcKey,
    );
    if (bySrc) return bySrc;
  }
  const titleKey = normalizeModuleTitleKey(input.title);
  if (titleKey) {
    return (
      localModules.find((m) => normalizeModuleTitleKey(m.title) === titleKey) ?? null
    );
  }
  return null;
}

export function hasUserPurchasedModule(
  userId: string | null | undefined,
  moduleId: string,
  meta?: { title?: string | null; sourceFileName?: string | null },
): boolean {
  const bucket = resolveUserBucketKey(userId);
  const all = readJsonMap<Record<string, PaidModulePurchaseRecord>>(MODULE_PURCHASES_KEY);
  const userMap = all[bucket] || {};
  if (userMap[moduleId]) return true;

  const matchKey = meta ? normalizeModuleMatchKey(meta) : '';
  if (!matchKey) return false;
  return Object.values(userMap).some(
    (rec) => normalizeModuleMatchKey({ title: rec.moduleTitle }) === matchKey,
  );
}

export function recordPurchasedModuleCache(input: {
  userId?: string | null;
  moduleId: string;
  moduleTitle: string;
  creditsSpent: number;
  difficulty?: TestDifficulty;
  topicCount?: number;
  subtopicCount?: number;
}): void {
  const bucket = resolveUserBucketKey(input.userId);
  const all = readJsonMap<Record<string, PaidModulePurchaseRecord>>(MODULE_PURCHASES_KEY);
  const userMap = all[bucket] || {};
  if (userMap[input.moduleId]) return;

  all[bucket] = {
    ...userMap,
    [input.moduleId]: {
      moduleId: input.moduleId,
      moduleTitle: input.moduleTitle,
      creditsSpent: Math.max(0, Math.round(input.creditsSpent)),
      difficulty: normalizeTestDifficulty(input.difficulty),
      topicCount: input.topicCount ?? 0,
      subtopicCount: input.subtopicCount ?? 0,
      purchasedAt: new Date().toISOString(),
    },
  };
  setStorageValue(MODULE_PURCHASES_KEY, JSON.stringify(all));
}

export function getUserModuleCreditDeduction(userId?: string | null): number {
  const bucket = resolveUserBucketKey(userId);
  const ledger = readJsonMap<number>(MODULE_CREDIT_LEDGER_KEY);
  const amount = ledger[bucket];
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function listUserLocalModuleTransactions(userId?: string | null): CreditTransaction[] {
  const bucket = resolveUserBucketKey(userId);
  const txMap = readJsonMap<CreditTransaction[]>(MODULE_TRANSACTIONS_KEY);
  return Array.isArray(txMap[bucket]) ? txMap[bucket] : [];
}

export function purchaseModuleLocally(input: {
  module: LearningModuleSummary;
  userId?: string | null;
  availableCredits: number;
}): {
  module: LearningModuleSummary;
  alreadyPurchased: boolean;
  creditsSpent: number;
  remainingCredits: number;
} {
  const mod = input.module;
  const difficulty = normalizeTestDifficulty(mod.difficulty);
  const creditCost = resolveEffectiveModuleCreditCost({
    isPaid: Boolean(mod.isPaid),
    explicitCreditCost: mod.creditCost,
    topicCount: mod.topicCount,
    subtopicCount: mod.subtopicCount,
    quizQuestionCount: mod.quizQuestionCount,
    difficulty,
  });

  if (!mod.isPaid || creditCost <= 0) {
    return {
      module: { ...mod, isPaid: false, creditCost: 0, isPurchased: true },
      alreadyPurchased: true,
      creditsSpent: 0,
      remainingCredits: input.availableCredits,
    };
  }

  if (hasUserPurchasedModule(input.userId, mod.id, { title: mod.title })) {
    return {
      module: { ...mod, isPaid: true, creditCost, isPurchased: true },
      alreadyPurchased: true,
      creditsSpent: 0,
      remainingCredits: input.availableCredits,
    };
  }

  const safeBalance = Math.max(0, Math.floor(input.availableCredits));
  if (safeBalance < creditCost) {
    throw new Error(
      `Insufficient credits: "${mod.title}" costs ${creditCost} ${
        creditCost === 1 ? 'credit' : 'credits'
      }, and your balance is ${safeBalance}.`,
    );
  }

  recordPurchasedModuleCache({
    userId: input.userId,
    moduleId: mod.id,
    moduleTitle: mod.title,
    creditsSpent: creditCost,
    difficulty,
    topicCount: mod.topicCount,
    subtopicCount: mod.subtopicCount,
  });

  const bucket = resolveUserBucketKey(input.userId);
  const ledger = readJsonMap<number>(MODULE_CREDIT_LEDGER_KEY);
  ledger[bucket] = (typeof ledger[bucket] === 'number' ? ledger[bucket] : 0) + creditCost;
  setStorageValue(MODULE_CREDIT_LEDGER_KEY, JSON.stringify(ledger));

  const nowIso = new Date().toISOString();
  const txMap = readJsonMap<CreditTransaction[]>(MODULE_TRANSACTIONS_KEY);
  const prevTx = Array.isArray(txMap[bucket]) ? txMap[bucket] : [];
  const nextTx: CreditTransaction = {
    id: `tx-mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    amount: -creditCost,
    type: 'module_unlock',
    description: `One-time module unlock: ${mod.title}`,
    created_at: nowIso,
  };
  txMap[bucket] = [nextTx, ...prevTx].slice(0, 50);
  setStorageValue(MODULE_TRANSACTIONS_KEY, JSON.stringify(txMap));

  return {
    module: { ...mod, isPaid: true, creditCost, isPurchased: true },
    alreadyPurchased: false,
    creditsSpent: creditCost,
    remainingCredits: safeBalance - creditCost,
  };
}

export function getUserSubtopicCompletionMap(userId?: string | null): Record<string, boolean> {
  const bucket = resolveUserBucketKey(userId);
  const all = readJsonMap<Record<string, boolean>>(MODULE_PROGRESS_KEY);
  return all[bucket] || {};
}

export function completeModuleSubtopicLocally(
  userId: string | null | undefined,
  subtopicId: string,
  completed: boolean,
): LearningModuleProgress | null {
  const bucket = resolveUserBucketKey(userId);
  const all = readJsonMap<Record<string, boolean>>(MODULE_PROGRESS_KEY);
  const userMap = { ...(all[bucket] || {}), [subtopicId]: completed };
  all[bucket] = userMap;
  setStorageValue(MODULE_PROGRESS_KEY, JSON.stringify(all));

  const localMods = readAllLocalModules();
  for (const mod of localMods) {
    const hasSubtopic = mod.topics.some((t) => t.subtopics.some((s) => s.id === subtopicId));
    if (hasSubtopic) {
      const mergedTopics = applySubtopicProgressToTopics(mod.topics, userMap);
      return computeTopicProgressFromTopics(mergedTopics);
    }
  }
  return null;
}

export function applySubtopicProgressToTopics(
  topics: LearningTopic[],
  completionMap: Record<string, boolean>,
): LearningTopic[] {
  return topics.map((t) => ({
    ...t,
    subtopics: t.subtopics.map((s) => ({
      ...s,
      completed: Boolean(s.completed || completionMap[s.id]),
    })),
  }));
}

export function listUserModuleQuizAttempts(
  userId: string | null | undefined,
  moduleId: string,
): StoredModuleQuizAttempt[] {
  const bucket = resolveUserBucketKey(userId);
  const all = readJsonMap<Record<string, StoredModuleQuizAttempt[]>>(MODULE_QUIZ_HISTORY_KEY);
  const userMap = all[bucket] || {};
  return Array.isArray(userMap[moduleId]) ? userMap[moduleId] : [];
}

export function buildLocalModuleSummary(
  mod: AdminLearningModule,
  userId?: string | null,
): LearningModuleSummary {
  const override = getModulePricingOverride({
    id: mod.id,
    title: mod.title,
    sourceFileName: mod.sourceFileName,
  });
  const difficulty = override?.difficulty ?? normalizeTestDifficulty(mod.difficulty);
  const isPaid = override ? override.isPaid : Boolean(mod.isPaid);
  const creditCost = isPaid
    ? resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: override?.creditCost ?? mod.creditCost,
        topicCount: mod.topicCount,
        subtopicCount: mod.subtopicCount,
        quizQuestionCount: mod.quizQuestionCount,
        difficulty,
      })
    : 0;
  const isPurchased =
    !isPaid ||
    creditCost <= 0 ||
    hasUserPurchasedModule(userId, mod.id, { title: mod.title, sourceFileName: mod.sourceFileName });

  const completionMap = getUserSubtopicCompletionMap(userId);
  const topicsWithProgress = applySubtopicProgressToTopics(mod.topics, completionMap);
  const progress = computeTopicProgressFromTopics(topicsWithProgress);
  const attempts = listUserModuleQuizAttempts(userId, mod.id);
  const bestQuizScore =
    attempts.length > 0 ? Math.max(...attempts.map((a) => a.score)) : null;
  const quizPassed = attempts.some((a) => a.passed);

  return {
    id: mod.id,
    title: mod.title,
    description: mod.description,
    sort_order: mod.sortOrder,
    difficulty,
    isPaid,
    creditCost,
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
}

export function getLocalModuleDetail(
  moduleId: string,
  userId?: string | null,
  options?: { bypassPaymentGate?: boolean; includeDrafts?: boolean },
): LearningModuleDetailResponse | null {
  const local = readAllLocalModules().find(
    (m) => m.id === moduleId && (options?.includeDrafts || m.isPublished),
  );
  if (!local) return null;

  const summary = buildLocalModuleSummary(local, userId);
  if (
    !options?.bypassPaymentGate &&
    summary.isPaid &&
    (summary.creditCost ?? 0) > 0 &&
    !summary.isPurchased
  ) {
    throw new ModulePaymentRequiredError(summary, summary.creditCost ?? 1);
  }

  const completionMap = getUserSubtopicCompletionMap(userId);
  const topics = applySubtopicProgressToTopics(local.topics, completionMap);
  const progress = computeTopicProgressFromTopics(topics);
  const attempts = listUserModuleQuizAttempts(userId, local.id);

  return {
    module: {
      id: local.id,
      title: local.title,
      description: local.description,
      difficulty: summary.difficulty,
      isPaid: summary.isPaid,
      creditCost: summary.creditCost,
      isPurchased: summary.isPurchased,
    },
    topics,
    progress,
    quiz: {
      passMark: MODULE_QUIZ_PASS_PERCENT,
      attempts,
    },
  };
}

export function getLocalModuleQuiz(
  moduleId: string,
  userId?: string | null,
): ModuleQuizQuestion[] | null {
  const local = readAllLocalModules().find((m) => m.id === moduleId && m.isPublished);
  if (!local) return null;

  const summary = buildLocalModuleSummary(local, userId);
  if (summary.isPaid && (summary.creditCost ?? 0) > 0 && !summary.isPurchased) {
    throw new ModulePaymentRequiredError(summary, summary.creditCost ?? 1);
  }

  return Array.isArray(local.quizQuestions) ? local.quizQuestions : [];
}

export function submitLocalModuleQuiz(
  moduleId: string,
  answers: Array<{ questionId: string; selectedIndex: number | null }>,
  userId?: string | null,
): {
  score: number;
  passed: boolean;
  results: ModuleQuizResultItem[];
  attemptNumber: number;
} {
  const local = readAllLocalModules().find((m) => m.id === moduleId);
  const questions = local?.quizQuestions ?? [];
  const answerMap = new Map(answers.map((a) => [a.questionId, a.selectedIndex]));

  let correctCount = 0;
  const results: ModuleQuizResultItem[] = questions.map((q) => {
    const selected = answerMap.get(q.id) ?? null;
    const correctIndex = typeof q.correctIndex === 'number' ? q.correctIndex : -1;
    const isCorrect = correctIndex >= 0 && selected === correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      correctIndex,
      isCorrect,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });

  const summary = calculateModuleQuizSummary(questions.length, correctCount);
  const bucket = resolveUserBucketKey(userId);
  const all = readJsonMap<Record<string, StoredModuleQuizAttempt[]>>(MODULE_QUIZ_HISTORY_KEY);
  const userMap = all[bucket] || {};
  const prevAttempts = Array.isArray(userMap[moduleId]) ? userMap[moduleId] : [];
  const nextAttempt: StoredModuleQuizAttempt = {
    id: `mquiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    score: summary.percentage,
    passed: summary.passed,
    created_at: new Date().toISOString(),
  };
  const updatedAttempts = [nextAttempt, ...prevAttempts].slice(0, 30);
  all[bucket] = { ...userMap, [moduleId]: updatedAttempts };
  setStorageValue(MODULE_QUIZ_HISTORY_KEY, JSON.stringify(all));

  return {
    score: summary.percentage,
    passed: summary.passed,
    results,
    attemptNumber: updatedAttempts.length,
  };
}

export function getInitialModuleSeeds(): AdminLearningModule[] {
  return [
    createSeededDifferentialDiagnosisModule(),
    createSeededPracticalPharmacyModule(),
    ...createSeededClinicalSystemsCourses(),
    ...createSeededPharmacologyCourses(),
  ];
}

export function findMissingInitialModules(
  existingModules: Array<Pick<AdminLearningModule, 'id' | 'title' | 'sourceFileName'>>,
): AdminLearningModule[] {
  return getInitialModuleSeeds().filter((seed) => {
    const seedKey = normalizeModuleMatchKey({
      title: seed.title,
      sourceFileName: seed.sourceFileName,
    });
    return !existingModules.some(
      (existing) =>
        existing.id === seed.id ||
        normalizeModuleMatchKey({
          title: existing.title,
          sourceFileName: existing.sourceFileName,
        }) === seedKey,
    );
  });
}

export function hasAutoSyncedInitialModules(userId?: string | null): boolean {
  const bucket = resolveUserBucketKey(userId);
  const parsed = readJsonMap<boolean | string>(MODULE_AUTO_SYNC_KEY);
  return parsed[bucket] === MODULES_SEED_VERSION;
}

export function markAutoSyncedInitialModules(userId?: string | null): void {
  const bucket = resolveUserBucketKey(userId);
  const parsed = readJsonMap<boolean | string>(MODULE_AUTO_SYNC_KEY);
  parsed[bucket] = MODULES_SEED_VERSION;
  setStorageValue(MODULE_AUTO_SYNC_KEY, JSON.stringify(parsed));
}
