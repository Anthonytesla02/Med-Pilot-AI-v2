import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  ListChecks,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import type {
  AdminLearningModule,
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  TestDifficulty,
} from '../../types/medpilot';
import {
  A4_TEST_ASSET_PATH,
  A4_TEST_SOURCE_FILE,
  applyA4AnswerKeysAndRationales,
} from '../../utils/a4PharmacyTestSeed';
import {
  findMissingInitialPapers,
  getInitialPracticePaperSeeds,
  type InitialPaperDescriptor,
} from '../../utils/initialPapersSync';
import { parsePracticeTestMarkdown } from '../../utils/practiceTestParser';
import {
  TEST_DIFFICULTY_OPTIONS,
  calculatePracticeTestCreditCost,
  formatTestDifficultyLabel,
  resolveEffectiveTestCreditCost,
} from '../../utils/testPricing';
import { AiTestGeneratorSection } from './AiTestGeneratorSection';

interface AdminTestsTabProps {
  testsList: AdminPracticeTest[];
  modulesList?: ReadonlyArray<AdminLearningModule>;
  onTestsChange: (nextTests: AdminPracticeTest[]) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

export function AdminTestsTab({
  testsList,
  modulesList = [],
  onTestsChange,
  onNotice,
  onError,
}: AdminTestsTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Upload & Parse form state
  const [titleOverride, setTitleOverride] = useState('');
  const [descriptionOverride, setDescriptionOverride] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [rawText, setRawText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [difficulty, setDifficulty] = useState<TestDifficulty>('medium');
  const [isPaid, setIsPaid] = useState(false);
  const [isTimed, setIsTimed] = useState(false);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('45');
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [generatingDraftAnswers, setGeneratingDraftAnswers] = useState(false);
  const [generatingLibraryTestId, setGeneratingLibraryTestId] = useState<string | null>(null);

  // Editable draft overrides after parsing
  const [editedDraftQuestions, setEditedDraftQuestions] = useState<AdminPracticeTestQuestion[] | null>(null);
  const [showDraftQuestions, setShowDraftQuestions] = useState(false);

  // Library management state
  const [expandedTestId, setExpandedTestId] = useState<string | null>(null);
  const [editingTestQuestions, setEditingTestQuestions] = useState<Record<string, AdminPracticeTestQuestion[]>>({});
  const [updatingTestId, setUpdatingTestId] = useState<string | null>(null);
  const [confirmDeleteTestId, setConfirmDeleteTestId] = useState<string | null>(null);

  const parsedDraft = useMemo(() => {
    if (!rawText.trim()) return null;
    const base = parsePracticeTestMarkdown(rawText, {
      fileName: fileName || undefined,
      titleOverride: titleOverride || undefined,
      descriptionOverride: descriptionOverride || undefined,
    });
    const questions =
      fileName.includes('a4-pharmacy-training-questions')
        ? applyA4AnswerKeysAndRationales(base.questions)
        : base.questions;
    const withAnswerKey = questions.filter((q) => q.correctIndex !== null).length;
    return {
      ...base,
      questions,
      stats: {
        ...base.stats,
        withAnswerKey,
        missingAnswerKey: questions.length - withAnswerKey,
      },
    };
  }, [rawText, fileName, titleOverride, descriptionOverride]);

  const draftQuestions = editedDraftQuestions ?? parsedDraft?.questions ?? [];
  const draftAnsweredCount = draftQuestions.filter((q) => q.correctIndex !== null).length;
  const draftMissingCount = draftQuestions.length - draftAnsweredCount;
  const draftCreditCost = isPaid
    ? calculatePracticeTestCreditCost(Math.max(1, draftQuestions.length || 20), difficulty)
    : 0;
  const missingInitialPapers = useMemo(
    () => findMissingInitialPapers(testsList),
    [testsList],
  );

  const handleSelectFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFileName('');
      setFileSize(0);
      setRawText('');
      setEditedDraftQuestions(null);
      return;
    }
    try {
      const content = await file.text();
      const preview = parsePracticeTestMarkdown(content, { fileName: file.name });
      setFileName(file.name);
      setFileSize(file.size);
      setRawText(content);
      setEditedDraftQuestions(null);
      setShowDraftQuestions(false);
      if (preview.suggestedIsTimed && preview.suggestedTimeLimitMinutes) {
        setIsTimed(true);
        setTimeLimitMinutes(String(preview.suggestedTimeLimitMinutes));
      } else {
        setIsTimed(false);
        setTimeLimitMinutes('45');
      }
    } catch {
      onError('Unable to read the selected questions file.');
    }
  };

