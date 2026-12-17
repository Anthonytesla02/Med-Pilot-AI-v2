import {
  DEFAULT_MEDPILOT_API_URL,
  MedPilotApiError,
  buildApiHeaders,
  buildDedupeKey,
  buildMedPilotEndpointUrl,
  parseApiJsonEnvelope,
  parseSseBuffer,
} from './apiClientCore';
import type {
  CompletionActivityType,
  CompletionAnalyticsResult,
} from '../utils/completionAnalytics';
import {
  extractModulePaymentRequiredFromError,
  normalizeAdminModule,
  normalizeAdminModulesList,
  normalizeModuleDetail,
  normalizeModulePurchaseResponse,
  normalizeModuleQuizQuestions,
  normalizeModuleSummary,
} from '../utils/learningNormalizer';
import { parseMarkdownCourse } from '../utils/moduleMarkdownParser';
import { resolveEffectiveModuleCreditCost } from '../utils/modulePricing';
import {
  ModulePaymentRequiredError,
  type ModulePricingOverride,
  applySubtopicProgressToTopics,
  buildLocalModuleSummary,
  completeModuleSubtopicLocally,
  deleteLocalModuleRecord,
  findMatchingVerbatimModule,
  findMissingInitialModules,
  getLocalModuleDetail,
  getLocalModuleQuiz,
  getModulePricingOverride,
  getUserModuleCreditDeduction,
  getUserSubtopicCompletionMap,
  hasAutoSyncedInitialModules,
  hasUserPurchasedModule,
  listUserLocalModuleTransactions,
  markAutoSyncedInitialModules,
  mergeServerModulePricingOverrides,
  normalizeModuleSourceKey,
  normalizeModuleTitleKey,
  purchaseModuleLocally,
  readAllLocalModules,
  recordPurchasedModuleCache,
  saveLocalModuleRecord,
  setModulePricingOverride,
  submitLocalModuleQuiz,
} from '../utils/modulesStore';
import { createSeededA4PracticeTest } from '../utils/a4PharmacyTestSeed';
import {
  extractPaymentRequiredFromError,
  normalizeAdminPracticeTest,
  normalizeAdminPracticeTestsList,
  normalizePracticeTestAttemptStart,
  normalizePracticeTestSubmitResponse,
  normalizePracticeTestsList,
  normalizeTestHistoryList,
  normalizeTestPurchaseResponse,
} from '../utils/practiceTestNormalizer';
import {
  findMissingInitialPapers,
  findOutdatedComprehensivePapers,
  hasAutoSyncedInitialPapers,
  markAutoSyncedInitialPapers,
} from '../utils/initialPapersSync';
import {
  PracticeTestPaymentRequiredError,
  getStoredAdminTestById,
  hydrateUserTestCompletionsFromHistory,
  isLocalAttemptId,
  listStoredPublishedTestSummaries,
  listUserTestCompletions,
  markUserTestCompleted,
  startStoredTestAttempt,
  submitStoredTestAttempt,
} from '../utils/practiceTestsStore';
import { createAllGeneratedMediumUntimedTests } from '../utils/generatedMediumTests';
import { getInitialPracticePaperSeeds } from '../utils/initialPapersSync';
import {
  awardPracticeTestCompletionRewards,
  claimDailyStreakCheckIn,
  getUserReputationSummary,
  registerReputationUserEmail,
} from '../utils/streakAndReputationStore';
import { inspectRawUploadedTestSyncNeed } from '../utils/aiTestGenerator';
import { normalizeClinicalCaseGrading } from '../utils/caseNormalizer';
import { reconcileGenerousCaseGrading } from '../utils/diagnosisFairness';
import { computeEffectiveCreditBalance } from '../utils/creditLedger';
import { resolveEffectiveTestCreditCost } from '../utils/testPricing';
import {
  buildAdminTestGeneratePayload,
  normalizeAdminAiUsageLogs,
  normalizeAdminAuditLogs,
  normalizeAdminCasePoolItem,
  normalizeAdminCasePoolList,
  normalizeAdminCreditPack,
  normalizeAdminDrugRecord,
  normalizeAdminGenerationJobsList,
  normalizeAdminGenerationTopics,
  normalizeAdminSettingsList,
  normalizeKnowledgeChunk,
  normalizeKnowledgeChunksResponse,
  normalizeLearnerCasePoolList,
  parseAdminGenerationSseFrame,
} from '../utils/lovableBackendUpdates';
import {
  normalizeReleaseNoticeRecord,
  type CreateReleaseNoticeInput,
} from '../utils/releaseNotices';
import type {
  AdminAiUsageEntry,
  AdminAuditLogEntry,
  AdminCasePoolItem,
  AdminComprehensiveAnalyticsResponse,
  AdminCreditPackUpsertPayload,
  AdminDashboardResponse,
  AdminDrugRecord,
  AdminGenerationCompleteEvent,
  AdminGenerationJob,
  AdminGenerationProgressEvent,
  AdminGenerationTopicsResponse,
  AdminLearningModule,
  AdminPracticeTest,
  AdminPracticeTestQuestion,
  AdminSelarOrdersResponse,
  AdminSettingRecord,
  AdminUserModuleProgress,
  AdminUserRecord,
  AdminUserTestProgress,
  AdminUserUpdatePayload,
  AuthSession,
  CaseDifficulty,
  ChatConversation,
  ChatMessage,
  ChatSourceCitation,
  ClinicalCaseGrading,
  ClinicalCaseRecord,
  CreditBalance,
  CreditPack,
  CreditTransaction,
  DrugCategorySummary,
  DrugQuizQuestion,
  DrugQuizResultItem,
  FeedbackItem,
  KnowledgeChunkRecord,
  KnowledgeDocument,
  LeaderboardEntry,
  LearnerCasePoolSummary,
  LearningModuleDetailResponse,
  LearningModuleSummary,
  ModuleQuizQuestion,
  ModuleQuizResultItem,
  PaymentVerificationResult,
  PostHogVerificationResult,
  PracticeTestAttemptStart,
  PracticeTestSubmitResponse,
  PracticeTestSummary,
  PricingResponse,
  ProfileAnalyticsResponse,
  PublicRole,
  ReleaseNoticeRecord,
  ReputationSummary,
  SelarConfigResponse,
  SelarInitializeResponse,
  SelarOrdersResponse,
  SelarPaymentOrder,
  StreakCheckInLocation,
  SystemHealthResponse,
  TestDifficulty,
  TestGenerationMode,
  TestHistoryRecord,
  UserProfile,
  UserRole,
} from '../types/medpilot';

export { MedPilotApiError };

const SESSION_STORAGE_KEY = 'medpilot-auth-session';

export function getMedPilotApiUrl(): string {
  const envUrl = (import.meta.env?.VITE_MEDPILOT_API_URL as string | undefined)?.trim();
  return buildMedPilotEndpointUrl(envUrl || DEFAULT_MEDPILOT_API_URL);
}

export function loadStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (parsed.accessToken && parsed.refreshToken) {
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt ?? 0,
        expiresIn: parsed.expiresIn ?? 3600,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveStoredSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage write errors
  }
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

interface RequestOptions {
  dedupe?: boolean;
  signal?: AbortSignal;
  requireAuth?: boolean;
  idempotent?: boolean;
  accessTokenOverride?: string;
}

const inFlightRequests = new Map<string, Promise<unknown>>();
let refreshPromise: Promise<AuthSession | null> | null = null;
let onSessionExpiredHandler: (() => void) | null = null;
let onSessionRefreshedHandler: ((session: AuthSession) => void) | null = null;

export function registerSessionLifecycleHandlers(handlers: {
  onExpired: () => void;
  onRefreshed: (session: AuthSession) => void;
}): void {
  onSessionExpiredHandler = handlers.onExpired;
  onSessionRefreshedHandler = handlers.onRefreshed;
}

async function refreshCurrentSession(): Promise<AuthSession | null> {
  if (refreshPromise) return refreshPromise;

  const current = loadStoredSession();
  if (!current?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const endpoint = getMedPilotApiUrl();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildApiHeaders({}),
        body: JSON.stringify({
          action: 'auth.refresh',
          payload: { refreshToken: current.refreshToken },
        }),
      });
      const json = await res.json();
      const envelope = parseApiJsonEnvelope<{ session: AuthSession }>(res.status, json);
      const nextSession = envelope.data.session;
      if (nextSession?.accessToken) {
        saveStoredSession(nextSession);
        onSessionRefreshedHandler?.(nextSession);
        return nextSession;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function resolveValidAccessToken(forceRefresh = false): Promise<string | null> {
  const current = loadStoredSession();
  if (!current?.accessToken) return null;

  const nowSeconds = Math.floor(Date.now() / 1000);
  const isNearExpiry = current.expiresAt > 0 && current.expiresAt - nowSeconds < 60;

  if (forceRefresh || isNearExpiry) {
    const refreshed = await refreshCurrentSession();
    return refreshed?.accessToken ?? (forceRefresh ? null : current.accessToken);
  }
  return current.accessToken;
}

async function executeJsonAction<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options: RequestOptions = {},
  retriedRefresh = false,
): Promise<T> {
  const endpoint = getMedPilotApiUrl();
  const accessToken =
    options.accessTokenOverride ??
    (options.requireAuth === false ? null : await resolveValidAccessToken(retriedRefresh));

  if (options.requireAuth !== false && !accessToken) {
    throw new MedPilotApiError({
      message: 'Authentication required. Please sign in to continue.',
      status: 401,
      code: 'UNAUTHORIZED',
      isSessionExpired: true,
    });
  }

  const headers = buildApiHeaders({
    accessToken,
    acceptStream: false,
    idempotencyKey: options.idempotent ? createIdempotencyKey() : undefined,
  });

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, payload }),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new MedPilotApiError({
        message: 'Request was cancelled.',
        status: 0,
        code: 'REQUEST_ABORTED',
      });
    }
    throw new MedPilotApiError({
      message: 'Unable to reach the Med Pilot backend API. Please check your network connection.',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  if (response.status === 401 && !retriedRefresh && options.requireAuth !== false && !options.accessTokenOverride) {
    const refreshed = await refreshCurrentSession();
    if (refreshed?.accessToken) {
      return executeJsonAction<T>(action, payload, options, true);
    }
    saveStoredSession(null);
    onSessionExpiredHandler?.();
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    throw new MedPilotApiError({
      message: `Backend returned non-JSON response (HTTP ${response.status}).`,
      status: response.status,
      code: 'INVALID_JSON',
    });
  }

  try {
    const envelope = parseApiJsonEnvelope<T>(response.status, parsedBody);
    return envelope.data;
  } catch (err) {
    if (
      err instanceof MedPilotApiError &&
      err.isSessionExpired &&
      options.requireAuth !== false &&
      !options.accessTokenOverride
    ) {
      saveStoredSession(null);
      onSessionExpiredHandler?.();
    }
    throw err;
  }
}

export async function callApi<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options: RequestOptions = {},
): Promise<T> {
  if (options.dedupe) {
    const key = buildDedupeKey(action, payload);
    const existing = inFlightRequests.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = executeJsonAction<T>(action, payload, options).finally(() => {
      inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, promise);
    return promise;
  }
  return executeJsonAction<T>(action, payload, options);
}

export interface StreamHandlers {
  onMeta?: (meta: {
    conversationId?: string | null;
    insufficientEvidence?: boolean;
    citations?: ChatSourceCitation[];
  }) => void;
  onDelta: (chunkText: string) => void;
  onDone?: (done: {
    conversationId: string;
    userMessageId?: string;
    assistantMessageId?: string;
    citations?: ChatSourceCitation[];
    credits?: { balance: number; charged: number };
  }) => void;
  signal?: AbortSignal;
}

export async function streamChatAction(
  payload: { conversationId?: string; message: string },
  handlers: StreamHandlers,
): Promise<{
  conversationId: string;
  assistantMessage: ChatMessage;
  credits?: { balance: number; charged: number };
}> {
  const endpoint = getMedPilotApiUrl();
  const accessToken = await resolveValidAccessToken(false);
  if (!accessToken) {
    throw new MedPilotApiError({
      message: 'Authentication required. Please sign in to continue.',
      status: 401,
      code: 'UNAUTHORIZED',
      isSessionExpired: true,
    });
  }

  const chatChargeKey = createIdempotencyKey();
  const uid = cachedUserId;
  const localModuleDeduction = getUserModuleCreditDeduction(uid);

  let remoteCreditsBefore: number | undefined;
  let effectiveAvailableBefore: number | undefined;
  try {
    const preRes = await fetch('/api/credits/ledger', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (preRes.ok) {
      const ledgerPre = (await preRes.json()) as {
        remoteCredits?: number;
        availableBeforeLocalModule?: number;
      };
      if (typeof ledgerPre.remoteCredits === 'number') {
        remoteCreditsBefore = ledgerPre.remoteCredits;
      }
      if (typeof ledgerPre.availableBeforeLocalModule === 'number') {
        effectiveAvailableBefore = Math.max(
          0,
          ledgerPre.availableBeforeLocalModule - localModuleDeduction,
        );
      }
    }
  } catch {
    // Proceed cleanly even if preflight ledger check is unreachable
  }

  if (effectiveAvailableBefore !== undefined && effectiveAvailableBefore < 1) {
    throw new MedPilotApiError({
      message: 'Insufficient credits. Sending a new chat message costs 1 credit.',
      status: 402,
      code: 'INSUFFICIENT_CREDITS',
    });
  }

  const headers = buildApiHeaders({
    accessToken,
    acceptStream: true,
    idempotencyKey: chatChargeKey,
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'chat.send',
      payload: { ...payload, stream: true },
    }),
    signal: handlers.signal,
  });

  if (response.status === 401) {
    const refreshed = await refreshCurrentSession();
    if (!refreshed) {
      saveStoredSession(null);
      onSessionExpiredHandler?.();
      throw new MedPilotApiError({
        message: 'Your session has expired. Please sign in again.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
  }

  // If upstream returned 402 (e.g. free upstream credits exhausted) while user has paid Selar credits,
  // execute via authenticated local STG Gemini chat endpoint and charge 1 credit atomically.
  if (response.status === 402) {
    const fbRes = await fetch('/api/ai/chat-fallback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: payload.message,
        chargeKey: chatChargeKey,
        localModuleDeduction,
      }),
      signal: handlers.signal,
    });
    const fbJson = (await fbRes.json().catch(() => ({}))) as {
      assistantMessage?: ChatMessage;
      credits?: { charged: number; balance: number };
      error?: string;
    };
    if (!fbRes.ok || !fbJson.assistantMessage) {
      throw new MedPilotApiError({
        message:
          fbJson.error ||
          'Insufficient credits. Sending a new chat message costs 1 credit.',
        status: fbRes.status === 402 ? 402 : fbRes.status || 402,
        code: fbRes.status === 402 ? 'INSUFFICIENT_CREDITS' : 'CHAT_ERROR',
      });
    }

    const msg = fbJson.assistantMessage;
    const convId = payload.conversationId || `local-conv-${Date.now()}`;
    handlers.onDelta(msg.content);
    handlers.onDone?.({
      conversationId: convId,
      assistantMessageId: msg.id,
      credits: fbJson.credits,
    });
    invalidateProfileAndCreditsCache();
    return {
      conversationId: convId,
      assistantMessage: msg,
      credits: fbJson.credits,
    };
  }

  const contentType = response.headers.get('content-type') || '';

  const recordChatCreditOnServer = async (remoteCharged?: number) => {
    try {
      await fetch('/api/credits/chat-charge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          chargeKey: chatChargeKey,
          remoteCharged: remoteCharged ?? 0,
          ...(remoteCreditsBefore !== undefined ? { remoteCreditsBefore } : {}),
          localModuleDeduction,
        }),
      });
    } catch {
      // Ignore if local charge endpoint unavailable
    }
    invalidateProfileAndCreditsCache();
  };

  if (!contentType.includes('text/event-stream')) {
    const json = await response.json();
    const envelope = parseApiJsonEnvelope<{
      conversationId: string;
      assistantMessage: {
        id: string;
        role: 'assistant';
        content: string;
        citations?: ChatSourceCitation[];
        created_at?: string;
      };
      citations?: ChatSourceCitation[];
      insufficientEvidence?: boolean;
      credits?: { balance: number; charged: number };
    }>(response.status, json);

    const msg: ChatMessage = {
      id: envelope.data.assistantMessage.id,
      role: 'assistant',
      content: envelope.data.assistantMessage.content,
      createdAt: envelope.data.assistantMessage.created_at || new Date().toISOString(),
      citations: envelope.data.citations ?? envelope.data.assistantMessage.citations,
      insufficientEvidence: envelope.data.insufficientEvidence,
    };

    await recordChatCreditOnServer(envelope.data.credits?.charged);

    handlers.onDelta(msg.content);
    handlers.onDone?.({
      conversationId: envelope.data.conversationId,
      assistantMessageId: msg.id,
      citations: msg.citations,
      credits: envelope.data.credits,
    });
    return {
      conversationId: envelope.data.conversationId,
      assistantMessage: msg,
      credits: envelope.data.credits,
    };
  }

  if (!response.body) {
    throw new MedPilotApiError({
      message: 'Streaming response body unavailable.',
      status: response.status,
      code: 'STREAM_UNAVAILABLE',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulatedContent = '';
  let citations: ChatSourceCitation[] = [];
  let insufficientEvidence = false;
  let resolvedConversationId = payload.conversationId || '';
  let assistantMessageId = `msg-${Date.now()}`;
  let creditsInfo: { balance: number; charged: number } | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSseBuffer(buffer);
    buffer = parsed.remainder;

    for (const evt of parsed.events) {
      if (evt.data === '[DONE]') continue;
      let parsedData: Record<string, unknown> = {};
      try {
        parsedData = JSON.parse(evt.data) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (evt.event === 'meta') {
        if (typeof parsedData.conversationId === 'string' && parsedData.conversationId) {
          resolvedConversationId = parsedData.conversationId;
        }
        insufficientEvidence = Boolean(parsedData.insufficientEvidence);
        if (Array.isArray(parsedData.citations)) {
          citations = parsedData.citations as ChatSourceCitation[];
        }
        handlers.onMeta?.({
          conversationId: resolvedConversationId || null,
          insufficientEvidence,
          citations,
        });
      } else if (evt.event === 'delta') {
        const text =
          (typeof parsedData.content === 'string' ? parsedData.content : '') ||
          (typeof parsedData.delta === 'string' ? parsedData.delta : '');
        if (text) {
          accumulatedContent += text;
          handlers.onDelta(text);
        }
      } else if (evt.event === 'done') {
        if (typeof parsedData.conversationId === 'string' && parsedData.conversationId) {
          resolvedConversationId = parsedData.conversationId;
        }
        if (typeof parsedData.assistantMessageId === 'string') {
          assistantMessageId = parsedData.assistantMessageId;
        }
        if (Array.isArray(parsedData.citations)) {
          citations = parsedData.citations as ChatSourceCitation[];
        }
        if (parsedData.credits && typeof parsedData.credits === 'object') {
          creditsInfo = parsedData.credits as { balance: number; charged: number };
        }
        await recordChatCreditOnServer(creditsInfo?.charged);
        handlers.onDone?.({
          conversationId: resolvedConversationId,
          assistantMessageId,
          userMessageId:
            typeof parsedData.userMessageId === 'string' ? parsedData.userMessageId : undefined,
          citations,
          credits: creditsInfo,
        });
      } else if (evt.event === 'error') {
        throw new MedPilotApiError({
          message:
            (typeof parsedData.message === 'string' && parsedData.message) ||
            'AI streaming failed.',
          status: 500,
          code: (typeof parsedData.code === 'string' && parsedData.code) || 'STREAM_ERROR',
        });
      }
    }
  }

  return {
    conversationId: resolvedConversationId,
    assistantMessage: {
      id: assistantMessageId,
      role: 'assistant',
      content: accumulatedContent,
      createdAt: new Date().toISOString(),
      citations,
      insufficientEvidence,
    },
    credits: creditsInfo,
  };
}

export interface AdminPoolGenerationStreamHandlers {
  idempotencyKey?: string;
  onIdempotencyKey?: (key: string) => void;
  onProgress?: (event: AdminGenerationProgressEvent) => void;
  signal?: AbortSignal;
}

async function streamAdminPoolGeneration(
  action: 'admin.cases.generate' | 'admin.tests.generate',
  payload: Record<string, unknown>,
  handlers: AdminPoolGenerationStreamHandlers = {},
  retriedRefresh = false,
): Promise<AdminGenerationCompleteEvent & { idempotencyKey: string }> {
  const endpoint = getMedPilotApiUrl();
  const accessToken = await resolveValidAccessToken(retriedRefresh);
  if (!accessToken) {
    throw new MedPilotApiError({
      message: 'Administrator authentication required.',
      status: 401,
      code: 'UNAUTHORIZED',
      isSessionExpired: true,
    });
  }

  const idempotencyKey = handlers.idempotencyKey?.trim() || createIdempotencyKey();
  handlers.onIdempotencyKey?.(idempotencyKey);

  const headers = buildApiHeaders({
    accessToken,
    acceptStream: true,
    idempotencyKey,
  });

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, payload }),
      signal: handlers.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new MedPilotApiError({
        message: 'Generation request cancelled. Check Recent Generation Jobs before retrying.',
        status: 0,
        code: 'GENERATION_ABORTED',
        details: { idempotencyKey },
      });
    }
    throw new MedPilotApiError({
      message:
        'Stream connection interrupted before completion. Check Generation Jobs to recover the saved result instead of resending.',
      status: 0,
      code: 'GENERATION_STREAM_DISCONNECTED',
      details: { idempotencyKey },
    });
  }

  if (response.status === 401 && !retriedRefresh) {
    const refreshed = await refreshCurrentSession();
    if (refreshed?.accessToken) {
      return streamAdminPoolGeneration(
        action,
        payload,
        { ...handlers, idempotencyKey },
        true,
      );
    }
    saveStoredSession(null);
    onSessionExpiredHandler?.();
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/event-stream')) {
    let parsedJson: unknown = null;
    try {
      parsedJson = await response.json();
    } catch {
      throw new MedPilotApiError({
        message: `Backend returned non-stream response (HTTP ${response.status}).`,
        status: response.status,
        code: 'INVALID_RESPONSE',
        details: { idempotencyKey },
      });
    }
    const envelope = parseApiJsonEnvelope<Record<string, unknown>>(response.status, parsedJson);
    const data = envelope.data || {};
    const result =
      data.result && typeof data.result === 'object'
        ? (data.result as AdminGenerationCompleteEvent['result'])
        : (data as AdminGenerationCompleteEvent['result']);
    return {
      jobId: String(data.jobId ?? data.id ?? ''),
      status: String(data.status ?? 'completed'),
      result,
      idempotencyKey,
    };
  }

  if (!response.body) {
    throw new MedPilotApiError({
      message: 'Generation stream body unavailable.',
      status: response.status,
      code: 'STREAM_UNAVAILABLE',
      details: { idempotencyKey },
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completeEvent: AdminGenerationCompleteEvent | null = null;
  let lastJobId = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parsed = parseSseBuffer(buffer);
      buffer = parsed.remainder;

      for (const frame of parsed.events) {
        const evt = parseAdminGenerationSseFrame(frame.event, frame.data);
        if (evt.type === 'progress') {
          if (evt.payload.jobId) lastJobId = evt.payload.jobId;
          handlers.onProgress?.(evt.payload);
        } else if (evt.type === 'complete') {
          completeEvent = evt.payload;
        } else if (evt.type === 'error') {
          const errCode = evt.payload.code || evt.payload.status || 'GENERATION_FAILED';
          throw new MedPilotApiError({
            message: evt.payload.message || 'Generation failed.',
            status: errCode === 'CONFLICT' ? 409 : 422,
            code: errCode,
            details: {
              jobId: evt.payload.jobId || lastJobId,
              idempotencyKey,
            },
          });
        }
      }
    }
    if (buffer.trim()) {
      const parsed = parseSseBuffer(`${buffer}\n\n`);
      for (const frame of parsed.events) {
        const evt = parseAdminGenerationSseFrame(frame.event, frame.data);
        if (evt.type === 'progress') {
          if (evt.payload.jobId) lastJobId = evt.payload.jobId;
          handlers.onProgress?.(evt.payload);
        } else if (evt.type === 'complete') {
          completeEvent = evt.payload;
        } else if (evt.type === 'error') {
          const errCode = evt.payload.code || evt.payload.status || 'GENERATION_FAILED';
          throw new MedPilotApiError({
            message: evt.payload.message || 'Generation failed.',
            status: errCode === 'CONFLICT' ? 409 : 422,
            code: errCode,
            details: {
              jobId: evt.payload.jobId || lastJobId,
              idempotencyKey,
            },
          });
        }
      }
    }
  } catch (err) {
    if (err instanceof MedPilotApiError) throw err;
    throw new MedPilotApiError({
      message:
        'Stream disconnected before completion. Refresh Generation Jobs to check the saved status before starting another attempt.',
      status: 0,
      code: 'GENERATION_STREAM_DISCONNECTED',
      details: { idempotencyKey, jobId: lastJobId || undefined },
    });
  }

  if (!completeEvent) {
    throw new MedPilotApiError({
      message:
        'Generation stream ended without a completion event. Check Generation Jobs to inspect the outcome.',
      status: 0,
      code: 'GENERATION_INCOMPLETE',
      details: { idempotencyKey, jobId: lastJobId || undefined },
    });
  }

  return {
    ...completeEvent,
    idempotencyKey,
  };
}

