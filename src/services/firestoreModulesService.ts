import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isFirebaseBootstrappedAdminEmail,
} from '../lib/firebase';
import type { AdminLearningModule, TestDifficulty } from '../types/medpilot';
import {
  buildModuleCoverageSummary,
  collectAvoidDataFromHistory,
  extractCurriculumStorageRecords,
  sanitizeFirestoreId,
  type CurriculumLessonRecord,
  type CurriculumModuleFirestorePayload,
  type ModuleCoverageStats,
  type ModuleTestHistorySummary,
} from '../utils/moduleQuestionSampler';

export const CURRICULUM_SEED_META_ID = 'seed_v1_13_modules';
export const CURRICULUM_SEED_VERSION = '2026-12-13-modules-v1';

export interface FirestoreCurriculumSnapshot {
  modules: CurriculumModuleFirestorePayload[];
  lessons: CurriculumLessonRecord[];
  historyRuns: ModuleTestHistorySummary[];
  coverage: ModuleCoverageStats;
  seededMeta: {
    seedVersion: string;
    moduleCount: number;
    lessonCount: number;
    updatedAt?: string | null;
  } | null;
}

export interface FirestoreModuleSyncResult {
  skipped: boolean;
  moduleCount: number;
  lessonCount: number;
  createdModules: number;
  updatedModules: number;
  createdLessons: number;
  updatedLessons: number;
}

function serializeTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

async function loadAllInitialSeedModules(): Promise<AdminLearningModule[]> {
  const [
    { createSeededPracticalPharmacyModule },
    { createSeededDifferentialDiagnosisModule },
    { createSeededClinicalSystemsCourses },
    { createSeededPharmacologyCourses },
  ] = await Promise.all([
    import('../utils/practicalPharmacyCourseSeed'),
    import('../utils/differentialDiagnosisCourseSeed'),
    import('../utils/clinicalSystemsCoursesSeed'),
    import('../utils/pharmacologyCoursesSeed'),
  ]);

  return [
    createSeededPracticalPharmacyModule(),
    createSeededDifferentialDiagnosisModule(),
    ...createSeededClinicalSystemsCourses(),
    ...createSeededPharmacologyCourses(),
  ];
}

