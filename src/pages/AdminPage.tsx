import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Coins,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Pill,
  Play,
  Receipt,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import {
  AdminDashboardSkeleton,
  AdminModuleOutlineSkeleton,
} from '../components/Skeleton';
import { AdminTestsTab } from '../components/admin/AdminTestsTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { AdminAnalyticsTab } from '../components/admin/AdminAnalyticsTab';
import { AdminCasesTab } from '../components/admin/AdminCasesTab';
import { AdminKnowledgeTab } from '../components/admin/AdminKnowledgeTab';
import { AdminDrugsTab } from '../components/admin/AdminDrugsTab';
import { AdminSettingsAndLogsTab } from '../components/admin/AdminSettingsAndLogsTab';
import { FirestoreModuleBankPanel } from '../components/admin/FirestoreModuleBankPanel';
import { MarkdownLessonContent } from '../components/learning/MarkdownLessonContent';
import { useAuth } from '../context/AuthContext';
import { MedPilotApiError, medPilotApi } from '../services/api';
import { upsertSingleModuleToFirestore } from '../services/firestoreModulesService';
import { parseMarkdownCourse } from '../utils/moduleMarkdownParser';
import {
  MODULE_DIFFICULTY_OPTIONS,
  calculateModuleCreditCost,
  resolveEffectiveModuleCreditCost,
} from '../utils/modulePricing';
import { findMissingInitialModules } from '../utils/modulesStore';
import { buildSelarGmailAppsScript, resolvePublicSelarGmailSyncUrl } from '../utils/selarGmailScript';
import { formatTestDifficultyLabel } from '../utils/testPricing';
import { summarizeProviderKeyCheck } from '../utils/lovableBackendUpdates';
import type {
  AdminComprehensiveAnalyticsResponse,
  AdminDashboardResponse,
  AdminDrugRecord,
  AdminGenerationProgressEvent,
  AdminLearningModule,
  AdminPracticeTest,
  AdminSelarOrdersResponse,
  AdminUserRecord,
  AdminUserUpdatePayload,
  CaseDifficulty,
  ClinicalCaseRecord,
  FeedbackItem,
  KnowledgeDocument,
  SystemHealthResponse,
  TestDifficulty,
} from '../types/medpilot';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'cases'
  | 'payments'
  | 'users'
  | 'modules'
  | 'tests'
  | 'knowledge'
  | 'drugs'
  | 'settings'
  | 'feedback';