function normalizeProfileResponse(raw: {
  profile: Record<string, unknown>;
  roles?: string[];
  isAdmin?: boolean;
  credits?: number | CreditBalance;
}): UserProfile {
  const p = raw.profile || {};
  const roles = Array.isArray(raw.roles) ? raw.roles : [];
  const isAdmin = Boolean(raw.isAdmin || roles.includes('admin'));

  let numericCredits = 0;
  let creditDetails: CreditBalance | undefined;
  if (typeof raw.credits === 'number') {
    numericCredits = raw.credits;
  } else if (raw.credits && typeof raw.credits === 'object') {
    creditDetails = raw.credits;
    numericCredits = raw.credits.available ?? raw.credits.balance ?? 0;
  } else if (typeof p.credits === 'number') {
    numericCredits = p.credits;
  }

  const primaryRole = (
    isAdmin
      ? 'admin'
      : (p.role as UserRole) || (roles[0] as UserRole) || 'student'
  ) as UserRole;

  return {
    id: String(p.id ?? p.user_id ?? ''),
    email: String(p.email ?? ''),
    fullName: String(p.full_name ?? p.fullName ?? ''),
    displayName: (p.display_name ?? p.displayName ?? null) as string | null,
    role: primaryRole,
    roles,
    isAdmin,
    schoolName: String(p.custom_school_name ?? p.school_name ?? p.schoolName ?? ''),
    customSchoolName: (p.custom_school_name ?? p.customSchoolName ?? null) as string | null,
    avatarUrl: (p.avatar_url ?? p.avatarUrl ?? null) as string | null,
    leaderboardOptIn: Boolean(p.leaderboard_opt_in ?? p.leaderboardOptIn),
    credits: numericCredits,
    creditDetails,
    createdAt: (p.created_at ?? p.createdAt) as string | undefined,
  };
}

let cachedUserId: string | null = null;
let cachedEffectiveCredits: number | null = null;
let initialPaperSyncPromise: Promise<{
  uploaded: AdminPracticeTest[];
  tests: AdminPracticeTest[];
  errors: string[];
}> | null = null;
let initialModuleSyncPromise: Promise<{
  uploaded: AdminLearningModule[];
  modules: AdminLearningModule[];
  errors: string[];
}> | null = null;
const remoteTestSummariesCache = new Map<string, PracticeTestSummary>();
const remoteModuleSummariesCache = new Map<string, LearningModuleSummary>();
const remoteTestHistoryCache = new Map<string, TestHistoryRecord[]>();
const lastSyncedActivitySignature = new Map<string, string>();
const activitySyncInFlight = new Map<string, Promise<void>>();
const workspaceSyncTriggeredForUser = new Set<string>();
let modulePricingSyncInFlight: Promise<void> | null = null;
let lastModulePricingSyncAt = 0;

function getModulePricingEndpointUrl(suffix = ''): string {
  const pathSuffix = `/api/modules/pricing${suffix}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${pathSuffix}`;
  }
  return pathSuffix;
}

function invalidateModuleCaches(moduleId?: string): void {
  remoteModuleSummariesCache.clear();
  lastModulePricingSyncAt = 0;
  for (const key of Array.from(inFlightRequests.keys())) {
    if (
      key.startsWith('learning.modules.list') ||
      key.startsWith('admin.modules.list') ||
      (moduleId && key.includes(moduleId))
    ) {
      inFlightRequests.delete(key);
    }
  }
}

export function resetApiModuleCachesForTesting(): void {
  remoteModuleSummariesCache.clear();
  remoteTestHistoryCache.clear();
  lastSyncedActivitySignature.clear();
  activitySyncInFlight.clear();
  workspaceSyncTriggeredForUser.clear();
  modulePricingSyncInFlight = null;
  lastModulePricingSyncAt = 0;
  inFlightRequests.clear();
}

