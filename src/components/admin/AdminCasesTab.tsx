import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { medPilotApi } from '../../services/api';
import type {
  AdminCasePoolItem,
  AdminGenerationJob,
  AdminGenerationProgressEvent,
  AdminGenerationTopic,
  CaseDifficulty,
  ClinicalCaseRecord,
} from '../../types/medpilot';
import { findRecoverableGenerationJob } from '../../utils/lovableBackendUpdates';

interface AdminCasesTabProps {
  localPoolCases: ClinicalCaseRecord[];
  localPoolTotal: number;
  localCoveredCount: number;
  localCatalogTotal: number;
  onLocalPoolUpdate: (data: {
    cases: ClinicalCaseRecord[];
    totalPoolCount: number;
    coveredCatalogCount: number;
    catalogTotalCount: number;
  }) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminCasesTab({
  localPoolCases,
  localPoolTotal,
  localCoveredCount,
  localCatalogTotal,
  onLocalPoolUpdate,
  onNotice,
  onError,
}: AdminCasesTabProps) {
  const [difficulty, setDifficulty] = useState<CaseDifficulty>('medium');
  const [customTopic, setCustomTopic] = useState('');
  const [generatingSse, setGeneratingSse] = useState(false);
  const [sseProgress, setSseProgress] = useState<AdminGenerationProgressEvent | null>(null);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);

  const [remotePool, setRemotePool] = useState<AdminCasePoolItem[]>([]);
  const [remoteTotal, setRemoteTotal] = useState(0);
  const [loadingRemote, setLoadingRemote] = useState(true);
  const [togglingPoolId, setTogglingPoolId] = useState<string | null>(null);
  const [expandedAnswerId, setExpandedAnswerId] = useState<string | null>(null);

  const [topics, setTopics] = useState<AdminGenerationTopic[]>([]);
  const [topicsModel, setTopicsModel] = useState<string | undefined>(undefined);
  const [showTopics, setShowTopics] = useState(false);

  const [jobs, setJobs] = useState<AdminGenerationJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  const [search, setSearch] = useState('');
  const [deletingLocalId, setDeletingLocalId] = useState<string | null>(null);
  const [generatingLocal, setGeneratingLocal] = useState(false);

  const loadRemoteData = useCallback(async () => {
    setLoadingRemote(true);
    try {
      const [poolRes, jobsRes, topicsRes] = await Promise.allSettled([
        medPilotApi.adminListCasePool(50, 0),
        medPilotApi.adminListGenerationJobs(20, 0),
        medPilotApi.adminListGenerationTopics(),
      ]);
      if (poolRes.status === 'fulfilled') {
        setRemotePool(poolRes.value.cases);
        setRemoteTotal(poolRes.value.total);
      }
      if (jobsRes.status === 'fulfilled') {
        setJobs(jobsRes.value.jobs.filter((j) => j.action.includes('cases') || !j.action));
      }
      if (topicsRes.status === 'fulfilled') {
        setTopics(topicsRes.value.topics);
        setTopicsModel(topicsRes.value.model);
      }
    } finally {
      setLoadingRemote(false);
    }
  }, []);

  useEffect(() => {
    void loadRemoteData();
  }, [loadRemoteData]);