  const handleLoadA4FileIntoDraft = async () => {
    setLoadingSample(true);
    try {
      const res = await fetch(A4_TEST_ASSET_PATH);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      setFileName(A4_TEST_SOURCE_FILE);
      setFileSize(new Blob([text]).size);
      setRawText(text);
      setTitleOverride('A4: Pharmacy Training Questions');
      setEditedDraftQuestions(null);
      setShowDraftQuestions(false);
      onNotice('Loaded A4 Pharmacy Training Questions markdown into the parser preview.');
    } catch {
      onError('Could not load the A4 sample file from assets.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleUpdateDraftQuestion = (
    qId: string,
    updater: (q: AdminPracticeTestQuestion) => AdminPracticeTestQuestion,
  ) => {
    const base = draftQuestions;
    const next = base.map((q) => (q.id === qId ? updater(q) : q));
    setEditedDraftQuestions(next);
  };

  const handleGenerateDraftAnswers = async () => {
    const unanswered = draftQuestions.filter((q) => q.correctIndex === null);
    if (unanswered.length === 0) return;

    setGeneratingDraftAnswers(true);
    try {
      const { answers } = await medPilotApi.generateTestAnswers(
        unanswered.map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
        })),
      );

      if (answers.length === 0) {
        onError('AI did not return valid answer selections. Please try again.');
        return;
      }

      const answerMap = new Map(answers.map((item) => [item.questionId, item]));
      const next = draftQuestions.map((q) => {
        if (q.correctIndex !== null) return q;
        const generated = answerMap.get(q.id);
        if (!generated) return q;
        return {
          ...q,
          correctIndex: generated.correctIndex,
          explanation: q.explanation || generated.explanation,
        };
      });

      setEditedDraftQuestions(next);
      setShowDraftQuestions(true);
      onNotice(
        `AI selected answers and rationales for ${answers.length} question${answers.length === 1 ? '' : 's'}. Review them below before publishing.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate AI answers.');
    } finally {
      setGeneratingDraftAnswers(false);
    }
  };

  const handleGenerateLibraryAnswers = async (test: AdminPracticeTest) => {
    const currentQuestions = editingTestQuestions[test.id] ?? test.questions;
    const unanswered = currentQuestions.filter((q) => q.correctIndex === null);
    if (unanswered.length === 0) return;

    setGeneratingLibraryTestId(test.id);
    try {
      const { answers } = await medPilotApi.generateTestAnswers(
        unanswered.map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
        })),
      );

      if (answers.length === 0) {
        onError('AI did not return valid answer selections. Please try again.');
        return;
      }

      const answerMap = new Map(answers.map((item) => [item.questionId, item]));
      const next = currentQuestions.map((q) => {
        if (q.correctIndex !== null) return q;
        const generated = answerMap.get(q.id);
        if (!generated) return q;
        return {
          ...q,
          correctIndex: generated.correctIndex,
          explanation: q.explanation || generated.explanation,
        };
      });

      setEditingTestQuestions((prev) => ({
        ...prev,
        [test.id]: next,
      }));
      onNotice(
        `AI populated ${answers.length} answer key${answers.length === 1 ? '' : 's'} for "${test.title}". Click Save Question Changes to persist.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate AI answers.');
    } finally {
      setGeneratingLibraryTestId(null);
    }
  };