async function syncModulePricingFromServer(force = false): Promise<void> {
  if (typeof fetch !== 'function') return;
  if (!force && Date.now() - lastModulePricingSyncAt < 3000) {
    return;
  }
  if (modulePricingSyncInFlight) {
    return modulePricingSyncInFlight;
  }

  modulePricingSyncInFlight = (async () => {
    try {
      const res = await fetch(getModulePricingEndpointUrl(), {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        overrides?: Record<string, ModulePricingOverride>;
      } | null;
      if (data?.overrides && typeof data.overrides === 'object') {
        mergeServerModulePricingOverrides(data.overrides);
        lastModulePricingSyncAt = Date.now();
      }
    } catch {
      // Ignore when local Express endpoint is unavailable (e.g. unit tests)
    } finally {
      modulePricingSyncInFlight = null;
    }
  })();

  return modulePricingSyncInFlight;
}

async function pushModulePricingToServer(input: {
  moduleId: string;
  title?: string | null;
  sourceFileName?: string | null;
  isPaid: boolean;
  creditCost: number;
  difficulty: TestDifficulty;
  updatedAt?: string;
}): Promise<void> {
  if (typeof fetch !== 'function') return;
  try {
    const res = await fetch(getModulePricingEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      overrides?: Record<string, ModulePricingOverride>;
    } | null;
    if (data?.overrides && typeof data.overrides === 'object') {
      mergeServerModulePricingOverrides(data.overrides);
      lastModulePricingSyncAt = Date.now();
    }
  } catch {
    // Ignore when local Express endpoint is unavailable
  }
}

async function deleteModulePricingFromServer(moduleId: string): Promise<void> {
  if (typeof fetch !== 'function' || !moduleId.trim()) return;
  try {
    await fetch(getModulePricingEndpointUrl(`/${encodeURIComponent(moduleId.trim())}`), {
      method: 'DELETE',
    });
  } catch {
    // Ignore when local Express endpoint is unavailable
  }
}

type AttemptMetaRecord = {
  testId: string;
  testTitle: string;
  isPaid: boolean;
  difficulty: TestDifficulty;
  questionCount: number;
  userId?: string | null;
  startedAtMs?: number;
};

const remoteAttemptMetaMap = new Map<string, AttemptMetaRecord>();
const serverHydratedTestsCache = new Map<string, Map<string, AdminUserTestProgress>>();
const serverHydratedModulesCache = new Map<string, Map<string, AdminUserModuleProgress>>();
const serverActivityHydrationInFlight = new Map<string, Promise<void>>();
const ATTEMPT_META_SESSION_PREFIX = 'medpilot_attempt_meta_v1:';

function persistAttemptMeta(attemptId: string, meta: AttemptMetaRecord): void {
  if (!attemptId) return;
  const enriched: AttemptMetaRecord = {
    ...meta,
    startedAtMs: meta.startedAtMs ?? Date.now(),
  };
  remoteAttemptMetaMap.set(attemptId, enriched);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        `${ATTEMPT_META_SESSION_PREFIX}${attemptId}`,
        JSON.stringify(enriched),
      );
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

function readAttemptMeta(attemptId: string): AttemptMetaRecord | undefined {
  const inMem = remoteAttemptMetaMap.get(attemptId);
  if (inMem) return inMem;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(`${ATTEMPT_META_SESSION_PREFIX}${attemptId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as AttemptMetaRecord;
        if (parsed && parsed.testId) {
          remoteAttemptMetaMap.set(attemptId, parsed);
          return parsed;
        }
      }
    }
  } catch {
    // Ignore parse errors
  }
  return undefined;
}

function clearAttemptMeta(attemptId: string): void {
  remoteAttemptMetaMap.delete(attemptId);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(`${ATTEMPT_META_SESSION_PREFIX}${attemptId}`);
    }
  } catch {
    // Ignore storage errors
  }
}

async function sendAnalyticsTrack(
  event: string,
  properties: Record<string, unknown>,
  eventId?: string,
): Promise<void> {
  if (typeof fetch !== 'function' || !event.trim()) return;
  try {
    let token = await resolveValidAccessToken(false);
    if (!token) return;
    const payload = JSON.stringify({
      ...(eventId ? { id: eventId } : {}),
      event,
      properties,
      timestamp: new Date().toISOString(),
    });
    let res = await fetch('/api/analytics/track', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: payload,
    }).catch(() => null);

    if (res?.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        await fetch('/api/analytics/track', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        }).catch(() => null);
      }
    }
  } catch {
    // Telemetry must never break user flows
  }
}

async function hydrateUserActivityFromServer(userId?: string | null): Promise<void> {
  if (typeof fetch !== 'function') return;
  const uid = userId ?? cachedUserId;
  if (!uid) return;
  const existing = serverActivityHydrationInFlight.get(uid);
  if (existing) return existing;

  const run = (async () => {
    try {
      const token = await resolveValidAccessToken(false);
      if (!token) return;
      const res = await fetch('/api/user-activity/me', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }).catch(() => null);
      if (!res || !res.ok) return;
      const data = await parseLocalApiJson<{
        modules?: AdminUserModuleProgress[];
        testsCompleted?: AdminUserTestProgress[];
      }>(res);
      if (!data) return;

      if (Array.isArray(data.testsCompleted) && data.testsCompleted.length > 0) {
        const tMap = serverHydratedTestsCache.get(uid) ?? new Map<string, AdminUserTestProgress>();
        const histRecords: TestHistoryRecord[] = [];
        for (const t of data.testsCompleted) {
          if (!t?.testId) continue;
          const prev = tMap.get(t.testId);
          tMap.set(t.testId, {
            ...t,
            attempts: Math.max(prev?.attempts ?? 0, t.attempts ?? 1),
            bestScore: Math.max(prev?.bestScore ?? 0, t.bestScore ?? 0),
          });
          histRecords.push({
            id: `srv-${t.testId}`,
            user_id: uid,
            test_id: t.testId,
            test_title: t.testTitle,
            score: t.bestScore,
            created_at: t.completedAt,
          });
        }
        serverHydratedTestsCache.set(uid, tMap);
        if (histRecords.length > 0) {
          hydrateUserTestCompletionsFromHistory(uid, histRecords);
        }
      }

      if (Array.isArray(data.modules) && data.modules.length > 0) {
        const mMap = serverHydratedModulesCache.get(uid) ?? new Map<string, AdminUserModuleProgress>();
        for (const m of data.modules) {
          if (!m?.moduleId) continue;
          const prev = mMap.get(m.moduleId);
          mMap.set(m.moduleId, {
            ...m,
            completedSubtopics: Math.max(prev?.completedSubtopics ?? 0, m.completedSubtopics ?? 0),
            completionPercent: Math.max(prev?.completionPercent ?? 0, m.completionPercent ?? 0),
            bestQuizScore:
              prev?.bestQuizScore != null && m.bestQuizScore != null
                ? Math.max(prev.bestQuizScore, m.bestQuizScore)
                : m.bestQuizScore ?? prev?.bestQuizScore ?? null,
            quizPassed: Boolean(prev?.quizPassed || m.quizPassed),
          });
        }
        serverHydratedModulesCache.set(uid, mMap);
      }
    } catch {
      // Ignore silent hydration errors
    } finally {
      serverActivityHydrationInFlight.delete(uid);
    }
  })();

  serverActivityHydrationInFlight.set(uid, run);
  return run;
}

async function parseLocalApiJson<T>(res: Response): Promise<T | null> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function invalidateProfileAndCreditsCache(): void {
  for (const key of Array.from(inFlightRequests.keys())) {
    if (key.startsWith('profile.get') || key.startsWith('credits.get')) {
      inFlightRequests.delete(key);
    }
  }
}

interface ServerProfileOverrides {
  email?: string | null;
  fullName?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  schoolName?: string | null;
  customSchoolName?: string | null;
  leaderboardOptIn?: boolean | null;
  roles?: string[] | null;
}

async function fetchServerCreditSnapshot(): Promise<{
  verifiedPurchasedCredits: number;
  serverSpentCredits: number;
  creditDelta: number;
  remoteCredits: number | null;
  syncedAny: boolean;
  deleted: boolean;
  transactions: CreditTransaction[];
  profileOverrides: ServerProfileOverrides | null;
}> {
  if (typeof fetch !== 'function') {
    return {
      verifiedPurchasedCredits: 0,
      serverSpentCredits: 0,
      creditDelta: 0,
      remoteCredits: null,
      syncedAny: false,
      deleted: false,
      transactions: [],
      profileOverrides: null,
    };
  }
  try {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      return {
        verifiedPurchasedCredits: 0,
        serverSpentCredits: 0,
        creditDelta: 0,
        remoteCredits: null,
        syncedAny: false,
        deleted: false,
        transactions: [],
        profileOverrides: null,
      };
    }
    const [ordersRes, ledgerRes] = await Promise.all([
      fetch('/api/payments/selar/orders', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
      }).catch(() => null),
      fetch('/api/credits/ledger', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
      }).catch(() => null),
    ]);

    if (ledgerRes && ledgerRes.status === 403) {
      const errData = await parseLocalApiJson<{ deleted?: boolean; code?: string }>(ledgerRes);
      if (errData?.deleted || errData?.code === 'ACCOUNT_DELETED') {
        return {
          verifiedPurchasedCredits: 0,
          serverSpentCredits: 0,
          creditDelta: 0,
          remoteCredits: null,
          syncedAny: false,
          deleted: true,
          transactions: [],
          profileOverrides: null,
        };
      }
    }

    const ordersData =
      ordersRes && ordersRes.ok
        ? await parseLocalApiJson<{
            verifiedPurchasedCredits?: number;
            syncedCount?: number;
            transactions?: CreditTransaction[];
          }>(ordersRes)
        : null;

    const ledgerData =
      ledgerRes && ledgerRes.ok
        ? await parseLocalApiJson<{
            remoteCredits?: number;
            verifiedPurchasedCredits?: number;
            serverSpentCredits?: number;
            creditDelta?: number;
            deleted?: boolean;
            profileOverrides?: ServerProfileOverrides | null;
            transactions?: CreditTransaction[];
          }>(ledgerRes)
        : null;

    const syncedAny = Boolean((ordersData?.syncedCount ?? 0) > 0);
    const verifiedPurchasedCredits = Math.max(
      0,
      Number(ordersData?.verifiedPurchasedCredits ?? ledgerData?.verifiedPurchasedCredits) || 0,
    );
    const serverSpentCredits = Math.max(0, Number(ledgerData?.serverSpentCredits) || 0);
    const creditDelta =
      typeof ledgerData?.creditDelta === 'number' && Number.isFinite(ledgerData.creditDelta)
        ? Math.trunc(ledgerData.creditDelta)
        : 0;
    const remoteCredits =
      typeof ledgerData?.remoteCredits === 'number' && Number.isFinite(ledgerData.remoteCredits)
        ? ledgerData.remoteCredits
        : null;
    const orderTx = Array.isArray(ordersData?.transactions) ? ordersData.transactions : [];
    const ledgerTx = Array.isArray(ledgerData?.transactions) ? ledgerData.transactions : [];

    return {
      verifiedPurchasedCredits,
      serverSpentCredits,
      creditDelta,
      remoteCredits,
      syncedAny,
      deleted: Boolean(ledgerData?.deleted),
      transactions: [...orderTx, ...ledgerTx],
      profileOverrides: ledgerData?.profileOverrides ?? null,
    };
  } catch {
    return {
      verifiedPurchasedCredits: 0,
      serverSpentCredits: 0,
      creditDelta: 0,
      remoteCredits: null,
      syncedAny: false,
      deleted: false,
      transactions: [],
      profileOverrides: null,
    };
  }
}

let lastActivitySyncAt = 0;

function collectUserActivitySnapshot(userId: string): {
  modules: AdminUserModuleProgress[];
  testsCompleted: AdminUserTestProgress[];
} {
  const nowIso = new Date().toISOString();
  const moduleMap = new Map<string, AdminUserModuleProgress>();

  for (const mod of readAllLocalModules()) {
    const summary = buildLocalModuleSummary(mod, userId);
    const hasActivity =
      summary.completedSubtopics > 0 ||
      summary.bestQuizScore !== null ||
      Boolean(summary.quizPassed) ||
      Boolean(summary.isPaid && summary.isPurchased);
    if (!hasActivity) continue;
    moduleMap.set(summary.id, {
      moduleId: summary.id,
      moduleTitle: summary.title,
      completedSubtopics: summary.completedSubtopics,
      subtopicCount: summary.subtopicCount,
      completionPercent: summary.completionPercent,
      bestQuizScore: summary.bestQuizScore ?? null,
      quizPassed: Boolean(summary.quizPassed),
      isPurchased: Boolean(summary.isPurchased),
      updatedAt: nowIso,
    });
  }

  for (const summary of remoteModuleSummariesCache.values()) {
    const hasActivity =
      summary.completedSubtopics > 0 ||
      summary.bestQuizScore !== null ||
      Boolean(summary.quizPassed) ||
      Boolean(summary.isPaid && summary.isPurchased);
    if (!hasActivity) continue;
    const prev = moduleMap.get(summary.id);
    moduleMap.set(summary.id, {
      moduleId: summary.id,
      moduleTitle: summary.title || prev?.moduleTitle || 'Learning Module',
      completedSubtopics: Math.max(prev?.completedSubtopics ?? 0, summary.completedSubtopics),
      subtopicCount: Math.max(prev?.subtopicCount ?? 0, summary.subtopicCount),
      completionPercent: Math.max(prev?.completionPercent ?? 0, summary.completionPercent),
      bestQuizScore: summary.bestQuizScore ?? prev?.bestQuizScore ?? null,
      quizPassed: Boolean(prev?.quizPassed || summary.quizPassed),
      isPurchased: Boolean(prev?.isPurchased || summary.isPurchased),
      updatedAt: nowIso,
    });
  }

  const hydratedModMap = serverHydratedModulesCache.get(userId);
  if (hydratedModMap) {
    for (const m of hydratedModMap.values()) {
      const prev = moduleMap.get(m.moduleId);
      moduleMap.set(m.moduleId, {
        ...m,
        completedSubtopics: Math.max(prev?.completedSubtopics ?? 0, m.completedSubtopics),
        subtopicCount: Math.max(prev?.subtopicCount ?? 0, m.subtopicCount),
        completionPercent: Math.max(prev?.completionPercent ?? 0, m.completionPercent),
        bestQuizScore:
          prev?.bestQuizScore != null && m.bestQuizScore != null
            ? Math.max(prev.bestQuizScore, m.bestQuizScore)
            : prev?.bestQuizScore ?? m.bestQuizScore ?? null,
        quizPassed: Boolean(prev?.quizPassed || m.quizPassed),
        isPurchased: Boolean(prev?.isPurchased || m.isPurchased),
        updatedAt: prev?.updatedAt || m.updatedAt || nowIso,
      });
    }
  }

  const testMap = new Map<string, AdminUserTestProgress>();
  const seededTitles = new Map<string, string>(
    getInitialPracticePaperSeeds().map((d) => [d.seed.id, d.seed.title]),
  );
  const localCompletions = listUserTestCompletions(userId);
  for (const [testId, comp] of Object.entries(localCompletions)) {
    const remoteSummary = remoteTestSummariesCache.get(testId);
    const title =
      remoteSummary?.title ||
      getStoredAdminTestById(testId)?.title ||
      seededTitles.get(testId) ||
      'Practice Test';
    testMap.set(testId, {
      testId,
      testTitle: title,
      attempts: Math.max(1, comp.attempts || 1),
      bestScore: comp.bestScore,
      lastScore: comp.lastScore,
      completedAt: comp.completedAt || nowIso,
      isPurchased: Boolean(remoteSummary?.isPurchased),
    });
  }

  for (const test of remoteTestSummariesCache.values()) {
    if (!test.isCompleted && (test.attempts ?? 0) <= 0) continue;
    const prev = testMap.get(test.id);
    testMap.set(test.id, {
      testId: test.id,
      testTitle: test.title || prev?.testTitle || 'Practice Test',
      attempts: Math.max(prev?.attempts ?? 0, test.attempts ?? 1),
      bestScore: Math.max(prev?.bestScore ?? 0, test.bestScore ?? 0),
      lastScore: test.lastScore ?? prev?.lastScore ?? test.bestScore ?? 0,
      completedAt: test.completedAt || prev?.completedAt || nowIso,
      isPurchased: Boolean(prev?.isPurchased || test.isPurchased),
    });
  }

  const historyList = remoteTestHistoryCache.get(userId) ?? [];
  for (const h of historyList) {
    const tid = String(h.test_id || '').trim();
    if (!tid) continue;
    if (h.user_id && h.user_id !== userId) continue;
    const score = Math.max(0, Math.min(100, Math.round(Number(h.score) || 0)));
    const completedAt = String(h.created_at || '').trim() || nowIso;
    const remoteSummary = remoteTestSummariesCache.get(tid);
    const title =
      remoteSummary?.title ||
      getStoredAdminTestById(tid)?.title ||
      seededTitles.get(tid) ||
      'Practice Test';
    const prev = testMap.get(tid);
    if (!prev) {
      testMap.set(tid, {
        testId: tid,
        testTitle: title,
        attempts: 1,
        bestScore: score,
        lastScore: score,
        completedAt,
        isPurchased: Boolean(remoteSummary?.isPurchased),
      });
    } else {
      const useNewer = Date.parse(completedAt) >= Date.parse(prev.completedAt || '');
      testMap.set(tid, {
        ...prev,
        testTitle: prev.testTitle === 'Practice Test' ? title : prev.testTitle,
        bestScore: Math.max(prev.bestScore, score),
        lastScore: useNewer ? score : prev.lastScore,
        completedAt: useNewer ? completedAt : prev.completedAt,
      });
    }
  }

  return {
    modules: Array.from(moduleMap.values()),
    testsCompleted: Array.from(testMap.values()),
  };
}

function buildActivitySignature(snapshot: {
  modules: AdminUserModuleProgress[];
  testsCompleted: AdminUserTestProgress[];
}): string {
  const mods = snapshot.modules
    .map(
      (m) =>
        `${m.moduleId}:${m.completedSubtopics}/${m.subtopicCount}:${m.completionPercent}:${m.bestQuizScore ?? ''}:${m.quizPassed ? 1 : 0}:${m.isPurchased ? 1 : 0}`,
    )
    .sort()
    .join('|');
  const tests = snapshot.testsCompleted
    .map(
      (t) =>
        `${t.testId}:${t.attempts}:${t.bestScore}:${t.lastScore}:${t.isPurchased ? 1 : 0}`,
    )
    .sort()
    .join('|');
  return `${mods}#${tests}`;
}

async function syncCurrentUserActivityToServer(
  userId?: string | null,
  force = false,
): Promise<void> {
  if (typeof fetch !== 'function') return;
  let uid = userId ?? cachedUserId;
  if (!uid) {
    try {
      const token = await resolveValidAccessToken(false);
      if (token) {
        const res = await fetch('/api/user-activity/me', {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null);
        void res;
      }
    } catch {
      // Ignore
    }
    uid = cachedUserId;
    if (!uid) return;
  }

  const snapshot = collectUserActivitySnapshot(uid);
  if (snapshot.modules.length === 0 && snapshot.testsCompleted.length === 0) {
    return;
  }

  const signature = buildActivitySignature(snapshot);
  const prevSignature = lastSyncedActivitySignature.get(uid);
  if (!force && prevSignature === signature && Date.now() - lastActivitySyncAt < 30_000) {
    return;
  }

  const existing = activitySyncInFlight.get(uid);
  if (existing && !force) {
    return existing;
  }

  const run = (async () => {
    try {
      let token = await resolveValidAccessToken(false);
      if (!token) return;
      let res = await fetch('/api/user-activity/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(snapshot),
      }).catch(() => null);

      if (res?.status === 401) {
        const refreshed = await refreshCurrentSession();
        if (refreshed?.accessToken) {
          token = refreshed.accessToken;
          res = await fetch('/api/user-activity/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(snapshot),
          }).catch(() => null);
        }
      }

      if (res?.ok) {
        lastSyncedActivitySignature.set(uid, signature);
        lastActivitySyncAt = Date.now();
      }
    } catch {
      // Best-effort background sync
    } finally {
      activitySyncInFlight.delete(uid);
    }
  })();

  activitySyncInFlight.set(uid, run);
  return run;
}

function normalizeComparableTestTitleServer(title?: string | null): string {
  return (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const medPilotApi = {
  // Public
  getHealth: (options?: {
    checkGroq?: boolean;
    checkNvidia?: boolean;
    checkProviders?: boolean;
  }) => {
    const payload: Record<string, unknown> = {};
    if (options?.checkGroq) payload.checkGroq = true;
    if (options?.checkNvidia) payload.checkNvidia = true;
    if (options?.checkProviders) payload.checkProviders = true;
    const hasChecks = Boolean(
      options?.checkGroq || options?.checkNvidia || options?.checkProviders,
    );
    return callApi<SystemHealthResponse>('system.health', payload, {
      dedupe: !hasChecks,
      requireAuth: false,
    });
  },
  listPricing: async (): Promise<PricingResponse> => {
    const [remoteResult, selarConfigRes] = await Promise.allSettled([
      callApi<PricingResponse>('pricing.list', {}, { dedupe: true, requireAuth: false }),
      typeof fetch === 'function'
        ? fetch('/api/payments/selar/config', { cache: 'no-store' }).then((r) =>
            r.ok ? parseLocalApiJson<SelarConfigResponse>(r) : null,
          )
        : Promise.resolve(null),
    ]);

    const remote = remoteResult.status === 'fulfilled' ? remoteResult.value : null;
    const selarCfg = selarConfigRes.status === 'fulfilled' ? selarConfigRes.value : null;

    if (remote) {
      return {
        ...remote,
        packs: selarCfg?.packs?.length ? selarCfg.packs : remote.packs ?? [],
        costs: selarCfg?.costs ?? {
          chatRequest: 1,
          caseGeneration: 5,
          caseUnlock: 5,
          caseGrading: 0,
        },
        paymentsEnabled: Boolean(selarCfg) || remote.paymentsEnabled,
      };
    }

    if (selarCfg) {
      return {
        packs: selarCfg.packs,
        costs: selarCfg.costs,
        creditsExpire: false,
        paymentsEnabled: true,
      };
    }

    if (remoteResult.status === 'rejected') {
      throw remoteResult.reason;
    }

    return {
      packs: [],
      costs: { chatRequest: 1, caseGeneration: 5, caseUnlock: 5, caseGrading: 0 },
      creditsExpire: false,
      paymentsEnabled: false,
    };
  },

  // Authentication (proxied through /server.ts so new signups & deleted-user blocks are enforced immediately)
  signUp: async (payload: {
    email: string;
    password: string;
    fullName: string;
    displayName?: string;
    role: PublicRole;
    schoolName: string;
    customSchoolName?: string;
  }) => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await parseLocalApiJson<unknown>(res);
    const envelope = parseApiJsonEnvelope<{
      userId: string;
      emailConfirmationRequired?: boolean;
      session: AuthSession | null;
    }>(res.status, parsed);
    return envelope.data;
  },

  signIn: async (payload: { email: string; password: string }) => {
    const res = await fetch('/api/auth/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await parseLocalApiJson<unknown>(res);
    const envelope = parseApiJsonEnvelope<{ session: AuthSession }>(res.status, parsed);
    return envelope.data;
  },

  requestPasswordReset: (email: string, redirectTo?: string) =>
    callApi<{ sent: boolean }>(
      'auth.passwordReset',
      { email, redirectTo },
      { requireAuth: false },
    ),

  updatePassword: (
    payload: { newPassword: string; currentPassword?: string },
    accessTokenOverride?: string,
  ) =>
    callApi<{ updated: boolean }>('auth.updatePassword', payload, {
      accessTokenOverride,
    }),

  signOut: () => {
    cachedUserId = null;
    cachedEffectiveCredits = null;
    initialPaperSyncPromise = null;
    initialModuleSyncPromise = null;
    remoteTestSummariesCache.clear();
    remoteModuleSummariesCache.clear();
    remoteTestHistoryCache.clear();
    lastSyncedActivitySignature.clear();
    activitySyncInFlight.clear();
    workspaceSyncTriggeredForUser.clear();
    remoteAttemptMetaMap.clear();
    return callApi<{ signedOut: boolean }>('auth.signOut', {});
  },

  // Profile, Credits & Feedback
  getProfile: async (): Promise<UserProfile> => {
    const [raw, creditSnap] = await Promise.all([
      callApi<{
        profile: Record<string, unknown>;
        roles?: string[];
        isAdmin?: boolean;
        credits?: number | CreditBalance;
      }>('profile.get', {}, { dedupe: true }),
      fetchServerCreditSnapshot(),
    ]);

    if (creditSnap.deleted) {
      saveStoredSession(null);
      onSessionExpiredHandler?.();
      throw new MedPilotApiError({
        message: 'Your account has been removed by an administrator.',
        status: 403,
        code: 'ACCOUNT_DELETED',
        isSessionExpired: true,
      });
    }

    const normalized = normalizeProfileResponse(raw);
    if (normalized.id) {
      cachedUserId = normalized.id;
      registerReputationUserEmail(normalized.id, normalized.email);
    }

    const overrides = creditSnap.profileOverrides;
    const effectiveRoles =
      overrides?.roles && overrides.roles.length > 0
        ? (overrides.roles as UserRole[])
        : normalized.roles;
    const effectiveIsAdmin = effectiveRoles.includes('admin');
    const effectivePrimaryRole = (
      effectiveIsAdmin ? 'admin' : effectiveRoles[0] || normalized.role
    ) as UserRole;

    const localModuleDeduction = getUserModuleCreditDeduction(normalized.id || cachedUserId);
    const syncedRemoteCredits =
      creditSnap.syncedAny && creditSnap.remoteCredits !== null
        ? creditSnap.remoteCredits
        : normalized.credits;
    const baseEffectiveCredits = computeEffectiveCreditBalance({
      remoteCredits: syncedRemoteCredits,
      verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
      serverSpentCredits: creditSnap.serverSpentCredits,
      localModuleDeduction,
    });
    const effectiveCredits = Math.max(0, baseEffectiveCredits + creditSnap.creditDelta);
    cachedEffectiveCredits = effectiveCredits;

    if (normalized.id) {
      void syncCurrentUserActivityToServer(normalized.id);
    }

    return {
      ...normalized,
      email: overrides?.email ?? normalized.email,
      fullName: overrides?.fullName ?? normalized.fullName,
      displayName:
        overrides && overrides.displayName !== undefined
          ? overrides.displayName
          : normalized.displayName,
      avatarUrl:
        overrides && overrides.avatarUrl !== undefined
          ? overrides.avatarUrl
          : normalized.avatarUrl,
      schoolName:
        overrides && overrides.schoolName !== undefined
          ? (overrides.schoolName ?? '')
          : normalized.schoolName,
      customSchoolName:
        overrides && overrides.customSchoolName !== undefined
          ? overrides.customSchoolName
          : normalized.customSchoolName,
      leaderboardOptIn:
        overrides && typeof overrides.leaderboardOptIn === 'boolean'
          ? overrides.leaderboardOptIn
          : normalized.leaderboardOptIn,
      roles: effectiveRoles,
      role: effectivePrimaryRole,
      isAdmin: effectiveIsAdmin,
      credits: effectiveCredits,
      ...(normalized.creditDetails
        ? {
            creditDetails: {
              ...normalized.creditDetails,
              balance: Math.max(
                0,
                computeEffectiveCreditBalance({
                  remoteCredits:
                    creditSnap.syncedAny && creditSnap.remoteCredits !== null
                      ? creditSnap.remoteCredits
                      : normalized.creditDetails.balance ?? normalized.credits,
                  verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
                  serverSpentCredits: creditSnap.serverSpentCredits,
                  localModuleDeduction,
                }) + creditSnap.creditDelta,
              ),
              available: effectiveCredits,
            },
          }
        : {}),
    };
  },

  updateProfile: (payload: {
    fullName?: string;
    email?: string;
    displayName?: string;
    avatarUrl?: string;
    schoolName?: string;
    customSchoolName?: string;
    leaderboardOptIn?: boolean;
    role?: PublicRole;
  }) => callApi<{ profile: Record<string, unknown> }>('profile.update', payload),

  getProfileAnalytics: () =>
    callApi<ProfileAnalyticsResponse>('profile.analytics', {}, { dedupe: true }),

  getReputationSummary: (userId?: string | null, email?: string | null): ReputationSummary =>
    getUserReputationSummary(userId ?? cachedUserId, new Date(), email),

  claimDailyStreak: (input: {
    userId?: string | null;
    email?: string | null;
    location: StreakCheckInLocation;
  }) =>
    claimDailyStreakCheckIn({
      userId: input.userId ?? cachedUserId,
      email: input.email,
      location: input.location,
    }),

  getLeaderboard: (limit = 20) =>
    callApi<{ leaderboard: LeaderboardEntry[] }>('profile.leaderboard', { limit }, { dedupe: true }),

  getCredits: async (includeTransactions = true, limit = 20) => {
    const [res, creditSnap] = await Promise.all([
      callApi<{ credits: CreditBalance; transactions: CreditTransaction[] }>(
        'credits.get',
        { includeTransactions, limit },
        { dedupe: true },
      ),
      fetchServerCreditSnapshot(),
    ]);
    const uid = cachedUserId;
    const localModuleDeduction = getUserModuleCreditDeduction(uid);
    const syncedRemote =
      creditSnap.syncedAny && creditSnap.remoteCredits !== null ? creditSnap.remoteCredits : null;
    const rawAvailable = syncedRemote ?? res.credits?.available ?? res.credits?.balance ?? 0;
    const rawBalance = syncedRemote ?? res.credits?.balance ?? rawAvailable;
    const available = Math.max(
      0,
      computeEffectiveCreditBalance({
        remoteCredits: rawAvailable,
        verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
        serverSpentCredits: creditSnap.serverSpentCredits,
        localModuleDeduction,
      }) + creditSnap.creditDelta,
    );
    const balance = Math.max(
      0,
      computeEffectiveCreditBalance({
        remoteCredits: rawBalance,
        verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
        serverSpentCredits: creditSnap.serverSpentCredits,
        localModuleDeduction,
      }) + creditSnap.creditDelta,
    );
    cachedEffectiveCredits = available;

    const remoteTx = Array.isArray(res.transactions) ? res.transactions : [];
    const localTx = includeTransactions ? listUserLocalModuleTransactions(uid) : [];
    const serverTx = includeTransactions ? creditSnap.transactions : [];
    const mergedTx = [...serverTx, ...localTx, ...remoteTx]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);

    return {
      credits: {
        ...res.credits,
        balance,
        available,
      },
      transactions: mergedTx,
    };
  },

  submitFeedback: (payload: {
    category?: 'general' | 'bug' | 'content' | 'feature' | 'payment' | 'other';
    subject?: string;
    message: string;
  }) => callApi<{ feedback: FeedbackItem }>('feedback.submit', payload),

  listMyFeedback: () =>
    callApi<{ feedback: FeedbackItem[] }>('feedback.mine', {}, { dedupe: true }),

  // Chat
  listConversations: (limit = 30, offset = 0) =>
    callApi<{ conversations: ChatConversation[]; total: number }>(
      'chat.list',
      { limit, offset },
      { dedupe: true },
    ),

  getConversation: (conversationId: string) =>
    callApi<{
      conversation: ChatConversation;
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        citations?: ChatSourceCitation[];
        metadata?: { insufficientEvidence?: boolean };
        created_at: string;
      }>;
    }>('chat.get', { conversationId }, { dedupe: true }),

  createConversation: (title?: string) =>
    callApi<{ conversation: ChatConversation }>('chat.create', { title }),

  renameConversation: (conversationId: string, title: string) =>
    callApi<{ conversation: ChatConversation }>('chat.rename', { conversationId, title }),

  deleteConversation: (conversationId: string) =>
    callApi<{ deleted: boolean }>('chat.delete', { conversationId }),

  // Pharmacy Case Studies (Daily 10 AM pool, 5-credit unlock, Admin-only AI generation)
  listCasesPool: async (): Promise<{
    availableCases: ClinicalCaseRecord[];
    solvedCases: ClinicalCaseRecord[];
    totalPoolCount: number;
    solvedInPoolCount: number;
    remainingUnsolvedCount: number;
    allPoolCasesSolved: boolean;
    hiddenInCooldownCount: number;
    nextDailyDropAt: string;
    latestDailyDropAt: string;
    unlockCost: number;
    isAdmin: boolean;
    aiConfigured: boolean;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Sign in to access pharmacy case studies.',
      });
    }
    const res = await fetch('/api/cases', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    const body = await parseLocalApiJson<{
      availableCases?: ClinicalCaseRecord[];
      solvedCases?: ClinicalCaseRecord[];
      totalPoolCount?: number;
      solvedInPoolCount?: number;
      remainingUnsolvedCount?: number;
      allPoolCasesSolved?: boolean;
      hiddenInCooldownCount?: number;
      nextDailyDropAt?: string;
      latestDailyDropAt?: string;
      unlockCost?: number;
      isAdmin?: boolean;
      aiConfigured?: boolean;
      error?: string;
    }>(res);
    if (!res.ok || !body) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 401 ? 'UNAUTHORIZED' : 'CASE_POOL_ERROR',
        message: body?.error || `Failed to load case study pool (HTTP ${res.status}).`,
      });
    }
    return {
      availableCases: Array.isArray(body.availableCases) ? body.availableCases : [],
      solvedCases: Array.isArray(body.solvedCases) ? body.solvedCases : [],
      totalPoolCount: Number(body.totalPoolCount) || 0,
      solvedInPoolCount: Number(body.solvedInPoolCount) || 0,
      remainingUnsolvedCount: Number(body.remainingUnsolvedCount) || 0,
      allPoolCasesSolved: Boolean(body.allPoolCasesSolved),
      hiddenInCooldownCount: Number(body.hiddenInCooldownCount) || 0,
      nextDailyDropAt:
        typeof body.nextDailyDropAt === 'string' ? body.nextDailyDropAt : new Date().toISOString(),
      latestDailyDropAt:
        typeof body.latestDailyDropAt === 'string'
          ? body.latestDailyDropAt
          : new Date().toISOString(),
      unlockCost: Number(body.unlockCost) || 5,
      isAdmin: Boolean(body.isAdmin),
      aiConfigured: Boolean(body.aiConfigured),
    };
  },

  listCases: async (): Promise<{ cases: ClinicalCaseRecord[] }> => {
    const poolRes = await medPilotApi.listCasesPool();
    return {
      cases: [...poolRes.availableCases, ...poolRes.solvedCases],
    };
  },

  getCaseById: async (caseId: string): Promise<{ cases: ClinicalCaseRecord[] }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    const body = await parseLocalApiJson<{ case?: ClinicalCaseRecord; error?: string }>(res);
    if (!res.ok || !body?.case) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 404 ? 'NOT_FOUND' : 'CASE_FETCH_ERROR',
        message: body?.error || `Failed to load case study (HTTP ${res.status}).`,
      });
    }
    return { cases: [body.case] };
  },

  searchCasesPool: async (
    topic?: string,
  ): Promise<{
    matches: ClinicalCaseRecord[];
    matchedCase: ClinicalCaseRecord | null;
    exhausted: boolean;
    topicNoMatch: boolean;
    allPoolCasesSolved: boolean;
    totalPoolCount: number;
    solvedInPoolCount: number;
    remainingUnsolvedCount: number;
    nextDailyDropAt: string;
    message: string;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const res = await fetch('/api/cases/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...(topic?.trim() ? { topic: topic.trim() } : {}),
      }),
    });
    const body = await parseLocalApiJson<{
      matches?: ClinicalCaseRecord[];
      matchedCase?: ClinicalCaseRecord | null;
      exhausted?: boolean;
      topicNoMatch?: boolean;
      allPoolCasesSolved?: boolean;
      totalPoolCount?: number;
      solvedInPoolCount?: number;
      remainingUnsolvedCount?: number;
      nextDailyDropAt?: string;
      message?: string;
      error?: string;
    }>(res);
    if (!res.ok || !body) {
      throw new MedPilotApiError({
        status: res.status,
        code: 'CASE_SEARCH_ERROR',
        message: body?.error || `Failed to draw case from pool (HTTP ${res.status}).`,
      });
    }
    return {
      matches: Array.isArray(body.matches) ? body.matches : [],
      matchedCase: body.matchedCase ?? null,
      exhausted: Boolean(body.exhausted),
      topicNoMatch: Boolean(body.topicNoMatch),
      allPoolCasesSolved: Boolean(body.allPoolCasesSolved),
      totalPoolCount: Number(body.totalPoolCount) || 0,
      solvedInPoolCount: Number(body.solvedInPoolCount) || 0,
      remainingUnsolvedCount: Number(body.remainingUnsolvedCount) || 0,
      nextDailyDropAt:
        typeof body.nextDailyDropAt === 'string' ? body.nextDailyDropAt : new Date().toISOString(),
      message: body.message || '',
    };
  },

  unlockCase: async (
    caseId: string,
  ): Promise<{
    case: ClinicalCaseRecord;
    alreadyUnlocked: boolean;
    creditsSpent: number;
    remainingCredits: number;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const localModuleDeduction = getUserModuleCreditDeduction(cachedUserId);
    const res = await fetch('/api/cases/unlock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        caseId,
        localModuleDeduction,
      }),
    });
    const body = await parseLocalApiJson<{
      case?: ClinicalCaseRecord;
      alreadyUnlocked?: boolean;
      creditsSpent?: number;
      remainingCredits?: number;
      requiredCredits?: number;
      availableCredits?: number;
      error?: string;
    }>(res);
    if (!res.ok || !body?.case) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 402 ? 'INSUFFICIENT_CREDITS' : 'CASE_UNLOCK_ERROR',
        message:
          body?.error ||
          (res.status === 402
            ? 'Insufficient credits. Unlocking a case study costs 5 credits.'
            : `Unable to unlock case study (HTTP ${res.status}).`),
      });
    }
    invalidateProfileAndCreditsCache();
    cachedEffectiveCredits = body.remainingCredits ?? cachedEffectiveCredits;
    return {
      case: body.case,
      alreadyUnlocked: Boolean(body.alreadyUnlocked),
      creditsSpent: Number(body.creditsSpent) || 0,
      remainingCredits: Number(body.remainingCredits) || 0,
    };
  },

  generateCase: async (
    difficulty: CaseDifficulty,
    topic?: string,
  ): Promise<{ case: ClinicalCaseRecord; credits?: CreditBalance | number }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const res = await fetch('/api/ai/generate-pharmacy-case', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        difficulty,
        ...(topic?.trim() ? { topic: topic.trim() } : {}),
      }),
    });
    const body = await parseLocalApiJson<{
      case?: ClinicalCaseRecord;
      error?: string;
    }>(res);
    if (!res.ok || !body?.case) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 403 ? 'FORBIDDEN' : 'CASE_GENERATE_ERROR',
        message: body?.error || `Pharmacy case generation failed (HTTP ${res.status}).`,
      });
    }
    return { case: body.case };
  },

  deletePoolCase: async (caseId: string): Promise<{ ok: boolean; deleted: boolean }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await parseLocalApiJson<{ ok?: boolean; deleted?: boolean; error?: string }>(res);
    if (!res.ok || !body) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 403 ? 'FORBIDDEN' : 'CASE_DELETE_ERROR',
        message: body?.error || `Unable to delete pool case (HTTP ${res.status}).`,
      });
    }
    return { ok: Boolean(body.ok), deleted: Boolean(body.deleted) };
  },

  gradeCase: async (
    caseId: string,
    diagnosis: string,
    treatment: string,
    caseTitle?: string,
  ): Promise<{
    grading: ClinicalCaseGrading;
    gradingsRemaining?: number;
    solvedAt?: string;
    allPoolCasesSolved?: boolean;
    nextDailyDropAt?: string;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    const res = await fetch('/api/ai/grade-pharmacy-case', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        caseId,
        diagnosis,
        treatment,
      }),
    });
    const body = await parseLocalApiJson<{
      grading?: ClinicalCaseGrading;
      solvedAt?: string;
      allPoolCasesSolved?: boolean;
      nextDailyDropAt?: string;
      error?: string;
    }>(res);
    if (!res.ok || !body?.grading) {
      throw new MedPilotApiError({
        status: res.status,
        code: res.status === 402 ? 'INSUFFICIENT_CREDITS' : 'CASE_GRADE_ERROR',
        message: body?.error || `Pharmacy case grading failed (HTTP ${res.status}).`,
      });
    }
    const normalized = normalizeClinicalCaseGrading({
      ...body.grading,
      studentDiagnosis: body.grading.studentDiagnosis || diagnosis,
      studentTreatment: body.grading.studentTreatment || treatment,
    });
    const fairGrading = reconcileGenerousCaseGrading(
      normalized,
      diagnosis,
      caseTitle,
    );
    return {
      grading: fairGrading,
      solvedAt: body.solvedAt,
      allPoolCasesSolved: Boolean(body.allPoolCasesSolved),
      nextDailyDropAt: body.nextDailyDropAt,
    };
  },

  // Lovable Backend Shared Case Pool & Personal Case Endpoints (Sections 6 & 12)
  listSharedCasePool: async (
    limit = 50,
    offset = 0,
  ): Promise<{ cases: LearnerCasePoolSummary[] }> => {
    const res = await callApi<unknown>('cases.pool.list', { limit, offset }, { dedupe: true });
    return { cases: normalizeLearnerCasePoolList(res) };
  },

  startSharedPoolCase: async (
    poolCaseId: string,
  ): Promise<{ case: ClinicalCaseRecord; alreadyStarted: boolean }> => {
    const res = await callApi<{ case?: unknown; alreadyStarted?: boolean }>('cases.pool.start', {
      poolCaseId,
    });
    const rawCase = res.case ?? res;
    const obj = rawCase && typeof rawCase === 'object' ? (rawCase as Record<string, unknown>) : {};
    const nestedCase =
      obj.case && typeof obj.case === 'object' ? (obj.case as Record<string, unknown>) : obj;
    return {
      case: {
        id: String(obj.id ?? obj.caseId ?? poolCaseId),
        difficulty: String(obj.difficulty ?? 'medium'),
        topic: String(obj.topic ?? ''),
        title: String(obj.title ?? obj.topic ?? 'Clinical Case'),
        case: nestedCase as ClinicalCaseRecord['case'],
        citations: Array.isArray(obj.citations) ? (obj.citations as ChatSourceCitation[]) : [],
        isUnlocked: true,
      },
      alreadyStarted: Boolean(res.alreadyStarted),
    };
  },

  listRemoteCases: async (options?: {
    limit?: number;
    offset?: number;
    caseId?: string;
  }): Promise<{ cases: unknown[] }> => {
    const res = await callApi<{ cases?: unknown[] }>('cases.list', options ?? {}, { dedupe: true });
    return { cases: Array.isArray(res.cases) ? res.cases : [] };
  },

  generatePersonalCase: async (
    difficulty: CaseDifficulty,
    topic?: string,
  ): Promise<{ case: ClinicalCaseRecord; credits?: CreditBalance | number }> => {
    const res = await callApi<{ case: ClinicalCaseRecord; credits?: CreditBalance | number }>(
      'cases.generate',
      {
        difficulty,
        ...(topic?.trim() ? { topic: topic.trim() } : {}),
      },
      { idempotent: true },
    );
    invalidateProfileAndCreditsCache();
    return res;
  },

  gradeRemoteCase: async (
    caseId: string,
    diagnosis: string,
    treatment: string,
    caseTitle?: string,
  ): Promise<{
    grading: ClinicalCaseGrading;
    gradingsRemaining?: number;
  }> => {
    const res = await callApi<{
      grading: ClinicalCaseGrading;
      gradingsRemaining?: number;
    }>('cases.grade', { caseId, diagnosis, treatment });
    const normalized = normalizeClinicalCaseGrading({
      ...res.grading,
      studentDiagnosis: res.grading?.studentDiagnosis || diagnosis,
      studentTreatment: res.grading?.studentTreatment || treatment,
    });
    const fairGrading = reconcileGenerousCaseGrading(normalized, diagnosis, caseTitle);
    return {
      grading: fairGrading,
      gradingsRemaining: res.gradingsRemaining,
    };
  },

  // Learning Modules (synced with backend + paid module pricing/verbatim store)
  listModules: async (userId?: string | null): Promise<{ modules: LearningModuleSummary[] }> => {
    if (initialModuleSyncPromise) {
      await initialModuleSyncPromise.catch(() => undefined);
    }
    const uid = userId ?? cachedUserId;
    const [, res] = await Promise.all([
      syncModulePricingFromServer(),
      callApi<{ modules?: unknown[] }>('learning.modules.list', {}, { dedupe: true }),
    ]);
    const remoteList = Array.isArray(res.modules) ? res.modules.map(normalizeModuleSummary) : [];

    const enrichedRemote: LearningModuleSummary[] = remoteList.map((mod) => {
      const verbatim = findMatchingVerbatimModule({
        id: mod.id,
        title: mod.title,
        sourceFileName: mod.sourceFileName,
      });
      const resolvedSourceFile = mod.sourceFileName ?? verbatim?.sourceFileName ?? null;
      const override = getModulePricingOverride({
        id: mod.id,
        title: mod.title,
        sourceFileName: resolvedSourceFile,
      });
      const baseCounts = verbatim
        ? buildLocalModuleSummary(verbatim, uid)
        : mod;

      const difficulty = override?.difficulty ?? mod.difficulty ?? verbatim?.difficulty ?? 'medium';
      const isPaid =
        override !== null
          ? override.isPaid
          : Boolean(mod.isPaid || verbatim?.isPaid);
      const topicCount = verbatim ? verbatim.topicCount : mod.topicCount;
      const subtopicCount = verbatim ? verbatim.subtopicCount : mod.subtopicCount;
      const quizQuestionCount = verbatim ? verbatim.quizQuestionCount : mod.quizQuestionCount;
      const creditCost = isPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost: override?.creditCost ?? (mod.creditCost || verbatim?.creditCost),
            topicCount,
            subtopicCount,
            quizQuestionCount,
            difficulty,
          })
        : 0;
      // Only trust backend isPurchased when the backend itself knew the module was paid;
      // otherwise a free backend row (`is_paid: false`) synthesizes `isPurchased: true` and would bypass overrides.
      const isServerPurchased = mod.isPaid ? Boolean(mod.isPurchased) : false;
      const isPurchased =
        !isPaid ||
        creditCost <= 0 ||
        isServerPurchased ||
        hasUserPurchasedModule(uid, mod.id, {
          title: mod.title,
          sourceFileName: resolvedSourceFile,
        });

      return {
        ...mod,
        ...(resolvedSourceFile ? { sourceFileName: resolvedSourceFile } : {}),
        ...(verbatim
          ? {
              description: verbatim.description || mod.description,
              topicCount: baseCounts.topicCount,
              completedTopics: Math.max(mod.completedTopics ?? 0, baseCounts.completedTopics ?? 0),
              subtopicCount: baseCounts.subtopicCount,
              completedSubtopics: Math.max(mod.completedSubtopics, baseCounts.completedSubtopics),
              completionPercent: Math.max(mod.completionPercent, baseCounts.completionPercent),
              quizQuestionCount: baseCounts.quizQuestionCount,
              bestQuizScore: mod.bestQuizScore ?? baseCounts.bestQuizScore,
              quizPassed: mod.quizPassed ?? baseCounts.quizPassed,
            }
          : {}),
        difficulty,
        isPaid,
        creditCost,
        isPurchased,
      };
    });

    const remoteKeys = new Set(
      enrichedRemote
        .flatMap((m) => [
          m.id,
          normalizeModuleSourceKey(m.sourceFileName),
          normalizeModuleTitleKey(m.title),
        ])
        .filter(Boolean),
    );

    const localPublished = readAllLocalModules()
      .filter((m) => m.isPublished)
      .filter((m) => {
        const srcKey = normalizeModuleSourceKey(m.sourceFileName);
        const titleKey = normalizeModuleTitleKey(m.title);
        return (
          !remoteKeys.has(m.id) &&
          (!srcKey || !remoteKeys.has(srcKey)) &&
          (!titleKey || !remoteKeys.has(titleKey))
        );
      })
      .map((m) => buildLocalModuleSummary(m, uid));

    const combined = [...enrichedRemote, ...localPublished].sort(
      (a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99),
    );

    remoteModuleSummariesCache.clear();
    for (const item of combined) {
      remoteModuleSummariesCache.set(item.id, item);
    }

    if (uid) {
      void syncCurrentUserActivityToServer(uid);
    }

    return { modules: combined };
  },

  getModuleAccessSummary: (moduleId: string): LearningModuleSummary | null => {
    return remoteModuleSummariesCache.get(moduleId) ?? null;
  },

  purchaseModule: async (input: {
    moduleId: string;
    userId?: string | null;
    availableCredits?: number;
  }): Promise<{
    module: LearningModuleSummary;
    alreadyPurchased: boolean;
    creditsSpent: number;
    remainingCredits: number;
  }> => {
    const uid = input.userId ?? cachedUserId;
    let summary = remoteModuleSummariesCache.get(input.moduleId);
    if (!summary) {
      try {
        const listRes = await medPilotApi.listModules(uid);
        summary = listRes.modules.find((m) => m.id === input.moduleId);
      } catch {
        // Fallback to local summary check below
      }
    }

    if (!summary) {
      const localMod = findMatchingVerbatimModule({ id: input.moduleId });
      if (localMod) {
        summary = buildLocalModuleSummary(localMod, uid);
      }
    }

    const fallbackSummary: LearningModuleSummary = summary ?? {
      id: input.moduleId,
      title: 'Paid Learning Module',
      description: '',
      isPaid: true,
      isPurchased: false,
      creditCost: 1,
      subtopicCount: 0,
      completedSubtopics: 0,
      completionPercent: 0,
      quizQuestionCount: 0,
    };

    try {
      let raw: unknown;
      try {
        raw = await callApi<unknown>(
          'learning.module.purchase',
          { moduleId: input.moduleId },
          { idempotent: true },
        );
      } catch (purchaseErr) {
        const isCreditErr =
          purchaseErr instanceof MedPilotApiError && purchaseErr.status === 402;
        if (isCreditErr && typeof fetch === 'function') {
          const synced = await medPilotApi.syncSelarUpstream().catch(() => null);
          if (synced && synced.syncedCount > 0) {
            raw = await callApi<unknown>(
              'learning.module.purchase',
              { moduleId: input.moduleId },
              { idempotent: true },
            );
          } else {
            invalidateProfileAndCreditsCache();
            throw purchaseErr;
          }
        } else {
          throw purchaseErr;
        }
      }
      const normalized = normalizeModulePurchaseResponse(raw);
      if (normalized.remainingCredits !== undefined) {
        cachedEffectiveCredits = Math.max(
          0,
          normalized.remainingCredits - getUserModuleCreditDeduction(uid),
        );
      }
      recordPurchasedModuleCache({
        userId: uid,
        moduleId: input.moduleId,
        moduleTitle: normalized.module?.title ?? fallbackSummary.title,
        creditsSpent: normalized.creditsSpent,
        difficulty: normalized.module?.difficulty ?? fallbackSummary.difficulty,
        topicCount: normalized.module?.topicCount ?? fallbackSummary.topicCount,
        subtopicCount: normalized.module?.subtopicCount ?? fallbackSummary.subtopicCount,
      });

      const updated: LearningModuleSummary = {
        ...fallbackSummary,
        ...(normalized.module ?? {}),
        isPurchased: true,
      };
      remoteModuleSummariesCache.set(input.moduleId, updated);
      void syncCurrentUserActivityToServer(uid, true);
      return {
        module: updated,
        alreadyPurchased: normalized.alreadyPurchased,
        creditsSpent: normalized.creditsSpent,
        remainingCredits: normalized.remainingCredits ?? cachedEffectiveCredits ?? 0,
      };
    } catch (err) {
      const isUnsupported =
        err instanceof MedPilotApiError &&
        (err.code === 'UNKNOWN_ACTION' || err.status === 404 || err.status === 400);
      if (!isUnsupported) {
        throw err;
      }

      const localResult = purchaseModuleLocally({
        module: fallbackSummary,
        userId: uid,
        availableCredits: input.availableCredits ?? cachedEffectiveCredits ?? 0,
      });
      cachedEffectiveCredits = localResult.remainingCredits;
      remoteModuleSummariesCache.set(input.moduleId, localResult.module);
      void syncCurrentUserActivityToServer(uid, true);
      return localResult;
    }
  },

  getModuleDetail: async (
    moduleId: string,
    userId?: string | null,
    options?: { bypassPaymentGate?: boolean },
  ): Promise<LearningModuleDetailResponse> => {
    const uid = userId ?? cachedUserId;
    const bypassGate = Boolean(options?.bypassPaymentGate);

    await syncModulePricingFromServer();

    // Enforce payment gate from cached summary or pricing registry before revealing content
    let cachedSummary = remoteModuleSummariesCache.get(moduleId);
    if (!cachedSummary) {
      const listRes = await medPilotApi.listModules(uid).catch(() => null);
      cachedSummary = listRes?.modules.find((m) => m.id === moduleId);
    }

    const preOverride = getModulePricingOverride({
      id: moduleId,
      title: cachedSummary?.title,
      sourceFileName: cachedSummary?.sourceFileName,
    });
    if (cachedSummary && preOverride) {
      const nextPaid = preOverride.isPaid;
      const nextCost = nextPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost: preOverride.creditCost,
            topicCount: cachedSummary.topicCount,
            subtopicCount: cachedSummary.subtopicCount,
            quizQuestionCount: cachedSummary.quizQuestionCount,
            difficulty: preOverride.difficulty,
          })
        : 0;
      const prePurchased =
        !nextPaid ||
        nextCost <= 0 ||
        (cachedSummary.isPaid ? Boolean(cachedSummary.isPurchased) : false) ||
        hasUserPurchasedModule(uid, moduleId, {
          title: cachedSummary.title,
          sourceFileName: cachedSummary.sourceFileName,
        });
      cachedSummary = {
        ...cachedSummary,
        difficulty: preOverride.difficulty,
        isPaid: nextPaid,
        creditCost: nextCost,
        isPurchased: prePurchased,
      };
    }

    if (
      !bypassGate &&
      cachedSummary &&
      cachedSummary.isPaid &&
      (cachedSummary.creditCost ?? 0) > 0 &&
      !cachedSummary.isPurchased
    ) {
      throw new ModulePaymentRequiredError(cachedSummary, cachedSummary.creditCost ?? 1);
    }

    const verbatimMatch = findMatchingVerbatimModule({
      id: moduleId,
      title: cachedSummary?.title,
      sourceFileName: cachedSummary?.sourceFileName,
    });

    if (verbatimMatch && (moduleId.startsWith('seed-') || moduleId.startsWith('local-mod:'))) {
      const localDetail = getLocalModuleDetail(verbatimMatch.id, uid, {
        bypassPaymentGate: bypassGate,
        includeDrafts: bypassGate,
      });
      if (localDetail) return localDetail;
    }

    try {
      const res = await callApi<unknown>('learning.module.get', { moduleId }, { dedupe: true });
      const normalized = normalizeModuleDetail(res);

      // Protect verbatim rich courses from backend Mistral summarization while keeping backend progress
      const matchedVerbatim =
        verbatimMatch ??
        findMatchingVerbatimModule({
          id: normalized.module.id || moduleId,
          title: normalized.module.title,
          sourceFileName: cachedSummary?.sourceFileName,
        });

      const resolvedSourceFile =
        matchedVerbatim?.sourceFileName ?? cachedSummary?.sourceFileName ?? null;
      const override = getModulePricingOverride({
        id: moduleId,
        title: normalized.module.title,
        sourceFileName: resolvedSourceFile,
      });
      const isPaid =
        override !== null
          ? override.isPaid
          : Boolean(normalized.module.isPaid || matchedVerbatim?.isPaid);
      const creditCost = isPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost:
              override?.creditCost ??
              (normalized.module.creditCost || matchedVerbatim?.creditCost),
            topicCount: matchedVerbatim?.topicCount ?? normalized.progress.topicCount,
            subtopicCount: matchedVerbatim?.subtopicCount ?? normalized.progress.subtopicCount,
            quizQuestionCount: matchedVerbatim?.quizQuestionCount,
            difficulty: override?.difficulty ?? normalized.module.difficulty ?? matchedVerbatim?.difficulty,
          })
        : 0;
      const isServerPurchased = normalized.module.isPaid
        ? Boolean(normalized.module.isPurchased)
        : false;
      const isPurchased =
        !isPaid ||
        creditCost <= 0 ||
        isServerPurchased ||
        hasUserPurchasedModule(uid, moduleId, {
          title: normalized.module.title,
          sourceFileName: resolvedSourceFile,
        });

      if (!bypassGate && isPaid && creditCost > 0 && !isPurchased) {
        const lockedSummary: LearningModuleSummary = cachedSummary ?? {
          id: moduleId,
          title: normalized.module.title,
          description: normalized.module.description,
          difficulty: override?.difficulty ?? normalized.module.difficulty ?? 'hard',
          isPaid: true,
          creditCost,
          isPurchased: false,
          topicCount: matchedVerbatim?.topicCount ?? normalized.progress.topicCount,
          subtopicCount: matchedVerbatim?.subtopicCount ?? normalized.progress.subtopicCount,
          completedSubtopics: normalized.progress.completedSubtopics,
          completionPercent: normalized.progress.completionPercent,
          quizQuestionCount: matchedVerbatim?.quizQuestionCount ?? 0,
        };
        throw new ModulePaymentRequiredError(lockedSummary, creditCost);
      }

      if (matchedVerbatim && matchedVerbatim.topics.length > 0) {
        const localDetail = getLocalModuleDetail(matchedVerbatim.id, uid, {
          bypassPaymentGate: bypassGate,
          includeDrafts: bypassGate,
        });
        const completionMap = getUserSubtopicCompletionMap(uid);
        const mergedTopics = applySubtopicProgressToTopics(matchedVerbatim.topics, completionMap);
        return {
          module: {
            ...normalized.module,
            id: normalized.module.id || moduleId,
            title: matchedVerbatim.title,
            description: matchedVerbatim.description || normalized.module.description,
            difficulty: override?.difficulty ?? matchedVerbatim.difficulty ?? normalized.module.difficulty,
            isPaid,
            creditCost,
            isPurchased,
          },
          topics: mergedTopics,
          progress: localDetail?.progress ?? normalized.progress,
          quiz: localDetail?.quiz ?? normalized.quiz,
        };
      }

      return {
        ...normalized,
        module: {
          ...normalized.module,
          difficulty: override?.difficulty ?? normalized.module.difficulty,
          isPaid,
          creditCost,
          isPurchased,
        },
      };
    } catch (err) {
      const paymentInfo = extractModulePaymentRequiredFromError(err);
      if (!bypassGate && paymentInfo.isPaymentRequired) {
        const summary = paymentInfo.moduleSummary ?? cachedSummary ?? {
          id: moduleId,
          title: 'Paid Learning Module',
          description: '',
          isPaid: true,
          isPurchased: false,
          creditCost: paymentInfo.creditCost ?? 1,
          subtopicCount: 0,
          completedSubtopics: 0,
          completionPercent: 0,
          quizQuestionCount: 0,
        };
        throw new ModulePaymentRequiredError(
          summary,
          paymentInfo.creditCost ?? summary.creditCost ?? 1,
        );
      }

      if (verbatimMatch) {
        const localDetail = getLocalModuleDetail(verbatimMatch.id, uid, {
          bypassPaymentGate: bypassGate,
          includeDrafts: bypassGate,
        });
        if (localDetail) return localDetail;
      }
      throw err;
    }
  },

  completeSubtopic: async (subtopicId: string, completed = true, userId?: string | null) => {
    const uid = userId ?? cachedUserId;
    const localProgress = completeModuleSubtopicLocally(uid, subtopicId, completed);
    const parentLocalMod = readAllLocalModules().find((m) =>
      m.topics.some((t) => t.subtopics.some((s) => s.id === subtopicId)),
    );
    const parentSummary =
      (parentLocalMod ? remoteModuleSummariesCache.get(parentLocalMod.id) : undefined) ??
      Array.from(remoteModuleSummariesCache.values()).find((m) =>
        parentLocalMod ? m.id === parentLocalMod.id : false,
      );

    const isLocalSubtopicId =
      subtopicId.startsWith('ddx-ghana-') ||
      subtopicId.startsWith('ppsd-ghana-') ||
      subtopicId.startsWith('c02-resp-') ||
      subtopicId.startsWith('c03-gi-') ||
      subtopicId.startsWith('c04-cv-') ||
      subtopicId.startsWith('c05-endo-') ||
      subtopicId.startsWith('c06-id-') ||
      subtopicId.startsWith('c07-genpharm-') ||
      subtopicId.startsWith('c08-classes-') ||
      subtopicId.startsWith('c09-adr-') ||
      subtopicId.startsWith('c10-ddi-') ||
      subtopicId.startsWith('c11-abx-') ||
      subtopicId.startsWith('c12-specpop-') ||
      subtopicId.startsWith('local-');

    const emitSubtopicProgress = async (prog?: {
      completedSubtopics: number;
      subtopicCount: number;
      completionPercent: number;
    }) => {
      const modId = parentLocalMod?.id || parentSummary?.id || '';
      const modTitle = parentLocalMod?.title || parentSummary?.title || 'Learning Module';
      if (modId && prog) {
        const existingSummary = remoteModuleSummariesCache.get(modId);
        if (existingSummary) {
          remoteModuleSummariesCache.set(modId, {
            ...existingSummary,
            completedSubtopics: Math.max(existingSummary.completedSubtopics, prog.completedSubtopics),
            subtopicCount: Math.max(existingSummary.subtopicCount, prog.subtopicCount),
            completionPercent: Math.max(existingSummary.completionPercent, prog.completionPercent),
          });
        }
      }
      await sendAnalyticsTrack('module_subtopic_completed', {
        subtopicId,
        completed,
        ...(modId ? { moduleId: modId, moduleTitle: modTitle } : {}),
        ...(prog
          ? {
              completedSubtopics: prog.completedSubtopics,
              subtopicCount: prog.subtopicCount,
              completionPercent: prog.completionPercent,
            }
          : {}),
      });
      await syncCurrentUserActivityToServer(uid, true);
    };

    if (isLocalSubtopicId && localProgress) {
      await emitSubtopicProgress(localProgress);
      return { progress: localProgress };
    }

    try {
      const remoteRes = await callApi<{
        progress: {
          completedTopics?: number;
          topicCount?: number;
          completedSubtopics: number;
          subtopicCount: number;
          completionPercent: number;
        };
      }>('learning.subtopic.complete', { subtopicId, completed });
      await emitSubtopicProgress(remoteRes.progress ?? localProgress ?? undefined);
      return remoteRes;
    } catch (err) {
      if (localProgress) {
        await emitSubtopicProgress(localProgress);
        return { progress: localProgress };
      }
      throw err;
    }
  },

  getModuleQuiz: async (
    moduleId: string,
    userId?: string | null,
  ): Promise<{ questions: ModuleQuizQuestion[] }> => {
    const uid = userId ?? cachedUserId;
    await syncModulePricingFromServer();

    let cachedSummary = remoteModuleSummariesCache.get(moduleId);
    if (!cachedSummary) {
      const listRes = await medPilotApi.listModules(uid).catch(() => null);
      cachedSummary = listRes?.modules.find((m) => m.id === moduleId);
    }

    const preOverride = getModulePricingOverride({
      id: moduleId,
      title: cachedSummary?.title,
      sourceFileName: cachedSummary?.sourceFileName,
    });
    if (preOverride?.isPaid) {
      const cost = resolveEffectiveModuleCreditCost({
        isPaid: true,
        explicitCreditCost: preOverride.creditCost,
        topicCount: cachedSummary?.topicCount,
        subtopicCount: cachedSummary?.subtopicCount,
        quizQuestionCount: cachedSummary?.quizQuestionCount,
        difficulty: preOverride.difficulty,
      });
      const purchased =
        cost <= 0 ||
        (cachedSummary?.isPaid ? Boolean(cachedSummary.isPurchased) : false) ||
        hasUserPurchasedModule(uid, moduleId, {
          title: cachedSummary?.title,
          sourceFileName: cachedSummary?.sourceFileName,
        });
      if (!purchased) {
        const lockedSummary: LearningModuleSummary = cachedSummary ?? {
          id: moduleId,
          title: 'Paid Learning Module',
          description: '',
          difficulty: preOverride.difficulty,
          isPaid: true,
          creditCost: cost,
          isPurchased: false,
          subtopicCount: 0,
          completedSubtopics: 0,
          completionPercent: 0,
          quizQuestionCount: 0,
        };
        throw new ModulePaymentRequiredError({ ...lockedSummary, isPaid: true, creditCost: cost, isPurchased: false }, cost);
      }
    }

    if (
      cachedSummary &&
      cachedSummary.isPaid &&
      (cachedSummary.creditCost ?? 0) > 0 &&
      !cachedSummary.isPurchased
    ) {
      throw new ModulePaymentRequiredError(cachedSummary, cachedSummary.creditCost ?? 1);
    }

    const verbatimMatch = findMatchingVerbatimModule({
      id: moduleId,
      title: cachedSummary?.title,
      sourceFileName: cachedSummary?.sourceFileName,
    });
    if (verbatimMatch && (verbatimMatch.quizQuestions?.length ?? 0) > 0) {
      const localQuiz = getLocalModuleQuiz(verbatimMatch.id, uid);
      if (localQuiz) {
        return { questions: localQuiz };
      }
    }

    try {
      const res = await callApi<unknown>(
        'learning.moduleQuiz.get',
        { moduleId },
        { dedupe: true },
      );
      return {
        questions: normalizeModuleQuizQuestions(res),
      };
    } catch (err) {
      const paymentInfo = extractModulePaymentRequiredFromError(err);
      if (paymentInfo.isPaymentRequired) {
        const summary = paymentInfo.moduleSummary ?? cachedSummary ?? {
          id: moduleId,
          title: 'Paid Learning Module',
          description: '',
          isPaid: true,
          isPurchased: false,
          creditCost: paymentInfo.creditCost ?? 1,
          subtopicCount: 0,
          completedSubtopics: 0,
          completionPercent: 0,
          quizQuestionCount: 0,
        };
        throw new ModulePaymentRequiredError(
          summary,
          paymentInfo.creditCost ?? summary.creditCost ?? 1,
        );
      }
      if (verbatimMatch) {
        const localQuiz = getLocalModuleQuiz(verbatimMatch.id, uid);
        if (localQuiz) return { questions: localQuiz };
      }
      throw err;
    }
  },

  submitModuleQuiz: async (
    moduleId: string,
    answers: Array<{ questionId: string; selectedIndex: number | null }>,
    userId?: string | null,
  ) => {
    const uid = userId ?? cachedUserId;
    const cachedSummary = remoteModuleSummariesCache.get(moduleId);
    const verbatimMatch = findMatchingVerbatimModule({
      id: moduleId,
      title: cachedSummary?.title,
      sourceFileName: cachedSummary?.sourceFileName,
    });
    const resolvedTitle = cachedSummary?.title || verbatimMatch?.title || 'Learning Module';

    const recordModuleQuizTelemetry = async (res: {
      score: number;
      passed: boolean;
      results: ModuleQuizResultItem[];
      attemptNumber?: number;
    }) => {
      const correctCount = Array.isArray(res.results)
        ? res.results.filter((r) => r.isCorrect).length
        : 0;
      const totalQuestions = Math.max(answers.length, res.results?.length ?? 0);
      if (cachedSummary) {
        remoteModuleSummariesCache.set(moduleId, {
          ...cachedSummary,
          bestQuizScore:
            cachedSummary.bestQuizScore != null
              ? Math.max(cachedSummary.bestQuizScore, res.score)
              : res.score,
          quizPassed: Boolean(cachedSummary.quizPassed || res.passed),
        });
      }
      await sendAnalyticsTrack('module_quiz_submitted', {
        attemptId: `mq-${moduleId}-${Date.now().toString(36)}`,
        moduleId,
        moduleTitle: resolvedTitle,
        score: res.score,
        passed: Boolean(res.passed),
        correctCount,
        totalQuestions,
        ...(typeof res.attemptNumber === 'number' ? { attemptNumber: res.attemptNumber } : {}),
        ...(cachedSummary
          ? {
              completedSubtopics: cachedSummary.completedSubtopics,
              subtopicCount: cachedSummary.subtopicCount,
              completionPercent: cachedSummary.completionPercent,
              isPurchased: cachedSummary.isPurchased,
            }
          : {}),
      });
      await syncCurrentUserActivityToServer(uid, true);
    };

    if (verbatimMatch && (verbatimMatch.quizQuestions?.length ?? 0) > 0) {
      const res = submitLocalModuleQuiz(verbatimMatch.id, answers, uid);
      await recordModuleQuizTelemetry(res);
      return res;
    }

    const remoteRes = await callApi<{
      score: number;
      passed: boolean;
      results: ModuleQuizResultItem[];
      attemptNumber?: number;
    }>('learning.moduleQuiz.submit', { moduleId, answers });
    await recordModuleQuizTelemetry(remoteRes);
    return remoteRes;
  },

  // Practice Tests (synced with backend tests.* endpoints)
  listTests: async (userId?: string | null): Promise<{ tests: PracticeTestSummary[] }> => {
    if (initialPaperSyncPromise) {
      await initialPaperSyncPromise.catch(() => undefined);
    }
    const uid = userId ?? cachedUserId;
    await hydrateUserActivityFromServer(uid);
    const localCompletions = listUserTestCompletions(uid);
    const previousCacheSnapshot = new Map(remoteTestSummariesCache);

    const [upstreamOutcome, serverSeededOutcome] = await Promise.allSettled([
      callApi<unknown>('tests.list', {}, { dedupe: true }),
      typeof fetch === 'function'
        ? fetch('/api/tests/seeded', { cache: 'no-store' }).then((r) =>
            r.ok ? parseLocalApiJson<{ tests?: unknown[] }>(r) : null,
          )
        : Promise.resolve(null),
    ]);

    const upstreamTests =
      upstreamOutcome.status === 'fulfilled'
        ? normalizePracticeTestsList(upstreamOutcome.value, localCompletions)
        : [];

    const rawServerSeeded =
      serverSeededOutcome.status === 'fulfilled' && Array.isArray(serverSeededOutcome.value?.tests)
        ? serverSeededOutcome.value.tests
        : createAllGeneratedMediumUntimedTests().map((t) => ({
            id: t.id,
            title: t.title,
            description: t.description,
            is_timed: t.isTimed,
            time_limit_minutes: t.isTimed ? t.timeLimitMinutes : null,
            difficulty: t.difficulty,
            isPaid: t.isPaid,
            creditCost: t.creditCost,
            isPurchased: !t.isPaid,
            questionCount: t.questions.length,
          }));

    const seededSummaries = normalizePracticeTestsList(
      { tests: rawServerSeeded },
      localCompletions,
    );

    const seenIds = new Set(upstreamTests.map((t) => t.id));
    const seenTitles = new Set(upstreamTests.map((t) => normalizeComparableTestTitleServer(t.title)));

    const mergedRaw = [...upstreamTests];
    for (const s of seededSummaries) {
      const titleKey = normalizeComparableTestTitleServer(s.title);
      if (!seenIds.has(s.id) && (!titleKey || !seenTitles.has(titleKey))) {
        mergedRaw.push(s);
        seenIds.add(s.id);
        if (titleKey) seenTitles.add(titleKey);
      }
    }

    if (upstreamOutcome.status === 'rejected' && mergedRaw.length === 0) {
      const localFallback = listStoredPublishedTestSummaries(uid);
      if (localFallback.length === 0) {
        throw upstreamOutcome.reason;
      }
      mergedRaw.push(...localFallback);
    }

    // Never allow a stale upstream tests.list response to wipe completed attempts/scores back to 0
    const serverTests = uid ? serverHydratedTestsCache.get(uid) : undefined;
    const mergedTests: PracticeTestSummary[] = mergedRaw.map((item) => {
      const prev = previousCacheSnapshot.get(item.id);
      const srv = serverTests?.get(item.id);
      const loc = localCompletions[item.id];
      const bestAttempts = Math.max(
        item.attempts ?? 0,
        prev?.attempts ?? 0,
        srv?.attempts ?? 0,
        loc?.attempts ?? 0,
      );
      const bestCandidates = [
        item.bestScore,
        prev?.bestScore,
        srv?.bestScore,
        loc?.bestScore,
      ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const bestScore = bestCandidates.length > 0 ? Math.max(...bestCandidates) : null;
      const isCompleted = Boolean(
        item.isCompleted || prev?.isCompleted || srv || loc || bestAttempts > 0,
      );
      return {
        ...item,
        attempts: bestAttempts,
        bestScore,
        lastScore: item.lastScore ?? prev?.lastScore ?? srv?.lastScore ?? loc?.lastScore ?? null,
        isCompleted,
        completedAt:
          item.completedAt ?? prev?.completedAt ?? srv?.completedAt ?? loc?.completedAt ?? null,
        isPurchased: Boolean(item.isPurchased || prev?.isPurchased || srv?.isPurchased),
      };
    });

    remoteTestSummariesCache.clear();
    for (const item of mergedTests) {
      remoteTestSummariesCache.set(item.id, item);
    }
    if (uid) {
      void syncCurrentUserActivityToServer(uid);
    }
    return { tests: mergedTests };
  },

  getTestAccessSummary: (testId: string): PracticeTestSummary | null => {
    return remoteTestSummariesCache.get(testId) ?? null;
  },

  purchaseTest: async (input: {
    testId: string;
    userId?: string | null;
    availableCredits?: number;
  }) => {
    const uid = input.userId ?? cachedUserId;
    let raw: unknown;
    try {
      raw = await callApi<unknown>(
        'tests.purchase',
        { testId: input.testId },
        { idempotent: true },
      );
    } catch (err) {
      const isCreditErr = err instanceof MedPilotApiError && err.status === 402;
      if (isCreditErr && typeof fetch === 'function') {
        const synced = await medPilotApi.syncSelarUpstream().catch(() => null);
        if (synced && synced.syncedCount > 0) {
          raw = await callApi<unknown>(
            'tests.purchase',
            { testId: input.testId },
            { idempotent: true },
          );
        } else {
          invalidateProfileAndCreditsCache();
          if (synced && synced.unsyncedPurchasedCredits > 0) {
            throw new MedPilotApiError({
              status: 402,
              code: 'CREDIT_SYNC_PENDING',
              message: `${err.message} (${synced.unsyncedPurchasedCredits} local Selar credits could not sync to the core database yet — please contact support or ensure the Lovable Selar sync endpoint is enabled.)`,
            });
          }
          throw err;
        }
      } else {
        throw err;
      }
    }
    const normalized = normalizeTestPurchaseResponse(raw);
    if (normalized.remainingCredits !== undefined) {
      cachedEffectiveCredits = normalized.remainingCredits;
    }

    const cached = remoteTestSummariesCache.get(input.testId);
    const updatedTest: PracticeTestSummary = {
      ...(cached ?? {
        id: input.testId,
        title: 'Practice Test',
        questionCount: 0,
      }),
      ...(normalized.test ?? {}),
      isPurchased: true,
    };
    remoteTestSummariesCache.set(input.testId, updatedTest);
    void syncCurrentUserActivityToServer(uid, true);

    return {
      test: updatedTest,
      alreadyPurchased: normalized.alreadyPurchased,
      creditsSpent: normalized.creditsSpent,
      remainingCredits: normalized.remainingCredits ?? cachedEffectiveCredits ?? 0,
    };
  },

  startTestAttempt: async (testId: string, userId?: string | null): Promise<PracticeTestAttemptStart> => {
    const uid = userId ?? cachedUserId;
    const seededPapers = getInitialPracticePaperSeeds();
    const cachedSummary = remoteTestSummariesCache.get(testId);

    const backfillUntimedAnswersFromSeeds = (
      attempt: PracticeTestAttemptStart,
      testSummary: PracticeTestSummary | undefined,
    ): PracticeTestAttemptStart => {
      const isUntimed = Boolean(testSummary && !testSummary.is_timed && !attempt.expiresAt);
      if (!isUntimed) return attempt;

      const normalizedSummaryTitle = normalizeComparableTestTitleServer(testSummary?.title);
      const matchingSeed =
        seededPapers.find(
          (d) =>
            d.seed.id === testId ||
            d.seed.id === testSummary?.id ||
            (normalizedSummaryTitle &&
              normalizeComparableTestTitleServer(d.seed.title) === normalizedSummaryTitle),
        )?.seed ?? getStoredAdminTestById(testId);

      if (!matchingSeed || matchingSeed.questions.length === 0) {
        return attempt;
      }

      const byId = new Map(matchingSeed.questions.map((q) => [q.id, q]));
      const byStem = new Map(
        matchingSeed.questions.map((q) => [normalizeComparableTestTitleServer(q.question), q]),
      );

      return {
        ...attempt,
        questions: attempt.questions.map((q) => {
          if (typeof q.correctIndex === 'number' && q.correctIndex >= 0) {
            return q;
          }
          const matchedQ =
            byId.get(q.id) ?? byStem.get(normalizeComparableTestTitleServer(q.question));
          if (!matchedQ || typeof matchedQ.correctIndex !== 'number' || matchedQ.correctIndex < 0) {
            return q;
          }
          return {
            ...q,
            correctIndex: matchedQ.correctIndex,
            ...(matchedQ.explanation && !q.explanation ? { explanation: matchedQ.explanation } : {}),
          };
        }),
      };
    };

    const emitStartedTelemetry = (attemptObj: PracticeTestAttemptStart, resolvedSummary?: PracticeTestSummary) => {
      const resolvedId = resolvedSummary?.id || attemptObj.test?.id || testId;
      const resolvedTitle = resolvedSummary?.title || attemptObj.test?.title || 'Practice Test';
      const resolvedDiff = (resolvedSummary?.difficulty || attemptObj.test?.difficulty || 'medium') as TestDifficulty;
      const resolvedPaid = Boolean(resolvedSummary?.isPaid ?? attemptObj.test?.isPaid);
      persistAttemptMeta(attemptObj.attemptId, {
        testId: resolvedId,
        testTitle: resolvedTitle,
        isPaid: resolvedPaid,
        difficulty: resolvedDiff,
        questionCount: attemptObj.questions.length || resolvedSummary?.questionCount || 0,
        userId: uid,
      });
      void sendAnalyticsTrack('test_started', {
        attemptId: attemptObj.attemptId,
        testId: resolvedId,
        testTitle: resolvedTitle,
        difficulty: resolvedDiff,
        isPaid: resolvedPaid,
        questionCount: attemptObj.questions.length || resolvedSummary?.questionCount || 0,
      });
    };

    try {
      const raw = await callApi<unknown>('tests.get', { testId });
      const normalized = normalizePracticeTestAttemptStart(raw);
      const resolvedTest = normalized.test ?? cachedSummary;
      const enriched = backfillUntimedAnswersFromSeeds(normalized, resolvedTest);

      if (enriched.questions.length === 0) {
        const localAttempt = startStoredTestAttempt(testId, uid);
        if (localAttempt && localAttempt.questions.length > 0) {
          emitStartedTelemetry(localAttempt, localAttempt.test ?? resolvedTest);
          return localAttempt;
        }
        if (typeof fetch === 'function') {
          const seededRes = await fetch(`/api/tests/seeded/${encodeURIComponent(testId)}`, {
            cache: 'no-store',
          }).catch(() => null);
          if (seededRes && seededRes.ok) {
            const rawSeeded = await parseLocalApiJson<unknown>(seededRes);
            const parsedSeeded = rawSeeded ? normalizePracticeTestAttemptStart(rawSeeded) : null;
            if (parsedSeeded && parsedSeeded.questions.length > 0) {
              emitStartedTelemetry(parsedSeeded, parsedSeeded.test ?? resolvedTest);
              return parsedSeeded;
            }
          }
        }
      }

      emitStartedTelemetry(enriched, resolvedTest);

      return {
        ...enriched,
        ...(resolvedTest ? { test: resolvedTest } : {}),
      };
    } catch (err) {
      const paymentInfo = extractPaymentRequiredFromError(err);
      if (paymentInfo.isPaymentRequired) {
        let summary = paymentInfo.testSummary ?? remoteTestSummariesCache.get(testId);
        if (!summary) {
          try {
            const listRes = await medPilotApi.listTests(uid);
            summary = listRes.tests.find((t) => t.id === testId);
          } catch {
            // Ignore secondary list fetch error
          }
        }

        const fallbackSummary: PracticeTestSummary = summary ?? {
          id: testId,
          title: 'Paid Practice Test',
          isPaid: true,
          isPurchased: false,
          creditCost: paymentInfo.creditCost ?? 1,
          questionCount: 0,
        };
        const creditCost =
          paymentInfo.creditCost ??
          fallbackSummary.creditCost ??
          resolveEffectiveTestCreditCost({
            isPaid: true,
            questionCount: Math.max(1, fallbackSummary.questionCount),
            difficulty: fallbackSummary.difficulty,
          });

        throw new PracticeTestPaymentRequiredError(fallbackSummary, creditCost);
      }

      // Fall back seamlessly to local/server-seeded test runner (e.g. newly added 5 medium untimed tests)
      const localAttempt = startStoredTestAttempt(testId, uid);
      if (localAttempt) {
        emitStartedTelemetry(localAttempt, localAttempt.test ?? cachedSummary);
        return localAttempt;
      }

      if (typeof fetch === 'function') {
        const seededRes = await fetch(`/api/tests/seeded/${encodeURIComponent(testId)}`, {
          cache: 'no-store',
        }).catch(() => null);
        if (seededRes && seededRes.ok) {
          const rawSeeded = await parseLocalApiJson<unknown>(seededRes);
          if (rawSeeded) {
            const parsedSeeded = normalizePracticeTestAttemptStart(rawSeeded);
            emitStartedTelemetry(parsedSeeded, parsedSeeded.test ?? cachedSummary);
            return parsedSeeded;
          }
        }
      }

      throw err;
    }
  },

  submitTestAttempt: async (
    attemptId: string,
    answers: Array<{ questionId: string; selectedIndex: number | null }>,
  ): Promise<PracticeTestSubmitResponse> => {
    const meta = readAttemptMeta(attemptId);
    const timeTakenFallback =
      meta?.startedAtMs ? Math.max(0, Math.round((Date.now() - meta.startedAtMs) / 1000)) : undefined;

    if (isLocalAttemptId(attemptId)) {
      const localRes = submitStoredTestAttempt(attemptId, answers);
      const effectiveUid = meta?.userId ?? cachedUserId;
      if (meta?.testId) {
        const prev = remoteTestSummariesCache.get(meta.testId);
        remoteTestSummariesCache.set(meta.testId, {
          ...(prev ?? {
            id: meta.testId,
            title: meta.testTitle,
            questionCount: localRes.total,
          }),
          attempts: Math.max((prev?.attempts ?? 0) + 1, 1),
          bestScore: Math.max(prev?.bestScore ?? 0, localRes.score),
          lastScore: localRes.score,
          isCompleted: true,
          completedAt: new Date().toISOString(),
        });
      }
      clearAttemptMeta(attemptId);
      await Promise.all([
        sendAnalyticsTrack(
          'test_completed',
          {
            attemptId,
            testId: meta?.testId || attemptId.split(':')[1] || 'local-test',
            testTitle: meta?.testTitle || 'Practice Test',
            difficulty: meta?.difficulty || 'medium',
            score: localRes.score,
            correct: localRes.correct,
            total: localRes.total,
            passed: localRes.score >= 70,
            isPaid: Boolean(meta?.isPaid),
            ...(localRes.timeTakenSeconds !== undefined
              ? { timeTakenSeconds: localRes.timeTakenSeconds }
              : {}),
          },
          `test-comp-${attemptId}`,
        ),
        syncCurrentUserActivityToServer(effectiveUid, true),
      ]);
      return localRes;
    }

    const raw = await callApi<unknown>('tests.submit', { attemptId, answers });
    const res = normalizePracticeTestSubmitResponse(raw);
    const effectiveUid = meta?.userId ?? cachedUserId;
    const resolvedTestId = meta?.testId || '';
    const resolvedTestTitle = meta?.testTitle || 'Practice Test';

    let rewardsEarned: PracticeTestSubmitResponse['rewardsEarned'];
    if (meta && resolvedTestId) {
      markUserTestCompleted({
        userId: effectiveUid,
        testId: resolvedTestId,
        score: res.score,
      });
      const prev = remoteTestSummariesCache.get(resolvedTestId);
      remoteTestSummariesCache.set(resolvedTestId, {
        ...(prev ?? {
          id: resolvedTestId,
          title: resolvedTestTitle,
          questionCount: res.total,
        }),
        attempts: Math.max((prev?.attempts ?? 0) + 1, 1),
        bestScore: Math.max(prev?.bestScore ?? 0, res.score),
        lastScore: res.score,
        isCompleted: true,
        completedAt: new Date().toISOString(),
      });
      rewardsEarned = awardPracticeTestCompletionRewards({
        userId: effectiveUid,
        testId: resolvedTestId,
        testTitle: resolvedTestTitle,
        isPaid: meta.isPaid,
        difficulty: meta.difficulty,
        questionCount: meta.questionCount || res.total,
        score: res.score,
      });
    }
    clearAttemptMeta(attemptId);

    await Promise.all([
      sendAnalyticsTrack(
        'test_completed',
        {
          attemptId,
          testId: resolvedTestId || `remote-${attemptId}`,
          testTitle: resolvedTestTitle,
          difficulty: meta?.difficulty || 'medium',
          score: res.score,
          correct: res.correct,
          total: res.total,
          passed: res.score >= 70,
          isPaid: Boolean(meta?.isPaid),
          ...(res.timeTakenSeconds !== undefined
            ? { timeTakenSeconds: res.timeTakenSeconds }
            : timeTakenFallback !== undefined
            ? { timeTakenSeconds: timeTakenFallback }
            : {}),
        },
        `test-comp-${attemptId}`,
      ),
      syncCurrentUserActivityToServer(effectiveUid, true),
    ]);

    return rewardsEarned ? { ...res, rewardsEarned } : res;
  },

  listTestHistory: async (testId?: string, limit = 20) => {
    const res = await callApi<unknown>(
      'tests.history',
      { ...(testId ? { testId } : {}), limit },
      { dedupe: true },
    );
    const history = normalizeTestHistoryList(res).slice(0, limit);
    const uid = cachedUserId;
    if (uid && history.length > 0) {
      hydrateUserTestCompletionsFromHistory(uid, history);
      if (!testId) {
        remoteTestHistoryCache.set(uid, history);
      }
      void syncCurrentUserActivityToServer(uid);
    }
    return { history };
  },

  syncUserWorkspaceToServer: async (userId?: string | null, force = false): Promise<void> => {
    const uid = userId ?? cachedUserId;
    if (!uid) return;
    if (!force && workspaceSyncTriggeredForUser.has(uid)) {
      return;
    }
    workspaceSyncTriggeredForUser.add(uid);
    await Promise.allSettled([
      hydrateUserActivityFromServer(uid),
      medPilotApi.listModules(uid),
      medPilotApi.listTests(uid),
      medPilotApi.listTestHistory(undefined, 50),
    ]);
    await syncCurrentUserActivityToServer(uid, force);
  },

  // Drug-Brand Practice
  listDrugCategories: () =>
    callApi<{ categories: DrugCategorySummary[] }>('drugs.categories', {}, { dedupe: true }),

  nextDrugQuiz: (category = 'All', count = 10) =>
    callApi<{ questions: DrugQuizQuestion[] }>('drugs.quiz.next', { category, count }),

  submitDrugQuiz: async (
    category: string,
    answers: Array<{ drugId: string; selected: string }>,
  ) => {
    const res = await callApi<{ score: number; results: DrugQuizResultItem[] }>('drugs.quiz.submit', {
      category,
      answers,
    });
    const correctCount = Array.isArray(res.results)
      ? res.results.filter((r) => r.isCorrect).length
      : 0;
    const totalCount = Math.max(answers.length, res.results?.length ?? 0);
    await sendAnalyticsTrack('drug_quiz_completed', {
      attemptId: `dq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      score: Math.max(0, Math.min(100, Math.round(Number(res.score) || 0))),
      correct: correctCount,
      total: totalCount,
      passed: Number(res.score) >= 70,
    });
    return res;
  },

  // Payments (Selar.co Checkout + Test Mode Simulator)
  getSelarConfig: async (): Promise<SelarConfigResponse> => {
    const res = await fetch('/api/payments/selar/config', { cache: 'no-store' });
    const data = await parseLocalApiJson<SelarConfigResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to load Selar configuration (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_CONFIG_ERROR',
      });
    }
    return data;
  },

  listSelarOrders: async (): Promise<SelarOrdersResponse> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required. Please sign in to view orders.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/orders', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    const data = await parseLocalApiJson<SelarOrdersResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to load payment orders (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_ORDERS_ERROR',
      });
    }
    return data;
  },

  syncSelarUpstream: async (): Promise<{
    ok: boolean;
    syncedCount: number;
    remoteCredits: number;
    unsyncedPurchasedCredits: number;
    availableCredits: number;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      return {
        ok: false,
        syncedCount: 0,
        remoteCredits: 0,
        unsyncedPurchasedCredits: 0,
        availableCredits: 0,
      };
    }
    const res = await fetch('/api/payments/selar/sync-upstream', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    const data = await parseLocalApiJson<{
      ok?: boolean;
      syncedCount?: number;
      remoteCredits?: number;
      unsyncedPurchasedCredits?: number;
      availableCredits?: number;
    }>(res);
    if (data && (data.syncedCount ?? 0) > 0) {
      invalidateProfileAndCreditsCache();
    }
    return {
      ok: Boolean(res.ok && data?.ok),
      syncedCount: Number(data?.syncedCount) || 0,
      remoteCredits: Number(data?.remoteCredits) || 0,
      unsyncedPurchasedCredits: Number(data?.unsyncedPurchasedCredits) || 0,
      availableCredits: Number(data?.availableCredits) || 0,
    };
  },

  initiateSelarPayment: async (payload: {
    packId?: string;
    packCode?: string;
    idempotencyKey?: string;
  }): Promise<SelarInitializeResponse> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required. Please sign in to purchase credits.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const idemKey = payload.idempotencyKey?.trim() || createIdempotencyKey();
    const res = await fetch('/api/payments/selar/initialize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({
        packId: payload.packId,
        packCode: payload.packCode,
        idempotencyKey: idemKey,
      }),
    });
    const data = await parseLocalApiJson<SelarInitializeResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to start Selar checkout (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_INIT_ERROR',
      });
    }
    return data;
  },

  verifySelarPayment: async (
    clientReference: string,
    options?: { cancelled?: boolean },
  ): Promise<PaymentVerificationResult> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required to verify payment.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        clientReference,
        ...(options?.cancelled ? { cancelled: true } : {}),
      }),
    });
    const data = await parseLocalApiJson<PaymentVerificationResult & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to verify payment (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_VERIFY_ERROR',
      });
    }
    if (data.status === 'paid') {
      invalidateProfileAndCreditsCache();
    }
    return data;
  },

  completeSelarTestPayment: async (payload: {
    clientReference: string;
    outcome: 'paid' | 'failed' | 'cancelled' | 'amount_mismatch';
    failureReason?: string;
  }): Promise<PaymentVerificationResult> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required to complete test payment.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/test-complete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseLocalApiJson<PaymentVerificationResult & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Test payment action failed (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_TEST_ERROR',
      });
    }
    if (data.status === 'paid') {
      invalidateProfileAndCreditsCache();
    }
    return data;
  },

  submitSelarReceipt: async (payload: {
    clientReference?: string;
    packCode?: 'basic' | 'standard' | 'premium';
    selarOrderId: string;
    receiptNote?: string;
  }): Promise<PaymentVerificationResult> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required to submit a Selar receipt.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/submit-receipt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseLocalApiJson<PaymentVerificationResult & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to submit Selar receipt (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_RECEIPT_ERROR',
      });
    }
    if (data.status === 'paid') {
      invalidateProfileAndCreditsCache();
    }
    return data;
  },

  adminListSelarOrders: async (): Promise<AdminSelarOrdersResponse> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/admin/orders', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    const data = await parseLocalApiJson<AdminSelarOrdersResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to load Selar orders (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_ADMIN_LIST_ERROR',
      });
    }
    return data;
  },

  adminResolveSelarOrder: async (payload: {
    clientReference: string;
    action: 'approve' | 'reject';
    selarOrderId?: string;
    note?: string;
  }): Promise<{
    creditsAdded: number;
    alreadyCredited?: boolean;
    status: string;
    message: string;
    order: SelarPaymentOrder;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/admin/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseLocalApiJson<{
      creditsAdded: number;
      alreadyCredited?: boolean;
      status: string;
      message: string;
      order: SelarPaymentOrder;
      error?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to resolve order (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_ADMIN_RESOLVE_ERROR',
      });
    }
    if (data.status === 'paid') {
      invalidateProfileAndCreditsCache();
    }
    return data;
  },

  adminGrantSelarPayment: async (payload: {
    buyerEmail: string;
    packCode: 'basic' | 'standard' | 'premium';
    selarOrderId: string;
    note?: string;
  }): Promise<{
    creditsAdded: number;
    alreadyCredited?: boolean;
    status: string;
    message: string;
    order: SelarPaymentOrder;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/admin/grant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseLocalApiJson<{
      creditsAdded: number;
      alreadyCredited?: boolean;
      status: string;
      message: string;
      order: SelarPaymentOrder;
      error?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to credit purchase (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_ADMIN_GRANT_ERROR',
      });
    }
    invalidateProfileAndCreditsCache();
    return data;
  },

  adminTestSelarGmailParse: async (payload: {
    subject: string;
    textBody: string;
    from?: string;
  }): Promise<{
    parsed: {
      isSelarSaleReceipt: boolean;
      ignoreReason: string | null;
      selarOrderId: string;
      providerStatus: string;
      buyerEmail: string;
      buyerName: string | null;
      productName: string | null;
      productSlug: string | null;
      amountMajor: number | null;
      currency: string | null;
    };
    matchedPack: CreditPack | null;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/payments/selar/admin/test-gmail-parse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseLocalApiJson<{
      parsed: {
        isSelarSaleReceipt: boolean;
        ignoreReason: string | null;
        selarOrderId: string;
        providerStatus: string;
        buyerEmail: string;
        buyerName: string | null;
        productName: string | null;
        productSlug: string | null;
        amountMajor: number | null;
        currency: string | null;
      };
      matchedPack: CreditPack | null;
      error?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to test Gmail receipt parser (HTTP ${res.status}).`,
        status: res.status,
        code: 'SELAR_GMAIL_PARSE_TEST_ERROR',
      });
    }
    return data;
  },

  initiatePayment: async (packIdOrCode: {
    packId?: string;
    packCode?: string;
    idempotencyKey?: string;
  }) => {
    return medPilotApi.initiateSelarPayment(packIdOrCode);
  },

  verifyPayment: async (reference: string, options?: { cancelled?: boolean }) => {
    return medPilotApi.verifySelarPayment(reference, options);
  },

  // Admin
  getAdminDashboard: () =>
    callApi<AdminDashboardResponse>('admin.dashboard', {}, { dedupe: true }),

  adminListUsers: async (
    input?: string | { search?: string; limit?: number; offset?: number },
  ): Promise<{
    users: AdminUserRecord[];
    total?: number;
    limit?: number;
    offset?: number;
    upstreamOk?: boolean;
    upstreamError?: string | null;
    upstreamCount?: number;
    upstreamTotal?: number | null;
  }> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const opts = typeof input === 'string' ? { search: input } : input ?? {};
    const params = new URLSearchParams();
    if (opts.search && opts.search.trim()) {
      params.set('search', opts.search.trim());
    }
    if (typeof opts.limit === 'number' && Number.isFinite(opts.limit) && opts.limit > 0) {
      params.set('limit', String(Math.floor(opts.limit)));
    }
    if (typeof opts.offset === 'number' && Number.isFinite(opts.offset) && opts.offset >= 0) {
      params.set('offset', String(Math.floor(opts.offset)));
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    let res = await fetch(`/api/admin/users${qs}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch(`/api/admin/users${qs}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });
      }
    }
    const data = await parseLocalApiJson<{
      users?: AdminUserRecord[];
      total?: number;
      limit?: number;
      offset?: number;
      upstreamOk?: boolean;
      upstreamError?: string | null;
      upstreamCount?: number;
      upstreamTotal?: number | null;
      error?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to load user directory (HTTP ${res.status}).`,
        status: res.status,
        code: res.status === 403 ? 'FORBIDDEN' : 'ADMIN_USERS_LIST_ERROR',
        isSessionExpired: res.status === 401,
      });
    }
    return {
      users: Array.isArray(data.users) ? data.users : [],
      total: typeof data.total === 'number' ? data.total : data.users?.length,
      limit: typeof data.limit === 'number' ? data.limit : undefined,
      offset: typeof data.offset === 'number' ? data.offset : undefined,
      upstreamOk: typeof data.upstreamOk === 'boolean' ? data.upstreamOk : true,
      upstreamError: data.upstreamError ?? null,
      upstreamCount: typeof data.upstreamCount === 'number' ? data.upstreamCount : undefined,
      upstreamTotal:
        typeof data.upstreamTotal === 'number' || data.upstreamTotal === null
          ? data.upstreamTotal
          : undefined,
    };
  },

  adminGetAnalytics: async (options?: {
    search?: string;
    refreshPostHog?: boolean;
  }): Promise<AdminComprehensiveAnalyticsResponse> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const params = new URLSearchParams();
    if (options?.search && options.search.trim()) {
      params.set('search', options.search.trim());
    }
    if (options?.refreshPostHog) {
      params.set('refreshPostHog', '1');
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    let res = await fetch(`/api/admin/analytics${qs}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch(`/api/admin/analytics${qs}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });
      }
    }
    const data = await parseLocalApiJson<AdminComprehensiveAnalyticsResponse & { error?: string }>(
      res,
    );
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to load comprehensive analytics (HTTP ${res.status}).`,
        status: res.status,
        code: res.status === 403 ? 'FORBIDDEN' : 'ADMIN_ANALYTICS_ERROR',
        isSessionExpired: res.status === 401,
      });
    }
    return data;
  },

  adminVerifyPostHog: async (): Promise<PostHogVerificationResult> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    let res = await fetch('/api/admin/posthog/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch('/api/admin/posthog/verify', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });
      }
    }
    const data = await parseLocalApiJson<PostHogVerificationResult & { error?: string }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to verify PostHog connection (HTTP ${res.status}).`,
        status: res.status,
        code: res.status === 403 ? 'FORBIDDEN' : 'POSTHOG_VERIFY_ERROR',
        isSessionExpired: res.status === 401,
      });
    }
    return data;
  },

  adminUpdateUser: async (
    payload: AdminUserUpdatePayload,
  ): Promise<{ ok: boolean; updated: boolean; balance?: number; user: AdminUserRecord | null }> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const { userId, ...body } = payload;
    let res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
      }
    }
    const data = await parseLocalApiJson<{
      ok?: boolean;
      updated?: boolean;
      balance?: number;
      user?: AdminUserRecord | null;
      error?: string;
      code?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to update user account (HTTP ${res.status}).`,
        status: res.status,
        code:
          data?.code ||
          (res.status === 409
            ? 'CONFLICT'
            : res.status === 403
            ? 'FORBIDDEN'
            : res.status === 404
            ? 'NOT_FOUND'
            : 'ADMIN_USER_UPDATE_ERROR'),
        isSessionExpired: res.status === 401,
      });
    }
    invalidateProfileAndCreditsCache();
    return {
      ok: Boolean(data.ok),
      updated: data.updated !== false,
      balance: typeof data.balance === 'number' ? data.balance : data.user?.credits,
      user: data.user ?? null,
    };
  },

  adminUpdateUserPassword: async (
    userId: string,
    newPassword: string,
  ): Promise<{ ok: boolean; userId: string; passwordUpdated: boolean }> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    let res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ newPassword }),
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ newPassword }),
        });
      }
    }
    const data = await parseLocalApiJson<{
      ok?: boolean;
      userId?: string;
      passwordUpdated?: boolean;
      error?: string;
      code?: string;
    }>(res);
    if (!res.ok || !data?.passwordUpdated) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to update user password (HTTP ${res.status}).`,
        status: res.status,
        code: data?.code || 'ADMIN_PASSWORD_UPDATE_ERROR',
        isSessionExpired: res.status === 401,
      });
    }
    return {
      ok: true,
      userId: data.userId || userId,
      passwordUpdated: true,
    };
  },

  adminDeleteUser: async (
    userId: string,
  ): Promise<{
    ok: boolean;
    deleted: boolean;
    userId: string;
    upstreamDeleted?: boolean;
    upstreamDeactivated?: boolean;
    upstreamError?: string | null;
  }> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    let res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401) {
      const refreshed = await refreshCurrentSession();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
        res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
      }
    }
    const data = await parseLocalApiJson<{
      ok?: boolean;
      deleted?: boolean;
      userId?: string;
      upstreamDeleted?: boolean;
      upstreamDeactivated?: boolean;
      upstreamError?: string | null;
      error?: string;
    }>(res);
    if (!res.ok || !data) {
      throw new MedPilotApiError({
        message: data?.error || `Unable to delete user account (HTTP ${res.status}).`,
        status: res.status,
        code: 'ADMIN_USER_DELETE_ERROR',
        isSessionExpired: res.status === 401,
      });
    }
    return {
      ok: Boolean(data.ok),
      deleted: Boolean(data.deleted),
      userId: String(data.userId || userId),
      upstreamDeleted: Boolean(data.upstreamDeleted),
      upstreamDeactivated: Boolean(data.upstreamDeactivated),
      upstreamError: data.upstreamError ?? null,
    };
  },

  adminListKnowledge: () =>
    callApi<{ documents: KnowledgeDocument[] }>('admin.knowledge.list', {}, { dedupe: true }),

  adminUploadKnowledge: (payload: {
    documentTitle: string;
    edition?: string;
    publishedYear?: number;
    sourceName?: string;
    fileName: string;
    fileSizeBytes?: number;
    totalPages?: number;
    replacesDocumentId?: string;
  }) =>
    callApi<{ document: KnowledgeDocument; upload: { signedUrl: string } }>(
      'admin.knowledge.upload',
      payload,
    ),

  adminIngestKnowledge: (documentId: string, statusOnly = false) =>
    callApi<{
      done: boolean;
      status: string;
      pagesExtracted?: number;
      totalPages?: number;
      chunkCount?: number;
      embeddedCount?: number;
    }>('admin.knowledge.ingest', { documentId, statusOnly }),

  adminActivateKnowledge: (documentId: string, archivePrevious = true) =>
    callApi<Record<string, unknown>>('admin.knowledge.activate', {
      documentId,
      archivePrevious,
    }),

  adminDeactivateKnowledge: (documentId: string, archive = false) =>
    callApi<Record<string, unknown>>('admin.knowledge.deactivate', {
      documentId,
      archive,
    }),

  adminDeleteKnowledge: (documentId: string) =>
    callApi<Record<string, unknown>>('admin.knowledge.delete', {
      documentId,
      confirm: true,
    }),

  adminListKnowledgeChunks: async (payload: {
    documentId: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ chunks: KnowledgeChunkRecord[]; total: number }> => {
    const res = await callApi<unknown>('admin.knowledge.chunks', payload);
    return normalizeKnowledgeChunksResponse(res);
  },

  adminUpdateKnowledgeChunk: async (payload: {
    chunkId: string;
    isActive?: boolean;
    content?: string;
    chapter?: string | null;
    section?: string | null;
    subsection?: string | null;
  }): Promise<{ chunk: KnowledgeChunkRecord }> => {
    const res = await callApi<{ chunk?: unknown }>('admin.knowledge.chunk.update', payload);
    return { chunk: normalizeKnowledgeChunk(res.chunk ?? res) };
  },

  adminReembedKnowledge: (documentId: string, force = false) =>
    callApi<Record<string, unknown>>('admin.knowledge.reembed', { documentId, force }),

  adminTestKnowledgeSearch: (
    query: string,
    documentId?: string,
    options?: { maxPassages?: number; minSimilarity?: number },
  ) =>
    callApi<{ passages: ChatSourceCitation[] }>('admin.knowledge.testSearch', {
      query,
      ...(documentId ? { documentId } : {}),
      ...(typeof options?.maxPassages === 'number'
        ? { maxPassages: options.maxPassages }
        : {}),
      ...(typeof options?.minSimilarity === 'number'
        ? { minSimilarity: options.minSimilarity }
        : {}),
    }),

  adminListDrugs: async (
    statusOrFilters?:
      | string
      | { status?: string; category?: string; limit?: number; offset?: number },
  ): Promise<{ drugs: AdminDrugRecord[] }> => {
    const payload =
      typeof statusOrFilters === 'string'
        ? statusOrFilters
          ? { status: statusOrFilters }
          : {}
        : {
            ...(statusOrFilters?.status ? { status: statusOrFilters.status } : {}),
            ...(statusOrFilters?.category ? { category: statusOrFilters.category } : {}),
            ...(typeof statusOrFilters?.limit === 'number'
              ? { limit: statusOrFilters.limit }
              : {}),
            ...(typeof statusOrFilters?.offset === 'number'
              ? { offset: statusOrFilters.offset }
              : {}),
          };
    const res = await callApi<{ drugs?: unknown[] }>('admin.drugs.list', payload, {
      dedupe: true,
    });
    const list = Array.isArray(res.drugs) ? res.drugs.map(normalizeAdminDrugRecord) : [];
    return { drugs: list };
  },

  adminCreateDrug: (
    payload:
      | {
          brand_name: string;
          active_ingredient: string;
          drug_category: string;
          description?: string;
        }
      | {
          drugs: Array<{
            brand_name: string;
            active_ingredient: string;
            drug_category: string;
            description?: string;
          }>;
        },
  ) => callApi<Record<string, unknown>>('admin.drugs.create', payload),

  adminUpdateDrug: (id: string, data: Record<string, unknown>) =>
    callApi<Record<string, unknown>>('admin.drugs.update', { id, data }),

  adminDeleteDrug: (id: string) =>
    callApi<{ deleted?: boolean }>('admin.drugs.delete', { id }),

  adminListFeedback: (status?: string) =>
    callApi<{ feedback: FeedbackItem[] }>(
      'admin.feedback.list',
      status ? { status } : {},
      { dedupe: true },
    ),

  adminReplyFeedback: (feedbackId: string, reply: string, status = 'resolved') =>
    callApi<Record<string, unknown>>('admin.feedback.reply', { feedbackId, reply, status }),

  adminListCreditPacks: async (): Promise<{ packs: CreditPack[] }> => {
    const res = await callApi<{ packs?: unknown[] }>('admin.creditPacks.list', {}, { dedupe: true });
    return {
      packs: Array.isArray(res.packs) ? res.packs.map(normalizeAdminCreditPack) : [],
    };
  },

  adminUpsertCreditPack: async (
    payload: AdminCreditPackUpsertPayload,
  ): Promise<{ pack: CreditPack }> => {
    const res = await callApi<{ pack?: unknown }>('admin.creditPacks.upsert', {
      ...(payload.id ? { id: payload.id } : {}),
      code: payload.code,
      name: payload.name,
      pricePesewas: payload.pricePesewas,
      credits: payload.credits,
      isActive: payload.isActive,
      sortOrder: payload.sortOrder,
    });
    return { pack: normalizeAdminCreditPack(res.pack ?? res) };
  },

  adminGetSettings: async (): Promise<{ settings: AdminSettingRecord[] }> => {
    const res = await callApi<unknown>('admin.settings.get', {});
    return { settings: normalizeAdminSettingsList(res) };
  },

  adminUpdateSetting: (key: string, value: unknown) =>
    callApi<Record<string, unknown>>('admin.settings.update', { key, value }),

  adminListAuditLogs: async (
    limit = 30,
    offset = 0,
  ): Promise<{ logs: AdminAuditLogEntry[]; total: number }> => {
    const res = await callApi<unknown>('admin.audit.list', { limit, offset });
    return normalizeAdminAuditLogs(res);
  },

  adminListAiUsageLogs: async (
    limit = 30,
    offset = 0,
  ): Promise<{ logs: AdminAiUsageEntry[]; total: number }> => {
    const res = await callApi<unknown>('admin.aiUsage.list', { limit, offset });
    return normalizeAdminAiUsageLogs(res);
  },

  adminListModules: async (): Promise<{ modules: AdminLearningModule[] }> => {
    const [, res] = await Promise.all([
      syncModulePricingFromServer(),
      callApi<{ modules?: unknown[] }>('admin.modules.list', {}, { dedupe: true }),
    ]);
    const remoteModules = normalizeAdminModulesList(res);

    const enrichedRemote = remoteModules.map((mod) => {
      const verbatim = findMatchingVerbatimModule({
        id: mod.id,
        title: mod.title,
        sourceFileName: mod.sourceFileName,
      });
      const resolvedSourceFile = mod.sourceFileName ?? verbatim?.sourceFileName ?? null;
      const override = getModulePricingOverride({
        id: mod.id,
        title: mod.title,
        sourceFileName: resolvedSourceFile,
      });
      const difficulty = override?.difficulty ?? mod.difficulty ?? verbatim?.difficulty ?? 'medium';
      const isPaid =
        override !== null
          ? override.isPaid
          : Boolean(mod.isPaid || verbatim?.isPaid);
      const topicCount = verbatim ? verbatim.topicCount : mod.topicCount;
      const subtopicCount = verbatim ? verbatim.subtopicCount : mod.subtopicCount;
      const quizQuestionCount = verbatim ? verbatim.quizQuestionCount : mod.quizQuestionCount;
      const creditCost = isPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost: override?.creditCost ?? (mod.creditCost || verbatim?.creditCost),
            topicCount,
            subtopicCount,
            quizQuestionCount,
            difficulty,
          })
        : 0;

      return {
        ...mod,
        ...(resolvedSourceFile ? { sourceFileName: resolvedSourceFile } : {}),
        ...(verbatim
          ? {
              description: verbatim.description || mod.description,
              sourceFileName: verbatim.sourceFileName || mod.sourceFileName,
              topicCount: verbatim.topicCount,
              subtopicCount: verbatim.subtopicCount,
              quizQuestionCount: verbatim.quizQuestionCount,
              topics: verbatim.topics,
              quizQuestions: verbatim.quizQuestions,
              preserveVerbatim: true,
            }
          : {}),
        difficulty,
        isPaid,
        creditCost,
      };
    });

    const remoteKeys = new Set(
      enrichedRemote
        .flatMap((m) => [
          m.id,
          normalizeModuleSourceKey(m.sourceFileName),
          normalizeModuleTitleKey(m.title),
        ])
        .filter(Boolean),
    );

    const localOnly = readAllLocalModules().filter((m) => {
      const srcKey = normalizeModuleSourceKey(m.sourceFileName);
      const titleKey = normalizeModuleTitleKey(m.title);
      return (
        !remoteKeys.has(m.id) &&
        (!srcKey || !remoteKeys.has(srcKey)) &&
        (!titleKey || !remoteKeys.has(titleKey))
      );
    });

    return {
      modules: [...enrichedRemote, ...localOnly].sort(
        (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99),
      ),
    };
  },

  adminUploadModule: async (payload: {
    rawMarkdown: string;
    fileName?: string;
    titleOverride?: string;
    descriptionOverride?: string;
    sortOrder?: number;
    isPublished?: boolean;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
    preserveVerbatim?: boolean;
  }): Promise<{ module: AdminLearningModule }> => {
    const preserveVerbatim = payload.preserveVerbatim !== false;
    const difficulty = payload.difficulty ?? 'medium';
    const isPaid = Boolean(payload.isPaid);
    const parsed = preserveVerbatim
      ? parseMarkdownCourse(payload.rawMarkdown, {
          fileName: payload.fileName,
          titleOverride: payload.titleOverride,
          descriptionOverride: payload.descriptionOverride,
        })
      : null;

    const topicCount = parsed?.topics.length ?? 1;
    const subtopicCount =
      parsed?.topics.reduce((sum, t) => sum + t.subtopics.length, 0) ?? 1;
    const quizQuestionCount = parsed?.quizQuestions.length ?? 0;
    const creditCost = isPaid
      ? resolveEffectiveModuleCreditCost({
          isPaid: true,
          explicitCreditCost: payload.creditCost,
          topicCount,
          subtopicCount,
          quizQuestionCount,
          difficulty,
        })
      : 0;

    let remoteModule: AdminLearningModule | null = null;
    try {
      const res = await callApi<{ module?: unknown }>('admin.modules.upload', {
        rawMarkdown: payload.rawMarkdown,
        ...(payload.fileName ? { fileName: payload.fileName, source_file_name: payload.fileName } : {}),
        ...(payload.titleOverride ? { titleOverride: payload.titleOverride } : {}),
        sortOrder: payload.sortOrder ?? 1,
        sort_order: payload.sortOrder ?? 1,
        isPublished: payload.isPublished ?? true,
        is_published: payload.isPublished ?? true,
        difficulty,
        isPaid,
        is_paid: isPaid,
        creditCost,
        credit_cost: creditCost,
        preserveVerbatim,
        ...(parsed ? { topics: parsed.topics, quizQuestions: parsed.quizQuestions } : {}),
      });
      remoteModule = normalizeAdminModule(res.module ?? res);
    } catch (err) {
      if (!preserveVerbatim) {
        throw err;
      }
    }

    const finalId =
      remoteModule?.id ||
      `local-mod:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (preserveVerbatim && parsed) {
      const resolvedSourceFile = payload.fileName ?? remoteModule?.sourceFileName ?? null;
      const saved = saveLocalModuleRecord({
        id: finalId,
        title: parsed.title,
        description: parsed.description,
        sourceFileName: resolvedSourceFile,
        sortOrder: payload.sortOrder ?? remoteModule?.sortOrder ?? 1,
        isPublished: payload.isPublished ?? remoteModule?.isPublished ?? true,
        difficulty,
        isPaid,
        creditCost,
        preserveVerbatim: true,
        topicCount: parsed.topics.length,
        subtopicCount,
        quizQuestionCount: parsed.quizQuestions.length,
        createdAt: remoteModule?.createdAt ?? new Date().toISOString(),
        topics: parsed.topics,
        quizQuestions: parsed.quizQuestions,
      });
      await pushModulePricingToServer({
        moduleId: saved.id,
        title: saved.title,
        sourceFileName: saved.sourceFileName,
        isPaid,
        creditCost,
        difficulty,
      });
      invalidateModuleCaches(saved.id);
      return { module: saved };
    }

    if (remoteModule) {
      const effectiveCost = isPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost: payload.creditCost,
            topicCount: remoteModule.topicCount,
            subtopicCount: remoteModule.subtopicCount,
            quizQuestionCount: remoteModule.quizQuestionCount,
            difficulty,
          })
        : 0;
      const resolvedSourceFile = payload.fileName ?? remoteModule.sourceFileName ?? null;
      const override = setModulePricingOverride(remoteModule.id, {
        isPaid,
        creditCost: effectiveCost,
        difficulty,
        title: remoteModule.title,
        sourceFileName: resolvedSourceFile,
      });
      await pushModulePricingToServer({
        moduleId: remoteModule.id,
        title: remoteModule.title,
        sourceFileName: resolvedSourceFile,
        isPaid: override.isPaid,
        creditCost: override.creditCost,
        difficulty: override.difficulty,
        updatedAt: override.updatedAt,
      });
      invalidateModuleCaches(remoteModule.id);
      return {
        module: {
          ...remoteModule,
          ...(resolvedSourceFile ? { sourceFileName: resolvedSourceFile } : {}),
          difficulty,
          isPaid,
          creditCost: effectiveCost,
        },
      };
    }

    throw new Error('Failed to upload module.');
  },

  adminUpdateModule: async (payload: {
    moduleId: string;
    title?: string;
    description?: string;
    sourceFileName?: string | null;
    matchTitle?: string | null;
    matchSourceFileName?: string | null;
    sort_order?: number;
    is_published?: boolean;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
  }): Promise<{ module: AdminLearningModule }> => {
    const resolvedMatchTitle = payload.title ?? payload.matchTitle ?? null;
    const resolvedMatchSourceFile =
      payload.sourceFileName !== undefined
        ? payload.sourceFileName
        : payload.matchSourceFileName ?? null;

    const existingOverride = getModulePricingOverride({
      id: payload.moduleId,
      title: resolvedMatchTitle,
      sourceFileName: resolvedMatchSourceFile,
    });
    const resolvedIsPaid =
      payload.isPaid !== undefined ? Boolean(payload.isPaid) : Boolean(existingOverride?.isPaid);
    const resolvedDifficulty =
      payload.difficulty ?? existingOverride?.difficulty ?? 'medium';
    const resolvedCost = resolvedIsPaid
      ? Math.max(1, Math.round(payload.creditCost ?? existingOverride?.creditCost ?? 10))
      : 0;

    const hasPricingChange =
      payload.isPaid !== undefined ||
      payload.creditCost !== undefined ||
      payload.difficulty !== undefined;

    if (hasPricingChange) {
      const savedOverride = setModulePricingOverride(payload.moduleId, {
        isPaid: resolvedIsPaid,
        creditCost: resolvedCost,
        difficulty: resolvedDifficulty,
        title: resolvedMatchTitle,
        sourceFileName: resolvedMatchSourceFile,
      });
      await pushModulePricingToServer({
        moduleId: payload.moduleId,
        title: resolvedMatchTitle,
        sourceFileName: resolvedMatchSourceFile,
        isPaid: savedOverride.isPaid,
        creditCost: savedOverride.creditCost,
        difficulty: savedOverride.difficulty,
        updatedAt: savedOverride.updatedAt,
      });
    }

    invalidateModuleCaches(payload.moduleId);

    const isLocalOnly =
      payload.moduleId.startsWith('seed-') || payload.moduleId.startsWith('local-mod:');

    if (isLocalOnly) {
      const existing = readAllLocalModules().find((m) => m.id === payload.moduleId);
      if (!existing) {
        throw new Error('Module not found.');
      }
      const nextDifficulty = payload.difficulty ?? existing.difficulty ?? 'medium';
      const nextIsPaid = payload.isPaid !== undefined ? Boolean(payload.isPaid) : Boolean(existing.isPaid);
      const nextCreditCost = nextIsPaid
        ? resolveEffectiveModuleCreditCost({
            isPaid: true,
            explicitCreditCost: payload.creditCost ?? existing.creditCost,
            topicCount: existing.topicCount,
            subtopicCount: existing.subtopicCount,
            quizQuestionCount: existing.quizQuestionCount,
            difficulty: nextDifficulty,
          })
        : 0;
      const updated = saveLocalModuleRecord({
        ...existing,
        ...(payload.title !== undefined ? { title: payload.title } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.sort_order !== undefined ? { sortOrder: payload.sort_order } : {}),
        ...(payload.is_published !== undefined ? { isPublished: payload.is_published } : {}),
        difficulty: nextDifficulty,
        isPaid: nextIsPaid,
        creditCost: nextCreditCost,
      });
      return { module: updated };
    }

    const hasCoreFieldChange =
      payload.title !== undefined ||
      payload.description !== undefined ||
      payload.sort_order !== undefined ||
      payload.is_published !== undefined;

    const coreRemotePayload: Record<string, unknown> = {
      moduleId: payload.moduleId,
      ...(payload.title !== undefined ? { title: payload.title } : {}),
      ...(payload.description !== undefined ? { description: payload.description } : {}),
      ...(payload.sort_order !== undefined ? { sort_order: payload.sort_order } : {}),
      ...(payload.is_published !== undefined ? { is_published: payload.is_published } : {}),
    };

    const fullRemotePayload: Record<string, unknown> = {
      ...coreRemotePayload,
      ...(payload.difficulty !== undefined ? { difficulty: resolvedDifficulty } : {}),
      ...(payload.isPaid !== undefined
        ? { isPaid: resolvedIsPaid, is_paid: resolvedIsPaid }
        : {}),
      ...(payload.creditCost !== undefined || payload.isPaid !== undefined
        ? { creditCost: resolvedCost, credit_cost: resolvedCost }
        : {}),
    };

    try {
      const res = await callApi<{ module?: unknown }>('admin.modules.update', fullRemotePayload);
      const normalized = normalizeAdminModule(res.module ?? res);
      const override = getModulePricingOverride({
        id: normalized.id || payload.moduleId,
        title: normalized.title || resolvedMatchTitle,
        sourceFileName: normalized.sourceFileName || resolvedMatchSourceFile,
      });

      return {
        module: {
          ...normalized,
          ...(override
            ? {
                difficulty: override.difficulty,
                isPaid: override.isPaid,
                creditCost: override.creditCost,
              }
            : {}),
        },
      };
    } catch (err) {
      if (!hasCoreFieldChange) {
        // Pricing/difficulty override is already persisted in modulesStore & /api/modules/pricing
        const fallback = normalizeAdminModule({
          id: payload.moduleId,
          title: resolvedMatchTitle || 'Learning Module',
          description: payload.description || '',
          sourceFileName: resolvedMatchSourceFile,
          difficulty: resolvedDifficulty,
          isPaid: resolvedIsPaid,
          creditCost: resolvedCost,
        });
        return { module: fallback };
      }

      if (hasPricingChange) {
        // Retry updating core fields alone in case the remote Edge Function rejects pricing columns
        const retryRes = await callApi<{ module?: unknown }>('admin.modules.update', coreRemotePayload);
        const normalized = normalizeAdminModule(retryRes.module ?? retryRes);
        return {
          module: {
            ...normalized,
            difficulty: resolvedDifficulty,
            isPaid: resolvedIsPaid,
            creditCost: resolvedCost,
          },
        };
      }

      throw err;
    }
  },

  adminDeleteModule: async (moduleId: string) => {
    deleteLocalModuleRecord(moduleId);
    await deleteModulePricingFromServer(moduleId);
    invalidateModuleCaches(moduleId);
    if (moduleId.startsWith('seed-') || moduleId.startsWith('local-mod:')) {
      return { deleted: true, moduleId };
    }
    return callApi<{ deleted: boolean; moduleId: string }>('admin.modules.delete', { moduleId });
  },

  syncInitialCurriculumModules: async (options?: {
    force?: boolean;
    userId?: string | null;
    existingModules?: AdminLearningModule[];
  }): Promise<{
    uploaded: AdminLearningModule[];
    modules: AdminLearningModule[];
    errors: string[];
  }> => {
    const uid = options?.userId ?? cachedUserId;
    if (!options?.force && hasAutoSyncedInitialModules(uid)) {
      return {
        uploaded: [],
        modules: options?.existingModules ?? [],
        errors: [],
      };
    }

    if (initialModuleSyncPromise) {
      return initialModuleSyncPromise;
    }

    const runSync = async () => {
      await syncModulePricingFromServer();
      const existingRemote = normalizeAdminModulesList(
        await callApi<{ modules?: unknown[] }>('admin.modules.list', {}, { dedupe: true }).catch(
          () => ({ modules: [] }),
        ),
      );
      const missing = findMissingInitialModules(existingRemote);

      const uploaded: AdminLearningModule[] = [];
      const errors: string[] = [];

      const { DIFFERENTIAL_DIAGNOSIS_COURSE_MARKDOWN, DIFFERENTIAL_DIAGNOSIS_MODULE_ID } =
        await import('../utils/differentialDiagnosisCourseSeed');
      const { PRACTICAL_PHARMACY_COURSE_MARKDOWN, PRACTICAL_PHARMACY_MODULE_ID } =
        await import('../utils/practicalPharmacyCourseSeed');
      const { CLINICAL_COURSE_MARKDOWN_BY_ID } =
        await import('../utils/clinicalSystemsCoursesSeed');
      const { PHARMACOLOGY_COURSE_MARKDOWN_BY_ID } =
        await import('../utils/pharmacologyCoursesSeed');
      const seedMarkdownById: Record<string, string> = {
        [DIFFERENTIAL_DIAGNOSIS_MODULE_ID]: DIFFERENTIAL_DIAGNOSIS_COURSE_MARKDOWN,
        [PRACTICAL_PHARMACY_MODULE_ID]: PRACTICAL_PHARMACY_COURSE_MARKDOWN,
        ...CLINICAL_COURSE_MARKDOWN_BY_ID,
        ...PHARMACOLOGY_COURSE_MARKDOWN_BY_ID,
      };

      for (const seed of missing) {
        try {
          // Ensure full verbatim local record & pricing override exist immediately
          saveLocalModuleRecord(seed);
          await pushModulePricingToServer({
            moduleId: seed.id,
            title: seed.title,
            sourceFileName: seed.sourceFileName,
            isPaid: Boolean(seed.isPaid),
            creditCost: seed.creditCost ?? 0,
            difficulty: seed.difficulty ?? 'hard',
          });
          const res = await callApi<{ module?: unknown }>('admin.modules.upload', {
            rawMarkdown: seedMarkdownById[seed.id] ?? DIFFERENTIAL_DIAGNOSIS_COURSE_MARKDOWN,
            fileName: seed.sourceFileName,
            source_file_name: seed.sourceFileName,
            titleOverride: seed.title,
            sortOrder: seed.sortOrder,
            sort_order: seed.sortOrder,
            isPublished: true,
            is_published: true,
            difficulty: seed.difficulty,
            isPaid: seed.isPaid,
            is_paid: seed.isPaid,
            creditCost: seed.creditCost,
            credit_cost: seed.creditCost,
            preserveVerbatim: true,
            topics: seed.topics,
            quizQuestions: seed.quizQuestions,
          });
          const normalized = normalizeAdminModule(res.module ?? res);
          if (normalized.id) {
            const override = setModulePricingOverride(normalized.id, {
              isPaid: Boolean(seed.isPaid),
              creditCost: seed.creditCost,
              difficulty: seed.difficulty,
              title: seed.title,
              sourceFileName: seed.sourceFileName,
            });
            await pushModulePricingToServer({
              moduleId: normalized.id,
              title: seed.title,
              sourceFileName: seed.sourceFileName,
              isPaid: override.isPaid,
              creditCost: override.creditCost,
              difficulty: override.difficulty,
              updatedAt: override.updatedAt,
            });
          }
          uploaded.push({ ...seed, id: normalized.id || seed.id });
        } catch (err) {
          errors.push(
            `${seed.title}: ${err instanceof Error ? err.message : 'Upload failed'}`,
          );
        }
      }

      invalidateModuleCaches();
      markAutoSyncedInitialModules(uid);
      const latest = await medPilotApi.adminListModules().catch(() => ({
        modules: options?.existingModules ?? readAllLocalModules(),
      }));

      return { uploaded, modules: latest.modules, errors };
    };

    initialModuleSyncPromise = runSync().finally(() => {
      initialModuleSyncPromise = null;
    });

    return initialModuleSyncPromise;
  },

  // Admin Practice Tests (synced with backend admin.tests.* endpoints)
  adminListTests: async (): Promise<{ tests: AdminPracticeTest[] }> => {
    const res = await callApi<unknown>('admin.tests.list', {}, { dedupe: true });
    return { tests: normalizeAdminPracticeTestsList(res) };
  },

  adminUploadTest: async (payload: {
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
  }): Promise<{ test: AdminPracticeTest }> => {
    const difficulty = payload.difficulty ?? 'medium';
    const isPaid = Boolean(payload.isPaid);
    const isTimed = Boolean(payload.isTimed);
    const timeLimitMinutes = isTimed ? payload.timeLimitMinutes ?? 30 : null;
    const creditCost = resolveEffectiveTestCreditCost({
      isPaid,
      explicitCreditCost: payload.creditCost,
      questionCount: payload.questions.length,
      difficulty,
    });

    const isPublished = payload.isPublished ?? true;
    const body: Record<string, unknown> = {
      title: payload.title,
      description: payload.description ?? '',
      sourceFileName: payload.sourceFileName ?? null,
      difficulty,
      isPaid,
      creditCost,
      isTimed,
      timeLimitMinutes,
      isPublished,
      questions: payload.questions,
    };

    let res: { test?: unknown };
    try {
      res = await callApi<{ test?: unknown }>('admin.tests.upload', body);
    } catch (err) {
      if (err instanceof MedPilotApiError && err.code === 'UNKNOWN_ACTION') {
        res = await callApi<{ test?: unknown }>('admin.tests.create', body);
      } else {
        throw err;
      }
    }
    const rawRecord = res.test ?? res;
    let normalized = normalizeAdminPracticeTest(rawRecord);
    if (!normalized.id) {
      throw new Error(
        `Backend did not return a valid test ID when saving "${payload.title}".`,
      );
    }

    const needsMetadataSync = inspectRawUploadedTestSyncNeed(rawRecord, {
      difficulty,
      isPaid,
      creditCost,
      isTimed,
      isPublished,
    });

    if (needsMetadataSync) {
      try {
        const updated = await medPilotApi.adminUpdateTest({
          testId: normalized.id,
          difficulty,
          isPaid,
          creditCost,
          isTimed,
          timeLimitMinutes,
          isPublished,
        });
        normalized = {
          ...normalized,
          ...updated.test,
          ...(updated.test.questions.length === 0 && normalized.questions.length > 0
            ? {
                questions: normalized.questions,
                questionCount: normalized.questionCount,
              }
            : {}),
        };
      } catch (updateErr) {
        const rawRec =
          rawRecord && typeof rawRecord === 'object'
            ? (rawRecord as Record<string, unknown>)
            : null;
        const explicitDraftFlag = rawRec?.isPublished === false || rawRec?.is_published === false;
        if (isPublished && explicitDraftFlag) {
          throw updateErr;
        }
        // Keep uploaded record if optional follow-up metadata update is unsupported
      }
    }
    return { test: normalized };
  },

  adminUpdateTest: async (payload: {
    testId: string;
    title?: string;
    description?: string;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
    isTimed?: boolean;
    timeLimitMinutes?: number | null;
    isPublished?: boolean;
    questions?: AdminPracticeTestQuestion[];
  }): Promise<{ test: AdminPracticeTest }> => {
    const body: Record<string, unknown> = {
      testId: payload.testId,
    };
    if (payload.title !== undefined) body.title = payload.title;
    if (payload.description !== undefined) body.description = payload.description;
    if (payload.difficulty !== undefined) body.difficulty = payload.difficulty;
    if (payload.isPaid !== undefined) body.isPaid = payload.isPaid;
    if (payload.creditCost !== undefined) body.creditCost = payload.creditCost;
    if (payload.isTimed !== undefined) body.isTimed = payload.isTimed;
    if (payload.timeLimitMinutes !== undefined) body.timeLimitMinutes = payload.timeLimitMinutes;
    if (payload.isPublished !== undefined) body.isPublished = payload.isPublished;
    if (payload.questions !== undefined) body.questions = payload.questions;

    const res = await callApi<{ test?: unknown }>('admin.tests.update', body);
    return { test: normalizeAdminPracticeTest(res.test ?? res) };
  },

  adminDeleteTest: async (testId: string): Promise<{ deleted: boolean; testId: string }> => {
    const res = await callApi<{ deleted?: boolean; testId?: string }>('admin.tests.delete', {
      testId,
    });
    return {
      deleted: res.deleted !== false,
      testId: String(res.testId ?? testId),
    };
  },

  adminRestoreA4Test: async (): Promise<{ test: AdminPracticeTest }> => {
    const a4 = createSeededA4PracticeTest();
    return medPilotApi.adminUploadTest({
      title: a4.title,
      description: a4.description,
      sourceFileName: a4.sourceFileName,
      difficulty: a4.difficulty,
      isPaid: a4.isPaid,
      isTimed: a4.isTimed,
      timeLimitMinutes: a4.timeLimitMinutes,
      isPublished: true,
      questions: a4.questions,
    });
  },

  syncInitialPracticePapers: async (options?: {
    force?: boolean;
    userId?: string | null;
    existingTests?: AdminPracticeTest[];
  }): Promise<{
    uploaded: AdminPracticeTest[];
    tests: AdminPracticeTest[];
    errors: string[];
  }> => {
    const uid = options?.userId ?? cachedUserId;
    if (!options?.force && hasAutoSyncedInitialPapers(uid)) {
      return {
        uploaded: [],
        tests: options?.existingTests ?? [],
        errors: [],
      };
    }

    if (initialPaperSyncPromise) {
      return initialPaperSyncPromise;
    }

    const runSync = async () => {
      const existing =
        options?.existingTests ?? (await medPilotApi.adminListTests()).tests;
      const missing = findMissingInitialPapers(existing);
      const outdated = findOutdatedComprehensivePapers(existing);

      if (missing.length === 0 && outdated.length === 0) {
        markAutoSyncedInitialPapers(uid);
        return { uploaded: [], tests: existing, errors: [] };
      }

      const uploaded: AdminPracticeTest[] = [];
      const errors: string[] = [];

      for (const { seed } of missing) {
        try {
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
          uploaded.push(res.test);
        } catch (err) {
          errors.push(
            `${seed.title}: ${err instanceof Error ? err.message : 'Upload failed'}`,
          );
        }
      }

      for (const { existing: oldTest, descriptor: { seed } } of outdated) {
        try {
          const res = await medPilotApi.adminUpdateTest({
            testId: oldTest.id,
            title: seed.title,
            description: seed.description,
            difficulty: seed.difficulty,
            isPaid: seed.isPaid,
            creditCost: seed.creditCost,
            isTimed: seed.isTimed,
            timeLimitMinutes: seed.timeLimitMinutes,
            isPublished: true,
            questions: seed.questions,
          });
          uploaded.push(res.test);
        } catch (err) {
          errors.push(
            `${seed.title}: ${err instanceof Error ? err.message : 'Update failed'}`,
          );
        }
      }

      let latestTests = existing;
      try {
        const refreshed = await medPilotApi.adminListTests();
        if (refreshed.tests.length > 0 || uploaded.length > 0) {
          latestTests = refreshed.tests;
        }
      } catch {
        latestTests = [...uploaded, ...existing];
      }

      if (errors.length === 0) {
        markAutoSyncedInitialPapers(uid);
      }

      return { uploaded, tests: latestTests, errors };
    };

    initialPaperSyncPromise = runSync().finally(() => {
      initialPaperSyncPromise = null;
    });

    return initialPaperSyncPromise;
  },

  generateTestAnswers: async (
    questions: Array<{ id: string; question: string; options: string[] }>,
  ): Promise<{
    answers: Array<{ questionId: string; correctIndex: number; explanation: string }>;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Administrator authentication is required to generate test answers.');
    }
    const res = await fetch('/api/ai/generate-test-answers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ questions }),
    });

    let body: {
      answers?: Array<{ questionId: string; correctIndex: number; explanation: string }>;
      error?: string;
    } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      body = {};
    }

    if (!res.ok) {
      throw new Error(
        body.error || `AI answer generation failed (HTTP ${res.status}).`,
      );
    }

    return {
      answers: Array.isArray(body.answers) ? body.answers : [],
    };
  },

  generatePracticeTest: async (payload: {
    questionCount: number;
    difficulty: TestDifficulty;
    topicFocus?: string;
    inspirationSummary?: string;
    avoidTitles?: string[];
    avoidQuestionStems?: string[];
    variationSeed?: string;
  }): Promise<{
    title: string;
    description: string;
    questions: AdminPracticeTestQuestion[];
    selectedTopics?: string[];
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Administrator authentication is required to generate practice tests.');
    }
    const res = await fetch('/api/ai/generate-practice-test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    let body: {
      title?: string;
      description?: string;
      questions?: AdminPracticeTestQuestion[];
      selectedTopics?: string[];
      error?: string;
    } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      body = {};
    }

    if (!res.ok) {
      throw new Error(
        body.error || `AI practice test generation failed (HTTP ${res.status}).`,
      );
    }

    return {
      title: typeof body.title === 'string' ? body.title : '',
      description: typeof body.description === 'string' ? body.description : '',
      questions: Array.isArray(body.questions) ? body.questions : [],
      ...(Array.isArray(body.selectedTopics) ? { selectedTopics: body.selectedTopics } : {}),
    };
  },

  generateTestFromFirestoreModules: async (payload: {
    questionCount: number;
    difficulty: TestDifficulty;
    sampledLessons: Array<{
      id: string;
      moduleId: string;
      moduleTitle: string;
      topicTitle: string;
      subtopicTitle: string;
      content: string;
    }>;
    avoidTitles?: string[];
    avoidQuestionStems?: string[];
    variationSeed?: string;
  }): Promise<{
    title: string;
    description: string;
    questions: AdminPracticeTestQuestion[];
    selectedModules: string[];
    sampledLessonIds: string[];
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Administrator authentication is required to generate module tests.');
    }
    const res = await fetch('/api/admin/tests/generate-from-modules', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    let body: {
      title?: string;
      description?: string;
      questions?: AdminPracticeTestQuestion[];
      selectedModules?: string[];
      sampledLessonIds?: string[];
      error?: string;
    } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      body = {};
    }

    if (!res.ok) {
      throw new Error(
        body.error || `Firestore module AI test generation failed (HTTP ${res.status}).`,
      );
    }

    return {
      title: typeof body.title === 'string' ? body.title : '',
      description: typeof body.description === 'string' ? body.description : '',
      questions: Array.isArray(body.questions) ? body.questions : [],
      selectedModules: Array.isArray(body.selectedModules) ? body.selectedModules : [],
      sampledLessonIds: Array.isArray(body.sampledLessonIds) ? body.sampledLessonIds : [],
    };
  },

  adminGetCasePoolStatus: async (): Promise<{
    totalPoolCount: number;
    coveredCatalogCount: number;
    catalogTotalCount: number;
    cases: ClinicalCaseRecord[];
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Administrator authentication required.');
    }
    const res = await fetch('/api/admin/cases', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const body = (await parseLocalApiJson<{
      totalPoolCount?: number;
      coveredCatalogCount?: number;
      catalogTotalCount?: number;
      cases?: ClinicalCaseRecord[];
      error?: string;
    }>(res)) ?? {};
    if (!res.ok) {
      throw new Error(body.error || `Unable to load Case Pool status (HTTP ${res.status}).`);
    }
    return {
      totalPoolCount: Number(body.totalPoolCount) || 0,
      coveredCatalogCount: Number(body.coveredCatalogCount) || 0,
      catalogTotalCount: Number(body.catalogTotalCount) || 101,
      cases: Array.isArray(body.cases) ? body.cases : [],
    };
  },

  adminGeneratePoolCases: async (payload?: {
    count?: number;
    topic?: string;
    difficulty?: CaseDifficulty;
  }): Promise<{
    case?: ClinicalCaseRecord;
    cases: ClinicalCaseRecord[];
    totalPoolCount: number;
    coveredCatalogCount: number;
    catalogTotalCount: number;
  }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Administrator authentication required.');
    }
    const res = await fetch('/api/admin/cases/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        count: payload?.count ?? 1,
        difficulty: payload?.difficulty ?? 'medium',
        ...(payload?.topic?.trim() ? { topic: payload.topic.trim() } : {}),
      }),
    });
    const body = (await parseLocalApiJson<{
      case?: ClinicalCaseRecord;
      cases?: ClinicalCaseRecord[];
      totalPoolCount?: number;
      coveredCatalogCount?: number;
      catalogTotalCount?: number;
      error?: string;
    }>(res)) ?? {};
    if (!res.ok) {
      throw new Error(body.error || `Unable to generate case study (HTTP ${res.status}).`);
    }
    return {
      ...(body.case ? { case: body.case } : {}),
      cases: Array.isArray(body.cases) ? body.cases : body.case ? [body.case] : [],
      totalPoolCount: Number(body.totalPoolCount) || 0,
      coveredCatalogCount: Number(body.coveredCatalogCount) || 0,
      catalogTotalCount: Number(body.catalogTotalCount) || 101,
    };
  },

  // Lovable Backend Native Shared Pool AI Generation (Section 12 SSE + Pool Management)
  adminGeneratePoolCaseSse: (
    payload: { difficulty?: CaseDifficulty },
    handlers: AdminPoolGenerationStreamHandlers = {},
  ) =>
    streamAdminPoolGeneration(
      'admin.cases.generate',
      { difficulty: payload.difficulty ?? 'medium' },
      handlers,
    ),

  adminGeneratePoolTestSse: (
    payload: {
      generationMode?: TestGenerationMode;
      topic?: string;
      difficulty?: TestDifficulty;
      questionCount?: number;
      isPaid?: boolean;
      isTimed?: boolean;
      timeLimitMinutes?: number;
    },
    handlers: AdminPoolGenerationStreamHandlers = {},
  ) =>
    streamAdminPoolGeneration(
      'admin.tests.generate',
      buildAdminTestGeneratePayload(payload),
      handlers,
    ),

  adminListGenerationTopics: async (): Promise<AdminGenerationTopicsResponse> => {
    const res = await callApi<unknown>('admin.generation.topics', {}, { dedupe: true });
    return normalizeAdminGenerationTopics(res);
  },

  adminListGenerationJobs: async (
    limit = 20,
    offset = 0,
  ): Promise<{ jobs: AdminGenerationJob[] }> => {
    const res = await callApi<unknown>('admin.generation.jobs', { limit, offset });
    return { jobs: normalizeAdminGenerationJobsList(res) };
  },

  adminListCasePool: async (
    limit = 50,
    offset = 0,
  ): Promise<{ cases: AdminCasePoolItem[]; total: number }> => {
    const res = await callApi<unknown>('admin.cases.pool.list', { limit, offset });
    return normalizeAdminCasePoolList(res);
  },

  adminUpdateCasePool: async (
    poolCaseId: string,
    isPublished: boolean,
  ): Promise<{ case: AdminCasePoolItem }> => {
    const res = await callApi<{ case?: unknown }>('admin.cases.pool.update', {
      poolCaseId,
      isPublished,
    });
    return { case: normalizeAdminCasePoolItem(res.case ?? res) };
  },

  getCompletionAnalytics: async (payload: {
    activityType: CompletionActivityType;
    score: number;
    itemId?: string;
    schoolName?: string | null;
  }): Promise<CompletionAnalyticsResult> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new Error('Authentication required for completion analytics.');
    }
    const res = await fetch('/api/analytics/completion', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const body = (await parseLocalApiJson<{
      analytics?: CompletionAnalyticsResult;
      error?: string;
    }>(res)) ?? {};
    if (!res.ok || !body.analytics) {
      throw new Error(body.error || 'Unable to compute completion analytics.');
    }
    return body.analytics;
  },

  publishReleaseNotice: async (
    payload: CreateReleaseNoticeInput,
  ): Promise<{ ok: boolean; created: boolean; notice: ReleaseNoticeRecord | null }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      return { ok: false, created: false, notice: null };
    }
    const res = await fetch('/api/admin/release-notices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const body = (await parseLocalApiJson<{
      ok?: boolean;
      created?: boolean;
      notice?: unknown;
    }>(res)) ?? {};
    if (!res.ok) {
      return { ok: false, created: false, notice: null };
    }
    return {
      ok: Boolean(body.ok),
      created: Boolean(body.created),
      notice: normalizeReleaseNoticeRecord(body.notice),
    };
  },

  listPendingReleaseNotices: async (
    sinceIso?: string,
  ): Promise<{ notices: ReleaseNoticeRecord[]; serverTime: string }> => {
    const token = await resolveValidAccessToken(false);
    if (!token) {
      return { notices: [], serverTime: new Date().toISOString() };
    }
    const qs = sinceIso ? `?since=${encodeURIComponent(sinceIso)}` : '';
    const res = await fetch(`/api/release-notices/pending${qs}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const body = (await parseLocalApiJson<{
      notices?: unknown[];
      serverTime?: string;
    }>(res)) ?? {};
    if (!res.ok) {
      return { notices: [], serverTime: new Date().toISOString() };
    }
    const notices = (Array.isArray(body.notices) ? body.notices : [])
      .map((item) => normalizeReleaseNoticeRecord(item))
      .filter((item): item is ReleaseNoticeRecord => item !== null);
    return {
      notices,
      serverTime: typeof body.serverTime === 'string' ? body.serverTime : new Date().toISOString(),
    };
  },

  dismissReleaseNotice: async (noticeId: string): Promise<void> => {
    const cleanId = noticeId.trim();
    if (!cleanId) return;
    const token = await resolveValidAccessToken(false);
    if (!token) return;
    await fetch(`/api/release-notices/${encodeURIComponent(cleanId)}/dismiss`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    }).catch(() => undefined);
  },

  openReleaseNoticeStream: async (options: {
    sinceIso?: string;
    signal?: AbortSignal;
    onConnected?: (serverTime: string) => void;
    onNotice: (notice: ReleaseNoticeRecord) => void;
    onDisconnect?: (status?: number) => void;
  }): Promise<void> => {
    let token = await resolveValidAccessToken(false);
    if (!token) {
      options.onDisconnect?.(401);
      return;
    }

    const qs = options.sinceIso ? `?since=${encodeURIComponent(options.sinceIso)}` : '';
    const connectStream = async (bearer: string) =>
      fetch(`/api/release-notices/stream${qs}`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${bearer}`,
        },
        signal: options.signal,
      });

    let res = await connectStream(token);
    if (res.status === 401) {
      const refreshed = await resolveValidAccessToken(true);
      if (refreshed) {
        token = refreshed;
        res = await connectStream(token);
      }
    }

    if (!res.ok || !res.body) {
      options.onDisconnect?.(res.status);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseBuffer(buffer);
        buffer = parsed.remainder;

        for (const frame of parsed.events) {
          try {
            const payload = JSON.parse(frame.data) as Record<string, unknown>;
            if (frame.event === 'connected') {
              const serverTime =
                typeof payload.serverTime === 'string'
                  ? payload.serverTime
                  : new Date().toISOString();
              options.onConnected?.(serverTime);
            } else if (frame.event === 'release_notice') {
              const notice = normalizeReleaseNoticeRecord(payload.notice ?? payload);
              if (notice) {
                options.onNotice(notice);
              }
            }
          } catch {
            // Skip malformed SSE payload
          }
        }
      }
      options.onDisconnect?.(200);
    } catch (err) {
      if (options.signal?.aborted) return;
      throw err;
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Reader already released
      }
    }
  },
};