  const refreshJobs = async () => {
    setLoadingJobs(true);
    try {
      const res = await medPilotApi.adminListGenerationJobs(20, 0);
      setJobs(res.jobs.filter((j) => j.action.includes('cases') || !j.action));
      const match = findRecoverableGenerationJob(res.jobs, lastIdempotencyKey);
      if (match?.status === 'completed' && match.result?.title) {
        onNotice(`Recovered completed case job: "${match.result.title}". Refreshing Case Pool.`);
        const poolRes = await medPilotApi.adminListCasePool(50, 0).catch(() => null);
        if (poolRes) {
          setRemotePool(poolRes.cases);
          setRemoteTotal(poolRes.total);
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to fetch generation jobs.');
    } finally {
      setLoadingJobs(false);
    }
  };

  const handleGenerateLovableSseCase = async () => {
    if (generatingSse || generatingLocal) return;
    setGeneratingSse(true);
    setSseProgress(null);
    try {
      const done = await medPilotApi.adminGeneratePoolCaseSse(
        { difficulty },
        {
          onIdempotencyKey: (key) => setLastIdempotencyKey(key),
          onProgress: (evt) => setSseProgress(evt),
        },
      );
      const poolRes = await medPilotApi.adminListCasePool(50, 0).catch(() => null);
      if (poolRes) {
        setRemotePool(poolRes.cases);
        setRemoteTotal(poolRes.total);
      }
      await refreshJobs().catch(() => undefined);
      const publishedPoolId = done.result.poolCaseId || '';
      const generatedCaseTitle = done.result.title || done.result.topic || 'New STG Case';
      if (publishedPoolId) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'case',
            itemId: publishedPoolId,
            title: generatedCaseTitle,
            topic: done.result.topic || null,
            difficulty,
            isPaid: false,
            creditCost: 0,
            caseSource: 'shared_pool',
          })
          .catch(() => undefined);
      }
      onNotice(
        `Generated shared case "${generatedCaseTitle}" via Lovable AI (${done.result.topic || difficulty}) and published to the Case Pool.`,
      );
    } catch (err) {
      await refreshJobs().catch(() => undefined);
      onError(
        err instanceof Error
          ? err.message
          : 'Lovable AI case generation stream failed. Check Generation Jobs below before retrying.',
      );
    } finally {
      setGeneratingSse(false);
    }
  };

  const handleGenerateCustomLocalCase = async () => {
    if (generatingSse || generatingLocal) return;
    setGeneratingLocal(true);
    try {
      const res = await medPilotApi.adminGeneratePoolCases({
        count: 1,
        difficulty,
        ...(customTopic.trim() ? { topic: customTopic.trim() } : {}),
      });
      const refreshed = await medPilotApi.adminGetCasePoolStatus().catch(() => null);
      if (refreshed) {
        onLocalPoolUpdate(refreshed);
      }
      setCustomTopic('');
      const firstTitle = res.cases[0]?.title || res.cases[0]?.topic || 'Custom STG Case';
      onNotice(`Added "${firstTitle}" to local STG Case Pool.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate custom local case.');
    } finally {
      setGeneratingLocal(false);
    }
  };

  const handleTogglePoolPublish = async (item: AdminCasePoolItem) => {
    setTogglingPoolId(item.poolCaseId);
    try {
      const res = await medPilotApi.adminUpdateCasePool(item.poolCaseId, !item.isPublished);
      setRemotePool((prev) =>
        prev.map((c) => (c.poolCaseId === item.poolCaseId ? res.case : c)),
      );
      if (!item.isPublished && res.case.isPublished) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'case',
            itemId: res.case.poolCaseId,
            title: res.case.title || res.case.topic || 'New STG Case',
            topic: res.case.topic || null,
            difficulty: res.case.difficulty || null,
            isPaid: false,
            creditCost: 0,
            caseSource: 'shared_pool',
          })
          .catch(() => undefined);
      }
      onNotice(
        `"${item.title || item.topic}" is now ${res.case.isPublished ? 'published to learners' : 'unpublished'}.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update case publish status.');
    } finally {
      setTogglingPoolId(null);
    }
  };

  const handleDeleteLocalPoolCase = async (caseId: string, title: string) => {
    setDeletingLocalId(caseId);
    try {
      await medPilotApi.deletePoolCase(caseId);
      const refreshed = await medPilotApi.adminGetCasePoolStatus().catch(() => null);
      if (refreshed) {
        onLocalPoolUpdate(refreshed);
      }
      onNotice(`Removed "${title}" from local Case Pool.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to remove case study.');
    } finally {
      setDeletingLocalId(null);
    }
  };

  const filteredRemote = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return remotePool;
    return remotePool.filter((c) =>
      [c.title, c.topic, c.difficulty, c.case?.presentingComplaint, c.expectedDiagnosis]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [remotePool, search]);

  const filteredLocal = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return localPoolCases;
    return localPoolCases.filter((c) =>
      [c.title, c.topic, c.difficulty, c.case?.presentingComplaint]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [localPoolCases, search]);

  return (
    <div className="space-y-6">
      {/* Native Lovable AI SSE Generator */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>Generate Shared Case Study (Lovable AI SSE)</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Streams one unique scenario directly from stored Ghana STG passages into the Lovable shared Case Pool with duplicate-similarity protection.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums text-right">
            <p>Lovable Pool: {remoteTotal} cases</p>
            <p>
              Local Pool: {localPoolTotal} ({localCoveredCount}/{localCatalogTotal} covered)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label htmlFor="admin-case-diff" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Difficulty
            </label>
            <select
              id="admin-case-diff"
              disabled={generatingSse || generatingLocal}
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as CaseDifficulty)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div className="sm:col-span-5">
            <button
              type="button"
              data-testid="cases-tab-generate-sse-btn"
              disabled={generatingSse || generatingLocal}
              onClick={() => void handleGenerateLovableSseCase()}
              className="w-full min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {generatingSse ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {generatingSse
                  ? `Generating${sseProgress?.topic ? `: ${sseProgress.topic}` : '...'}`
                  : 'Generate Case Study (Lovable AI)'}
              </span>
            </button>
          </div>

          <div className="sm:col-span-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTopics((v) => !v)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
            >
              {showTopics ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>Weighted STG Topics ({topics.length})</span>
            </button>
          </div>
        </div>

        {sseProgress && (
          <div
            role="status"
            className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-2.5 text-xs font-mono text-teal-900 dark:text-teal-200 flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              Stage: <strong>{sseProgress.stage}</strong>
              {sseProgress.topic ? ` · Topic: ${sseProgress.topic}` : ''}
              {typeof sseProgress.characters === 'number'
                ? ` · ${sseProgress.characters} chars`
                : ''}
            </span>
            {sseProgress.jobId && <span>Job: {sseProgress.jobId}</span>}
          </div>
        )}

        {showTopics && topics.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Weighted STG Topic Catalog{topicsModel ? ` · Model: ${topicsModel}` : ''}
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300 max-h-40 overflow-y-auto">
              {topics.map((t) => (
                <span key={t.name} className="font-mono">
                  {t.name} ({t.weight}x)
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Secondary Custom Topic Local Pool Drawer */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
          <div className="flex-1">
            <label htmlFor="local-case-topic" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Optional Custom Condition (Local Pool Draw)
            </label>
            <input
              id="local-case-topic"
              type="text"
              disabled={generatingLocal || generatingSse}
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Specific illness for local pool (optional)"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={generatingLocal || generatingSse}
            onClick={() => void handleGenerateCustomLocalCase()}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 whitespace-nowrap"
          >
            {generatingLocal ? 'Adding...' : 'Add Custom Local Case'}
          </button>
        </div>
      </section>

      {/* Generation Jobs Recovery */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Case Generation Jobs &amp; Recovery ({jobs.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inspect running or interrupted SSE jobs before retrying so duplicate runs never occur.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingJobs}
            onClick={() => void refreshJobs()}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
          >
            {loadingJobs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Check Jobs</span>
          </button>
        </div>
        {jobs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No recent case generation jobs recorded.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {jobs.slice(0, 6).map((job) => (
              <div key={job.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {job.result?.title || job.topic || job.action} ·{' '}
                    <span className="font-mono uppercase">{job.status}</span>
                  </p>
                  {job.error && <p className="text-red-600 dark:text-red-400">{job.error}</p>}
                </div>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {job.createdAt ? new Date(job.createdAt).toLocaleString() : job.id}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Shared Lovable Pool + Local Pool Review */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Lovable Shared Case Pool ({filteredRemote.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clinically review expected answers and publish/unpublish pool cases for learners.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Filter case pool"
              placeholder="Search condition or title..."
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs"
            />
            <button
              type="button"
              disabled={loadingRemote}
              onClick={() => void loadRemoteData()}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
            >
              {loadingRemote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {loadingRemote ? (
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading Lovable Case Pool...
          </p>
        ) : filteredRemote.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No Lovable shared pool cases found yet. Click Generate Case Study above to create one from your STG manual.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRemote.map((entry) => {
              const title = entry.title || entry.topic || 'Clinical Case';
              const isExpanded = expandedAnswerId === entry.poolCaseId;
              return (
                <div key={entry.poolCaseId} className="py-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        <span className="capitalize font-semibold text-teal-700 dark:text-teal-400">
                          {entry.difficulty}
                        </span>
                        {entry.topic ? ` · ${entry.topic}` : ''}
                        {` · ${entry.isPublished ? 'Published' : 'Unpublished'}`}
                      </p>
                      <p className="font-medium text-sm text-slate-900 dark:text-white truncate">
                        {title}
                      </p>
                      {entry.case?.presentingComplaint && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                          {entry.case.presentingComplaint}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {(entry.expectedDiagnosis || (entry.expectedTreatment?.length ?? 0) > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAnswerId(isExpanded ? null : entry.poolCaseId)
                          }
                          className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          {isExpanded ? 'Hide Answer' : 'Review Answer'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={togglingPoolId === entry.poolCaseId}
                        onClick={() => void handleTogglePoolPublish(entry)}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                          entry.isPublished
                            ? 'border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                            : 'bg-teal-700 text-white'
                        }`}
                      >
                        {togglingPoolId === entry.poolCaseId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : entry.isPublished ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span>{entry.isPublished ? 'Unpublish' : 'Publish'}</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1.5">
                      {entry.expectedDiagnosis && (
                        <p className="text-slate-900 dark:text-white">
                          <span className="font-semibold">Expected Diagnosis:</span>{' '}
                          {entry.expectedDiagnosis}
                        </p>
                      )}
                      {entry.expectedTreatment && entry.expectedTreatment.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            Expected Treatment:
                          </p>
                          <ul className="list-disc list-inside text-slate-700 dark:text-slate-300 mt-0.5 space-y-0.5">
                            {entry.expectedTreatment.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {filteredLocal.length > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Local Server Case Pool ({filteredLocal.length})
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLocal.map((entry) => {
                const title = entry.title || entry.topic || 'Clinical Case';
                const isDeleting = deletingLocalId === entry.id;
                return (
                  <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {title} · <span className="capitalize font-mono text-teal-700 dark:text-teal-400">{entry.difficulty}</span>
                      </p>
                      {entry.case.presentingComplaint && (
                        <p className="text-slate-500 dark:text-slate-400 line-clamp-1">
                          {entry.case.presentingComplaint}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleDeleteLocalPoolCase(entry.id, title)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 inline-flex items-center gap-1 shrink-0"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Delete</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