function summarizeMarkdownFile(raw: string): {
  words: number;
  headings: string[];
} {
  const cleaned = raw
    .replace(/<small>\s*Source slide:\s*\d+\s*<\/small>/gi, '')
    .trim();
  const words = cleaned ? cleaned.split(/\s+/).length : 0;
  const headings = cleaned
    .split('\n')
    .filter((line) => /^#{1,3}\s+/.test(line.trim()))
    .map((line) => line.trim().replace(/^#{1,3}\s+/, ''))
    .filter((h) => !/^slide\s+\d+$/i.test(h))
    .slice(0, 8);
  return { words, headings };
}

export function AdminPage({ initialTab = 'overview' }: { initialTab?: AdminTab } = {}) {
  const { profile, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [analyticsData, setAnalyticsData] = useState<AdminComprehensiveAnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersSyncInfo, setUsersSyncInfo] = useState<{
    upstreamOk: boolean;
    upstreamError: string | null;
    upstreamCount: number;
    upstreamTotal: number | null;
  } | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const userSearchRef = useRef('');
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [drugs, setDrugs] = useState<AdminDrugRecord[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>([]);
  const [healthStatus, setHealthStatus] = useState<SystemHealthResponse | null>(null);
  const [checkingProviders, setCheckingProviders] = useState(false);

  // Learning Modules (Supabase + Mistral backend via admin.modules.*)
  const [modulesList, setModulesList] = useState<AdminLearningModule[]>([]);
  const [testsList, setTestsList] = useState<AdminPracticeTest[]>([]);
  const [mdTitleOverride, setMdTitleOverride] = useState('');
  const [mdFileName, setMdFileName] = useState('');
  const [mdFileSize, setMdFileSize] = useState<number>(0);
  const [mdRawText, setMdRawText] = useState('');
  const [mdDifficulty, setMdDifficulty] = useState<TestDifficulty>('medium');
  const [mdIsPaid, setMdIsPaid] = useState(false);
  const [mdCreditCostInput, setMdCreditCostInput] = useState('');
  const [mdPreserveVerbatim, setMdPreserveVerbatim] = useState(true);
  const [mdPublishImmediately, setMdPublishImmediately] = useState(true);
  const [mdPublishing, setMdPublishing] = useState(false);
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [loadingModuleDetailId, setLoadingModuleDetailId] = useState<string | null>(null);
  const [previewSubtopicId, setPreviewSubtopicId] = useState<string | null>(null);
  const [updatingModuleId, setUpdatingModuleId] = useState<string | null>(null);
  const [editingModulePrices, setEditingModulePrices] = useState<Record<string, string>>({});
  const [confirmDeleteModuleId, setConfirmDeleteModuleId] = useState<string | null>(null);
  const mdFileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; isConfigMissing: boolean } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Feedback Replies
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  // Selar Payments Admin Queue & Direct Grant
  const [selarAdminData, setSelarAdminData] = useState<AdminSelarOrdersResponse | null>(null);
  const [resolvingOrderRef, setResolvingOrderRef] = useState<string | null>(null);
  const [adminOrderReceiptInputs, setAdminOrderReceiptInputs] = useState<Record<string, string>>(
    {},
  );
  const [grantEmail, setGrantEmail] = useState('');
  const [grantPackCode, setGrantPackCode] = useState<'basic' | 'standard' | 'premium'>('standard');
  const [grantReceiptId, setGrantReceiptId] = useState('');
  const [grantNote, setGrantNote] = useState('');
  const [grantSubmitting, setGrantSubmitting] = useState(false);

  // Gmail Auto-Sync setup & parser test state
  const [showGmailSetup, setShowGmailSetup] = useState(false);
  const [copiedAppsScript, setCopiedAppsScript] = useState(false);
  const [gmailTestSubject, setGmailTestSubject] = useState('You made a sale! New Sale: Basic');
  const [gmailTestBody, setGmailTestBody] = useState(
    'Product: Med Pilot AI Basic Pack\nOrder ID: SELAR-883322\nCustomer Name: Anthony Tesla\nCustomer Email: student@example.com\nAmount Paid: GHS 10.00',
  );
  const [gmailTestLoading, setGmailTestLoading] = useState(false);
  const [gmailTestOutput, setGmailTestOutput] = useState<string | null>(null);

  // Case Study Pool & Lovable STG Generator state
  const [casePoolList, setCasePoolList] = useState<ClinicalCaseRecord[]>([]);
  const [casePoolTotal, setCasePoolTotal] = useState(0);
  const [casePoolCoveredCount, setCasePoolCoveredCount] = useState(0);
  const [casePoolCatalogTotal, setCasePoolCatalogTotal] = useState(101);
  const [caseGenDifficulty, setCaseGenDifficulty] = useState<CaseDifficulty>('medium');
  const [caseGenTopic, setCaseGenTopic] = useState('');
  const [generatingPoolCases, setGeneratingPoolCases] = useState(false);
  const [overviewCaseSseProgress, setOverviewCaseSseProgress] =
    useState<AdminGenerationProgressEvent | null>(null);
  const [lastGeneratedPoolCases, setLastGeneratedPoolCases] = useState<ClinicalCaseRecord[]>([]);

  const mdFileSummary = useMemo(() => {
    if (!mdRawText.trim()) return null;
    return summarizeMarkdownFile(mdRawText);
  }, [mdRawText]);

  const mdParsedCourse = useMemo(() => {
    if (!mdRawText.trim()) return null;
    return parseMarkdownCourse(mdRawText, {
      fileName: mdFileName || undefined,
      titleOverride: mdTitleOverride.trim() || undefined,
    });
  }, [mdRawText, mdFileName, mdTitleOverride]);

  const mdSuggestedCreditCost = useMemo(() => {
    const topicCount = mdParsedCourse?.topics.length ?? 1;
    const subtopicCount =
      mdParsedCourse?.topics.reduce((sum, t) => sum + t.subtopics.length, 0) ?? 1;
    const quizQuestionCount = mdParsedCourse?.quizQuestions.length ?? 0;
    return calculateModuleCreditCost({
      topicCount,
      subtopicCount,
      quizQuestionCount,
      difficulty: mdDifficulty,
    });
  }, [mdParsedCourse, mdDifficulty]);

  const mdResolvedDraftCost = useMemo(() => {
    if (!mdIsPaid) return 0;
    const numeric = Number(mdCreditCostInput.trim());
    if (mdCreditCostInput.trim() && Number.isFinite(numeric) && numeric > 0) {
      return Math.max(1, Math.round(numeric));
    }
    return mdSuggestedCreditCost;
  }, [mdIsPaid, mdCreditCostInput, mdSuggestedCreditCost]);

  const missingInitialModules = useMemo(
    () => findMissingInitialModules(modulesList),
    [modulesList],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        dashRes,
        usersRes,
        modsRes,
        testsRes,
        docsRes,
        drugsRes,
        fbRes,
        selarRes,
        casePoolRes,
        analyticsRes,
        healthRes,
      ] = await Promise.all([
        medPilotApi.getAdminDashboard(),
        medPilotApi.adminListUsers(),
        medPilotApi.adminListModules(),
        medPilotApi.adminListTests(),
        medPilotApi.adminListKnowledge(),
        medPilotApi.adminListDrugs(),
        medPilotApi.adminListFeedback(),
        medPilotApi.adminListSelarOrders().catch(() => null),
        medPilotApi.adminGetCasePoolStatus().catch(() => null),
        medPilotApi.adminGetAnalytics().catch(() => null),
        medPilotApi.getHealth().catch(() => null),
      ]);
      setDashboard(dashRes);
      if (healthRes) {
        setHealthStatus(healthRes);
      }
      if (analyticsRes) {
        setAnalyticsData(analyticsRes);
        setAnalyticsError(null);
      }
      setUsers(usersRes.users || []);
      setUsersTotal(usersRes.total ?? usersRes.users?.length ?? 0);
      setUsersSyncInfo({
        upstreamOk: usersRes.upstreamOk !== false,
        upstreamError: usersRes.upstreamError ?? null,
        upstreamCount: usersRes.upstreamCount ?? (usersRes.users?.length || 0),
        upstreamTotal: usersRes.upstreamTotal ?? null,
      });
      let resolvedModules = modsRes.modules || [];
      let resolvedTests = testsRes.tests || [];
      const noticeParts: string[] = [];

      if (profile?.isAdmin) {
        const [modSyncResult, syncResult] = await Promise.all([
          medPilotApi
            .syncInitialCurriculumModules({
              userId: profile.id,
              existingModules: resolvedModules,
            })
            .catch(() => null),
          medPilotApi
            .syncInitialPracticePapers({
              userId: profile.id,
              existingTests: resolvedTests,
            })
            .catch(() => null),
        ]);

        if (modSyncResult) {
          if (modSyncResult.modules.length > 0) {
            resolvedModules = modSyncResult.modules;
          }
          if (modSyncResult.uploaded.length > 0) {
            noticeParts.push(
              `Synced ${modSyncResult.uploaded.length} curriculum module${
                modSyncResult.uploaded.length === 1 ? '' : 's'
              } (${modSyncResult.uploaded
                .map((m) => `${m.title}${m.isPaid ? ` · ${m.creditCost ?? 0} cr` : ' · Free'}`)
                .join(', ')})`,
            );
          }
        }

        if (syncResult) {
          if (syncResult.tests.length > 0) {
            resolvedTests = syncResult.tests;
          }
          if (syncResult.uploaded.length > 0) {
            noticeParts.push(
              `Uploaded ${syncResult.uploaded.length} initial practice test${
                syncResult.uploaded.length === 1 ? '' : 's'
              } (${syncResult.uploaded
                .map((t) => `${t.title}${t.isPaid ? ` · ${t.creditCost} cr` : ' · Free'}`)
                .join(', ')})`,
            );
          }
        }
      }

      if (noticeParts.length > 0) {
        setNotice(`${noticeParts.join(' · ')}.`);
      }

      setModulesList(resolvedModules);
      setTestsList(resolvedTests);
      setDocuments(docsRes.documents || []);
      setDrugs(drugsRes.drugs || []);
      setFeedbackItems(fbRes.feedback || []);
      if (selarRes) {
        setSelarAdminData(selarRes);
      }
      if (casePoolRes) {
        setCasePoolList(casePoolRes.cases || []);
        setCasePoolTotal(casePoolRes.totalPoolCount);
        setCasePoolCoveredCount(casePoolRes.coveredCatalogCount);
        setCasePoolCatalogTotal(casePoolRes.catalogTotalCount);
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to load admin console.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setLoading(false);
    }
  }, [profile?.id, profile?.isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectMarkdownFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setMdFileName('');
      setMdFileSize(0);
      setMdRawText('');
      return;
    }
    try {
      const text = await file.text();
      setMdFileName(file.name);
      setMdFileSize(file.size);
      setMdRawText(text);
      setError(null);
    } catch {
      setError({
        message: 'Unable to read the selected Markdown (.md) file.',
        isConfigMissing: false,
      });
    }
  };

  const handlePublishMarkdownModule = async (e: FormEvent) => {
    e.preventDefault();
    if (!mdRawText.trim()) return;
    setMdPublishing(true);
    setError(null);
    setNotice(null);
    try {
      const explicitCreditCost = mdIsPaid ? mdResolvedDraftCost : 0;
      const res = await medPilotApi.adminUploadModule({
        rawMarkdown: mdRawText,
        ...(mdFileName ? { fileName: mdFileName } : {}),
        ...(mdTitleOverride.trim() ? { titleOverride: mdTitleOverride.trim() } : {}),
        sortOrder: modulesList.length + 1,
        isPublished: mdPublishImmediately,
        difficulty: mdDifficulty,
        isPaid: mdIsPaid,
        creditCost: explicitCreditCost,
        preserveVerbatim: mdPreserveVerbatim,
      });

      const uploaded = res.module;
      const listRes = await medPilotApi.adminListModules().catch(() => null);
      if (listRes?.modules) {
        setModulesList(listRes.modules);
      } else if (uploaded.id) {
        setModulesList((prev) => [uploaded, ...prev.filter((m) => m.id !== uploaded.id)]);
      }

      void upsertSingleModuleToFirestore(uploaded).catch(() => undefined);

      if (uploaded.isPublished && uploaded.id) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'module',
            itemId: uploaded.id,
            title: uploaded.title,
            description: uploaded.description ?? null,
            difficulty: uploaded.difficulty ?? mdDifficulty,
            subtopicCount: uploaded.subtopicCount,
            questionCount: uploaded.quizQuestionCount,
            isPaid: Boolean(uploaded.isPaid),
            creditCost: uploaded.isPaid ? Number(uploaded.creditCost ?? explicitCreditCost) : 0,
          })
          .catch(() => undefined);
      }

      const accessNote = uploaded.isPaid
        ? `Paid · ${uploaded.creditCost ?? explicitCreditCost} credits (${formatTestDifficultyLabel(uploaded.difficulty ?? mdDifficulty)})`
        : `Free · ${formatTestDifficultyLabel(uploaded.difficulty ?? mdDifficulty)}`;
      setNotice(
        `Saved "${uploaded.title}" (${accessNote}; ${uploaded.topicCount} topics, ${uploaded.subtopicCount} lessons, ${uploaded.quizQuestionCount} quiz questions).`,
      );
      setMdTitleOverride('');
      setMdFileName('');
      setMdFileSize(0);
      setMdRawText('');
      setMdCreditCostInput('');
      if (uploaded.id) {
        setExpandedModuleId(uploaded.id);
        const firstSub = uploaded.topics[0]?.subtopics[0];
        if (firstSub) setPreviewSubtopicId(firstSub.id);
      }
      if (mdFileInputRef.current) {
        mdFileInputRef.current.value = '';
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Failed to upload and compile Markdown module.',
        isConfigMissing: err instanceof MedPilotApiError ? err.isConfigMissing : false,
      });
    } finally {
      setMdPublishing(false);
    }
  };

  const handleToggleModuleOutline = async (mod: AdminLearningModule) => {
    if (expandedModuleId === mod.id) {
      setExpandedModuleId(null);
      return;
    }

    setExpandedModuleId(mod.id);
    const firstExistingSub = mod.topics[0]?.subtopics[0];
    if (firstExistingSub) {
      setPreviewSubtopicId(firstExistingSub.id);
      return;
    }

    // Fetch topic/subtopic breakdown if admin.modules.list returned summary counts only
    setLoadingModuleDetailId(mod.id);
    try {
      const detail = await medPilotApi.getModuleDetail(mod.id, profile?.id, {
        bypassPaymentGate: true,
      });
      setModulesList((prev) =>
        prev.map((item) =>
          item.id === mod.id
            ? {
                ...item,
                topics: detail.topics,
                topicCount: detail.progress.topicCount ?? detail.topics.length,
                subtopicCount: detail.progress.subtopicCount,
              }
            : item,
        ),
      );
      const firstSub = detail.topics[0]?.subtopics[0];
      if (firstSub) setPreviewSubtopicId(firstSub.id);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to load module outline.',
        isConfigMissing: false,
      });
    } finally {
      setLoadingModuleDetailId(null);
    }
  };

  const handleUpdateModulePricing = async (
    mod: AdminLearningModule,
    updates: {
      difficulty?: TestDifficulty;
      isPaid?: boolean;
      creditCost?: number;
    },
  ) => {
    const nextDifficulty = updates.difficulty ?? mod.difficulty ?? 'medium';
    const nextIsPaid = updates.isPaid !== undefined ? updates.isPaid : Boolean(mod.isPaid);
    const nextCreditCost = nextIsPaid
      ? resolveEffectiveModuleCreditCost({
          isPaid: true,
          explicitCreditCost:
            updates.creditCost !== undefined
              ? updates.creditCost
              : updates.difficulty && updates.difficulty !== mod.difficulty
                ? undefined
                : mod.creditCost,
          topicCount: mod.topicCount,
          subtopicCount: mod.subtopicCount,
          quizQuestionCount: mod.quizQuestionCount,
          difficulty: nextDifficulty,
        })
      : 0;

    setUpdatingModuleId(mod.id);
    setError(null);
    try {
      await medPilotApi.adminUpdateModule({
        moduleId: mod.id,
        matchTitle: mod.title,
        matchSourceFileName: mod.sourceFileName,
        difficulty: nextDifficulty,
        isPaid: nextIsPaid,
        creditCost: nextCreditCost,
      });
      setModulesList((prev) =>
        prev.map((item) =>
          item.id === mod.id
            ? {
                ...item,
                difficulty: nextDifficulty,
                isPaid: nextIsPaid,
                creditCost: nextCreditCost,
              }
            : item,
        ),
      );
      setEditingModulePrices((prev) => {
        const next = { ...prev };
        delete next[mod.id];
        return next;
      });
      setNotice(
        nextIsPaid
          ? `Updated "${mod.title}": Paid (${nextCreditCost} ${
              nextCreditCost === 1 ? 'credit' : 'credits'
            } one-time · ${formatTestDifficultyLabel(nextDifficulty)}).`
          : `Updated "${mod.title}": Free access · ${formatTestDifficultyLabel(nextDifficulty)}.`,
      );
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to update module pricing.',
        isConfigMissing: false,
      });
    } finally {
      setUpdatingModuleId(null);
    }
  };

  const handleSyncInitialCurriculumModules = async () => {
    setUpdatingModuleId('sync-modules');
    setError(null);
    try {
      const result = await medPilotApi.syncInitialCurriculumModules({
        force: true,
        userId: profile?.id,
        existingModules: modulesList,
      });
      if (result.modules.length > 0) {
        setModulesList(result.modules);
      }
      if (result.uploaded.length > 0) {
        const latestMod = result.uploaded[result.uploaded.length - 1];
        if (latestMod?.isPublished && latestMod.id) {
          void medPilotApi
            .publishReleaseNotice({
              kind: 'module',
              itemId: latestMod.id,
              title: latestMod.title,
              description: latestMod.description ?? null,
              difficulty: latestMod.difficulty ?? 'medium',
              subtopicCount: latestMod.subtopicCount,
              questionCount: latestMod.quizQuestionCount,
              isPaid: Boolean(latestMod.isPaid),
              creditCost: latestMod.isPaid ? Number(latestMod.creditCost ?? 0) : 0,
            })
            .catch(() => undefined);
        }
        setNotice(
          `Uploaded ${result.uploaded.map((m) => `"${m.title}" (${m.creditCost ?? 0} credits)`).join(', ')}.`,
        );
      } else {
        setNotice('All flagship curriculum modules are already synced.');
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to sync initial curriculum modules.',
        isConfigMissing: false,
      });
    } finally {
      setUpdatingModuleId(null);
    }
  };

  const handleToggleModulePublish = async (mod: AdminLearningModule) => {
    setUpdatingModuleId(mod.id);
    setError(null);
    try {
      const res = await medPilotApi.adminUpdateModule({
        moduleId: mod.id,
        matchTitle: mod.title,
        matchSourceFileName: mod.sourceFileName,
        is_published: !mod.isPublished,
      });
      setModulesList((prev) =>
        prev.map((item) =>
          item.id === mod.id
            ? { ...item, isPublished: res.module.isPublished }
            : item,
        ),
      );
      if (!mod.isPublished && res.module.isPublished) {
        void medPilotApi
          .publishReleaseNotice({
            kind: 'module',
            itemId: mod.id,
            title: res.module.title || mod.title,
            description: res.module.description ?? mod.description ?? null,
            difficulty: res.module.difficulty ?? mod.difficulty ?? 'medium',
            subtopicCount: res.module.subtopicCount || mod.subtopicCount,
            questionCount: res.module.quizQuestionCount || mod.quizQuestionCount,
            isPaid: Boolean(res.module.isPaid ?? mod.isPaid),
            creditCost:
              (res.module.isPaid ?? mod.isPaid)
                ? Number(res.module.creditCost ?? mod.creditCost ?? 0)
                : 0,
          })
          .catch(() => undefined);
      }
      setNotice(
        `"${mod.title}" is now ${res.module.isPublished ? 'published and visible to learners' : 'hidden as a draft'}.`,
      );
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to update module publish status.',
        isConfigMissing: false,
      });
    } finally {
      setUpdatingModuleId(null);
    }
  };

  const handleDeleteModule = async (moduleId: string, title: string) => {
    setUpdatingModuleId(moduleId);
    setError(null);
    try {
      await medPilotApi.adminDeleteModule(moduleId);
      setModulesList((prev) => prev.filter((m) => m.id !== moduleId));
      if (expandedModuleId === moduleId) {
        setExpandedModuleId(null);
      }
      setConfirmDeleteModuleId(null);
      setNotice(`Deleted module "${title}" from the backend.`);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to delete module.',
        isConfigMissing: false,
      });
    } finally {
      setUpdatingModuleId(null);
    }
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const fetchUsersDirectory = useCallback(async (searchTerm?: string) => {
    const res = await medPilotApi.adminListUsers(searchTerm?.trim() || undefined);
    setUsers(res.users || []);
    setUsersTotal(res.total ?? res.users?.length ?? 0);
    setUsersSyncInfo({
      upstreamOk: res.upstreamOk !== false,
      upstreamError: res.upstreamError ?? null,
      upstreamCount: res.upstreamCount ?? (res.users?.length || 0),
      upstreamTotal: res.upstreamTotal ?? null,
    });
    return res;
  }, []);

  const handleUserSearch = async (e: FormEvent) => {
    e.preventDefault();
    userSearchRef.current = userSearch;
    setError(null);
    try {
      await fetchUsersDirectory(userSearch);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'User search failed.',
        isConfigMissing: false,
      });
    }
  };

  const handleRefreshUsers = useCallback(async () => {
    await fetchUsersDirectory(userSearchRef.current);
  }, [fetchUsersDirectory]);

  useEffect(() => {
    userSearchRef.current = userSearch;
  }, [userSearch]);

  useEffect(() => {
    if (activeTab !== 'users') return;
    const timer = window.setTimeout(() => {
      void fetchUsersDirectory(userSearchRef.current).catch((err) => {
        setError({
          message: err instanceof Error ? err.message : 'Unable to load user directory.',
          isConfigMissing: false,
        });
      });
    }, userSearch ? 280 : 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, userSearch, fetchUsersDirectory]);

  const fetchComprehensiveAnalytics = useCallback(
    async (options?: { search?: string; refreshPostHog?: boolean }) => {
      setAnalyticsLoading(true);
      setAnalyticsError(null);
      try {
        const res = await medPilotApi.adminGetAnalytics(options);
        setAnalyticsData(res);
      } catch (err) {
        setAnalyticsError(
          err instanceof Error ? err.message : 'Unable to load comprehensive analytics.',
        );
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (activeTab !== 'analytics') return;
    void fetchComprehensiveAnalytics();
  }, [activeTab, fetchComprehensiveAnalytics]);

  const handleAdminUpdateUser = async (
    payload: AdminUserUpdatePayload,
  ): Promise<AdminUserRecord | null> => {
    const res = await medPilotApi.adminUpdateUser(payload);
    if (res.user) {
      setUsers((prev) => prev.map((u) => (u.id === res.user!.id ? res.user! : u)));
    }
    await handleRefreshUsers().catch(() => undefined);
    if (payload.userId === profile?.id) {
      void refreshProfile().catch(() => undefined);
    }
    void fetchComprehensiveAnalytics().catch(() => undefined);
    const balanceNote =
      typeof res.balance === 'number' ? ` · Balance: ${res.balance} cr` : '';
    setNotice(`User account updated on the backend (updated: true${balanceNote}).`);
    return res.user;
  };

  const handleAdminUpdateUserPassword = async (
    userId: string,
    newPassword: string,
  ): Promise<void> => {
    await medPilotApi.adminUpdateUserPassword(userId, newPassword);
    setNotice(
      'User password updated (passwordUpdated: true). Deliver the temporary password via a secure channel and advise the learner to sign out and sign back in.',
    );
  };

  const handleAdminDeleteUser = async (userId: string, label: string) => {
    const result = await medPilotApi.adminDeleteUser(userId);
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    await handleRefreshUsers().catch(() => undefined);
    void fetchComprehensiveAnalytics().catch(() => undefined);
    setNotice(
      result.upstreamDeleted
        ? `Deleted user account "${label}" from both the Med Pilot backend and external auth provider.`
        : `Deleted user account "${label}" from the Med Pilot backend (sessions revoked, sign-in blocked, and stored progress purged).`,
    );
  };

  const handleCheckProviders = async () => {
    setCheckingProviders(true);
    setError(null);
    try {
      const liveHealth = await medPilotApi.getHealth({ checkProviders: true });
      setHealthStatus(liveHealth);
      const groqSummary = summarizeProviderKeyCheck(
        liveHealth.groqKeyCheck,
        liveHealth.groqConfigured,
      );
      const nvidiaSummary = summarizeProviderKeyCheck(
        liveHealth.nvidiaKeyCheck,
        liveHealth.nvidiaConfigured,
      );
      setNotice(`Provider Check · Groq: ${groqSummary.label} · NVIDIA: ${nvidiaSummary.label}`);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to run live provider checks.',
        isConfigMissing: false,
      });
    } finally {
      setCheckingProviders(false);
    }
  };

  const handleReplyFeedback = async (feedbackId: string) => {
    const reply = (replyInputs[feedbackId] || '').trim();
    if (!reply) return;
    try {
      await medPilotApi.adminReplyFeedback(feedbackId, reply, 'resolved');
      setReplyInputs((prev) => ({ ...prev, [feedbackId]: '' }));
      setNotice('Reply saved and feedback resolved.');
      const res = await medPilotApi.adminListFeedback();
      setFeedbackItems(res.feedback || []);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to send reply.',
        isConfigMissing: false,
      });
    }
  };

  const refreshSelarAdminOrders = async () => {
    try {
      const res = await medPilotApi.adminListSelarOrders();
      setSelarAdminData(res);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to refresh Selar orders.',
        isConfigMissing: false,
      });
    }
  };

  const handleResolveSelarOrder = async (
    clientReference: string,
    action: 'approve' | 'reject',
  ) => {
    if (resolvingOrderRef) return;
    setResolvingOrderRef(clientReference);
    setError(null);
    setNotice(null);
    try {
      const typedReceipt = (adminOrderReceiptInputs[clientReference] || '').trim();
      const res = await medPilotApi.adminResolveSelarOrder({
        clientReference,
        action,
        ...(typedReceipt ? { selarOrderId: typedReceipt } : {}),
      });
      setNotice(res.message);
      await refreshSelarAdminOrders();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to update Selar order.',
        isConfigMissing: false,
      });
    } finally {
      setResolvingOrderRef(null);
    }
  };

  const handleGrantSelarPurchase = async (e: FormEvent) => {
    e.preventDefault();
    if (grantSubmitting) return;
    setGrantSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await medPilotApi.adminGrantSelarPayment({
        buyerEmail: grantEmail.trim(),
        packCode: grantPackCode,
        selarOrderId: grantReceiptId.trim(),
        ...(grantNote.trim() ? { note: grantNote.trim() } : {}),
      });
      setNotice(res.message);
      setGrantEmail('');
      setGrantReceiptId('');
      setGrantNote('');
      await refreshSelarAdminOrders();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to record Selar purchase.',
        isConfigMissing: false,
      });
    } finally {
      setGrantSubmitting(false);
    }
  };

  const gmailSyncEndpoint = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://med-pilot-ai.ai.studio';
    return resolvePublicSelarGmailSyncUrl(origin);
  }, []);

  const appsScriptCode = useMemo(
    () => buildSelarGmailAppsScript(gmailSyncEndpoint),
    [gmailSyncEndpoint],
  );

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedAppsScript(true);
      window.setTimeout(() => setCopiedAppsScript(false), 2500);
    } catch {
      setShowGmailSetup(true);
    }
  };

  const handleTestGmailParser = async (e: FormEvent) => {
    e.preventDefault();
    if (gmailTestLoading) return;
    setGmailTestLoading(true);
    setGmailTestOutput(null);
    setError(null);
    try {
      const res = await medPilotApi.adminTestSelarGmailParse({
        subject: gmailTestSubject,
        textBody: gmailTestBody,
      });
      if (!res.parsed.isSelarSaleReceipt) {
        setGmailTestOutput(`Ignored: ${res.parsed.ignoreReason || 'Not a sale receipt.'}`);
      } else if (!res.matchedPack) {
        setGmailTestOutput(
          `Parsed receipt ${res.parsed.selarOrderId} (${res.parsed.buyerEmail || 'no email'}, ${res.parsed.currency || ''} ${res.parsed.amountMajor ?? '?'}) — did not match Basic/Standard/Premium.`,
        );
      } else {
        setGmailTestOutput(
          `Matched ${res.matchedPack.name} (+${res.matchedPack.credits} credits, ${res.matchedPack.currency} ${res.matchedPack.price.toFixed(2)}) · Buyer: ${res.parsed.buyerEmail} · Order ID: ${res.parsed.selarOrderId}`,
        );
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to test Gmail receipt parser.',
        isConfigMissing: false,
      });
    } finally {
      setGmailTestLoading(false);
    }
  };

  const handleGeneratePoolCases = async (count: 1 | 3) => {
    if (generatingPoolCases) return;
    setGeneratingPoolCases(true);
    setOverviewCaseSseProgress(null);
    setError(null);
    setNotice(null);
    try {
      if (count === 1 && !caseGenTopic.trim()) {
        const done = await medPilotApi.adminGeneratePoolCaseSse(
          { difficulty: caseGenDifficulty },
          {
            onProgress: (evt) => setOverviewCaseSseProgress(evt),
          },
        );
        const title = done.result.title || done.result.topic || 'New STG Case';
        const publishedPoolId = done.result.poolCaseId || '';
        if (publishedPoolId) {
          void medPilotApi
            .publishReleaseNotice({
              kind: 'case',
              itemId: publishedPoolId,
              title,
              topic: done.result.topic || null,
              difficulty: caseGenDifficulty,
              isPaid: false,
              creditCost: 0,
              caseSource: 'shared_pool',
            })
            .catch(() => undefined);
        }
        setNotice(
          `Generated shared case "${title}" via Lovable AI (${done.result.topic || caseGenDifficulty}) and published to the Lovable Case Pool.`,
        );
        return;
      }

      const res = await medPilotApi.adminGeneratePoolCases({
        count,
        difficulty: caseGenDifficulty,
        ...(caseGenTopic.trim() ? { topic: caseGenTopic.trim() } : {}),
      });
      const created = res.cases || [];
      setLastGeneratedPoolCases(created);
      setCasePoolTotal(res.totalPoolCount);
      setCasePoolCoveredCount(res.coveredCatalogCount);
      setCasePoolCatalogTotal(res.catalogTotalCount);
      if (caseGenTopic.trim()) {
        setCaseGenTopic('');
      }
      const refreshed = await medPilotApi.adminGetCasePoolStatus().catch(() => null);
      if (refreshed) {
        setCasePoolList(refreshed.cases);
        setCasePoolTotal(refreshed.totalPoolCount);
        setCasePoolCoveredCount(refreshed.coveredCatalogCount);
        setCasePoolCatalogTotal(refreshed.catalogTotalCount);
      } else if (created.length > 0) {
        setCasePoolList((prev) => [
          ...created,
          ...prev.filter((p) => !created.some((c) => c.id === p.id)),
        ]);
      }
      const titleSummary = created.map((c) => c.title || c.topic).join(', ');
      setNotice(
        `Generated ${created.length} unique case ${created.length === 1 ? 'study' : 'studies'} via Lovable STG KB into the Case Pool (${res.coveredCatalogCount}/${res.catalogTotalCount} STG conditions covered)${titleSummary ? `: ${titleSummary}` : '.'}`,
      );
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Unable to generate case study into pool.',
        isConfigMissing: false,
      });
    } finally {
      setGeneratingPoolCases(false);
    }
  };

  const pendingSelarCount = selarAdminData?.pendingCount ?? 0;

  const TABS: Array<{ key: AdminTab; label: string; icon: typeof Users }> = [
    { key: 'overview', label: 'Overview', icon: Database },
    { key: 'analytics', label: 'Analytics & PostHog', icon: BarChart3 },
    { key: 'cases', label: `Cases (${casePoolTotal})`, icon: Stethoscope },
    {
      key: 'payments',
      label: pendingSelarCount > 0 ? `Payments (${pendingSelarCount})` : 'Payments',
      icon: Receipt,
    },
    { key: 'users', label: `Users (${users.length})`, icon: Users },
    { key: 'modules', label: `Modules (${modulesList.length})`, icon: Layers },
    { key: 'tests', label: `Tests (${testsList.length})`, icon: ClipboardList },
    { key: 'knowledge', label: `STG Docs (${documents.length})`, icon: Upload },
    { key: 'drugs', label: `Drugs (${drugs.length})`, icon: Pill },
    { key: 'settings', label: 'Settings & Logs', icon: Settings },
    { key: 'feedback', label: `Feedback (${feedbackItems.length})`, icon: MessageSquare },
  ];

  return (
    <AuthenticatedShell pageTitle="Administrator Console">
      <div className="space-y-6">
        {error && (
          <BackendStatusBanner
            message={error.message}
            isConfigMissing={error.isConfigMissing}
            onRetry={loadAll}
          />
        )}

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 text-sm text-teal-900 dark:text-teal-200"
          >
            {notice}
          </div>
        )}

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Administrator Sections"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`admin-tab-${tab.key}`}
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <AdminDashboardSkeleton />
        ) : (
          <>
            {(activeTab === 'overview' || activeTab === 'users') &&
              usersSyncInfo &&
              (!usersSyncInfo.upstreamOk ||
                (!userSearch.trim() &&
                  Math.max(usersSyncInfo.upstreamTotal ?? 0, dashboard?.users?.total ?? 0) >
                    users.length)) && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        {!usersSyncInfo.upstreamOk
                          ? 'Database user sync could not reach the upstream user directory.'
                          : `Directory shows ${users.length} users, while the database reports ${Math.max(usersSyncInfo.upstreamTotal ?? 0, dashboard?.users?.total ?? 0)} registered accounts.`}
                      </p>
                      {usersSyncInfo.upstreamError && (
                        <p className="text-amber-800/90 dark:text-amber-300/90">
                          {usersSyncInfo.upstreamError}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRefreshUsers().catch((err) => {
                      setError({
                        message: err instanceof Error ? err.message : 'Retry sync failed.',
                        isConfigMissing: false,
                      });
                    })}
                    className="min-h-[36px] px-3 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-amber-100/70 dark:hover:bg-amber-900/40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Sync</span>
                  </button>
                </div>
              )}

            {activeTab === 'overview' && (
              <div className="space-y-6">
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Registered Users</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
                      {Math.max(users.length, dashboard?.users?.total ?? 0)}
                    </p>
                    {(dashboard?.users?.total ?? 0) > users.length && !userSearch.trim() && (
                      <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                        {users.length} loaded in directory ({dashboard?.users?.total} in database)
                      </p>
                    )}
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Case Study Pool</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
                      {casePoolTotal}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {casePoolCoveredCount}/{casePoolCatalogTotal} STG illnesses covered
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">STG Vector Chunks</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
                      {dashboard?.knowledge?.totalChunks ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Active STG Manual</p>
                    <p className="mt-1 font-semibold text-base text-teal-700 dark:text-teal-400 truncate">
                      {dashboard?.knowledge?.activeDocument || 'None active'}
                    </p>
                  </div>
                </section>

                {/* Live API & Providers Check (Section 3 system.health) */}
                <section
                  aria-label="Live API and AI providers status"
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                      <h2 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                        Lovable Backend &amp; AI Providers
                      </h2>
                      {healthStatus?.version && (
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          v{healthStatus.version}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-600 dark:text-slate-300">
                      <span>
                        DB: <strong>{healthStatus?.database || 'unknown'}</strong>
                      </span>
                      <span>
                        Groq:{' '}
                        <strong>
                          {(() => {
                            const g = summarizeProviderKeyCheck(
                              healthStatus?.groqKeyCheck,
                              Boolean(healthStatus?.groqConfigured),
                            );
                            return `${g.label}${g.detail ? ` (${g.detail})` : ''}`;
                          })()}
                        </strong>
                      </span>
                      <span>
                        NVIDIA:{' '}
                        <strong>
                          {(() => {
                            const n = summarizeProviderKeyCheck(
                              healthStatus?.nvidiaKeyCheck,
                              Boolean(healthStatus?.nvidiaConfigured),
                            );
                            return `${n.label}${n.detail ? ` (${n.detail})` : ''}`;
                          })()}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={checkingProviders}
                    onClick={() => void handleCheckProviders()}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 shrink-0"
                  >
                    {checkingProviders ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Check Live Keys</span>
                  </button>
                </section>

                {/* Cohort Activity & Analytics Snapshot */}
                {analyticsData && (
                  <section
                    aria-label="Cohort analytics snapshot"
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
                          <BarChart3
                            className="w-4 h-4 text-teal-700 dark:text-teal-400"
                            aria-hidden="true"
                          />
                          <span>Learner Performance & PostHog Snapshot</span>
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Live server-backed tried, completed, passed, and grading averages across all learners · PostHog Capture:{' '}
                          {analyticsData.posthog.captureConfigured ? 'Active' : 'Env Key Pending'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Open Full Analytics & PostHog
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400 font-sans">Clinical Cases</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                          {analyticsData.overview.cases.solvedCount} solved /{' '}
                          {analyticsData.overview.cases.triedCount} tried
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Pass {analyticsData.overview.cases.passedCount} · Avg{' '}
                          {analyticsData.overview.cases.avgScore != null
                            ? `${analyticsData.overview.cases.avgScore}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400 font-sans">Practice Tests</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                          {analyticsData.overview.tests.completedCount} done /{' '}
                          {analyticsData.overview.tests.triedCount} tried
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Pass {analyticsData.overview.tests.passedCount} · Avg{' '}
                          {analyticsData.overview.tests.avgScore != null
                            ? `${analyticsData.overview.tests.avgScore}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400 font-sans">Courses & Quizzes</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                          {analyticsData.overview.modules.completedCount} done /{' '}
                          {analyticsData.overview.modules.startedCount} started
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Quizzes {analyticsData.overview.modules.quizPassedCount}/
                          {analyticsData.overview.modules.quizTriedCount} passed
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400 font-sans">
                          Drugs, Credits & 7d Active
                        </p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">
                          {analyticsData.overview.activeLearners7d} active ·{' '}
                          {analyticsData.overview.drugs.quizzesCount} drills
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Credits: {analyticsData.overview.credits.totalServerSpent} spent ·{' '}
                          {analyticsData.overview.credits.totalRemaining} left
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                {/* Admin Dashboard Direct Case Study Generator */}
                <section
                  aria-labelledby="overview-case-generator-heading"
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <h2
                        id="overview-case-generator-heading"
                        className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2"
                      >
                        <Stethoscope className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                        <span>Generate Case Study (Lovable AI + Ghana STG KB)</span>
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Draws a non-repeating illness from your weighted 101-condition Ghana STG pharmacy list, retrieves STG guidelines from Lovable, and publishes straight to the Case Study pool.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('cases')}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors shrink-0"
                    >
                      Manage Pool ({casePoolTotal})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="overview-case-topic"
                        className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                      >
                        Condition Focus (optional)
                      </label>
                      <input
                        id="overview-case-topic"
                        type="text"
                        disabled={generatingPoolCases}
                        value={caseGenTopic}
                        onChange={(e) => setCaseGenTopic(e.target.value)}
                        placeholder="Leave blank for random weighted STG illness"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor="overview-case-difficulty"
                        className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                      >
                        Difficulty
                      </label>
                      <select
                        id="overview-case-difficulty"
                        disabled={generatingPoolCases}
                        value={caseGenDifficulty}
                        onChange={(e) => setCaseGenDifficulty(e.target.value as CaseDifficulty)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-60"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                    <div className="sm:col-span-4 flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="admin-generate-case-btn"
                        disabled={generatingPoolCases}
                        onClick={() => void handleGeneratePoolCases(1)}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                      >
                        {generatingPoolCases ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{generatingPoolCases ? 'Generating...' : 'Generate Case Study'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={generatingPoolCases}
                        onClick={() => void handleGeneratePoolCases(3)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-teal-600 disabled:opacity-60 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap transition-colors"
                      >
                        +3 Batch
                      </button>
                    </div>
                  </div>

                  {overviewCaseSseProgress && generatingPoolCases && (
                    <div
                      role="status"
                      className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-2 text-xs font-mono text-teal-900 dark:text-teal-200"
                    >
                      Stage: <strong>{overviewCaseSseProgress.stage}</strong>
                      {overviewCaseSseProgress.topic ? ` · Topic: ${overviewCaseSseProgress.topic}` : ''}
                      {typeof overviewCaseSseProgress.characters === 'number'
                        ? ` · ${overviewCaseSseProgress.characters} chars`
                        : ''}
                    </div>
                  )}

                  {lastGeneratedPoolCases.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                        Recently Added to Case Pool
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {lastGeneratedPoolCases.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {item.title || item.topic}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {item.case.presentingComplaint}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'analytics' && (
              <AdminAnalyticsTab
                analytics={analyticsData}
                loading={analyticsLoading}
                error={analyticsError}
                onRefresh={fetchComprehensiveAnalytics}
              />
            )}

            {activeTab === 'cases' && (
              <AdminCasesTab
                localPoolCases={casePoolList}
                localPoolTotal={casePoolTotal}
                localCoveredCount={casePoolCoveredCount}
                localCatalogTotal={casePoolCatalogTotal}
                onLocalPoolUpdate={(data) => {
                  setCasePoolList(data.cases);
                  setCasePoolTotal(data.totalPoolCount);
                  setCasePoolCoveredCount(data.coveredCatalogCount);
                  setCasePoolCatalogTotal(data.catalogTotalCount);
                }}
                onNotice={(msg) => {
                  setError(null);
                  setNotice(msg);
                }}
                onError={(msg) => {
                  setNotice(null);
                  setError({ message: msg, isConfigMissing: false });
                }}
              />
            )}

            {activeTab === 'payments' && (
              <section className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Awaiting Verification</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-amber-700 dark:text-amber-400 tabular-nums">
                      {selarAdminData?.pendingCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Verified Paid Orders</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {selarAdminData?.paidCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Verified Selar Revenue</p>
                    <p className="mt-1 font-mono font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
                      GHS {Number(selarAdminData?.totalRevenueGhs ?? 0).toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Automatic Gmail Receipt Sync (Selar Free Plan) */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Mail className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                          Automatic Gmail Receipt Sync (Selar Free Plan)
                        </h2>
                        <span
                          className={`text-xs font-semibold ${
                            selarAdminData?.webhookSecretConfigured
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {selarAdminData?.webhookSecretConfigured
                            ? '· Webhook Secret Ready'
                            : '· Add SELAR_WEBHOOK_SECRET in Secrets'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Automatically watches your Gmail for incoming Selar.co sale confirmation emails every minute and unlocks student credits without manual approval.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        data-testid="copy-gmail-apps-script"
                        onClick={() => void handleCopyAppsScript()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedAppsScript ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{copiedAppsScript ? 'Copied Script!' : 'Copy Apps Script'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="toggle-gmail-setup"
                        onClick={() => setShowGmailSetup((v) => !v)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {showGmailSetup ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{showGmailSetup ? 'Hide Setup & Test' : 'Setup Guide & Test Parser'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-xs font-mono bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-700 dark:text-slate-300 break-all">
                    Sync Endpoint: {gmailSyncEndpoint}
                  </div>

                  {showGmailSetup && (
                    <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <li>
                          Open <span className="font-mono font-semibold">script.google.com</span> in your Google account (<span className="font-mono">{profile?.email || 'your Gmail'}</span>) and create or open your project.
                        </li>
                        <li>
                          Click <strong>Copy Apps Script</strong> above. Inside <span className="font-mono">Code.gs</span>, press <strong>Ctrl+A</strong> (or <strong>Cmd+A</strong>) and delete everything first, then paste and set <span className="font-mono">SELAR_WEBHOOK_SECRET</span> (either at the top of <span className="font-mono">Code.gs</span> or under <strong>Project Settings → Script Properties</strong>).
                        </li>
                        <li>
                          Click <strong>Save</strong>, then click <strong>Run</strong> once on <span className="font-mono">syncSelarReceiptsToMedPilot</span> and grant Gmail access when Google prompts you. (You do <strong>not</strong> need to click Deploy.)
                        </li>
                        <li>
                          <strong>Required for automatic unlocking:</strong> Go to <strong>Triggers (clock icon) → Add Trigger</strong>: choose <span className="font-mono">syncSelarReceiptsToMedPilot</span>, Event source <strong>Time-driven</strong>, Type <strong>Minutes timer</strong>, Interval <strong>Every minute</strong> (or <strong>Every 5 minutes</strong>).
                        </li>
                      </ol>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Getting Google Apps Script timeout emails (&quot;a server error occurred&quot;)? Replace your old <span className="font-mono">Code.gs</span> with the updated script above — it adds overlap locking, Gmail RPC retries, and a 4-minute runtime cap.
                      </p>

                      <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono leading-relaxed">
                        {appsScriptCode}
                      </pre>

                      <form onSubmit={handleTestGmailParser} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Dry-Run Gmail Receipt Parser Test (adds 0 credits)
                          </h3>
                          <button
                            type="submit"
                            disabled={gmailTestLoading}
                            className="min-h-[36px] px-3.5 rounded-lg border border-teal-700 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {gmailTestLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Test Email Parsing</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={gmailTestSubject}
                            onChange={(e) => setGmailTestSubject(e.target.value)}
                            placeholder="Email subject"
                            className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                          <textarea
                            rows={3}
                            value={gmailTestBody}
                            onChange={(e) => setGmailTestBody(e.target.value)}
                            placeholder="Paste Selar sale email text..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        {gmailTestOutput && (
                          <div
                            data-testid="gmail-parser-test-output"
                            className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 px-3.5 py-2.5 text-xs text-teal-900 dark:text-teal-200"
                          >
                            {gmailTestOutput}
                          </div>
                        )}
                      </form>
                    </div>
                  )}
                </div>

                {/* Record Direct Selar Purchase */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        Credit Direct Selar Purchase
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Use this when a student bought directly from your Selar page without initiating an order first. Duplicate receipt IDs are blocked automatically.
                      </p>
                    </div>
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {selarAdminData?.mode === 'live'
                        ? selarAdminData?.webhookSecretConfigured
                          ? 'Selar Live · Webhook + Receipt'
                          : 'Selar Live · Receipt Verification'
                        : 'Selar Test Mode'}
                    </span>
                  </div>

                  <form
                    onSubmit={handleGrantSelarPurchase}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                  >
                    <div className="md:col-span-4">
                      <label
                        htmlFor="grant-buyer-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Student Account Email *
                      </label>
                      <input
                        id="grant-buyer-email"
                        type="email"
                        required
                        value={grantEmail}
                        onChange={(e) => setGrantEmail(e.target.value)}
                        placeholder="student@example.com"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label
                        htmlFor="grant-pack-code"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Credit Pack *
                      </label>
                      <select
                        id="grant-pack-code"
                        value={grantPackCode}
                        onChange={(e) =>
                          setGrantPackCode(e.target.value as 'basic' | 'standard' | 'premium')
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                      >
                        <option value="basic">Basic — GHS 10.00 (5 credits)</option>
                        <option value="standard">Standard — GHS 50.00 (50 credits)</option>
                        <option value="premium">Premium — GHS 100.00 (300 credits)</option>
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label
                        htmlFor="grant-receipt-id"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Selar Order / Receipt ID *
                      </label>
                      <input
                        id="grant-receipt-id"
                        type="text"
                        required
                        value={grantReceiptId}
                        onChange={(e) => setGrantReceiptId(e.target.value)}
                        placeholder="SLR-XXXXXX"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        disabled={grantSubmitting}
                        className="w-full min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {grantSubmitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Grant Credits</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Selar Orders Verification Queue */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        Selar Orders &amp; Receipt Verification Queue
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Match incoming Selar payment email alerts against each student&apos;s submitted Receipt ID, then click Approve to unlock their credits.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void refreshSelarAdminOrders()}
                      className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {!selarAdminData || selarAdminData.orders.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      No Selar checkout orders recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {selarAdminData.orders.map((order) => {
                        const isActionable =
                          !order.creditsAwarded &&
                          (order.status === 'pending' || order.status === 'initiated');
                        const isBusy = resolvingOrderRef === order.clientReference;
                        return (
                          <div
                            key={order.clientReference}
                            data-testid={`admin-order-${order.clientReference}`}
                            className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                                  {order.clientReference}
                                </span>
                                <span
                                  className={`text-xs font-semibold ${
                                    order.status === 'paid'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : order.status === 'pending' || order.status === 'initiated'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {order.status === 'paid'
                                    ? 'Paid & Credited'
                                    : order.receiptSubmittedAt
                                    ? 'Receipt Submitted — Needs Approval'
                                    : order.status === 'initiated'
                                    ? 'Checkout Initiated'
                                    : order.status}
                                </span>
                                <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                                  {order.packName} · {order.currency} {Number(order.amountGhs || 0).toFixed(2)} (+{order.credits} cr)
                                </span>
                              </div>

                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                Student: <span className="font-mono">{order.userEmail || order.userId}</span>
                                {order.customerName ? ` (${order.customerName})` : ''}
                              </p>

                              {order.selarOrderId && (
                                <p className="text-xs text-slate-700 dark:text-slate-200">
                                  Selar Receipt ID:{' '}
                                  <span className="font-mono font-semibold">{order.selarOrderId}</span>
                                  {order.receiptNote ? ` · Note: ${order.receiptNote}` : ''}
                                </p>
                              )}

                              {order.failureReason && order.status !== 'paid' && (
                                <p className="text-xs text-red-600 dark:text-red-400">
                                  {order.failureReason}
                                </p>
                              )}
                            </div>

                            {isActionable ? (
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {!order.selarOrderId && (
                                  <input
                                    type="text"
                                    value={adminOrderReceiptInputs[order.clientReference] || ''}
                                    onChange={(e) =>
                                      setAdminOrderReceiptInputs((prev) => ({
                                        ...prev,
                                        [order.clientReference]: e.target.value,
                                      }))
                                    }
                                    placeholder="Selar Order ID (optional)"
                                    className="min-h-[38px] w-44 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono"
                                  />
                                )}
                                <button
                                  type="button"
                                  data-testid={`admin-approve-${order.clientReference}`}
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleResolveSelarOrder(order.clientReference, 'approve')
                                  }
                                  className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Approve (+{order.credits} cr)</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`admin-reject-${order.clientReference}`}
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleResolveSelarOrder(order.clientReference, 'reject')
                                  }
                                  className="min-h-[38px] px-3.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Decline</span>
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono shrink-0">
                                {order.verifiedBy ? `Verified by ${order.verifiedBy}` : 'Settled'}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            )}

            {activeTab === 'users' && (
              <AdminUsersTab
                users={users}
                totalUsers={usersTotal}
                currentAdminId={profile?.id}
                searchQuery={userSearch}
                onSearchQueryChange={setUserSearch}
                onSearchSubmit={handleUserSearch}
                onRefreshUsers={handleRefreshUsers}
                onUpdateUser={handleAdminUpdateUser}
                onUpdateUserPassword={handleAdminUpdateUserPassword}
                onDeleteUser={handleAdminDeleteUser}
              />
            )}

            {activeTab === 'modules' && (
              <div className="space-y-6">
                {/* Upload .md Module -> Preserved Verbatim Course + Backend Sync */}
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                      Upload Module Markdown (.md)
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Upload a training module in Markdown format. Set difficulty and paid credit pricing below, and preserve full tables, case studies, and wording verbatim or let the backend summarize it.
                    </p>
                  </div>

                  <form onSubmit={handlePublishMarkdownModule} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-5">
                        <label htmlFor="admin-md-title" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Module Title (optional override)
                        </label>
                        <input
                          id="admin-md-title"
                          type="text"
                          value={mdTitleOverride}
                          onChange={(e) => setMdTitleOverride(e.target.value)}
                          placeholder="Auto-detected from Markdown heading"
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label htmlFor="admin-md-file" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Markdown File (.md)
                        </label>
                        <input
                          id="admin-md-file"
                          ref={mdFileInputRef}
                          type="file"
                          accept=".md,.markdown,text/markdown"
                          required
                          onChange={handleSelectMarkdownFile}
                          className="w-full min-h-[44px] py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:text-xs file:font-medium"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={mdPublishing || !mdRawText.trim()}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                        >
                          {mdPublishing ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>{mdPublishing ? 'Saving...' : 'Upload & Publish Module'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-3">
                        <label htmlFor="admin-md-difficulty" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Difficulty Level
                        </label>
                        <select
                          id="admin-md-difficulty"
                          value={mdDifficulty}
                          onChange={(e) => setMdDifficulty(e.target.value as TestDifficulty)}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                        >
                          {MODULE_DIFFICULTY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-4">
                        <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Access Tier
                        </span>
                        <button
                          type="button"
                          onClick={() => setMdIsPaid((v) => !v)}
                          className={`w-full min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-between gap-2 transition-colors ${
                            mdIsPaid
                              ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                              : 'border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{mdIsPaid ? 'Paid Module (One-time Unlock)' : 'Free Module'}</span>
                          </span>
                          <span className="font-mono text-[11px]">
                            {mdIsPaid ? `${mdResolvedDraftCost} cr` : '0 cr'}
                          </span>
                        </button>
                      </div>

                      {mdIsPaid && (
                        <div className="sm:col-span-5">
                          <label htmlFor="admin-md-credit-cost" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                            Credit Price (leave blank for auto: {mdSuggestedCreditCost} cr)
                          </label>
                          <input
                            id="admin-md-credit-cost"
                            type="number"
                            min={1}
                            max={200}
                            value={mdCreditCostInput}
                            onChange={(e) => setMdCreditCostInput(e.target.value)}
                            placeholder={`Auto (${mdSuggestedCreditCost} credits)`}
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={mdPublishImmediately}
                          onChange={(e) => setMdPublishImmediately(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
                        />
                        <span>Publish immediately so learners see this module in the Modules tab</span>
                      </label>

                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={mdPreserveVerbatim}
                          onChange={(e) => setMdPreserveVerbatim(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600"
                        />
                        <span>Preserve full lesson text, case studies &amp; tables verbatim</span>
                      </label>
                    </div>
                  </form>

                  {/* File Summary before uploading */}
                  {mdFileSummary && (
                    <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-[#F6F8F8] dark:bg-slate-950 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                            Ready to upload · {mdFileName || 'Markdown Draft'}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {Math.max(1, Math.round(mdFileSize / 1024))} KB · {mdFileSummary.words.toLocaleString()} words
                            {mdParsedCourse
                              ? ` · ${mdParsedCourse.topics.length} topics · ${mdParsedCourse.topics.reduce((s, t) => s + t.subtopics.length, 0)} lessons · ${mdParsedCourse.quizQuestions.length} quiz questions`
                              : ''}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {mdIsPaid
                            ? `Paid · ${mdResolvedDraftCost} credits (${formatTestDifficultyLabel(mdDifficulty)})`
                            : `Free · ${formatTestDifficultyLabel(mdDifficulty)}`}
                        </span>
                      </div>
                      {mdFileSummary.headings.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Detected Sections
                          </p>
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 dark:text-slate-400">
                            {mdFileSummary.headings.map((h, i) => (
                              <li key={i} className="truncate">
                                • {h}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                <FirestoreModuleBankPanel
                  modulesList={modulesList}
                  compact
                  onNotice={(msg) => {
                    setError(null);
                    setNotice(msg);
                  }}
                  onError={(msg) => {
                    setNotice(null);
                    setError({ message: msg, isConfigMissing: false });
                  }}
                />

                {/* Curriculum Modules Library */}
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                        Curriculum Modules
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure free or one-time paid credit unlocks, difficulty levels, and publish visibility for learners.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {missingInitialModules.length > 0 && (
                        <button
                          type="button"
                          disabled={updatingModuleId === 'sync-modules'}
                          onClick={() => void handleSyncInitialCurriculumModules()}
                          className="min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                        >
                          {updatingModuleId === 'sync-modules' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>Sync Flagship Course ({missingInitialModules.length})</span>
                        </button>
                      )}
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {modulesList.length} total
                      </span>
                    </div>
                  </div>

                  {modulesList.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-5 text-sm text-slate-600 dark:text-slate-400">
                      No curriculum modules found yet. Upload a Markdown (`.md`) module above or sync the bundled flagship course.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {modulesList.map((mod) => {
                        const isExpanded = expandedModuleId === mod.id;
                        const isUpdating = updatingModuleId === mod.id;
                        const isLoadingDetail = loadingModuleDetailId === mod.id;
                        const isConfirmingDelete = confirmDeleteModuleId === mod.id;
                        const modDifficulty = mod.difficulty ?? 'medium';
                        const modIsPaid = Boolean(mod.isPaid);
                        const modCreditCost = modIsPaid
                          ? resolveEffectiveModuleCreditCost({
                              isPaid: true,
                              explicitCreditCost: mod.creditCost,
                              topicCount: mod.topicCount,
                              subtopicCount: mod.subtopicCount,
                              quizQuestionCount: mod.quizQuestionCount,
                              difficulty: modDifficulty,
                            })
                          : 0;
                        const autoSuggestedForRow = calculateModuleCreditCost({
                          topicCount: mod.topicCount,
                          subtopicCount: mod.subtopicCount,
                          quizQuestionCount: mod.quizQuestionCount,
                          difficulty: modDifficulty,
                        });
                        const priceDraftValue =
                          editingModulePrices[mod.id] ?? String(modCreditCost || autoSuggestedForRow);
                        const firstSubtopic = mod.topics[0]?.subtopics[0] ?? null;
                        const activePreviewSubtopic =
                          mod.topics
                            .flatMap((t) => t.subtopics)
                            .find((s) => s.id === previewSubtopicId) ?? firstSubtopic;

                        return (
                          <div key={mod.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                            <div className="flex flex-col gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                  <span
                                    className={`font-mono font-medium ${
                                      mod.isPublished
                                        ? 'text-teal-700 dark:text-teal-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {mod.isPublished ? 'Published' : 'Draft'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-mono font-semibold ${
                                      modIsPaid
                                        ? 'text-teal-700 dark:text-teal-400'
                                        : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {modIsPaid
                                      ? `Paid · ${modCreditCost} ${modCreditCost === 1 ? 'credit' : 'credits'} (one-time)`
                                      : 'Free'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{formatTestDifficultyLabel(modDifficulty)}</span>
                                  {mod.preserveVerbatim && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                        Verbatim Course
                                      </span>
                                    </>
                                  )}
                                  {mod.sourceFileName && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-1 font-mono truncate max-w-[260px]">
                                        <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{mod.sourceFileName}</span>
                                      </span>
                                    </>
                                  )}
                                </div>
                                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                                  {mod.title}
                                </h3>
                                {mod.description && (
                                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                                    {mod.description}
                                  </p>
                                )}
                                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  {mod.topicCount} topics · {mod.subtopicCount} bite-sized lessons ·{' '}
                                  {mod.quizQuestionCount} quiz questions
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  aria-label={`Difficulty for ${mod.title}`}
                                  disabled={isUpdating}
                                  value={modDifficulty}
                                  onChange={(e) =>
                                    void handleUpdateModulePricing(mod, {
                                      difficulty: e.target.value as TestDifficulty,
                                    })
                                  }
                                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50"
                                >
                                  {MODULE_DIFFICULTY_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    void handleUpdateModulePricing(mod, {
                                      isPaid: !modIsPaid,
                                    })
                                  }
                                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50 ${
                                    modIsPaid
                                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/60'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                                  }`}
                                >
                                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {modIsPaid
                                      ? `Paid (${modCreditCost} cr) · Set Free`
                                      : `Make Paid (${autoSuggestedForRow} cr)`}
                                  </span>
                                </button>

                                {modIsPaid && (
                                  <div className="inline-flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min={1}
                                      max={200}
                                      aria-label={`Credit price for ${mod.title}`}
                                      disabled={isUpdating}
                                      value={priceDraftValue}
                                      onChange={(e) =>
                                        setEditingModulePrices((prev) => ({
                                          ...prev,
                                          [mod.id]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const numeric = Number(priceDraftValue);
                                          if (!Number.isFinite(numeric) || numeric < 1) return;
                                          void handleUpdateModulePricing(mod, {
                                            isPaid: true,
                                            creditCost: Math.round(numeric),
                                          });
                                        }
                                      }}
                                      className="w-20 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => {
                                        const numeric = Number(priceDraftValue);
                                        if (!Number.isFinite(numeric) || numeric < 1) return;
                                        void handleUpdateModulePricing(mod, {
                                          isPaid: true,
                                          creditCost: Math.round(numeric),
                                        });
                                      }}
                                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap"
                                    >
                                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Set Price</span>
                                    </button>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => void handleToggleModuleOutline(mod)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                >
                                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{isExpanded ? 'Hide Outline' : 'Preview Mini Course'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => void handleToggleModulePublish(mod)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                >
                                  {mod.isPublished ? (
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

                                {mod.isPublished && (
                                  <Link
                                    to={`/modules?moduleId=${encodeURIComponent(mod.id)}`}
                                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                  >
                                    <span>Open in Modules</span>
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  </Link>
                                )}

                                {isConfirmingDelete ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => void handleDeleteModule(mod.id, mod.title)}
                                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => setConfirmDeleteModuleId(null)}
                                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => setConfirmDeleteModuleId(mod.id)}
                                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4">
                                {isLoadingDetail ? (
                                  <AdminModuleOutlineSkeleton />
                                ) : mod.topics.length === 0 ? (
                                  <p className="text-xs text-slate-500 dark:text-slate-400">
                                    No topics available for preview.
                                  </p>
                                ) : (
                                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                    <div className="lg:col-span-5 space-y-2.5">
                                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Topics &amp; Bite-Sized Lessons
                                      </p>
                                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                        {mod.topics.map((topic, tIdx) => (
                                          <div key={topic.id} className="space-y-1">
                                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                              {tIdx + 1}. {topic.title}
                                            </p>
                                            <div className="space-y-1 pl-2">
                                              {topic.subtopics.map((sub) => {
                                                const selected = activePreviewSubtopic?.id === sub.id;
                                                return (
                                                  <button
                                                    key={sub.id}
                                                    type="button"
                                                    onClick={() => setPreviewSubtopicId(sub.id)}
                                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                                      selected
                                                        ? 'bg-teal-700 text-white font-medium'
                                                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                                                    }`}
                                                  >
                                                    {sub.title}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>

                                    <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3 max-h-96 overflow-y-auto">
                                      {activePreviewSubtopic ? (
                                        <>
                                          <p className="font-display font-semibold text-sm text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                                            {activePreviewSubtopic.title}
                                          </p>
                                          <MarkdownLessonContent content={activePreviewSubtopic.content} />
                                        </>
                                      ) : (
                                        <p className="text-xs text-slate-500">Select a lesson to preview.</p>
                                      )}
                                    </div>
                                  </div>
                                )}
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

            {activeTab === 'tests' && (
              <AdminTestsTab
                testsList={testsList}
                modulesList={modulesList}
                onTestsChange={setTestsList}
                onNotice={(msg) => {
                  setError(null);
                  setNotice(msg);
                }}
                onError={(msg) => {
                  setNotice(null);
                  setError({ message: msg, isConfigMissing: false });
                }}
              />
            )}

            {activeTab === 'knowledge' && (
              <AdminKnowledgeTab
                documents={documents}
                onDocumentsChange={setDocuments}
                onNotice={(msg) => {
                  setError(null);
                  setNotice(msg);
                }}
                onError={(msg) => {
                  setNotice(null);
                  setError({ message: msg, isConfigMissing: false });
                }}
              />
            )}

            {activeTab === 'drugs' && (
              <AdminDrugsTab
                drugs={drugs}
                onDrugsChange={setDrugs}
                onNotice={(msg) => {
                  setError(null);
                  setNotice(msg);
                }}
                onError={(msg) => {
                  setNotice(null);
                  setError({ message: msg, isConfigMissing: false });
                }}
              />
            )}

            {activeTab === 'settings' && (
              <AdminSettingsAndLogsTab
                onNotice={(msg) => {
                  setError(null);
                  setNotice(msg);
                }}
                onError={(msg) => {
                  setNotice(null);
                  setError({ message: msg, isConfigMissing: false });
                }}
              />
            )}

            {activeTab === 'feedback' && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  User Feedback &amp; Reports
                </h2>
                {feedbackItems.length === 0 ? (
                  <p className="text-sm text-slate-500">No feedback tickets yet.</p>
                ) : (
                  <div className="space-y-4">
                    {feedbackItems.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="capitalize">{fb.category}</span>
                          <span className="font-mono">{fb.status || 'open'}</span>
                        </div>
                        {fb.subject && (
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            {fb.subject}
                          </p>
                        )}
                        <p className="text-sm text-slate-700 dark:text-slate-300">{fb.message}</p>
                        {fb.admin_reply && (
                          <p className="text-xs text-teal-700 dark:text-teal-400">
                            Admin reply: {fb.admin_reply}
                          </p>
                        )}
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={replyInputs[fb.id] || ''}
                            onChange={(e) =>
                              setReplyInputs((prev) => ({ ...prev, [fb.id]: e.target.value }))
                            }
                            placeholder="Write reply..."
                            className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleReplyFeedback(fb.id)}
                            className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-medium"
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </AuthenticatedShell>
  );
}
