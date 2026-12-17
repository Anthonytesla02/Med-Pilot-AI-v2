import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Database,
  ExternalLink,
  Eye,
  ListChecks,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import {
  collectAvoidDataFromHistory,
  recordModuleTestGenerationRun,
  type FirestoreCurriculumSnapshot,
} from '../../services/firestoreModulesService';
import type {
  AdminGenerationJob,
  AdminGenerationProgressEvent,
  AdminGenerationTopic,
  AdminLearningModule,
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  TestDifficulty,
  TestGenerationMode,
} from '../../types/medpilot';
import {
  buildInspirationContext,
  findMatchingPracticeTest,
  normalizeGeneratedTestDraft,
  type GeneratedTestDraft,
} from '../../utils/aiTestGenerator';
import {
  buildAdminTestGeneratePayload,
  clampLovableTestTimeLimit,
  classifyAdminTestGenerationError,
  computeMixedTopicsEstimate,
  findRecoverableGenerationJob,
  formatAdminGenerationJobTitle,
  validateLovableTestGenerationParams,
} from '../../utils/lovableBackendUpdates';
import { selectNonRepetitiveLessonsForTest } from '../../utils/moduleQuestionSampler';
import {
  TEST_DIFFICULTY_OPTIONS,
  calculatePracticeTestCreditCost,
  formatTestDifficultyLabel,
  resolveEffectiveTestCreditCost,
} from '../../utils/testPricing';
import { FirestoreModuleBankPanel } from './FirestoreModuleBankPanel';

