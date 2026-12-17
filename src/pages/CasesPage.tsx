import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Loader2,
  Lock,
  Shuffle,
  Sparkles,
  Stethoscope,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { CaseGradingResultView } from '../components/CaseGradingResultView';
import {
  CaseDetailSkeleton,
  CaseGeneratingSkeleton,
  CasesGridSkeleton,
} from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useOnboardingOptional } from '../context/OnboardingContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import {
  formatClinicalValue,
  getBlindCaseCardMeta,
  getBlindCaseDetailMeta,
  normalizeClinicalCaseGrading,
  normalizeClinicalCaseRecord,
  normalizeClinicalList,
} from '../utils/caseNormalizer';
import { CASE_UNLOCK_CREDIT_COST } from '../utils/casePoolEngine';
import { mergeLocalAndRemoteCases } from '../utils/lovableBackendUpdates';
import type {
  CaseDifficulty,
  ClinicalCaseAttempt,
  ClinicalCaseGrading,
  ClinicalCaseRecord,
} from '../types/medpilot';

type CasesTab = 'available' | 'solved';

function hasCaseDetails(record: ClinicalCaseRecord): boolean {
  const c = record.case;
  return Boolean(
    c.patient ||
      c.presentingComplaint ||
      c.history ||
      (c.symptoms && c.symptoms.length > 0) ||
      (c.vitalSigns && c.vitalSigns.length > 0) ||
      (c.examinationFindings && c.examinationFindings.length > 0) ||
      (c.investigations && c.investigations.length > 0) ||
      c.task,
  );
}

function formatRemainingWindow(visibleUntilIso?: string | null): string | null {
  if (!visibleUntilIso) return null;
  const targetMs = Date.parse(visibleUntilIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return 'Rotating soon';
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours >= 1) {
    return `${hours}h ${mins}m left`;
  }
  return `${mins}m left`;
}

function formatDailyDropTime(iso?: string | null): string {
  if (!iso) return '10:00 AM GMT daily';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '10:00 AM GMT daily';
  return `${dt.toLocaleString('en-GB', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  })} GMT`;
}