export async function verifyCurrentFirebaseAdmin(): Promise<{
  isSignedIn: boolean;
  emailVerified: boolean;
  isAdmin: boolean;
  uid: string | null;
  email: string | null;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      isSignedIn: false,
      emailVerified: false,
      isAdmin: false,
      uid: null,
      email: null,
    };
  }

  if (!currentUser.emailVerified) {
    return {
      isSignedIn: true,
      emailVerified: false,
      isAdmin: false,
      uid: currentUser.uid,
      email: currentUser.email,
    };
  }

  if (isFirebaseBootstrappedAdminEmail(currentUser.email)) {
    return {
      isSignedIn: true,
      emailVerified: true,
      isAdmin: true,
      uid: currentUser.uid,
      email: currentUser.email,
    };
  }

  const adminPath = `admins/${currentUser.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', currentUser.uid));
    return {
      isSignedIn: true,
      emailVerified: true,
      isAdmin: snap.exists(),
      uid: currentUser.uid,
      email: currentUser.email,
    };
  } catch (error) {
    // Permission denied simply means the signed-in Google account is not in /admins
    const message = error instanceof Error ? error.message : String(error);
    if (/permission[- ]denied|missing or insufficient permissions/i.test(message)) {
      return {
        isSignedIn: true,
        emailVerified: true,
        isAdmin: false,
        uid: currentUser.uid,
        email: currentUser.email,
      };
    }
    handleFirestoreError(error, OperationType.GET, adminPath);
  }
}

export async function loadFirestoreCurriculumSnapshot(): Promise<FirestoreCurriculumSnapshot> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with your Firebase Admin Google account to access Firestore modules.');
  }

  let modules: CurriculumModuleFirestorePayload[] = [];
  let lessons: CurriculumLessonRecord[] = [];
  let historyRuns: ModuleTestHistorySummary[] = [];
  let seededMeta: FirestoreCurriculumSnapshot['seededMeta'] = null;

  const [metaSnap, modulesSnap, lessonsSnap, historySnap] = await Promise.all([
    getDoc(doc(db, 'curriculum_meta', CURRICULUM_SEED_META_ID)).catch((error) => {
      handleFirestoreError(error, OperationType.GET, `curriculum_meta/${CURRICULUM_SEED_META_ID}`);
    }),
    getDocs(
      query(collection(db, 'curriculum_modules'), orderBy('sortOrder', 'asc'), limit(100)),
    ).catch((error) => {
      handleFirestoreError(error, OperationType.LIST, 'curriculum_modules');
    }),
    getDocs(query(collection(db, 'curriculum_lessons'), limit(800))).catch((error) => {
      handleFirestoreError(error, OperationType.LIST, 'curriculum_lessons');
    }),
    getDocs(
      query(collection(db, 'module_test_history'), orderBy('createdAt', 'desc'), limit(50)),
    ).catch((error) => {
      handleFirestoreError(error, OperationType.LIST, 'module_test_history');
    }),
  ]);

  if (metaSnap.exists()) {
    const data = metaSnap.data() as Record<string, unknown>;
    seededMeta = {
      seedVersion: String(data.seedVersion ?? ''),
      moduleCount: Number(data.moduleCount ?? 0),
      lessonCount: Number(data.lessonCount ?? 0),
      updatedAt: serializeTimestamp(data.updatedAt),
    };
  }

  modules = modulesSnap.docs.map((d) => d.data() as CurriculumModuleFirestorePayload);
  lessons = lessonsSnap.docs.map((d) => d.data() as CurriculumLessonRecord);
  historyRuns = historySnap.docs.map((d) => {
    const row = d.data() as Record<string, unknown>;
    return {
      runId: String(row.runId ?? d.id),
      testId: String(row.testId ?? ''),
      title: String(row.title ?? ''),
      difficulty: (row.difficulty as TestDifficulty) || 'medium',
      questionCount: Number(row.questionCount ?? 0),
      sampledModuleIds: Array.isArray(row.sampledModuleIds)
        ? row.sampledModuleIds.map(String)
        : [],
      sampledLessonIds: Array.isArray(row.sampledLessonIds)
        ? row.sampledLessonIds.map(String)
        : [],
      questionStems: Array.isArray(row.questionStems) ? row.questionStems.map(String) : [],
      createdAt: serializeTimestamp(row.createdAt),
    };
  });

  const coverage = buildModuleCoverageSummary(modules.length, lessons, historyRuns);

  return {
    modules,
    lessons,
    historyRuns,
    coverage,
    seededMeta,
  };
}

export async function syncModulesToFirestore(options?: {
  force?: boolean;
  extraModules?: ReadonlyArray<AdminLearningModule>;
  onProgress?: (progress: { completed: number; total: number; phase: string }) => void;
}): Promise<FirestoreModuleSyncResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with your Firebase Admin Google account before syncing modules.');
  }

  const metaRef = doc(db, 'curriculum_meta', CURRICULUM_SEED_META_ID);
  let metaExists = false;
  try {
    const metaSnap = await getDoc(metaRef);
    metaExists = metaSnap.exists();
    if (!options?.force && metaExists) {
      const data = metaSnap.data() as Record<string, unknown>;
      if (
        data.seedVersion === CURRICULUM_SEED_VERSION &&
        Number(data.moduleCount ?? 0) >= 13 &&
        Number(data.lessonCount ?? 0) >= 400
      ) {
        return {
          skipped: true,
          moduleCount: Number(data.moduleCount ?? 0),
          lessonCount: Number(data.lessonCount ?? 0),
          createdModules: 0,
          updatedModules: 0,
          createdLessons: 0,
          updatedLessons: 0,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `curriculum_meta/${CURRICULUM_SEED_META_ID}`);
  }

  const initialSeeds = await loadAllInitialSeedModules();
  const byId = new Map<string, AdminLearningModule>();
  for (const mod of initialSeeds) {
    byId.set(mod.id, mod);
  }
  for (const extra of options?.extraModules ?? []) {
    if (extra.id && Array.isArray(extra.topics) && extra.topics.length > 0 && !byId.has(extra.id)) {
      byId.set(extra.id, extra);
    }
  }

  const allModules = Array.from(byId.values());
  const { moduleDocs, lessonDocs } = extractCurriculumStorageRecords(allModules, currentUser.uid);

  const totalOps = moduleDocs.length + lessonDocs.length + 1;
  let completedOps = 0;
  options?.onProgress?.({ completed: 0, total: totalOps, phase: 'Checking existing Firestore records' });

  // Read existing doc IDs so updates preserve immutable ownerUid & createdAt
  const existingModuleIds = new Set<string>();
  const existingLessonIds = new Set<string>();

  try {
    const modSnap = await getDocs(query(collection(db, 'curriculum_modules'), limit(150)));
    modSnap.docs.forEach((d) => existingModuleIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'curriculum_modules');
  }

  try {
    const lessonSnap = await getDocs(query(collection(db, 'curriculum_lessons'), limit(1000)));
    lessonSnap.docs.forEach((d) => existingLessonIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'curriculum_lessons');
  }

  // Phase 1: Write parent curriculum_modules in bounded batches (must commit before lessons)
  let createdModules = 0;
  let updatedModules = 0;
  const BATCH_LIMIT = 350;

  for (let i = 0; i < moduleDocs.length; i += BATCH_LIMIT) {
    const slice = moduleDocs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const mod of slice) {
      const ref = doc(db, 'curriculum_modules', mod.id);
      if (existingModuleIds.has(mod.id)) {
        updatedModules += 1;
        batch.update(ref, {
          title: mod.title,
          description: mod.description,
          sourceFileName: mod.sourceFileName,
          difficulty: mod.difficulty,
          isPaid: mod.isPaid,
          creditCost: mod.creditCost,
          isPublished: mod.isPublished,
          sortOrder: mod.sortOrder,
          topicCount: mod.topicCount,
          subtopicCount: mod.subtopicCount,
          quizQuestionCount: mod.quizQuestionCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        createdModules += 1;
        batch.set(ref, {
          ...mod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      completedOps += slice.length;
      options?.onProgress?.({
        completed: completedOps,
        total: totalOps,
        phase: `Stored ${moduleDocs.length} modules`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'curriculum_modules');
    }
  }

  // Phase 2: Write child curriculum_lessons in bounded batches
  let createdLessons = 0;
  let updatedLessons = 0;

  for (let i = 0; i < lessonDocs.length; i += BATCH_LIMIT) {
    const slice = lessonDocs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const lesson of slice) {
      const ref = doc(db, 'curriculum_lessons', lesson.id);
      if (existingLessonIds.has(lesson.id)) {
        updatedLessons += 1;
        batch.update(ref, {
          moduleTitle: lesson.moduleTitle,
          sourceFileName: lesson.sourceFileName,
          topicId: lesson.topicId,
          topicTitle: lesson.topicTitle,
          subtopicId: lesson.subtopicId,
          subtopicTitle: lesson.subtopicTitle,
          content: lesson.content,
          contentChars: lesson.contentChars,
          orderIndex: lesson.orderIndex,
          partIndex: lesson.partIndex,
          updatedAt: serverTimestamp(),
        });
      } else {
        createdLessons += 1;
        batch.set(ref, {
          ...lesson,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      completedOps += slice.length;
      options?.onProgress?.({
        completed: completedOps,
        total: totalOps,
        phase: `Stored ${Math.min(lessonDocs.length, i + slice.length)}/${lessonDocs.length} lessons`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'curriculum_lessons');
    }
  }

  // Phase 3: Write / update curriculum_meta sentinel
  try {
    if (metaExists) {
      await updateDoc(metaRef, {
        seedVersion: CURRICULUM_SEED_VERSION,
        moduleCount: moduleDocs.length,
        lessonCount: lessonDocs.length,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(metaRef, {
        id: CURRICULUM_SEED_META_ID,
        seedVersion: CURRICULUM_SEED_VERSION,
        moduleCount: moduleDocs.length,
        lessonCount: lessonDocs.length,
        ownerUid: sanitizeFirestoreId(currentUser.uid, 'admin'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `curriculum_meta/${CURRICULUM_SEED_META_ID}`);
  }

  options?.onProgress?.({
    completed: totalOps,
    total: totalOps,
    phase: 'Sync complete',
  });

  return {
    skipped: false,
    moduleCount: moduleDocs.length,
    lessonCount: lessonDocs.length,
    createdModules,
    updatedModules,
    createdLessons,
    updatedLessons,
  };
}

export async function upsertSingleModuleToFirestore(mod: AdminLearningModule): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const { moduleDocs, lessonDocs } = extractCurriculumStorageRecords([mod], currentUser.uid);
  const targetMod = moduleDocs[0];
  if (!targetMod) return;

  const modRef = doc(db, 'curriculum_modules', targetMod.id);
  try {
    const existingSnap = await getDoc(modRef);
    if (existingSnap.exists()) {
      await updateDoc(modRef, {
        title: targetMod.title,
        description: targetMod.description,
        sourceFileName: targetMod.sourceFileName,
        difficulty: targetMod.difficulty,
        isPaid: targetMod.isPaid,
        creditCost: targetMod.creditCost,
        isPublished: targetMod.isPublished,
        sortOrder: targetMod.sortOrder,
        topicCount: targetMod.topicCount,
        subtopicCount: targetMod.subtopicCount,
        quizQuestionCount: targetMod.quizQuestionCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(modRef, {
        ...targetMod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `curriculum_modules/${targetMod.id}`);
  }

  for (let i = 0; i < lessonDocs.length; i += 350) {
    const slice = lessonDocs.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const lesson of slice) {
      const ref = doc(db, 'curriculum_lessons', lesson.id);
      const existingLesson = await getDoc(ref).catch(() => null);
      if (existingLesson?.exists()) {
        batch.update(ref, {
          moduleTitle: lesson.moduleTitle,
          sourceFileName: lesson.sourceFileName,
          topicId: lesson.topicId,
          topicTitle: lesson.topicTitle,
          subtopicId: lesson.subtopicId,
          subtopicTitle: lesson.subtopicTitle,
          content: lesson.content,
          contentChars: lesson.contentChars,
          orderIndex: lesson.orderIndex,
          partIndex: lesson.partIndex,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...lesson,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'curriculum_lessons');
    }
  }
}

export async function recordModuleTestGenerationRun(params: {
  testId: string;
  title: string;
  difficulty: TestDifficulty;
  questionCount: number;
  isPaid: boolean;
  creditCost: number;
  isTimed: boolean;
  timeLimitMinutes: number | null;
  sampledModuleIds: ReadonlyArray<string>;
  sampledLessonIds: ReadonlyArray<string>;
  questionStems: ReadonlyArray<string>;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Firebase Admin authentication is required to log generation history.');
  }

  const runId = sanitizeFirestoreId(
    `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    'run',
  );
  const ref = doc(db, 'module_test_history', runId);

  const boundedModules = params.sampledModuleIds
    .map((id) => sanitizeFirestoreId(id, 'mod'))
    .slice(0, 30);
  const boundedLessons = params.sampledLessonIds
    .map((id) => sanitizeFirestoreId(id, 'lesson'))
    .slice(0, 100);
  const boundedStems = params.questionStems
    .map((stem) => stem.replace(/\s+/g, ' ').trim().slice(0, 480))
    .filter(Boolean)
    .slice(0, 100);

  try {
    await setDoc(ref, {
      runId,
      testId: String(params.testId || runId).trim().slice(0, 128),
      title: String(params.title || 'Module Bank Assessment').trim().slice(0, 240),
      difficulty: params.difficulty,
      questionCount: Math.max(1, Math.min(100, Math.round(params.questionCount))),
      isPaid: Boolean(params.isPaid),
      creditCost: params.isPaid ? Math.max(0, Math.min(500, Math.round(params.creditCost))) : 0,
      isTimed: Boolean(params.isTimed),
      timeLimitMinutes:
        params.isTimed && typeof params.timeLimitMinutes === 'number' && params.timeLimitMinutes > 0
          ? Math.max(1, Math.min(600, Math.round(params.timeLimitMinutes)))
          : 0,
      sampledModuleIds: boundedModules,
      sampledLessonIds: boundedLessons,
      questionStems: boundedStems,
      ownerUid: sanitizeFirestoreId(currentUser.uid, 'admin'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return runId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `module_test_history/${runId}`);
  }
}

export { collectAvoidDataFromHistory };
