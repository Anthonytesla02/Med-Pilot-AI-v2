import type { AdminLearningModule, TestDifficulty } from '../types/medpilot';
import { normalizeTestDifficulty } from './testPricing.ts';

export const MAX_LESSON_CHUNK_CHARS = 24_000;
export const MAX_FIRESTORE_ID_LEN = 128;

export interface CurriculumModuleFirestorePayload {
  id: string;
  title: string;
  description: string;
  sourceFileName: string;
  difficulty: TestDifficulty;
  isPaid: boolean;
  creditCost: number;
  isPublished: boolean;
  sortOrder: number;
  topicCount: number;
  subtopicCount: number;
  quizQuestionCount: number;
  ownerUid: string;
}

export interface CurriculumLessonRecord {
  id: string;
  moduleId: string;
  moduleTitle: string;
  sourceFileName: string;
  topicId: string;
  topicTitle: string;
  subtopicId: string;
  subtopicTitle: string;
  content: string;
  contentChars: number;
  orderIndex: number;
  partIndex: number;
  ownerUid: string;
}

export interface ModuleTestHistorySummary {
  runId: string;
  testId: string;
  title: string;
  difficulty: TestDifficulty;
  questionCount: number;
  sampledModuleIds: string[];
  sampledLessonIds: string[];
  questionStems: string[];
  createdAt?: string | null;
}