  const handlePublishTest = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsedDraft || draftQuestions.length === 0) {
      onError('Upload or paste at least one multiple-choice question with options first.');
      return;
    }

    setSubmitting(true);
    try {
      const parsedMinutes = Number(timeLimitMinutes);
      const safeMinutes =
        isTimed && Number.isFinite(parsedMinutes) && parsedMinutes > 0
          ? Math.round(parsedMinutes)
          : null;

      const res = await medPilotApi.adminUploadTest({
        title: titleOverride.trim() || parsedDraft.title,
        description: descriptionOverride.trim() || parsedDraft.description,
        sourceFileName: fileName || null,
        difficulty,
        isPaid,
        isTimed,
        timeLimitMinutes: safeMinutes,
        isPublished: publishImmediately,
        questions: draftQuestions,
      });

      const refreshed = await medPilotApi.adminListTests();
      onTestsChange(refreshed.tests);
      if (res.test.isPublished) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'test',
            itemId: res.test.id,
            title: res.test.title,
            description: res.test.description,
            difficulty: res.test.difficulty,
            questionCount: res.test.questionCount,
            isPaid: res.test.isPaid,
            creditCost: res.test.creditCost ?? 0,
          })
          .catch(() => undefined);
      }
      onNotice(
        `${publishImmediately ? 'Uploaded & published' : 'Saved draft'} "${res.test.title}" (${res.test.questionCount} questions${res.test.isPaid ? ` · ${res.test.creditCost} credits` : ' · Free'}).`,
      );

      // Reset form cleanly
      setTitleOverride('');
      setDescriptionOverride('');
      setFileName('');
      setFileSize(0);
      setRawText('');
      setDifficulty('medium');
      setIsPaid(false);
      setEditedDraftQuestions(null);
      setShowDraftQuestions(false);
      setShowPasteBox(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save practice test.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleExpandLibraryTest = async (test: AdminPracticeTest) => {
    if (expandedTestId === test.id) {
      setExpandedTestId(null);
      return;
    }
    setExpandedTestId(test.id);
    if (editingTestQuestions[test.id]?.length) {
      return;
    }
    if (test.questions.length > 0) {
      setEditingTestQuestions((prev) => ({
        ...prev,
        [test.id]: test.questions.map((q) => ({ ...q, options: [...q.options] })),
      }));
      return;
    }
    if (test.questionCount > 0) {
      try {
        const attempt = await medPilotApi.startTestAttempt(test.id);
        setEditingTestQuestions((prev) => ({
          ...prev,
          [test.id]: attempt.questions.map((q, idx) => ({
            id: q.id,
            questionNumber: idx + 1,
            question: q.question,
            options: [...q.options],
            correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : null,
            ...(q.explanation ? { explanation: q.explanation } : {}),
          })),
        }));
      } catch {
        setEditingTestQuestions((prev) => ({ ...prev, [test.id]: [] }));
      }
    }
  };

  const handleEditLibraryQuestion = (
    testId: string,
    qId: string,
    updater: (q: AdminPracticeTestQuestion) => AdminPracticeTestQuestion,
  ) => {
    setEditingTestQuestions((prev) => {
      const current = prev[testId] || [];
      return {
        ...prev,
        [testId]: current.map((q) => (q.id === qId ? updater(q) : q)),
      };
    });
  };

  const handleSaveLibraryQuestionEdits = async (test: AdminPracticeTest) => {
    const edited = editingTestQuestions[test.id];
    if (!edited) return;
    setUpdatingTestId(test.id);
    try {
      const res = await medPilotApi.adminUpdateTest({
        testId: test.id,
        questions: edited,
      });
      onTestsChange(testsList.map((t) => (t.id === test.id ? res.test : t)));
      onNotice(`Saved question updates for "${res.test.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save question updates.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  const handleTogglePublishTest = async (test: AdminPracticeTest) => {
    setUpdatingTestId(test.id);
    try {
      const res = await medPilotApi.adminUpdateTest({
        testId: test.id,
        isPublished: !test.isPublished,
      });
      onTestsChange(testsList.map((t) => (t.id === test.id ? res.test : t)));
      if (!test.isPublished && res.test.isPublished) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'test',
            itemId: res.test.id,
            title: res.test.title,
            description: res.test.description,
            difficulty: res.test.difficulty,
            questionCount: res.test.questionCount,
            isPaid: res.test.isPaid,
            creditCost: res.test.creditCost ?? 0,
          })
          .catch(() => undefined);
      }
      onNotice(
        `"${res.test.title}" is now ${res.test.isPublished ? 'published and visible in Tests → MCQ Practice' : 'unpublished as a draft'}.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update publish status.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  const handleUpdateTestPricing = async (
    test: AdminPracticeTest,
    patch: { difficulty?: TestDifficulty; isPaid?: boolean },
  ) => {
    setUpdatingTestId(test.id);
    try {
      const nextDifficulty = patch.difficulty ?? test.difficulty;
      const nextIsPaid = patch.isPaid ?? test.isPaid;
      const nextCreditCost = resolveEffectiveTestCreditCost({
        isPaid: nextIsPaid,
        questionCount: Math.max(1, test.questionCount || test.questions.length),
        difficulty: nextDifficulty,
      });

      const res = await medPilotApi.adminUpdateTest({
        testId: test.id,
        difficulty: nextDifficulty,
        isPaid: nextIsPaid,
        creditCost: nextCreditCost,
      });
      onTestsChange(testsList.map((t) => (t.id === test.id ? res.test : t)));
      onNotice(
        res.test.isPaid
          ? `"${res.test.title}" updated: ${formatTestDifficultyLabel(res.test.difficulty)} · ${res.test.creditCost} credits (one-time unlock).`
          : `"${res.test.title}" is now Free (${formatTestDifficultyLabel(res.test.difficulty)}).`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update test pricing.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  const handleDeleteTest = async (test: AdminPracticeTest) => {
    setUpdatingTestId(test.id);
    try {
      await medPilotApi.adminDeleteTest(test.id);
      onTestsChange(testsList.filter((t) => t.id !== test.id));
      if (expandedTestId === test.id) setExpandedTestId(null);
      setConfirmDeleteTestId(null);
      onNotice(`Deleted practice test "${test.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete practice test.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  const handleSyncBundledPaper = async (descriptor: InitialPaperDescriptor) => {
    const syncKey = `sync-${descriptor.key}`;
    setUpdatingTestId(syncKey);
    try {
      const { seed } = descriptor;
      const res = await medPilotApi.adminUploadTest({
        title: seed.title,
        description: seed.description,
        sourceFileName: seed.sourceFileName,
        difficulty: seed.difficulty,
        isPaid: seed.isPaid,
        creditCost: seed.creditCost,
        isTimed: seed.isTimed,
        timeLimitMinutes: seed.timeLimitMinutes,
        isPublished: true,
        questions: seed.questions,
      });
      const refreshed = await medPilotApi.adminListTests();
      onTestsChange(refreshed.tests.length > 0 ? refreshed.tests : [res.test, ...testsList]);
      if (res.test.isPublished) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'test',
            itemId: res.test.id,
            title: res.test.title,
            description: res.test.description,
            difficulty: res.test.difficulty,
            questionCount: res.test.questionCount,
            isPaid: res.test.isPaid,
            creditCost: res.test.creditCost ?? 0,
          })
          .catch(() => undefined);
      }
      onNotice(`Published "${res.test.title}" (${res.test.questionCount} questions) to backend.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to publish bundled paper to backend.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  const handleSyncAllInitialPapers = async () => {
    setUpdatingTestId('sync-all');
    try {
      const result = await medPilotApi.syncInitialPracticePapers({
        force: true,
        existingTests: testsList,
      });
      if (result.tests.length > 0) {
        onTestsChange(result.tests);
      }
      if (result.uploaded.length > 0) {
        const latestUploaded = result.uploaded[result.uploaded.length - 1];
        if (latestUploaded?.isPublished) {
          void medPilotApi
            .publishReleaseNotice({
              kind: 'test',
              itemId: latestUploaded.id,
              title: latestUploaded.title,
              description: latestUploaded.description,
              difficulty: latestUploaded.difficulty,
              questionCount: latestUploaded.questionCount,
              isPaid: latestUploaded.isPaid,
              creditCost: latestUploaded.creditCost ?? 0,
            })
            .catch(() => undefined);
        }
        onNotice(
          `Uploaded ${result.uploaded.length} initial paper${result.uploaded.length === 1 ? '' : 's'} (${result.uploaded
            .map((t) => `${t.title}${t.isPaid ? ` · ${t.creditCost} cr` : ' · Free'}`)
            .join(', ')}).`,
        );
      } else if (result.errors.length === 0) {
        onNotice(
          `All ${getInitialPracticePaperSeeds().length} initial practice papers are already synced with the backend.`,
        );
      }
      if (result.errors.length > 0) {
        onError(result.errors.join(' | '));
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to upload initial practice papers.');
    } finally {
      setUpdatingTestId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AiTestGeneratorSection
        testsList={testsList}
        modulesList={modulesList}
        onTestsChange={onTestsChange}
        onNotice={onNotice}
        onError={onError}
      />

      {/* Upload & Parse Practice Test File */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Upload Practice Test (.md / .txt)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Upload numbered MCQ files with single-line, multi-column (<span className="font-mono text-xs">a. ... c. ...</span>), or inline <span className="font-mono text-xs">Answer:</span> formats. Review questions and set any missing answer keys before publishing.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loadingSample}
              onClick={() => void handleLoadA4FileIntoDraft()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {loadingSample ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Inspect A4 Source</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap transition-colors"
            >
              {showPasteBox ? 'Hide Text Editor' : 'Paste Questions Text'}
            </button>
          </div>
        </div>

        <form onSubmit={handlePublishTest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label htmlFor="admin-test-title" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Test Title (optional override)
              </label>
              <input
                id="admin-test-title"
                type="text"
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                placeholder="Auto-detected from # Heading"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-6">
              <label htmlFor="admin-test-file" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Questions File (.md, .txt)
              </label>
              <input
                id="admin-test-file"
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={handleSelectFile}
                className="w-full min-h-[44px] py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:text-xs file:font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="admin-test-desc" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Description (optional)
              </label>
              <input
                id="admin-test-desc"
                type="text"
                value={descriptionOverride}
                onChange={(e) => setDescriptionOverride(e.target.value)}
                placeholder="Topics covered, Ghana STG edition, or study notes"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="admin-test-difficulty" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Difficulty
              </label>
              <select
                id="admin-test-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as TestDifficulty)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                {TEST_DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3 flex flex-wrap items-center gap-x-4 gap-y-2 min-h-[44px]">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
                <input
                  id="admin-test-paid"
                  type="checkbox"
                  checked={isPaid}
                  onChange={(e) => setIsPaid(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
                />
                <span className="inline-flex items-center gap-1 font-medium">
                  <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  Paid test
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
                <input
                  id="admin-test-timed"
                  type="checkbox"
                  checked={isTimed}
                  onChange={(e) => setIsTimed(e.target.checked)}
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
                    type="number"
                    min={1}
                    max={240}
                    aria-label="Time limit in minutes"
                    value={timeLimitMinutes}
                    onChange={(e) => setTimeLimitMinutes(e.target.value)}
                    className="w-16 min-h-[38px] px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">mins</span>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[40px]">
                <input
                  type="checkbox"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
                />
                <span>Publish immediately</span>
              </label>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={submitting || draftQuestions.length === 0}
                className="w-full min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? 'Saving...'
                    : publishImmediately
                    ? 'Upload & Publish'
                    : 'Save as Draft'}
                </span>
              </button>
            </div>
          </div>

          {isPaid && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-950 dark:text-teal-100">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                One-time credit unlock price scales automatically with question count &amp; difficulty.
              </span>
              <span className="font-mono font-semibold tabular-nums text-teal-800 dark:text-teal-300">
                {draftQuestions.length > 0
                  ? `${draftCreditCost} ${draftCreditCost === 1 ? 'credit' : 'credits'} (${draftQuestions.length} Qs · ${formatTestDifficultyLabel(difficulty)})`
                  : `Est. ${draftCreditCost}+ ${draftCreditCost === 1 ? 'credit' : 'credits'} (${formatTestDifficultyLabel(difficulty)})`}
              </span>
            </div>
          )}

          {showPasteBox && (
            <div>
              <label htmlFor="admin-test-raw" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Markdown / Plain Text Questions
              </label>
              <textarea
                id="admin-test-raw"
                rows={7}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setEditedDraftQuestions(null);
                }}
                placeholder={`# Pharmacology Practice Quiz\n\n1. Question prompt here?\nA. Option one\nB. Option two\nC. Option three\nD. Option four\nAnswer: B`}
                className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 leading-relaxed"
              />
            </div>
          )}
        </form>

        {/* Live Parsed Preview & Answer-Key Review */}
        {parsedDraft && (
          <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-[#F6F8F8] dark:bg-slate-950 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                  Parsed Preview · {fileName || 'Pasted Markdown'}
                  {fileSize > 0 ? ` · ${Math.max(1, Math.round(fileSize / 1024))} KB` : ''}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {titleOverride.trim() || parsedDraft.title}
                </p>
                <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  {draftQuestions.length} unique questions · {draftAnsweredCount} with answer keys
                  {draftMissingCount > 0 ? ` · ${draftMissingCount} missing answer keys` : ''}
                  {parsedDraft.stats.duplicatesSkipped > 0
                    ? ` · ${parsedDraft.stats.duplicatesSkipped} OCR duplicates skipped`
                    : ''}
                </p>
              </div>

              {draftQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDraftQuestions((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showDraftQuestions ? 'Hide Question Editor' : 'Review & Edit Answer Keys'}</span>
                  {showDraftQuestions ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            {draftMissingCount > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {draftAnsweredCount === 0
                        ? `No answers detected across ${draftQuestions.length} parsed question${draftQuestions.length === 1 ? '' : 's'}.`
                        : `${draftMissingCount} of ${draftQuestions.length} question${draftQuestions.length === 1 ? '' : 's'} have no answer key.`}
                    </p>
                    <p className="text-amber-900/90 dark:text-amber-200/90">
                      Click <span className="font-semibold">Generate Answers</span> to have AI select the correct options and short clinical rationales before publishing, or set them manually below.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={generatingDraftAnswers}
                  onClick={() => void handleGenerateDraftAnswers()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  {generatingDraftAnswers ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {generatingDraftAnswers ? 'Generating Answers...' : 'Generate Answers'}
                  </span>
                </button>
              </div>
            )}

            {showDraftQuestions && draftQuestions.length > 0 && (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1 pt-1">
                {draftQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                        Q{q.questionNumber ?? idx + 1}
                      </span>
                      <span
                        className={`text-xs font-mono ${
                          q.correctIndex !== null
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {q.correctIndex !== null
                          ? `Answer: ${OPTION_LETTERS[q.correctIndex] ?? '?'}`
                          : 'Answer not set'}
                      </span>
                    </div>

                    <input
                      type="text"
                      value={q.question}
                      aria-label={`Draft question ${idx + 1}`}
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
                              aria-label={`Option ${OPTION_LETTERS[optIdx] ?? optIdx + 1}`}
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
                      placeholder="Optional rationale / STG note..."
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
          </div>
        )}
      </section>

      {/* Published & Draft Practice Tests Library */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Practice Tests Library
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Published practice tests appear immediately in Tests → MCQ Practice for learners.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {missingInitialPapers.length >= 2 && (
              <button
                type="button"
                disabled={updatingTestId === 'sync-all'}
                onClick={() => void handleSyncAllInitialPapers()}
                className="min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                {updatingTestId === 'sync-all' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Upload All Initial Papers ({missingInitialPapers.length})</span>
              </button>
            )}
            {missingInitialPapers.map((descriptor) => {
              const syncKey = `sync-${descriptor.key}`;
              const isSyncingOne = updatingTestId === syncKey;
              return (
                <button
                  key={descriptor.key}
                  type="button"
                  disabled={isSyncingOne || updatingTestId === 'sync-all'}
                  onClick={() => void handleSyncBundledPaper(descriptor)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
                >
                  {isSyncingOne ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : descriptor.key === 'a4' ? (
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Publish {descriptor.shortLabel}</span>
                </button>
              );
            })}
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {testsList.length} total
            </span>
          </div>
        </div>

        {testsList.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-5 text-sm text-slate-600 dark:text-slate-400">
            No practice tests configured on the backend yet. Upload a Markdown or text questions file above, or publish one of the bundled sample papers to get started.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {testsList.map((test) => {
              const isExpanded = expandedTestId === test.id;
              const isUpdating = updatingTestId === test.id;
              const isConfirmingDelete = confirmDeleteTestId === test.id;
              const answeredCount = test.questions.filter((q) => q.correctIndex !== null).length;
              const editedQuestions = editingTestQuestions[test.id] ?? test.questions;

              return (
                <div key={test.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-mono font-medium ${
                            test.isPublished
                              ? 'text-teal-700 dark:text-teal-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {test.isPublished ? 'Published' : 'Draft'}
                        </span>
                        {test.sourceFileName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono truncate max-w-[260px]">
                              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{test.sourceFileName}</span>
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        {test.title}
                      </h3>

                      {test.description && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                          {test.description}
                        </p>
                      )}

                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{test.questionCount} questions</span>
                        {test.questions.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{answeredCount}/{test.questionCount} answer keys</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {test.isTimed && test.timeLimitMinutes
                            ? `${test.timeLimitMinutes}m timed`
                            : 'Untimed'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTestDifficultyLabel(test.difficulty)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            test.isPaid
                              ? 'text-teal-700 dark:text-teal-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {test.isPaid
                            ? `${test.creditCost} ${test.creditCost === 1 ? 'credit' : 'credits'} (one-time)`
                            : 'Free'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label={`Difficulty for ${test.title}`}
                        disabled={isUpdating}
                        value={test.difficulty}
                        onChange={(e) =>
                          void handleUpdateTestPricing(test, {
                            difficulty: e.target.value as TestDifficulty,
                          })
                        }
                        className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50"
                      >
                        {TEST_DIFFICULTY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          void handleUpdateTestPricing(test, {
                            isPaid: !test.isPaid,
                          })
                        }
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50 ${
                          test.isPaid
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/60'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {test.isPaid
                            ? `Paid (${test.creditCost} cr) · Set Free`
                            : `Make Paid (${calculatePracticeTestCreditCost(test.questionCount, test.difficulty)} cr)`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleExpandLibraryTest(test)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isExpanded ? 'Hide Questions' : 'Review & Edit'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void handleTogglePublishTest(test)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {test.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      {test.isPublished && (
                        <Link
                          to={`/mcq-practice?testId=${encodeURIComponent(test.id)}`}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <span>Open in Tests</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      )}

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void handleDeleteTest(test)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => setConfirmDeleteTestId(null)}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => setConfirmDeleteTestId(test.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Editing {editedQuestions.length} Questions &amp; Answer Keys
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {editedQuestions.some((q) => q.correctIndex === null) && (
                            <button
                              type="button"
                              disabled={isUpdating || generatingLibraryTestId === test.id}
                              onClick={() => void handleGenerateLibraryAnswers(test)}
                              className="min-h-[38px] px-3 rounded-xl border border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              {generatingLibraryTestId === test.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {generatingLibraryTestId === test.id
                                  ? 'Generating...'
                                  : 'Generate Answers'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void handleSaveLibraryQuestionEdits(test)}
                            className="min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            {isUpdating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Save className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Save Question Changes</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                        {editedQuestions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                                Q{q.questionNumber ?? idx + 1}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
                                {q.correctIndex !== null ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                    Answer {OPTION_LETTERS[q.correctIndex] ?? '?'}
                                  </>
                                ) : (
                                  'No answer key set'
                                )}
                              </span>
                            </div>

                            <input
                              type="text"
                              value={q.question}
                              onChange={(e) =>
                                handleEditLibraryQuestion(test.id, q.id, (curr) => ({
                                  ...curr,
                                  question: e.target.value,
                                }))
                              }
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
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
                                        handleEditLibraryQuestion(test.id, q.id, (curr) => ({
                                          ...curr,
                                          correctIndex: optIdx,
                                        }))
                                      }
                                      className={`w-6 h-6 rounded-md font-mono text-xs font-semibold shrink-0 flex items-center justify-center ${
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
                                      onChange={(e) =>
                                        handleEditLibraryQuestion(test.id, q.id, (curr) => ({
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
                              placeholder="Optional rationale / explanation..."
                              onChange={(e) =>
                                handleEditLibraryQuestion(test.id, q.id, (curr) => ({
                                  ...curr,
                                  explanation: e.target.value,
                                }))
                              }
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