export function CasesPage() {
  const { profile, refreshProfile } = useAuth();
  const onboarding = useOnboardingOptional();
  const [searchParams] = useSearchParams();
  const handledDeepLinkRef = useRef<string>('');
  const isAdmin = Boolean(profile?.isAdmin);

  const [availableCases, setAvailableCases] = useState<ClinicalCaseRecord[]>([]);
  const [solvedCases, setSolvedCases] = useState<ClinicalCaseRecord[]>([]);
  const [hiddenInCooldownCount, setHiddenInCooldownCount] = useState(0);
  const [allPoolCasesSolved, setAllPoolCasesSolved] = useState(false);
  const [nextDailyDropAt, setNextDailyDropAt] = useState<string | null>(null);
  const [unlockCost, setUnlockCost] = useState<number>(CASE_UNLOCK_CREDIT_COST);
  const [activeTab, setActiveTab] = useState<CasesTab>('available');

  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const [selectedCase, setSelectedCase] = useState<ClinicalCaseRecord | null>(null);
  const [loadingCaseDetail, setLoadingCaseDetail] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [adminDifficulty, setAdminDifficulty] = useState<CaseDifficulty>('medium');
  const [topic, setTopic] = useState('');
  const [generatingOrSearching, setGeneratingOrSearching] = useState(false);

  const [diagnosis, setDiagnosis] = useState('');
  const [treatment, setTreatment] = useState('');
  const [grading, setGrading] = useState<ClinicalCaseGrading | null>(null);
  const [showResultView, setShowResultView] = useState(false);
  const [loadingNextCase, setLoadingNextCase] = useState(false);
  const [gradingsRemaining, setGradingsRemaining] = useState<number | undefined>(undefined);

  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);
  const [insufficientUnlockError, setInsufficientUnlockError] = useState<string | null>(null);
  const [remoteCaseIds, setRemoteCaseIds] = useState<Set<string>>(() => new Set());
  const [sharedPoolMap, setSharedPoolMap] = useState<
    Record<string, { poolCaseId: string; caseId: string | null }>
  >({});

  const loadCases = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const [localRes, sharedRes, remoteRes] = await Promise.allSettled([
        medPilotApi.listCasesPool(),
        medPilotApi.listSharedCasePool(50, 0),
        medPilotApi.listRemoteCases({ limit: 50, offset: 0 }),
      ]);

      if (
        localRes.status === 'rejected' &&
        sharedRes.status === 'rejected' &&
        remoteRes.status === 'rejected'
      ) {
        throw localRes.reason;
      }

      const localData = localRes.status === 'fulfilled' ? localRes.value : null;
      const localAvailable = (localData?.availableCases || []).map((item) =>
        normalizeClinicalCaseRecord(item),
      );
      const localSolved = (localData?.solvedCases || []).map((item) =>
        normalizeClinicalCaseRecord(item),
      );

      const merged = mergeLocalAndRemoteCases({
        localAvailable,
        localSolved,
        sharedPool: sharedRes.status === 'fulfilled' ? sharedRes.value.cases : [],
        remoteCasesRaw: remoteRes.status === 'fulfilled' ? remoteRes.value.cases : [],
      });

      setAvailableCases(merged.availableCases);
      setSolvedCases(merged.solvedCases);
      setRemoteCaseIds(new Set(merged.remoteCaseIds));
      setSharedPoolMap(merged.sharedPoolByRecordId);
      setHiddenInCooldownCount(localData?.hiddenInCooldownCount || 0);
      setAllPoolCasesSolved(
        Boolean(localData?.allPoolCasesSolved) &&
          !merged.availableCases.some((c) => Boolean(merged.sharedPoolByRecordId[c.id])),
      );
      setNextDailyDropAt(localData?.nextDailyDropAt || null);
      setUnlockCost(localData?.unlockCost || CASE_UNLOCK_CREDIT_COST);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Failed to load clinical cases.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const requestedCaseId = searchParams.get('caseId')?.trim() || '';
  const requestedPoolCaseId = searchParams.get('poolCaseId')?.trim() || '';

  useEffect(() => {
    if (loadingList) return;
    const deepLinkKey = requestedPoolCaseId
      ? `pool:${requestedPoolCaseId}`
      : requestedCaseId
        ? `case:${requestedCaseId}`
        : '';
    if (!deepLinkKey || handledDeepLinkRef.current === deepLinkKey) {
      return;
    }
    handledDeepLinkRef.current = deepLinkKey;

    const openDeepLinkedCase = async () => {
      if (requestedPoolCaseId) {
        const matchedEntry = Object.entries(sharedPoolMap).find(
          ([recId, info]) =>
            info.poolCaseId === requestedPoolCaseId || recId === requestedPoolCaseId,
        );
        const matchInAvailable = matchedEntry
          ? availableCases.find((c) => c.id === matchedEntry[0])
          : availableCases.find((c) => c.id === requestedPoolCaseId);
        if (matchInAvailable) {
          setActiveTab('available');
          await openCase(matchInAvailable);
          return;
        }
        try {
          const started = await medPilotApi.startSharedPoolCase(requestedPoolCaseId);
          const fullNormalized = normalizeClinicalCaseRecord({
            ...started.case,
            isUnlocked: true,
          });
          setRemoteCaseIds((prev) => new Set([...prev, fullNormalized.id]));
          setSharedPoolMap((prev) => ({
            ...prev,
            [fullNormalized.id]: {
              poolCaseId: requestedPoolCaseId,
              caseId: fullNormalized.id,
            },
          }));
          setAvailableCases((prev) => [
            fullNormalized,
            ...prev.filter((c) => c.id !== fullNormalized.id),
          ]);
          setActiveTab('available');
          setSelectedCase(fullNormalized);
          setDiagnosis('');
          setTreatment('');
          setGrading(null);
          setShowResultView(false);
          setGradingsRemaining(undefined);
        } catch (err) {
          setError({
            message: err instanceof Error ? err.message : 'Unable to open shared case study.',
            isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
          });
        }
        return;
      }

      if (requestedCaseId) {
        const availMatch = availableCases.find((c) => c.id === requestedCaseId);
        if (availMatch) {
          setActiveTab('available');
          await openCase(availMatch);
          return;
        }
        const solvedMatch = solvedCases.find((c) => c.id === requestedCaseId);
        if (solvedMatch) {
          setActiveTab('solved');
          await openCase(solvedMatch);
          return;
        }
        try {
          let match: unknown;
          let isRemoteMatch = false;
          try {
            const res = await medPilotApi.getCaseById(requestedCaseId);
            match = Array.isArray(res?.cases) ? res.cases[0] : undefined;
          } catch {
            const remoteRes = await medPilotApi.listRemoteCases({ caseId: requestedCaseId });
            match = Array.isArray(remoteRes?.cases) ? remoteRes.cases[0] : undefined;
            isRemoteMatch = Boolean(match);
          }
          if (match) {
            const normalized = normalizeClinicalCaseRecord(match as Record<string, unknown>);
            if (isRemoteMatch && normalized.id) {
              setRemoteCaseIds((prev) => new Set([...prev, normalized.id]));
            }
            setAvailableCases((prev) => [
              normalized,
              ...prev.filter((c) => c.id !== normalized.id),
            ]);
            setActiveTab('available');
            await openCase(normalized);
          }
        } catch (err) {
          setError({
            message: err instanceof Error ? err.message : 'Unable to open case study.',
            isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
          });
        }
      }
    };

    void openDeepLinkedCase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingList, requestedCaseId, requestedPoolCaseId]);

  const setIsCaseDetailOpen = onboarding?.setIsCaseDetailOpen;
  const setSuppressCompletionModal = onboarding?.setSuppressCompletionModal;

  useEffect(() => {
    setIsCaseDetailOpen?.(Boolean(selectedCase));
    return () => {
      setIsCaseDetailOpen?.(false);
    };
  }, [selectedCase, setIsCaseDetailOpen]);

  useEffect(() => {
    setSuppressCompletionModal?.(Boolean(grading && showResultView));
    return () => {
      setSuppressCompletionModal?.(false);
    };
  }, [grading, showResultView, setSuppressCompletionModal]);

  const genSampleSeq = onboarding?.caseGeneratorSampleTrigger?.seq ?? 0;
  const genSampleTopic = onboarding?.caseGeneratorSampleTrigger?.topic ?? '';
  const genSampleDifficulty = onboarding?.caseGeneratorSampleTrigger?.difficulty;

  useEffect(() => {
    if (!genSampleSeq) return;
    if (isAdmin && genSampleDifficulty) {
      setAdminDifficulty(genSampleDifficulty);
    }
    if (genSampleTopic) setTopic(genSampleTopic);
  }, [genSampleSeq, genSampleTopic, genSampleDifficulty, isAdmin]);

  const ansSampleSeq = onboarding?.caseAnswerSampleTrigger?.seq ?? 0;
  const ansSampleDiagnosis = onboarding?.caseAnswerSampleTrigger?.diagnosis ?? '';
  const ansSampleTreatment = onboarding?.caseAnswerSampleTrigger?.treatment ?? '';

  useEffect(() => {
    if (!ansSampleSeq) return;
    if (ansSampleDiagnosis) setDiagnosis(ansSampleDiagnosis);
    if (ansSampleTreatment) setTreatment(ansSampleTreatment);
  }, [ansSampleSeq, ansSampleDiagnosis, ansSampleTreatment]);

  const handlePrimaryCaseAction = async (e: FormEvent) => {
    e.preventDefault();
    if (generatingOrSearching) return;
    setGeneratingOrSearching(true);
    setError(null);
    setInsufficientUnlockError(null);

    try {
      if (isAdmin) {
        // Admin generates a fresh AI case study into the shared pool
        const res = await medPilotApi.generateCase(adminDifficulty, topic);
        const generated = normalizeClinicalCaseRecord(res.case);
        setAvailableCases((prev) => [generated, ...prev.filter((c) => c.id !== generated.id)]);
        setSearchNotice(null);
        setAllPoolCasesSolved(false);
        setActiveTab('available');
        setSelectedCase(generated);
        setDiagnosis('');
        setTreatment('');
        setGrading(null);
        setShowResultView(false);
        setGradingsRemaining(undefined);
        setTopic('');
        void refreshProfile();
        onboarding?.reportEvent('case_generated');
      } else {
        // Normal learners randomly select an unsolved case from the admin-generated pool
        const res = await medPilotApi.searchCasesPool(topic);
        setAllPoolCasesSolved(Boolean(res.allPoolCasesSolved));
        if (res.nextDailyDropAt) {
          setNextDailyDropAt(res.nextDailyDropAt);
        }

        if (res.matchedCase) {
          const drawnCase = normalizeClinicalCaseRecord(res.matchedCase);
          setAvailableCases((prev) => [drawnCase, ...prev.filter((c) => c.id !== drawnCase.id)]);
          setSearchNotice(null);
          setActiveTab('available');
          setSelectedCase(drawnCase);
          setDiagnosis('');
          setTreatment('');
          setGrading(null);
          setShowResultView(false);
          setGradingsRemaining(undefined);
          setTopic('');
          onboarding?.reportEvent('case_generated');
        } else if (res.exhausted) {
          const unstartedSharedEntry = Object.entries(sharedPoolMap).find(
            ([, info]) => !info.caseId,
          );
          if (unstartedSharedEntry) {
            const started = await medPilotApi.startSharedPoolCase(
              unstartedSharedEntry[1].poolCaseId,
            );
            const fullStarted = normalizeClinicalCaseRecord({ ...started.case, isUnlocked: true });
            setRemoteCaseIds((prev) => new Set([...prev, fullStarted.id]));
            setAvailableCases((prev) => [
              fullStarted,
              ...prev.filter(
                (c) => c.id !== unstartedSharedEntry[0] && c.id !== fullStarted.id,
              ),
            ]);
            setSelectedCase(fullStarted);
            setDiagnosis('');
            setTreatment('');
            setGrading(null);
            setShowResultView(false);
            setGradingsRemaining(undefined);
            setSearchNotice(null);
          } else {
            setSearchNotice(null);
            void loadCases();
          }
        } else {
          setSearchNotice(res.message || 'No unsolved cases matched that keyword.');
        }
      }
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : isAdmin
            ? 'Unable to generate clinical case.'
            : 'Unable to find an unsolved case in the pool.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setGeneratingOrSearching(false);
    }
  };

  const openCase = async (rawRecord: ClinicalCaseRecord) => {
    const normalized = normalizeClinicalCaseRecord(rawRecord);
    setSelectedCase(normalized);
    setDiagnosis('');
    setTreatment('');
    setGrading(null);
    setShowResultView(false);
    setGradingsRemaining(undefined);
    setInsufficientUnlockError(null);

    const sharedEntry = sharedPoolMap[normalized.id];
    if (sharedEntry && !sharedEntry.caseId) {
      setLoadingCaseDetail(true);
      try {
        const started = await medPilotApi.startSharedPoolCase(sharedEntry.poolCaseId);
        const fullNormalized = normalizeClinicalCaseRecord({
          ...started.case,
          isUnlocked: true,
        });
        setRemoteCaseIds((prev) => new Set([...prev, fullNormalized.id]));
        setSharedPoolMap((prev) => {
          const next = { ...prev };
          delete next[normalized.id];
          next[fullNormalized.id] = {
            poolCaseId: sharedEntry.poolCaseId,
            caseId: fullNormalized.id,
          };
          return next;
        });
        setSelectedCase(fullNormalized);
        setAvailableCases((prev) => [
          fullNormalized,
          ...prev.filter((c) => c.id !== normalized.id && c.id !== fullNormalized.id),
        ]);
      } catch (err) {
        setError({
          message:
            err instanceof Error ? err.message : 'Unable to start shared pool case study.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      } finally {
        setLoadingCaseDetail(false);
      }
      return;
    }

    const canHaveDetails = normalized.isUnlocked !== false || isAdmin || Boolean(normalized.isSolved);
    if (canHaveDetails && !hasCaseDetails(normalized) && normalized.id) {
      setLoadingCaseDetail(true);
      try {
        const res = remoteCaseIds.has(normalized.id)
          ? await medPilotApi.listRemoteCases({ caseId: normalized.id })
          : await medPilotApi.getCaseById(normalized.id);
        const match = Array.isArray(res?.cases) ? res.cases[0] : undefined;
        if (match) {
          const fullNormalized = normalizeClinicalCaseRecord({
            ...(match as Record<string, unknown>),
            isUnlocked: true,
          });
          setSelectedCase(fullNormalized);
          setAvailableCases((prev) =>
            prev.map((c) => (c.id === fullNormalized.id ? fullNormalized : c)),
          );
          setSolvedCases((prev) =>
            prev.map((c) => (c.id === fullNormalized.id ? fullNormalized : c)),
          );
        }
      } catch (err) {
        setError({
          message: err instanceof Error ? err.message : 'Unable to load full clinical case.',
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      } finally {
        setLoadingCaseDetail(false);
      }
    }
  };

  const handleUnlockSelectedCase = async () => {
    if (!selectedCase || unlockingId) return;
    setUnlockingId(selectedCase.id);
    setError(null);
    setInsufficientUnlockError(null);

    try {
      const res = await medPilotApi.unlockCase(selectedCase.id);
      const unlocked = normalizeClinicalCaseRecord(res.case);
      setSelectedCase(unlocked);
      setAvailableCases((prev) => prev.map((c) => (c.id === unlocked.id ? unlocked : c)));
      void refreshProfile();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : `Unable to unlock case study (${unlockCost} credits required).`;
      if (err instanceof MedPilotApiError && err.status === 402) {
        setInsufficientUnlockError(message);
      } else {
        setError({
          message,
          isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
        });
      }
    } finally {
      setUnlockingId(null);
    }
  };

  const handleDeletePoolCase = async (caseId: string) => {
    if (!isAdmin || deletingId) return;
    setDeletingId(caseId);
    setError(null);
    try {
      await medPilotApi.deletePoolCase(caseId);
      setAvailableCases((prev) => prev.filter((c) => c.id !== caseId));
      setSolvedCases((prev) => prev.filter((c) => c.id !== caseId));
      if (selectedCase?.id === caseId) {
        setSelectedCase(null);
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to delete case from pool.',
        isConfigMissing: false,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleGradeCase = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !diagnosis.trim() || !treatment.trim()) return;
    setSubmitting(true);
    setError(null);
    const trimmedDiag = diagnosis.trim();
    const trimmedTreat = treatment.trim();
    try {
      const isRemote = remoteCaseIds.has(selectedCase.id);
      const res: {
        grading: ClinicalCaseGrading;
        gradingsRemaining?: number;
        solvedAt?: string;
        allPoolCasesSolved?: boolean;
        nextDailyDropAt?: string;
      } = isRemote
        ? await medPilotApi.gradeRemoteCase(
            selectedCase.id,
            trimmedDiag,
            trimmedTreat,
            selectedCase.title,
          )
        : await medPilotApi.gradeCase(
            selectedCase.id,
            trimmedDiag,
            trimmedTreat,
            selectedCase.title,
          );
      const nextGrading = normalizeClinicalCaseGrading({
        ...res.grading,
        studentDiagnosis: res.grading.studentDiagnosis || trimmedDiag,
        studentTreatment: res.grading.studentTreatment || trimmedTreat,
      });
      setGrading(nextGrading);
      setShowResultView(true);
      setGradingsRemaining(res.gradingsRemaining);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      // Move solved case immediately to Solved tab while keeping result view intact
      const newAttempt: ClinicalCaseAttempt = {
        id: `att-${Date.now().toString(36)}`,
        diagnosis: trimmedDiag,
        treatment: trimmedTreat,
        score: nextGrading.score,
        diagnosis_correct: nextGrading.diagnosisCorrect,
        diagnosis_score: nextGrading.diagnosisScore,
        treatment_score: nextGrading.treatmentScore,
        grading: nextGrading,
        created_at: res.solvedAt || new Date().toISOString(),
      };
      setSelectedCase((prev) =>
        prev
          ? {
              ...prev,
              isSolved: true,
              solvedAt: res.solvedAt || new Date().toISOString(),
              attempts: [newAttempt, ...(prev.attempts ?? [])],
            }
          : prev,
      );
      if (res.allPoolCasesSolved !== undefined) {
        setAllPoolCasesSolved(Boolean(res.allPoolCasesSolved));
      }
      if (res.nextDailyDropAt) {
        setNextDailyDropAt(res.nextDailyDropAt);
      }
      void loadCases();
      onboarding?.reportEvent('case_graded');
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to grade case response.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTryAnotherCase = async () => {
    if (loadingNextCase) return;
    if (isAdmin) {
      setSelectedCase(null);
      setGrading(null);
      setShowResultView(false);
      setInsufficientUnlockError(null);
      setError(null);
      return;
    }

    setLoadingNextCase(true);
    setError(null);
    try {
      const res = await medPilotApi.searchCasesPool('');
      setAllPoolCasesSolved(Boolean(res.allPoolCasesSolved));
      if (res.nextDailyDropAt) {
        setNextDailyDropAt(res.nextDailyDropAt);
      }
      if (res.matchedCase) {
        const nextCase = normalizeClinicalCaseRecord(res.matchedCase);
        setAvailableCases((prev) => [nextCase, ...prev.filter((c) => c.id !== nextCase.id)]);
        setActiveTab('available');
        setSelectedCase(nextCase);
        setDiagnosis('');
        setTreatment('');
        setGrading(null);
        setShowResultView(false);
        setGradingsRemaining(undefined);
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else {
        setSelectedCase(null);
        setGrading(null);
        setShowResultView(false);
        void loadCases();
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to load another case study.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoadingNextCase(false);
    }
  };

  const handleOpenAttemptResult = (attempt: ClinicalCaseAttempt) => {
    if (!selectedCase) return;
    const restored = normalizeClinicalCaseGrading(
      attempt.grading ?? {
        score: attempt.score ?? 0,
        diagnosisCorrect: Boolean(attempt.diagnosis_correct),
        diagnosisScore: attempt.diagnosis_score,
        treatmentScore: attempt.treatment_score,
        studentDiagnosis: attempt.diagnosis,
        studentTreatment: attempt.treatment,
        expectedDiagnosis: selectedCase.title,
        expectedTreatment: [],
        explanation:
          attempt.diagnosis_correct
            ? `You correctly identified ${selectedCase.title}.`
            : `Review the recommended diagnosis and treatment for ${selectedCase.title}.`,
        stgReferences: selectedCase.citations,
      },
    );
    if (attempt.diagnosis) setDiagnosis(attempt.diagnosis);
    if (attempt.treatment) setTreatment(attempt.treatment);
    setGrading(restored);
    setShowResultView(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderListBlock = (title: string, rawItems?: unknown) => {
    const items = normalizeClinicalList(rawItems);
    if (items.length === 0) return null;
    return (
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">{title}</h3>
        <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc list-inside">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </div>
    );
  };

  const selectedIsLocked =
    Boolean(selectedCase) &&
    selectedCase?.isUnlocked === false &&
    !selectedCase?.isSolved &&
    !isAdmin;

  const selectedContent = selectedCase?.case ?? {};
  const selectedDetailMeta = selectedCase ? getBlindCaseDetailMeta(selectedCase, grading) : null;
  const patientText = formatClinicalValue(selectedContent.patient);
  const complaintText = formatClinicalValue(selectedContent.presentingComplaint);
  const historyText = formatClinicalValue(selectedContent.history);
  const taskText = formatClinicalValue(selectedContent.task);

  const displayedAvailable = availableCases;
  const displayedList = activeTab === 'solved' ? solvedCases : displayedAvailable;
  const currentCredits = profile?.credits ?? 0;

  return (
    <AuthenticatedShell pageTitle="Pharmacy Cases">
      {error && (
        <div className="mb-5">
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={selectedCase ? () => setError(null) : loadCases}
          />
        </div>
      )}

      {selectedCase && grading && showResultView ? (
        <CaseGradingResultView
          caseRecord={selectedCase}
          grading={grading}
          submittedDiagnosis={diagnosis}
          submittedTreatment={treatment}
          gradingsRemaining={gradingsRemaining}
          loadingNextCase={loadingNextCase}
          isAdmin={isAdmin}
          onTryAnotherCase={() => void handleTryAnotherCase()}
          onReviewCaseNotes={() => {
            setShowResultView(false);
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          onBackToAllCases={() => {
            setSelectedCase(null);
            setGrading(null);
            setShowResultView(false);
            setInsufficientUnlockError(null);
            setError(null);
          }}
        />
      ) : selectedCase ? (
        <div key={selectedCase.id} className="space-y-5 max-w-4xl mx-auto min-w-0 animate-app-enter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCase(null);
                setGrading(null);
                setShowResultView(false);
                setInsufficientUnlockError(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              All Pharmacy Cases
            </button>

            {selectedCase.isSolved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Solved · Saved in Solved Cases tab
              </span>
            )}
          </div>

          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-7 space-y-5 min-w-0 overflow-hidden break-words">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 capitalize">
                <span>{selectedDetailMeta?.metaLabel}</span>
                {selectedCase.visibleUntil && !selectedCase.isSolved && (
                  <span className="font-mono text-amber-700 dark:text-amber-400 normal-case">
                    · {formatRemainingWindow(selectedCase.visibleUntil)}
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                {selectedDetailMeta?.headline}
              </h2>
              {selectedDetailMeta?.subtitle && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {selectedDetailMeta.subtitle}
                </p>
              )}
            </div>

            {selectedIsLocked ? (
              <div
                data-testid="case-unlock-gate"
                className="rounded-2xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/20 p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
                      Unlock Case Study ({unlockCost} Credits)
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {selectedCase.teaser ||
                        `Spend ${unlockCost} credits once to unlock the full Ghana community pharmacy consultation, clinical findings, and STG grading.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-teal-200/70 dark:border-teal-900/50">
                  <div className="inline-flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                    <Coins className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <span>
                      Your balance: <strong>{currentCredits}</strong> credits · Unlock cost:{' '}
                      <strong>{unlockCost}</strong> credits
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {currentCredits < unlockCost && (
                      <Link
                        to="/pricing"
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 text-teal-700 dark:border-teal-500 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-sm font-semibold inline-flex items-center justify-center transition-colors"
                      >
                        Top Up Credits
                      </Link>
                    )}
                    <button
                      type="button"
                      data-testid="unlock-case-button"
                      disabled={unlockingId === selectedCase.id}
                      onClick={() => void handleUnlockSelectedCase()}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      {unlockingId === selectedCase.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Unlock className="w-4 h-4" aria-hidden="true" />
                      )}
                      Unlock for {unlockCost} Credits
                    </button>
                  </div>
                </div>

                {insufficientUnlockError && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                    <span>{insufficientUnlockError}</span>
                    <Link
                      to="/pricing"
                      className="font-semibold underline text-teal-800 dark:text-teal-300"
                    >
                      Get Credits →
                    </Link>
                  </div>
                )}
              </div>
            ) : loadingCaseDetail ? (
              <CaseDetailSkeleton />
            ) : (
              <>
                {!hasCaseDetails(selectedCase) ? (
                  <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-400">
                    Clinical presentation fields were not included in this case record. You can still submit your diagnosis and management plan below.
                  </div>
                ) : (
                  <>
                    {patientText && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                          Patient Profile
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {patientText}
                        </p>
                      </div>
                    )}

                    {complaintText && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                          Presenting Complaint
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {complaintText}
                        </p>
                      </div>
                    )}

                    {historyText && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                          Consultation &amp; Medication History
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {historyText}
                        </p>
                      </div>
                    )}

                    {renderListBlock('Symptoms', selectedContent.symptoms)}
                    {renderListBlock('Pharmacy Checks & Vitals', selectedContent.vitalSigns)}
                    {renderListBlock('Visible Counter Observations', selectedContent.examinationFindings)}
                    {renderListBlock('Pharmacy Point-of-Care Checks', selectedContent.investigations)}

                    {taskText && (
                      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                        <h3 className="text-xs font-semibold text-teal-700 dark:text-teal-400 uppercase tracking-wide">
                          Pharmacy Triage &amp; Assessment Task
                        </h3>
                        <p className="mt-1 text-sm text-slate-900 dark:text-white leading-relaxed">
                          {taskText}
                        </p>
                      </div>
                    )}
                  </>
                )}

                {selectedDetailMeta?.showCitations &&
                  selectedCase.citations &&
                  selectedCase.citations.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-white">STG Context Sources</p>
                      {selectedCase.citations.map((ref, idx) => (
                        <p key={idx} className="text-slate-600 dark:text-slate-400">
                          <span className="font-medium text-teal-700 dark:text-teal-400">
                            {formatClinicalValue(ref.documentTitle) || 'Ghana STG'}
                          </span>
                          {ref.chapter && <span> · {formatClinicalValue(ref.chapter)}</span>}
                          {ref.section && <span> · {formatClinicalValue(ref.section)}</span>}
                          {ref.pageStart && (
                            <span className="font-mono tabular-nums"> · p. {ref.pageStart}</span>
                          )}
                        </p>
                      ))}
                    </div>
                  )}

                <form
                  onSubmit={handleGradeCase}
                  data-tour-highlighted={
                    onboarding?.activeTarget === 'case-solver' ? 'true' : undefined
                  }
                  className={`pt-4 border-t space-y-4 ${
                    onboarding?.activeTarget === 'case-solver'
                      ? 'border-teal-600 rounded-xl p-4 ring-2 ring-teal-600/80 bg-teal-50/30 dark:bg-teal-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <label
                      htmlFor="case-diagnosis-input"
                      className="block text-sm font-medium text-slate-900 dark:text-white mb-1.5"
                    >
                      Working Impression / Differential Diagnosis
                    </label>
                    <input
                      id="case-diagnosis-input"
                      type="text"
                      required
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder="Enter your working impression (suspected condition, medicine problem, or red flags)..."
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600 scroll-mb-28"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="case-treatment-input"
                      className="block text-sm font-medium text-slate-900 dark:text-white mb-1.5"
                    >
                      Pharmacy Management, Counseling &amp; Referral Plan
                    </label>
                    <textarea
                      id="case-treatment-input"
                      rows={4}
                      required
                      value={treatment}
                      onChange={(e) => setTreatment(e.target.value)}
                      placeholder="Outline Ghana STG / OTC treatment & dosing, RDT or prescription check, patient counseling, or whether urgent/same-day referral is required..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600 scroll-mb-28"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={submitting || !diagnosis.trim() || !treatment.trim()}
                        className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors scroll-mb-28"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                        Submit for STG Grading
                      </button>
                      {grading && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowResultView(true);
                            if (typeof window !== 'undefined') {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }
                          }}
                          className="min-h-[48px] px-4 py-3 rounded-xl border border-teal-700 text-teal-700 dark:border-teal-500 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-sm font-semibold transition-colors"
                        >
                          View Results ({grading.score}%)
                        </button>
                      )}
                    </div>
                    {gradingsRemaining !== undefined && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        Gradings remaining on this case: {gradingsRemaining}
                      </span>
                    )}
                  </div>
                </form>

                {selectedCase.attempts && selectedCase.attempts.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Previous Grading Attempts
                    </h3>
                    <div className="space-y-2">
                      {selectedCase.attempts.map((attempt) => (
                        <button
                          key={attempt.id}
                          type="button"
                          onClick={() => handleOpenAttemptResult(attempt)}
                          className="w-full text-left rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">
                              {attempt.diagnosis || 'Submitted Response'}
                            </p>
                            {attempt.created_at && (
                              <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                {new Date(attempt.created_at).toLocaleString()}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {attempt.score !== undefined && (
                              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                                {attempt.score}%
                              </span>
                            )}
                            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-0.5">
                              <span>View Grade</span>
                              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </article>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Exhaustion Banner — shown ONLY once the user has solved all cases in the pool */}
          {!isAdmin && allPoolCasesSolved && (
            <section
              data-testid="daily-cases-exhausted-banner"
              className="rounded-2xl bg-amber-50/95 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <CalendarClock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                    You&apos;ve exhausted your case studies for today
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    You have solved every available case study in the pool. New case studies will appear at 10:00 AM tomorrow.
                  </p>
                </div>
              </div>
              <div className="text-xs font-mono text-amber-900 dark:text-amber-200 shrink-0 tabular-nums">
                Next drop: {formatDailyDropTime(nextDailyDropAt)}
              </div>
            </section>
          )}

          {/* Admin Generator OR Learner Random Pool Draw */}
          <section
            data-tour-highlighted={
              onboarding?.activeTarget === 'case-generator' ? 'true' : undefined
            }
            className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 sm:p-6 transition-shadow ${
              onboarding?.activeTarget === 'case-generator'
                ? 'border-teal-600 ring-2 ring-teal-600/80 ring-offset-2 dark:ring-offset-slate-950'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                  {isAdmin
                    ? 'Generate New Pharmacy Case (Admin Pool)'
                    : 'Practice a Pharmacy Case Study'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {isAdmin
                    ? 'Admin AI generator: publish a new Ghana community pharmacy counter vignette into the shared learner case pool.'
                    : `Click Generate Case to draw a random unsolved case study from the curated pool. Each new case costs ${unlockCost} credits to unlock.`}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                <Shuffle className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                {isAdmin ? 'Admin publisher' : 'Random unsolved draw'}
              </span>
            </div>

            <form
              onSubmit={handlePrimaryCaseAction}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              {isAdmin && (
                <div className="sm:col-span-3">
                  <label
                    htmlFor="case-difficulty"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Difficulty
                  </label>
                  <select
                    id="case-difficulty"
                    value={adminDifficulty}
                    onChange={(e) => setAdminDifficulty(e.target.value as CaseDifficulty)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              )}

              <div className={isAdmin ? 'sm:col-span-6' : 'sm:col-span-9'}>
                <label
                  htmlFor="case-topic"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  {isAdmin
                    ? 'Pharmacy Topic or Counter Request (optional)'
                    : 'Filter by Topic or Keyword (optional — leave blank for any case)'}
                </label>
                <input
                  id="case-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Malaria RDT, Red Eye, Paediatric Diarrhoea, NSAID Heartburn"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  data-testid="cases-primary-action-button"
                  disabled={generatingOrSearching}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {generatingOrSearching ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : isAdmin ? (
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Shuffle className="w-4 h-4" aria-hidden="true" />
                  )}
                  Generate Case
                </button>
              </div>
            </form>

            {searchNotice && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>{searchNotice}</span>
                {topic.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setTopic('');
                      setSearchNotice(null);
                    }}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Clear Keyword
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Available vs Solved Tabs */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Case studies views"
                className="inline-flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'available'}
                  data-testid="cases-tab-available"
                  onClick={() => setActiveTab('available')}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    activeTab === 'available'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                  }`}
                >
                  Available Cases ({displayedAvailable.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'solved'}
                  data-testid="cases-tab-solved"
                  onClick={() => setActiveTab('solved')}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    activeTab === 'solved'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                  }`}
                >
                  Solved Cases ({solvedCases.length})
                </button>
              </div>

              {hiddenInCooldownCount > 0 && activeTab === 'available' && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hiddenInCooldownCount} unsolved case{hiddenInCooldownCount === 1 ? '' : 's'} currently rotating after 24h and will reappear later.
                </p>
              )}
            </div>

            {generatingOrSearching && isAdmin && <CaseGeneratingSkeleton />}

            {loadingList ? (
              <CasesGridSkeleton count={3} />
            ) : displayedList.length === 0 ? (
              <div
                data-testid="cases-empty-state"
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center"
              >
                <Stethoscope
                  className="w-9 h-9 text-teal-700 dark:text-teal-400 mx-auto"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
                  {activeTab === 'solved'
                    ? 'No solved cases yet'
                    : allPoolCasesSolved
                    ? 'All cases in today’s pool solved'
                    : 'No cases drawn yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {activeTab === 'solved'
                    ? `Click Generate Case to draw a case, unlock it for ${unlockCost} credits, and submit your diagnosis & plan to move it here.`
                    : allPoolCasesSolved
                    ? 'You have completed every available case study for today. New case studies will appear at 10:00 AM tomorrow.'
                    : 'Click Generate Case above to pull a random unsolved case study from the pool.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedList.map((item) => {
                  const latestAttempt = item.attempts?.[0];
                  const cardMeta = getBlindCaseCardMeta(item);
                  const isLocked = item.isUnlocked === false && !item.isSolved && !isAdmin;
                  const windowLeft = !item.isSolved ? formatRemainingWindow(item.visibleUntil) : null;

                  return (
                    <div
                      key={item.id}
                      data-testid={`case-card-${item.id}`}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 p-5 flex flex-col justify-between transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => void openCase(item)}
                        className="app-press text-left flex-1 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 capitalize">
                            <span className="truncate">{cardMeta.metaLabel}</span>
                            {latestAttempt && latestAttempt.score !== undefined ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-mono font-semibold tabular-nums shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                {latestAttempt.score}%
                              </span>
                            ) : isLocked ? (
                              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-mono font-semibold tabular-nums shrink-0 normal-case">
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                {item.unlockCost ?? unlockCost} cr
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium shrink-0 normal-case">
                                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                {isAdmin ? 'Admin' : 'Unlocked'}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 font-display font-semibold text-base text-slate-900 dark:text-white line-clamp-2">
                            {isAdmin && item.title ? item.title : cardMeta.headline}
                          </h3>
                          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                            {cardMeta.preview}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                          <span className="inline-flex items-center gap-1.5">
                            {isLocked ? `Unlock Case (${item.unlockCost ?? unlockCost} credits)` : 'Open Case'}
                          </span>
                          <div className="flex items-center gap-2">
                            {windowLeft && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                {windowLeft}
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          </div>
                        </div>
                      </button>

                      {isAdmin && !remoteCaseIds.has(item.id) && !sharedPoolMap[item.id] && (
                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            aria-label={`Remove case ${item.title || item.id} from pool`}
                            onClick={() => void handleDeletePoolCase(item.id)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1"
                          >
                            {deletingId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

    </AuthenticatedShell>
  );
}