interface AiTestGeneratorSectionProps {
  testsList: AdminPracticeTest[];
  modulesList?: ReadonlyArray<AdminLearningModule>;
  onTestsChange: (nextTests: AdminPracticeTest[]) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

export function AiTestGeneratorSection({
  testsList,
  modulesList = [],
  onTestsChange,
  onNotice,
  onError,
}: AiTestGeneratorSectionProps) {
  // Generator mode & configuration state
  const [generatorMode, setGeneratorMode] = useState<'lovableSse' | 'customDraft' | 'firestoreModules'>('lovableSse');
  const [firestoreSnapshot, setFirestoreSnapshot] = useState<FirestoreCurriculumSnapshot | null>(null);
  const [firestoreRefreshKey, setFirestoreRefreshKey] = useState(0);
  const [selectedFirestoreModuleIds, setSelectedFirestoreModuleIds] = useState<string[]>([]);
  const [testCoverageMode, setTestCoverageMode] = useState<TestGenerationMode>('topic');
  const [selectedCatalogTopic, setSelectedCatalogTopic] = useState('');
  const [topicFocus, setTopicFocus] = useState('');
  const [questionCountInput, setQuestionCountInput] = useState('10');
  const [difficulty, setDifficulty] = useState<TestDifficulty>('medium');
  const [isPaid, setIsPaid] = useState(false);
  const [customCreditsInput, setCustomCreditsInput] = useState('');
  const [isTimed, setIsTimed] = useState(false);
  const [timeLimitInput, setTimeLimitInput] = useState('30');
  const [autoPublishToPool, setAutoPublishToPool] = useState(true);

  // Catalog topics from admin.generation.topics
  const [catalogTopics, setCatalogTopics] = useState<AdminGenerationTopic[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [maxMixedTopics, setMaxMixedTopics] = useState(6);

  // Generation, SSE & staging review state
  const [generating, setGenerating] = useState(false);
  const [sseProgress, setSseProgress] = useState<AdminGenerationProgressEvent | null>(null);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);
  const [retryableStreamState, setRetryableStreamState] = useState<{
    idempotencyKey: string;
    payload: ReturnType<typeof buildAdminTestGeneratePayload>;
  } | null>(null);
  const [jobs, setJobs] = useState<AdminGenerationJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [publishingAction, setPublishingAction] = useState<'publish' | 'draft' | null>(null);
  const [draft, setDraft] = useState<GeneratedTestDraft | null>(null);
  const [showReviewQuestions, setShowReviewQuestions] = useState(true);
  const [rejectedTitles, setRejectedTitles] = useState<string[]>([]);
  const [rejectedStems, setRejectedStems] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState('');
  const [publishedConfirmation, setPublishedConfirmation] = useState<{
    testId: string;
    title: string;
    isPublished: boolean;
    questionCount: number;
    isPaid: boolean;
    creditCost: number;
    generationMode?: TestGenerationMode | string;
    topic?: string;
    topics?: string[];
  } | null>(null);

  const loadGenerationTopics = async () => {
    setTopicsLoading(true);
    setTopicsError(null);
    try {
      const res = await medPilotApi.adminListGenerationTopics();
      setCatalogTopics(res.topics);
      if (typeof res.maxMixedTopics === 'number' && res.maxMixedTopics >= 1) {
        setMaxMixedTopics(res.maxMixedTopics);
      }
    } catch (err) {
      setTopicsError(
        err instanceof Error ? err.message : 'Could not load STG topic catalog.',
      );
    } finally {
      setTopicsLoading(false);
    }
  };

  useEffect(() => {
    void loadGenerationTopics();
  }, []);

  const parsedQuestionCount = useMemo(() => {
    const num = Number(questionCountInput);
    if (!Number.isFinite(num) || num < 1) return 10;
    return Math.min(75, Math.round(num));
  }, [questionCountInput]);

  const parsedSseQuestionCount = useMemo(() => {
    const num = Number(questionCountInput);
    const min = testCoverageMode === 'mixed' ? 2 : 1;
    if (!Number.isFinite(num)) return 10;
    return Math.max(min, Math.min(20, Math.round(num)));
  }, [questionCountInput, testCoverageMode]);

  const estimatedMixedTopicsCount = useMemo(
    () => computeMixedTopicsEstimate(parsedSseQuestionCount, maxMixedTopics),
    [parsedSseQuestionCount, maxMixedTopics],
  );

  const suggestedCredits = useMemo(
    () => calculatePracticeTestCreditCost(parsedQuestionCount, difficulty),
    [parsedQuestionCount, difficulty],
  );

  const resolvedConfigCredits = useMemo(() => {
    if (!isPaid) return 0;
    const raw = Number(customCreditsInput);
    if (customCreditsInput.trim() !== '' && Number.isFinite(raw) && raw > 0) {
      return Math.max(1, Math.round(raw));
    }
    return suggestedCredits;
  }, [isPaid, customCreditsInput, suggestedCredits]);

  const parsedTimeLimit = useMemo(() => {
    if (!isTimed) return null;
    const num = Number(timeLimitInput);
    if (Number.isFinite(num) && num > 0) return Math.round(num);
    return 30;
  }, [isTimed, timeLimitInput]);

  const handleSelectCoverageMode = (nextMode: TestGenerationMode) => {
    if (generating || publishingAction !== null) return;
    setTestCoverageMode(nextMode);
    setLocalError(null);
    setLastErrorCode('');
    setRetryableStreamState(null);
    if (nextMode === 'mixed') {
      setSelectedCatalogTopic('');
      if (generatorMode === 'lovableSse') {
        const currentCount = Number(questionCountInput);
        if (!Number.isFinite(currentCount) || currentCount < 2) {
          setQuestionCountInput('2');
        }
      }
    }
  };

  const hydrateInspirationTests = async (): Promise<AdminPracticeTest[]> => {
    const testsWithQuestions = testsList.filter((t) => t.questions.length > 0);
    if (testsWithQuestions.length >= 2 || testsList.length === 0) {
      return testsList;
    }

    const candidates = testsList
      .filter((t) => t.questions.length === 0 && t.questionCount > 0 && !t.isPaid)
      .slice(0, 2);
    if (candidates.length === 0) {
      return testsList;
    }

    const fetchedMap = new Map<string, AdminPracticeTestQuestion[]>();
    const hydratePromise = Promise.all(
      candidates.map(async (candidate) => {
        try {
          const attempt = await medPilotApi.startTestAttempt(candidate.id);
          if (attempt.questions.length > 0) {
            fetchedMap.set(
              candidate.id,
              attempt.questions.map((q, idx) => ({
                id: q.id,
                questionNumber: idx + 1,
                question: q.question,
                options: [...q.options],
                correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : null,
                ...(q.explanation ? { explanation: q.explanation } : {}),
              })),
            );
          }
        } catch {
          // Ignore secondary inspiration fetch error
        }
      }),
    );

    await Promise.race([
      hydratePromise,
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);

    if (fetchedMap.size === 0) return testsList;
    return testsList.map((t) => {
      const hydrated = fetchedMap.get(t.id);
      return hydrated ? { ...t, questions: hydrated } : t;
    });
  };

  const refreshTestJobs = async () => {
    setLoadingJobs(true);
    try {
      const res = await medPilotApi.adminListGenerationJobs(20, 0);
      const testJobs = res.jobs.filter(
        (j) => j.action.includes('tests') || (!j.action && !j.result?.poolCaseId),
      );
      setJobs(testJobs);
      const match = findRecoverableGenerationJob(res.jobs, lastIdempotencyKey);
      if (match?.status === 'completed' && match.result?.testId) {
        const refreshed = await medPilotApi.adminListTests().catch(() => null);
        if (refreshed) {
          onTestsChange(refreshed.tests);
        }
        onNotice(
          `Recovered completed test job "${match.result.title || match.result.testId}". Tests list refreshed.`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check test generation jobs.';
      setLocalError(msg);
      setLastErrorCode('');
      onError(msg);
    } finally {
      setLoadingJobs(false);
    }
  };

  const runLovableSseTestGeneration = async (
    replay?: {
      idempotencyKey: string;
      payload: ReturnType<typeof buildAdminTestGeneratePayload>;
    },
    overrideCoverageMode?: TestGenerationMode,
  ) => {
    const effectiveCoverageMode = overrideCoverageMode ?? testCoverageMode;
    const rawCount = Number(questionCountInput);
    const rawMinutes = isTimed ? Number(timeLimitInput) : null;

    if (!replay) {
      const validationError = validateLovableTestGenerationParams({
        generationMode: effectiveCoverageMode,
        questionCount: rawCount,
        isTimed,
        timeLimitMinutes: rawMinutes,
      });
      if (validationError) {
        setLocalError(validationError);
        setLastErrorCode('');
        onError(validationError);
        return;
      }
    }

    const requestPayload =
      replay?.payload ??
      buildAdminTestGeneratePayload({
        generationMode: effectiveCoverageMode,
        topic: effectiveCoverageMode === 'topic' ? selectedCatalogTopic : undefined,
        difficulty,
        questionCount: rawCount,
        isPaid,
        isTimed,
        ...(isTimed
          ? { timeLimitMinutes: clampLovableTestTimeLimit(rawMinutes || 30) }
          : {}),
      });

    let activeKey = replay?.idempotencyKey || '';

    setLocalError(null);
    setLastErrorCode('');
    setPublishedConfirmation(null);
    setSseProgress(null);
    setGenerating(true);

    try {
      const done = await medPilotApi.adminGeneratePoolTestSse(requestPayload, {
        ...(replay?.idempotencyKey ? { idempotencyKey: replay.idempotencyKey } : {}),
        onIdempotencyKey: (key) => {
          activeKey = key;
          setLastIdempotencyKey(key);
        },
        onProgress: (evt) => setSseProgress(evt),
      });

      setRetryableStreamState(null);

      const refreshed = await medPilotApi.adminListTests().catch(() => null);
      if (refreshed) {
        onTestsChange(refreshed.tests);
      }

      const generatedTitle = done.result.title || done.result.topic || 'Generated Practice Test';
      const generatedId = done.result.testId || '';
      const generatedCount = done.result.questionCount ?? requestPayload.questionCount;
      const generatedCredits = done.result.creditCost ?? (requestPayload.isPaid ? resolvedConfigCredits : 0);
      const resultMode = done.result.generationMode || requestPayload.generationMode;
      const resultTopic = done.result.topic || requestPayload.topic;
      const resultTopics = done.result.topics;

      if (generatedId) {
        setPublishedConfirmation({
          testId: generatedId,
          title: generatedTitle,
          isPublished: true,
          questionCount: generatedCount,
          isPaid: requestPayload.isPaid,
          creditCost: generatedCredits,
          generationMode: resultMode,
          topic: resultTopic,
          topics: resultTopics,
        });
        void medPilotApi
          .publishReleaseNotice({
            kind: 'test',
            itemId: generatedId,
            title: generatedTitle,
            topic:
              resultMode === 'mixed'
                ? 'Mixed Ghana STG Topics'
                : resultTopic || null,
            difficulty: requestPayload.difficulty,
            questionCount: generatedCount,
            isPaid: requestPayload.isPaid,
            creditCost: generatedCredits,
          })
          .catch(() => undefined);
      }

      void refreshTestJobs().catch(() => undefined);
      const coverageSummary =
        resultMode === 'mixed'
          ? `Mixed STG topics${resultTopics && resultTopics.length > 0 ? ` (${resultTopics.length} topics)` : ''}`
          : resultTopic || 'Weighted STG topic';
      onNotice(
        `Generated & published "${generatedTitle}" (${generatedCount} questions · ${coverageSummary}${requestPayload.isPaid ? ` · ${generatedCredits} credits` : ' · Free'}).`,
      );
    } catch (err) {
      void refreshTestJobs().catch(() => undefined);
      const errStatus =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : undefined;
      const errCode =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const isStreamInterrupted =
        errCode === 'GENERATION_STREAM_DISCONNECTED' ||
        errCode === 'GENERATION_INCOMPLETE' ||
        errCode === 'GENERATION_ABORTED' ||
        errStatus === 0;

      if (isStreamInterrupted && activeKey) {
        setRetryableStreamState({
          idempotencyKey: activeKey,
          payload: requestPayload,
        });
      } else {
        setRetryableStreamState(null);
      }

      const msg =
        err instanceof Error
          ? err.message
          : 'Lovable AI test generation stream interrupted. Check Generation Jobs below before retrying.';
      setLastErrorCode(errCode);
      setLocalError(msg);
      onError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const runGeneration = async (options?: { excludeCurrentDraft?: boolean }) => {
    if (generatorMode === 'lovableSse') {
      setRetryableStreamState(null);
      await runLovableSseTestGeneration();
      return;
    }
    const rawCount = Number(questionCountInput);
    if (!Number.isFinite(rawCount) || rawCount < 3 || rawCount > 75) {
      const msg = 'Set the number of questions between 3 and 75.';
      setLocalError(msg);
      onError(msg);
      return;
    }

    const nextRejectedTitles = [...rejectedTitles];
    const nextRejectedStems = [...rejectedStems];

    if (options?.excludeCurrentDraft && draft) {
      if (draft.title.trim()) {
        nextRejectedTitles.push(draft.title.trim());
      }
      for (const q of draft.questions) {
        if (q.question.trim()) {
          nextRejectedStems.push(q.question.trim());
        }
      }
      setRejectedTitles(nextRejectedTitles.slice(-40));
      setRejectedStems(nextRejectedStems.slice(-100));
    }

    setLocalError(null);
    setPublishedConfirmation(null);
    setGenerating(true);
    try {
      if (generatorMode === 'firestoreModules') {
        if (!firestoreSnapshot || firestoreSnapshot.lessons.length === 0) {
          throw new Error(
            'Connect your verified Google Admin account and click "Sync 13 Modules to Firestore" first so the AI can sample randomized lessons.',
          );
        }

        const historyAvoid = collectAvoidDataFromHistory(firestoreSnapshot.historyRuns);
        const enrichedTests = await hydrateInspirationTests();
        const inspiration = buildInspirationContext(enrichedTests, {
          extraAvoidTitles: [...nextRejectedTitles, ...historyAvoid.avoidTitles],
          extraAvoidQuestions: [...nextRejectedStems, ...historyAvoid.avoidQuestionStems],
          maxSampleStems: 140,
        });

        const { selectedLessons, selectedModuleIds } = selectNonRepetitiveLessonsForTest({
          lessons: firestoreSnapshot.lessons,
          questionCount: parsedQuestionCount,
          previouslyUsedLessonIds: historyAvoid.usedLessonIds,
          ...(selectedFirestoreModuleIds.length > 0
            ? { selectedModuleIds: selectedFirestoreModuleIds }
            : {}),
        });

        if (selectedLessons.length === 0) {
          throw new Error(
            'No matching module lessons found in the selected Firestore scope. Try selecting All Stored Modules or re-syncing.',
          );
        }

        const variationSeed = `fs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const generated = await medPilotApi.generateTestFromFirestoreModules({
          questionCount: parsedQuestionCount,
          difficulty,
          sampledLessons: selectedLessons.map((lesson) => ({
            id: lesson.id,
            moduleId: lesson.moduleId,
            moduleTitle: lesson.moduleTitle,
            topicTitle: lesson.topicTitle,
            subtopicTitle: lesson.subtopicTitle,
            content: lesson.content,
          })),
          avoidTitles: inspiration.avoidTitles,
          avoidQuestionStems: inspiration.avoidQuestionStems,
          variationSeed,
        });

        const stagedDraft: GeneratedTestDraft = {
          ...normalizeGeneratedTestDraft(generated, {
            questionCount: parsedQuestionCount,
            difficulty,
            isPaid,
            explicitCreditCost: isPaid ? resolvedConfigCredits : 0,
            isTimed,
            timeLimitMinutes: parsedTimeLimit,
            avoidTitles: inspiration.avoidTitles,
            avoidQuestionStems: inspiration.avoidQuestionStems,
            sourceInspirationCount: selectedModuleIds.length,
          }),
          sourceType: 'firestoreModules',
          sampledModuleIds: selectedModuleIds,
          sampledLessonIds: generated.sampledLessonIds.length
            ? generated.sampledLessonIds
            : selectedLessons.map((l) => l.id),
        };

        if (autoPublishToPool) {
          setDraft(stagedDraft);
          await persistTestToPool(stagedDraft, true);
        } else {
          setDraft(stagedDraft);
          setShowReviewQuestions(true);
          onNotice(
            `Generated "${stagedDraft.title}" (${stagedDraft.questions.length} non-repetitive MCQs across ${selectedModuleIds.length} Firestore modules). Click Approve & Publish to add it to the Tests pool.`,
          );
        }
        return;
      }

      const enrichedTests = await hydrateInspirationTests();
      const inspiration = buildInspirationContext(enrichedTests, {
        extraAvoidTitles: nextRejectedTitles,
        extraAvoidQuestions: nextRejectedStems,
      });

      const variationSeed = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const effectiveTopicFocus = testCoverageMode === 'topic' ? topicFocus.trim() : '';
      const generated = await medPilotApi.generatePracticeTest({
        questionCount: parsedQuestionCount,
        difficulty,
        ...(effectiveTopicFocus ? { topicFocus: effectiveTopicFocus } : {}),
        inspirationSummary: inspiration.inspirationSummary,
        avoidTitles: inspiration.avoidTitles,
        avoidQuestionStems: inspiration.avoidQuestionStems,
        variationSeed,
      });

      const stagedDraft = normalizeGeneratedTestDraft(generated, {
        questionCount: parsedQuestionCount,
        difficulty,
        isPaid,
        explicitCreditCost: isPaid ? resolvedConfigCredits : 0,
        isTimed,
        timeLimitMinutes: parsedTimeLimit,
        avoidTitles: inspiration.avoidTitles,
        avoidQuestionStems: inspiration.avoidQuestionStems,
        sourceInspirationCount: inspiration.inspiredCount,
      });

      if (autoPublishToPool) {
        setDraft(stagedDraft);
        await persistTestToPool(stagedDraft, true);
      } else {
        setDraft(stagedDraft);
        setShowReviewQuestions(true);
        onNotice(
          `Generated "${stagedDraft.title}" (${stagedDraft.questions.length} unique questions via Lovable STG KB). Click Approve & Publish to add it to the Tests pool.`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate practice test.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateDraftQuestion = (
    qId: string,
    updater: (curr: AdminPracticeTestQuestion) => AdminPracticeTestQuestion,
  ) => {
    setDraft((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        questions: prev.questions.map((q) => (q.id === qId ? updater(q) : q)),
      };
    });
  };

  const persistTestToPool = async (
    targetDraft: GeneratedTestDraft,
    publishImmediately: boolean,
  ) => {
    if (!targetDraft || targetDraft.questions.length === 0) return;

    const cleanTitle = targetDraft.title.trim();
    if (!cleanTitle) {
      const msg = 'Provide a test title before saving.';
      setLocalError(msg);
      onError(msg);
      return;
    }

    const unansweredCount = targetDraft.questions.filter((q) => q.correctIndex === null).length;
    if (unansweredCount > 0) {
      const msg = `Set an answer key for all questions (${unansweredCount} missing).`;
      setLocalError(msg);
      onError(msg);
      return;
    }

    setLocalError(null);
    setPublishingAction(publishImmediately ? 'publish' : 'draft');
    try {
      const effectiveCredits = targetDraft.isPaid
        ? resolveEffectiveTestCreditCost({
            isPaid: true,
            explicitCreditCost: targetDraft.creditCost,
            questionCount: targetDraft.questions.length,
            difficulty: targetDraft.difficulty,
          })
        : 0;

      const slug =
        cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48) || 'ai-practice-test';

      const res = await medPilotApi.adminUploadTest({
        title: cleanTitle,
        description: targetDraft.description.trim(),
        sourceFileName: `${slug}.md`,
        difficulty: targetDraft.difficulty,
        isPaid: targetDraft.isPaid,
        creditCost: effectiveCredits,
        isTimed: targetDraft.isTimed,
        timeLimitMinutes: targetDraft.isTimed ? targetDraft.timeLimitMinutes ?? 35 : null,
        isPublished: publishImmediately,
        questions: targetDraft.questions,
      });

      const uploadedId = res.test.id.trim();
      if (!uploadedId) {
        throw new Error(
          'Backend accepted the upload request but did not return a saved test ID. Your generated draft has been preserved.',
        );
      }

      let refreshed = await medPilotApi.adminListTests();
      let confirmedInAdmin = findMatchingPracticeTest(refreshed.tests, {
        id: uploadedId,
        title: cleanTitle,
      });

      if (!confirmedInAdmin) {
        throw new Error(
          `The backend did not persist "${cleanTitle}" in the practice tests library (admin.tests.list). Your generated draft is preserved so you can retry.`,
        );
      }

      let confirmedId = confirmedInAdmin.id || uploadedId;

      if (publishImmediately) {
        let publicList = await medPilotApi.listTests().catch(() => ({ tests: [] }));
        let confirmedInPublic = findMatchingPracticeTest(publicList.tests, {
          id: confirmedId,
          title: cleanTitle,
        });

        if (!confirmedInPublic) {
          await medPilotApi
            .adminUpdateTest({
              testId: confirmedId,
              difficulty: targetDraft.difficulty,
              isPaid: targetDraft.isPaid,
              creditCost: effectiveCredits,
              isTimed: targetDraft.isTimed,
              timeLimitMinutes: targetDraft.isTimed ? targetDraft.timeLimitMinutes ?? 35 : null,
              isPublished: true,
            })
            .catch(() => undefined);

          refreshed = await medPilotApi.adminListTests();
          confirmedInAdmin =
            findMatchingPracticeTest(refreshed.tests, {
              id: confirmedId,
              title: cleanTitle,
            }) ?? confirmedInAdmin;
          confirmedId = confirmedInAdmin.id || confirmedId;

          publicList = await medPilotApi.listTests().catch(() => ({ tests: [] }));
          confirmedInPublic = findMatchingPracticeTest(publicList.tests, {
            id: confirmedId,
            title: cleanTitle,
          });
        }

        if (!confirmedInPublic) {
          onTestsChange(refreshed.tests);
          throw new Error(
            `"${cleanTitle}" was saved in the admin library, but the backend has not published it to learner Tests yet. Try toggling Publish in the Saved Practice Tests Library below.`,
          );
        }

        void medPilotApi
          .publishReleaseNotice({
            kind: 'test',
            itemId: confirmedId,
            title: cleanTitle,
            description: targetDraft.description.trim() || null,
            difficulty: targetDraft.difficulty,
            questionCount: confirmedInAdmin.questionCount || targetDraft.questions.length,
            isPaid: targetDraft.isPaid,
            creditCost: effectiveCredits,
          })
          .catch(() => undefined);
      }

      const savedTest: AdminPracticeTest = {
        ...confirmedInAdmin,
        id: confirmedId,
        ...(confirmedInAdmin.questions.length === 0
          ? { questions: targetDraft.questions, questionCount: targetDraft.questions.length }
          : {}),
        isPublished: publishImmediately,
        isPaid: targetDraft.isPaid,
        creditCost: effectiveCredits,
        difficulty: targetDraft.difficulty,
        isTimed: targetDraft.isTimed,
        timeLimitMinutes: targetDraft.isTimed ? targetDraft.timeLimitMinutes ?? 35 : null,
      };

      if (targetDraft.sourceType === 'firestoreModules') {
        await recordModuleTestGenerationRun({
          testId: savedTest.id,
          title: savedTest.title,
          difficulty: savedTest.difficulty,
          questionCount: savedTest.questionCount,
          isPaid: savedTest.isPaid,
          creditCost: savedTest.creditCost,
          isTimed: savedTest.isTimed,
          timeLimitMinutes: savedTest.timeLimitMinutes,
          sampledModuleIds: targetDraft.sampledModuleIds ?? [],
          sampledLessonIds: targetDraft.sampledLessonIds ?? [],
          questionStems: targetDraft.questions.map((q) => q.question),
        }).catch(() => undefined);
        setFirestoreRefreshKey((k) => k + 1);
      }

      onTestsChange(
        refreshed.tests.map((item) => (item.id === confirmedId ? savedTest : item)),
      );

      setPublishedConfirmation({
        testId: savedTest.id,
        title: savedTest.title,
        isPublished: publishImmediately,
        questionCount: savedTest.questionCount,
        isPaid: savedTest.isPaid,
        creditCost: savedTest.creditCost,
        ...(targetDraft.sourceType === 'firestoreModules'
          ? { topic: `Firestore Modules (${targetDraft.sampledModuleIds?.length ?? 1} courses)` }
          : {}),
      });

      onNotice(
        `${publishImmediately ? 'Generated & added to Tests pool:' : 'Saved as draft'} "${savedTest.title}" (${savedTest.questionCount} questions${savedTest.isPaid ? ` · ${savedTest.creditCost} credits` : ' · Free'}).`,
      );
      setDraft(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save generated test to the database.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setPublishingAction(null);
    }
  };

  const handleApproveAndSave = async (publishImmediately: boolean) => {
    if (!draft) return;
    await persistTestToPool(draft, publishImmediately);
  };

  const isBusy = generating || publishingAction !== null;

  return (
    <section
      aria-labelledby="ai-test-generator-heading"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <h2
            id="ai-test-generator-heading"
            className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <span>Lovable AI + STG Practice Test Generator</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Generates non-repeating exams from Lovable AI and your saved Ghana STG knowledge base—weighted across all 101 illnesses and added to the learner Tests pool.
          </p>
        </div>

        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {testsList.length} {testsList.length === 1 ? 'test' : 'tests'} in pool
          {rejectedTitles.length > 0 ? ` · ${rejectedTitles.length} prior draft excluded` : ''}
        </p>
      </div>

      {/* Inline Published / Saved Confirmation */}
      {publishedConfirmation && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-xs sm:text-sm text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">
                {publishedConfirmation.isPublished
                  ? `Saved & added "${publishedConfirmation.title}" to the Tests pool`
                  : `Saved draft "${publishedConfirmation.title}" to the database`}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
                {publishedConfirmation.questionCount} questions ·{' '}
                {publishedConfirmation.generationMode === 'mixed'
                  ? 'Mixed STG topics'
                  : publishedConfirmation.topic || 'Topic based'}{' '}
                ·{' '}
                {publishedConfirmation.isPaid
                  ? `${publishedConfirmation.creditCost} credits`
                  : 'Free'}
              </p>
              {publishedConfirmation.topics && publishedConfirmation.topics.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {publishedConfirmation.topics.map((topicName) => (
                    <span
                      key={topicName}
                      className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium text-emerald-900 dark:text-emerald-200"
                    >
                      {topicName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {publishedConfirmation.isPublished && (
            <Link
              to={`/mcq-practice?testId=${encodeURIComponent(publishedConfirmation.testId)}`}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Open in Tests</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {/* Generator Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-1 gap-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setGeneratorMode('lovableSse');
              setLocalError(null);
              setLastErrorCode('');
              setRetryableStreamState(null);
              const n = Number(questionCountInput);
              const min = testCoverageMode === 'mixed' ? 2 : 1;
              if (!Number.isFinite(n) || n < min || n > 20) {
                setQuestionCountInput('10');
              }
            }}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              generatorMode === 'lovableSse'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Lovable AI Direct SSE (1–20 Qs)
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setGeneratorMode('customDraft');
              setLocalError(null);
              setLastErrorCode('');
              setRetryableStreamState(null);
            }}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              generatorMode === 'customDraft'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Custom Topic / Editable Draft (3–75 Qs)
          </button>
          <button
            type="button"
            data-testid="mode-firestore-modules-btn"
            disabled={isBusy}
            onClick={() => {
              setGeneratorMode('firestoreModules');
              setLocalError(null);
              setLastErrorCode('');
              setRetryableStreamState(null);
              const n = Number(questionCountInput);
              if (!Number.isFinite(n) || n < 3 || n > 75) {
                setQuestionCountInput('10');
              }
            }}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              generatorMode === 'firestoreModules'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Firestore Module Bank (3–75 Qs)</span>
          </button>
        </div>

        <button
          type="button"
          disabled={loadingJobs}
          onClick={() => void refreshTestJobs()}
          className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
        >
          {loadingJobs ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>Check Generation Jobs{jobs.length > 0 ? ` (${jobs.length})` : ''}</span>
        </button>
      </div>

      {/* Firestore Module Bank Connection & Sync Status */}
      {generatorMode === 'firestoreModules' && (
        <FirestoreModuleBankPanel
          modulesList={modulesList}
          refreshKey={firestoreRefreshKey}
          onSnapshotChange={setFirestoreSnapshot}
          onNotice={onNotice}
          onError={setLocalError}
        />
      )}

      {/* Test Coverage Selector (Topic based vs Mixed topics — Lovable AI modes) */}
      {generatorMode !== 'firestoreModules' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Test coverage
            </span>
            <div
              role="group"
              aria-label="Test coverage"
              className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 gap-1"
            >
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={testCoverageMode === 'topic'}
                onClick={() => handleSelectCoverageMode('topic')}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors ${
                  testCoverageMode === 'topic'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Topic based
              </button>
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={testCoverageMode === 'mixed'}
                onClick={() => handleSelectCoverageMode('mixed')}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors ${
                  testCoverageMode === 'mixed'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mixed topics
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            {testCoverageMode === 'mixed'
              ? generatorMode === 'lovableSse'
                ? `Samples ~${estimatedMixedTopicsCount} weighted STG topics (up to ${maxMixedTopics} per run, 2–20 questions)`
                : 'Weighted multi-topic mix across the Ghana STG catalog'
              : 'Focuses the whole exam on one chosen or auto-picked STG condition'}
          </p>
        </div>
      )}

      {/* Generator Parameter Form */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        {generatorMode === 'firestoreModules' ? (
          <div className="sm:col-span-6">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="ai-gen-firestore-scope"
                className="block text-xs text-slate-500 dark:text-slate-400"
              >
                Module Sampling Scope
              </label>
              {selectedFirestoreModuleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFirestoreModuleIds([])}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Use all modules
                </button>
              )}
            </div>
            <select
              id="ai-gen-firestore-scope"
              disabled={isBusy}
              value={selectedFirestoreModuleIds[0] ?? ''}
              onChange={(e) =>
                setSelectedFirestoreModuleIds(e.target.value ? [e.target.value] : [])
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="">
                All Stored Firestore Modules (Randomized, non-repetitive mix)
              </option>
              {(firestoreSnapshot?.modules ?? []).map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.title} ({mod.subtopicCount} lessons)
                </option>
              ))}
            </select>
          </div>
        ) : generatorMode === 'customDraft' ? (
          testCoverageMode === 'topic' ? (
            <div className="sm:col-span-6">
              <label
                htmlFor="ai-gen-topic"
                className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
              >
                Topic / Exam Focus (optional)
              </label>
              <input
                id="ai-gen-topic"
                type="text"
                list="ai-gen-catalog-topics"
                disabled={isBusy}
                value={topicFocus}
                onChange={(e) => {
                  setTopicFocus(e.target.value);
                  setRetryableStreamState(null);
                }}
                placeholder="Enter a Ghana STG topic or leave blank to auto-pick"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
              />
              {catalogTopics.length > 0 && (
                <datalist id="ai-gen-catalog-topics">
                  {catalogTopics.map((item) => (
                    <option key={item.name} value={item.name} />
                  ))}
                </datalist>
              )}
            </div>
          ) : (
            <div className="sm:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Mixed STG Conditions Draft
              </p>
              <p className="mt-0.5">
                Blends multiple weighted Ghana STG conditions without restricting to a single topic.
              </p>
            </div>
          )
        ) : testCoverageMode === 'topic' ? (
          <div className="sm:col-span-6">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="ai-gen-topic-select"
                className="block text-xs text-slate-500 dark:text-slate-400"
              >
                STG Topic (optional)
              </label>
              {topicsError && (
                <button
                  type="button"
                  onClick={() => void loadGenerationTopics()}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Reload topics
                </button>
              )}
            </div>
            <select
              id="ai-gen-topic-select"
              disabled={isBusy}
              value={selectedCatalogTopic}
              onChange={(e) => {
                setSelectedCatalogTopic(e.target.value);
                setRetryableStreamState(null);
                setLocalError(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="">
                {topicsLoading
                  ? 'Loading STG topic catalog... (or auto-pick weighted topic)'
                  : 'Auto-pick weighted STG topic'}
              </option>
              {catalogTopics.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name} (weight {item.weight})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="sm:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">
              Mixed Topics Direct Pool Stream
            </p>
            <p className="mt-0.5">
              Samples{' '}
              {catalogTopics.length > 0
                ? Math.min(estimatedMixedTopicsCount, catalogTopics.length)
                : estimatedMixedTopicsCount}{' '}
              distinct weighted STG conditions ({catalogTopics.length || 101} catalog topics) in one exam and publishes directly to{' '}
              <span className="font-mono">tests.list</span>.
            </p>
          </div>
        )}

        <div className="sm:col-span-3">
          <label
            htmlFor="ai-gen-count"
            className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
          >
            {generatorMode === 'lovableSse'
              ? testCoverageMode === 'mixed'
                ? 'Questions (2–20)'
                : 'Questions (1–20)'
              : 'Questions (3–75)'}
          </label>
          <input
            id="ai-gen-count"
            type="number"
            min={generatorMode === 'lovableSse' ? (testCoverageMode === 'mixed' ? 2 : 1) : 3}
            max={generatorMode === 'lovableSse' ? 20 : 75}
            disabled={isBusy}
            value={questionCountInput}
            onChange={(e) => {
              setQuestionCountInput(e.target.value);
              setRetryableStreamState(null);
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
          />
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="ai-gen-difficulty"
            className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
          >
            Difficulty
          </label>
          <select
            id="ai-gen-difficulty"
            disabled={isBusy}
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value as TestDifficulty);
              setRetryableStreamState(null);
            }}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
          >
            {TEST_DIFFICULTY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
            <input
              id="ai-gen-paid"
              type="checkbox"
              disabled={isBusy}
              checked={isPaid}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsPaid(checked);
                setRetryableStreamState(null);
                if (checked && !customCreditsInput.trim()) {
                  setCustomCreditsInput(String(suggestedCredits));
                }
              }}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
            />
            <span className="inline-flex items-center gap-1 font-medium">
              <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              Paid test
            </span>
          </label>

          {isPaid && (generatorMode === 'customDraft' || generatorMode === 'firestoreModules') && (
            <div className="inline-flex items-center gap-2">
              <label
                htmlFor="ai-gen-credits"
                className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Credits
              </label>
              <input
                id="ai-gen-credits"
                type="number"
                min={1}
                max={200}
                disabled={isBusy}
                value={customCreditsInput}
                placeholder={String(suggestedCredits)}
                onChange={(e) => setCustomCreditsInput(e.target.value)}
                className="w-20 min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
            <input
              id="ai-gen-timed"
              type="checkbox"
              disabled={isBusy}
              checked={isTimed}
              onChange={(e) => {
                setIsTimed(e.target.checked);
                setRetryableStreamState(null);
              }}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
            />
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              Timed test
            </span>
          </label>

          {isTimed && (
            <div className="inline-flex items-center gap-1.5">
              <input
                id="ai-gen-minutes"
                type="number"
                min={1}
                max={600}
                disabled={isBusy}
                aria-label="Generated test time limit in minutes"
                value={timeLimitInput}
                onChange={(e) => {
                  setTimeLimitInput(e.target.value);
                  setRetryableStreamState(null);
                }}
                className="w-16 min-h-[38px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">mins</span>
            </div>
          )}

          {(generatorMode === 'customDraft' || generatorMode === 'firestoreModules') && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
              <input
                id="ai-gen-auto-publish"
                type="checkbox"
                disabled={isBusy}
                checked={autoPublishToPool}
                onChange={(e) => setAutoPublishToPool(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
              />
              <span className="font-medium">Add directly to Tests pool</span>
            </label>
          )}
        </div>

        <button
          type="button"
          disabled={isBusy}
          data-testid="ai-test-generate-btn"
          onClick={() => void runGeneration({ excludeCurrentDraft: Boolean(draft) })}
          className="min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          {generating || publishingAction === 'publish' ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : generatorMode === 'firestoreModules' ? (
            <Database className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {generating
              ? generatorMode === 'lovableSse'
                ? `Streaming${
                    sseProgress?.topics && sseProgress.topics.length > 0
                      ? `: ${sseProgress.topics.slice(0, 2).join(', ')}${sseProgress.topics.length > 2 ? ` +${sseProgress.topics.length - 2}` : ''}`
                      : sseProgress?.topic
                        ? `: ${sseProgress.topic}`
                        : '...'
                  }`
                : generatorMode === 'firestoreModules'
                ? `Sampling Modules & Generating ${parsedQuestionCount} Qs...`
                : `Generating ${parsedQuestionCount} STG Questions...`
              : publishingAction === 'publish'
              ? 'Adding to Tests Pool...'
              : generatorMode === 'lovableSse'
              ? testCoverageMode === 'mixed'
                ? 'Generate Mixed Test (Lovable AI SSE)'
                : 'Generate Topic Test (Lovable AI SSE)'
              : generatorMode === 'firestoreModules'
              ? autoPublishToPool
                ? 'Generate from Modules & Publish'
                : 'Generate Module Test Draft'
              : autoPublishToPool
              ? 'Generate & Add to Tests Pool'
              : draft
              ? 'Generate New Draft'
              : 'Generate Draft for Review'}
          </span>
        </button>
      </div>

      {/* Live SSE Progress Banner */}
      {sseProgress && generating && generatorMode === 'lovableSse' && (
        <div
          role="status"
          className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-2.5 text-xs font-mono text-teal-900 dark:text-teal-200 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Stage: <strong>{sseProgress.stage}</strong>
              {sseProgress.generationMode
                ? ` · Mode: ${sseProgress.generationMode === 'mixed' ? 'Mixed topics' : 'Topic based'}`
                : ''}
              {sseProgress.topic && (!sseProgress.topics || sseProgress.topics.length === 0)
                ? ` · Topic: ${sseProgress.topic}`
                : ''}
              {typeof sseProgress.characters === 'number'
                ? ` · ${sseProgress.characters} chars`
                : ''}
            </span>
            {sseProgress.jobId && <span>Job: {sseProgress.jobId}</span>}
          </div>
          {sseProgress.topics && sseProgress.topics.length > 0 && (
            <p className="text-[11px] font-sans text-teal-800 dark:text-teal-300">
              Topics covered: {sseProgress.topics.join(' · ')}
            </p>
          )}
        </div>
      )}

      {/* Inline Error Feedback & Recovery Controls (placed below Generate button for mobile visibility) */}
      {localError && (() => {
        const classified = classifyAdminTestGenerationError(localError, lastErrorCode);
        const showRecoveryOptions =
          classified.kind === 'insufficient_evidence' || classified.kind === 'conflict_duplicate';
        return (
          <div
            role="alert"
            data-testid="ai-test-error-alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3.5 text-xs sm:text-sm text-red-900 dark:text-red-200 space-y-2.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-1 flex-1">
                <p className="font-semibold break-words">{classified.headline}</p>
                {classified.guidance && (
                  <p className="text-xs text-red-800/90 dark:text-red-300/90 break-words">
                    {classified.guidance}
                  </p>
                )}
                {classified.kind !== 'generic' && (
                  <details className="pt-1 text-xs text-red-800/80 dark:text-red-300/80">
                    <summary className="cursor-pointer font-medium hover:underline">
                      Technical backend message
                    </summary>
                    <p className="mt-1 break-words font-mono text-[11px] leading-relaxed">
                      {localError}
                    </p>
                  </details>
                )}
              </div>
            </div>

            {!isBusy && (retryableStreamState || showRecoveryOptions) && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                {retryableStreamState && (
                  <button
                    type="button"
                    onClick={() => void runLovableSseTestGeneration(retryableStreamState)}
                    className="min-h-[34px] px-3 rounded-lg border border-red-300 dark:border-red-700 bg-white dark:bg-slate-900 text-xs font-semibold text-red-800 dark:text-red-200 hover:bg-red-50 dark:hover:bg-red-950/50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Same Job</span>
                  </button>
                )}

                {showRecoveryOptions &&
                  generatorMode === 'lovableSse' &&
                  testCoverageMode === 'mixed' && (
                    <button
                      type="button"
                      data-testid="retry-mixed-draw-btn"
                      onClick={() => {
                        setRetryableStreamState(null);
                        void runLovableSseTestGeneration(undefined, 'mixed');
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Try New Mixed Topics Draw</span>
                    </button>
                  )}

                {showRecoveryOptions && generatorMode === 'lovableSse' && (
                  <button
                    type="button"
                    data-testid="switch-custom-draft-btn"
                    onClick={() => {
                      setGeneratorMode('customDraft');
                      setLocalError(null);
                      setLastErrorCode('');
                      setRetryableStreamState(null);
                      const n = Number(questionCountInput);
                      if (!Number.isFinite(n) || n < 3) {
                        setQuestionCountInput('10');
                      }
                    }}
                    className="min-h-[34px] px-3 rounded-lg border border-red-300 dark:border-red-700 bg-white dark:bg-slate-900 text-xs font-semibold text-red-900 dark:text-red-200 hover:bg-red-100/60 dark:hover:bg-red-950/60 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>Switch to Custom Draft</span>
                  </button>
                )}

                {showRecoveryOptions &&
                  generatorMode === 'lovableSse' &&
                  testCoverageMode === 'mixed' && (
                    <button
                      type="button"
                      onClick={() => handleSelectCoverageMode('topic')}
                      className="min-h-[34px] px-3 rounded-lg border border-red-300 dark:border-red-700 bg-white dark:bg-slate-900 text-xs font-semibold text-red-900 dark:text-red-200 hover:bg-red-100/60 dark:hover:bg-red-950/60 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <span>Choose Specific Topic</span>
                    </button>
                  )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Recoverable Test Generation Jobs */}
      {jobs.length > 0 && (
        <div
          data-testid="recent-test-jobs"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-3.5 space-y-2 text-xs"
        >
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            Recent Test Generation Jobs
          </p>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {jobs.slice(0, 4).map((job) => {
              const jobTopics =
                job.result?.topics && job.result.topics.length > 0
                  ? job.result.topics
                  : job.topics && job.topics.length > 0
                    ? job.topics
                    : [];
              const jobMode = job.result?.generationMode || job.generationMode;
              const jobTitle = formatAdminGenerationJobTitle(job);
              const jobError = job.error ? classifyAdminTestGenerationError(job.error) : null;
              return (
                <div key={job.id} className="py-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                      <span className="font-medium text-slate-900 dark:text-white">
                        {jobTitle}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono uppercase">{job.status}</span>
                      {jobMode ? (
                        <span className="text-slate-600 dark:text-slate-400">
                          ({jobMode === 'mixed' ? 'Mixed' : 'Topic'})
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0 text-[11px]">
                      {job.createdAt ? new Date(job.createdAt).toLocaleString() : job.id}
                    </span>
                  </div>
                  {jobTopics.length > 0 && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Topics: {jobTopics.join(', ')}
                    </p>
                  )}
                  {job.error && jobError && (
                    <div className="space-y-1">
                      <p className="text-red-700 dark:text-red-400 break-words leading-relaxed">
                        {jobError.headline}
                      </p>
                      {jobError.kind !== 'generic' && (
                        <details className="text-[11px] text-slate-600 dark:text-slate-400">
                          <summary className="cursor-pointer hover:underline">
                            Full backend message
                          </summary>
                          <p className="mt-0.5 break-words font-mono text-red-700 dark:text-red-400">
                            {job.error}
                          </p>
                        </details>
                      )}
                    </div>
                  )}
                  {job.status.toLowerCase() === 'failed' &&
                    !isBusy &&
                    (jobMode === 'mixed' || jobError?.kind === 'insufficient_evidence') && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setGeneratorMode('lovableSse');
                            setTestCoverageMode('mixed');
                            setSelectedCatalogTopic('');
                            setRetryableStreamState(null);
                            void runLovableSseTestGeneration(undefined, 'mixed');
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:border-teal-600 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Retry New Mixed Draw</span>
                        </button>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Review & Approval Staging Panel */}
      {draft && (
        <div
          data-testid="ai-generated-test-review"
          className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-[#F6F8F8] dark:bg-slate-950 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                Step 2 of 2 · Not saved to database yet (click Approve &amp; Publish) · {draft.questions.length} unique questions ·{' '}
                {formatTestDifficultyLabel(draft.difficulty)} ·{' '}
                {draft.isTimed && draft.timeLimitMinutes
                  ? `${draft.timeLimitMinutes}m timed`
                  : 'Untimed'}{' '}
                ·{' '}
                {draft.isPaid
                  ? `${draft.creditCost} ${draft.creditCost === 1 ? 'credit' : 'credits'}`
                  : 'Free'}
              </p>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                {draft.title}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowReviewQuestions((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showReviewQuestions ? 'Collapse Questions' : `Inspect ${draft.questions.length} Questions`}</span>
                {showReviewQuestions ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleApproveAndSave(true)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {publishingAction === 'publish' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Approve &amp; Publish</span>
              </button>
            </div>
          </div>

          {/* Editable Test Metadata Before Approval */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="ai-draft-title"
                className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
              >
                Title
              </label>
              <input
                id="ai-draft-title"
                type="text"
                disabled={isBusy}
                value={draft.title}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, title: e.target.value } : null))
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-7">
              <label
                htmlFor="ai-draft-description"
                className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
              >
                Description
              </label>
              <input
                id="ai-draft-description"
                type="text"
                disabled={isBusy}
                value={draft.description}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, description: e.target.value } : null))
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="inline-flex items-center gap-2">
              <label htmlFor="ai-draft-difficulty" className="text-slate-500 dark:text-slate-400">
                Difficulty
              </label>
              <select
                id="ai-draft-difficulty"
                disabled={isBusy}
                value={draft.difficulty}
                onChange={(e) => {
                  const nextDiff = e.target.value as TestDifficulty;
                  setDraft((prev) => (prev ? { ...prev, difficulty: nextDiff } : null));
                }}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                {TEST_DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isBusy}
                checked={draft.isPaid}
                onChange={(e) => {
                  const nextPaid = e.target.checked;
                  setDraft((prev) => {
                    if (!prev) return null;
                    const fallbackCost = calculatePracticeTestCreditCost(
                      prev.questions.length,
                      prev.difficulty,
                    );
                    return {
                      ...prev,
                      isPaid: nextPaid,
                      creditCost: nextPaid
                        ? prev.creditCost > 0
                          ? prev.creditCost
                          : fallbackCost
                        : 0,
                    };
                  });
                }}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
              />
              <span>Paid</span>
            </label>

            {draft.isPaid && (
              <div className="inline-flex items-center gap-1.5">
                <label htmlFor="ai-draft-credits" className="text-slate-500 dark:text-slate-400">
                  Credits
                </label>
                <input
                  id="ai-draft-credits"
                  type="number"
                  min={1}
                  max={200}
                  disabled={isBusy}
                  value={draft.creditCost || 1}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            creditCost:
                              Number.isFinite(num) && num >= 1 ? Math.round(num) : 1,
                          }
                        : null,
                    );
                  }}
                  className="w-20 min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                />
              </div>
            )}

            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isBusy}
                checked={draft.isTimed}
                onChange={(e) => {
                  const nextTimed = e.target.checked;
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          isTimed: nextTimed,
                          timeLimitMinutes: nextTimed
                            ? prev.timeLimitMinutes ?? 35
                            : null,
                        }
                      : null,
                  );
                }}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
              />
              <span>Timed</span>
            </label>

            {draft.isTimed && (
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={240}
                  disabled={isBusy}
                  aria-label="Draft time limit minutes"
                  value={draft.timeLimitMinutes ?? 35}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            timeLimitMinutes:
                              Number.isFinite(num) && num >= 1 ? Math.round(num) : 35,
                          }
                        : null,
                    );
                  }}
                  className="w-16 min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                />
                <span className="text-slate-500 dark:text-slate-400">mins</span>
              </div>
            )}
          </div>

          {/* Review & Edit Generated Questions */}
          {showReviewQuestions && (
            <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
              {draft.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                      Q{q.questionNumber ?? idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Answer: {q.correctIndex !== null ? OPTION_LETTERS[q.correctIndex] ?? '?' : 'Unset'}
                      </span>
                    </span>
                  </div>

                  <input
                    type="text"
                    value={q.question}
                    aria-label={`Generated question ${idx + 1}`}
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.id, (curr) => ({
                        ...curr,
                        question: e.target.value,
                      }))
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correctIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                            isCorrect
                              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateDraftQuestion(q.id, (curr) => ({
                                ...curr,
                                correctIndex: optIdx,
                              }))
                            }
                            title={`Mark ${OPTION_LETTERS[optIdx] ?? optIdx + 1} as correct answer`}
                            className={`w-6 h-6 rounded-md font-mono text-xs font-semibold shrink-0 flex items-center justify-center transition-colors ${
                              isCorrect
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-teal-700 hover:text-white'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                          </button>
                          <input
                            type="text"
                            value={opt}
                            aria-label={`Question ${idx + 1} option ${OPTION_LETTERS[optIdx] ?? optIdx + 1}`}
                            onChange={(e) =>
                              handleUpdateDraftQuestion(q.id, (curr) => ({
                                ...curr,
                                options: curr.options.map((o, i) =>
                                  i === optIdx ? e.target.value : o,
                                ),
                              }))
                            }
                            className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={q.explanation || ''}
                    aria-label={`Question ${idx + 1} rationale`}
                    placeholder="Optional STG rationale..."
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.id, (curr) => ({
                        ...curr,
                        explanation: e.target.value,
                      }))
                    }
                    className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Approval Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void runGeneration({ excludeCurrentDraft: true })}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 disabled:opacity-50 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Generate New One</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setDraft(null);
                  setLocalError(null);
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-red-400 disabled:opacity-50 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Discard</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleApproveAndSave(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {publishingAction === 'draft' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Save as Draft</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleApproveAndSave(true)}
                className="min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                {publishingAction === 'publish' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Approve &amp; Publish</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