export interface ModuleCoverageStats {
  totalModules: number;
  totalLessons: number;
  testedLessonsCount: number;
  unusedLessonsCount: number;
  totalGeneratedTests: number;
  cycleNumber: number;
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_FIRESTORE_ID_LEN);

  if (cleaned.length > 0 && /^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Math.abs(hashString(String(raw || fallbackPrefix))).toString(36)}`.slice(
    0,
    MAX_FIRESTORE_ID_LEN,
  );
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const normalized = typeof value === 'string' ? value.trim() : '';
  if (!normalized) return fallback;
  return normalized.slice(0, maxLen);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function splitContentIntoSafeChunks(
  rawText: string,
  maxChars = MAX_LESSON_CHUNK_CHARS,
): string[] {
  const normalized = String(rawText || '').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    if (normalized.length - cursor <= maxChars) {
      chunks.push(normalized.slice(cursor).trim());
      break;
    }

    const slice = normalized.slice(cursor, cursor + maxChars);
    let splitIdx = slice.lastIndexOf('\n\n');
    if (splitIdx < maxChars * 0.45) {
      splitIdx = slice.lastIndexOf('\n');
    }
    if (splitIdx < maxChars * 0.45) {
      splitIdx = slice.lastIndexOf(' ');
    }
    if (splitIdx < maxChars * 0.3) {
      splitIdx = maxChars;
    }

    const piece = slice.slice(0, splitIdx).trim();
    if (piece) {
      chunks.push(piece);
    }
    cursor += Math.max(1, splitIdx);
    while (cursor < normalized.length && /\s/.test(normalized[cursor])) {
      cursor += 1;
    }
  }

  return chunks.filter(Boolean);
}

export function extractCurriculumStorageRecords(
  modules: ReadonlyArray<AdminLearningModule>,
  ownerUid: string,
): {
  moduleDocs: CurriculumModuleFirestorePayload[];
  lessonDocs: CurriculumLessonRecord[];
} {
  const safeOwnerUid = sanitizeFirestoreId(ownerUid, 'admin');
  const moduleDocs: CurriculumModuleFirestorePayload[] = [];
  const lessonDocs: CurriculumLessonRecord[] = [];
  const usedModuleIds = new Set<string>();
  const usedLessonIds = new Set<string>();

  modules.forEach((mod, modIdx) => {
    let moduleId = sanitizeFirestoreId(mod.id || mod.title || `module-${modIdx + 1}`, `mod-${modIdx + 1}`);
    if (usedModuleIds.has(moduleId)) {
      moduleId = sanitizeFirestoreId(`${moduleId}-${modIdx + 1}`, `mod-${modIdx + 1}`);
    }
    usedModuleIds.add(moduleId);

    const moduleTitle = clampString(mod.title, 240, `Curriculum Module ${modIdx + 1}`);
    const description = clampString(mod.description, 2000, `${moduleTitle} curriculum reference.`);
    const sourceFileName = clampString(
      mod.sourceFileName,
      240,
      `${sanitizeFirestoreId(moduleTitle, 'module')}.md`,
    );
    const difficulty = normalizeTestDifficulty(mod.difficulty);
    const isPaid = Boolean(mod.isPaid);
    const creditCost = isPaid ? clampInt(mod.creditCost, 1, 500, 10) : 0;

    const topics = Array.isArray(mod.topics) ? mod.topics : [];
    const totalSubtopics = topics.reduce(
      (sum, t) => sum + (Array.isArray(t.subtopics) ? t.subtopics.length : 0),
      0,
    );

    moduleDocs.push({
      id: moduleId,
      title: moduleTitle,
      description,
      sourceFileName,
      difficulty,
      isPaid,
      creditCost,
      isPublished: mod.isPublished !== false,
      sortOrder: clampInt(mod.sortOrder, 0, 10000, modIdx + 1),
      topicCount: clampInt(mod.topicCount ?? topics.length, 0, 500, topics.length),
      subtopicCount: clampInt(mod.subtopicCount ?? totalSubtopics, 0, 5000, totalSubtopics),
      quizQuestionCount: clampInt(
        mod.quizQuestionCount ?? mod.quizQuestions?.length ?? 0,
        0,
        2000,
        mod.quizQuestions?.length ?? 0,
      ),
      ownerUid: safeOwnerUid,
    });

    let orderCounter = 0;
    topics.forEach((topic, topicIdx) => {
      const topicId = sanitizeFirestoreId(
        topic.id || `${moduleId}-t${topicIdx + 1}`,
        `t-${topicIdx + 1}`,
      );
      const topicTitle = clampString(topic.title, 240, `Topic ${topicIdx + 1}`);
      const subtopics = Array.isArray(topic.subtopics) ? topic.subtopics : [];

      subtopics.forEach((sub, subIdx) => {
        const subtopicId = sanitizeFirestoreId(
          sub.id || `${topicId}-s${subIdx + 1}`,
          `s-${subIdx + 1}`,
        );
        const subtopicTitle = clampString(sub.title, 240, `Lesson ${subIdx + 1}`);
        const rawContent = clampString(sub.content, 400_000, '');
        if (!rawContent) return;

        const chunks = splitContentIntoSafeChunks(rawContent, MAX_LESSON_CHUNK_CHARS);
        chunks.forEach((chunkText, chunkIdx) => {
          orderCounter += 1;
          const partIndex = chunkIdx + 1;
          const baseLessonId = `${moduleId}__${subtopicId}${chunks.length > 1 ? `__p${partIndex}` : ''}`;
          let lessonId = sanitizeFirestoreId(baseLessonId, `lesson-${orderCounter}`);
          if (usedLessonIds.has(lessonId)) {
            lessonId = sanitizeFirestoreId(`${lessonId}-${orderCounter}`, `lesson-${orderCounter}`);
          }
          usedLessonIds.add(lessonId);

          lessonDocs.push({
            id: lessonId,
            moduleId,
            moduleTitle,
            sourceFileName,
            topicId,
            topicTitle,
            subtopicId,
            subtopicTitle: chunks.length > 1 ? `${subtopicTitle} (Part ${partIndex})`.slice(0, 240) : subtopicTitle,
            content: chunkText,
            contentChars: chunkText.length,
            orderIndex: clampInt(orderCounter - 1, 0, 5000, orderCounter - 1),
            partIndex: clampInt(partIndex, 1, 100, 1),
            ownerUid: safeOwnerUid,
          });
        });
      });
    });
  });

  return { moduleDocs, lessonDocs };
}

export function shuffleArray<T>(items: ReadonlyArray<T>, randomFn: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function roundRobinAcrossModules(
  lessons: ReadonlyArray<CurriculumLessonRecord>,
  randomFn: () => number,
): CurriculumLessonRecord[] {
  const byModule = new Map<string, CurriculumLessonRecord[]>();
  for (const lesson of lessons) {
    const list = byModule.get(lesson.moduleId);
    if (list) {
      list.push(lesson);
    } else {
      byModule.set(lesson.moduleId, [lesson]);
    }
  }

  const moduleKeys = shuffleArray(Array.from(byModule.keys()), randomFn);
  const shuffledBuckets = new Map<string, CurriculumLessonRecord[]>();
  for (const key of moduleKeys) {
    shuffledBuckets.set(key, shuffleArray(byModule.get(key) ?? [], randomFn));
  }

  const interleaved: CurriculumLessonRecord[] = [];
  let addedInPass = true;
  while (addedInPass) {
    addedInPass = false;
    const passKeys = shuffleArray(moduleKeys, randomFn);
    for (const key of passKeys) {
      const bucket = shuffledBuckets.get(key);
      if (bucket && bucket.length > 0) {
        const next = bucket.shift();
        if (next) {
          interleaved.push(next);
          addedInPass = true;
        }
      }
    }
  }

  return interleaved;
}

/**
 * Selects a randomized, module-diversified, non-repetitive set of curriculum lessons
 * across all stored modules. Unused lessons are always prioritized before recycling.
 */
export function selectNonRepetitiveLessonsForTest(params: {
  lessons: ReadonlyArray<CurriculumLessonRecord>;
  questionCount: number;
  previouslyUsedLessonIds?: ReadonlyArray<string>;
  selectedModuleIds?: ReadonlyArray<string>;
  randomFn?: () => number;
}): {
  selectedLessons: CurriculumLessonRecord[];
  selectedModuleIds: string[];
  unusedCountInPool: number;
  recycledUsedLessons: boolean;
} {
  const randomFn = params.randomFn ?? Math.random;
  const moduleFilter =
    params.selectedModuleIds && params.selectedModuleIds.length > 0
      ? new Set(params.selectedModuleIds)
      : null;

  const pool = moduleFilter
    ? params.lessons.filter((l) => moduleFilter.has(l.moduleId))
    : [...params.lessons];

  if (pool.length === 0) {
    return {
      selectedLessons: [],
      selectedModuleIds: [],
      unusedCountInPool: 0,
      recycledUsedLessons: false,
    };
  }

  const usedSet = new Set(params.previouslyUsedLessonIds ?? []);
  const unused = pool.filter((l) => !usedSet.has(l.id));
  const used = pool.filter((l) => usedSet.has(l.id));

  const unusedTarget = Math.min(
    unused.length,
    Math.min(32, Math.max(4, Math.ceil(params.questionCount * 1.35))),
  );
  const desiredLessons =
    unused.length >= params.questionCount
      ? unusedTarget
      : Math.min(pool.length, Math.max(4, params.questionCount));

  const orderedUnused = roundRobinAcrossModules(unused, randomFn);
  const selectedLessons: CurriculumLessonRecord[] = orderedUnused.slice(0, desiredLessons);
  let recycledUsedLessons = false;

  if (selectedLessons.length < desiredLessons && used.length > 0) {
    recycledUsedLessons = true;
    const orderedUsed = roundRobinAcrossModules(used, randomFn);
    for (const candidate of orderedUsed) {
      if (selectedLessons.length >= desiredLessons) break;
      selectedLessons.push(candidate);
    }
  }

  const selectedModuleIds = Array.from(new Set(selectedLessons.map((l) => l.moduleId)));

  return {
    selectedLessons,
    selectedModuleIds,
    unusedCountInPool: unused.length,
    recycledUsedLessons,
  };
}

export function formatLessonsForAiPrompt(
  lessons: ReadonlyArray<CurriculumLessonRecord>,
  maxCharsPerLesson = 1350,
): string {
  return lessons
    .map((lesson, idx) => {
      const snippet = lesson.content.replace(/\n{3,}/g, '\n\n').trim().slice(0, maxCharsPerLesson);
      return [
        `[Excerpt ${idx + 1} | LessonID: ${lesson.id}]`,
        `Course: ${lesson.moduleTitle}`,
        `Topic: ${lesson.topicTitle} › ${lesson.subtopicTitle}`,
        snippet,
      ].join('\n');
    })
    .join('\n\n---\n\n');
}

export function collectAvoidDataFromHistory(
  historyRuns: ReadonlyArray<ModuleTestHistorySummary>,
): {
  usedLessonIds: string[];
  avoidQuestionStems: string[];
  avoidTitles: string[];
} {
  const lessonSet = new Set<string>();
  const stemSet = new Set<string>();
  const titleSet = new Set<string>();

  for (const run of historyRuns) {
    if (run.title?.trim()) {
      titleSet.add(run.title.trim());
    }
    for (const lid of run.sampledLessonIds ?? []) {
      if (lid.trim()) lessonSet.add(lid.trim());
    }
    for (const stem of run.questionStems ?? []) {
      if (stem.trim()) stemSet.add(stem.trim());
    }
  }

  return {
    usedLessonIds: Array.from(lessonSet),
    avoidQuestionStems: Array.from(stemSet),
    avoidTitles: Array.from(titleSet),
  };
}

export function buildModuleCoverageSummary(
  modulesCount: number,
  lessons: ReadonlyArray<CurriculumLessonRecord>,
  historyRuns: ReadonlyArray<ModuleTestHistorySummary>,
): ModuleCoverageStats {
  const totalLessons = lessons.length;
  const lessonIdSet = new Set(lessons.map((l) => l.id));
  const testedSet = new Set<string>();

  for (const run of historyRuns) {
    for (const lid of run.sampledLessonIds ?? []) {
      if (lessonIdSet.has(lid)) {
        testedSet.add(lid);
      }
    }
  }

  const testedLessonsCount = testedSet.size;
  const unusedLessonsCount = Math.max(0, totalLessons - testedLessonsCount);
  const totalSampledRefs = historyRuns.reduce(
    (sum, run) => sum + (run.sampledLessonIds?.length ?? 0),
    0,
  );
  const cycleNumber = totalLessons > 0 ? Math.floor(totalSampledRefs / totalLessons) + 1 : 1;

  return {
    totalModules: modulesCount,
    totalLessons,
    testedLessonsCount,
    unusedLessonsCount,
    totalGeneratedTests: historyRuns.length,
    cycleNumber,
  };
}
