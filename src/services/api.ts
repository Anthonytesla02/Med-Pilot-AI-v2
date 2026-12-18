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
  buildLocalModuleSummary,
  findMissingInitialModules,
  getModulePricingOverride,
  hasAutoSyncedInitialModules,
  markAutoSyncedInitialModules,
  mergeServerModulePricingOverrides,
  readAllLocalModules,
  setModulePricingOverride,
} from '../utils/modulesStore';
import { createSeededA4PracticeTest } from '../utils/a4PharmacyTestSeed';
import {
  normalizeAdminPracticeTest,
  normalizeAdminPracticeTestsList,
  normalizePracticeTestsList,
  normalizeTestHistoryList,
  normalizeTestPurchaseResponse,
} from '../utils/practiceTestNormalizer';
import {
  findMissingInitialPapers,
  findOutdatedComprehensivePapers,
  hasAutoSyncedInitialPapers,
  markAutoSyncedInitialPapers,
  getInitialPracticePaperSeeds,
} from '../utils/initialPapersSync';
import {
  PracticeTestPaymentRequiredError,
  getStoredAdminTestById,
  hydrateUserTestCompletionsFromHistory,
  listUserTestCompletions,
  markUserTestCompleted,
} from '../utils/practiceTestsStore';
import {
  applyServerReputationBucket,
  getUserReputationSummary,
  registerReputationAccessTokenProvider,
  registerReputationUserEmail,
  syncReputationFromServer,
  type UserReputationBucket,
} from '../utils/streakAndReputationStore';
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

let inMemorySession: AuthSession | null = null;

function purgeLegacyLocalSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem('medpilot-auth-session');
  } catch {
    // Ignore storage cleanup errors
  }
}

export function getMedPilotApiUrl(): string {
  const envUrl = (import.meta.env?.VITE_MEDPILOT_API_URL as string | undefined)?.trim();
  return buildMedPilotEndpointUrl(envUrl || DEFAULT_MEDPILOT_API_URL);
}

export function loadStoredSession(): AuthSession | null {
  return inMemorySession ? { ...inMemorySession } : null;
}

export function saveStoredSession(session: AuthSession | null): void {
  purgeLegacyLocalSessionStorage();
  if (!session || !session.accessToken || !session.refreshToken) {
    inMemorySession = null;
    return;
  }
  inMemorySession = {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt ?? 0,
    expiresIn: session.expiresIn ?? 3600,
  };
}

registerReputationAccessTokenProvider(() => inMemorySession?.accessToken ?? null);

export async function restoreSessionFromCookie(): Promise<AuthSession | null> {
  purgeLegacyLocalSessionStorage();
  if (inMemorySession?.accessToken) {
    return loadStoredSession();
  }
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await parseLocalApiJson<{
      success?: boolean;
      data?: { session?: AuthSession | null };
    }>(res)) ?? null;
    const restored = json?.data?.session;
    if (restored?.accessToken && restored?.refreshToken) {
      saveStoredSession(restored);
      return loadStoredSession();
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistExternalSessionCookie(session: AuthSession | null): Promise<void> {
  if (typeof fetch !== 'function') return;
  try {
    await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'MedPilotAI',
      },
      body: JSON.stringify({ session }),
    });
  } catch {
    // Non-fatal if cookie endpoint unavailable in unit-test environment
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
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'MedPilotAI',
        },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      const json = await res.json().catch(() => null);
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
  let accessToken = await resolveValidAccessToken(false);
  if (!accessToken) {
    throw new MedPilotApiError({
      message: 'Authentication required. Please sign in to continue.',
      status: 401,
      code: 'UNAUTHORIZED',
      isSessionExpired: true,
    });
  }

  const chatChargeKey = createIdempotencyKey();
  const sendChatRequest = (bearer: string) =>
    fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        Authorization: `Bearer ${bearer}`,
        'X-Idempotency-Key': chatChargeKey,
      },
      body: JSON.stringify({
        ...(payload.conversationId ? { conversationId: payload.conversationId } : {}),
        message: payload.message,
        idempotencyKey: chatChargeKey,
      }),
      signal: handlers.signal,
    });

  let response = await sendChatRequest(accessToken);

  if (response.status === 401) {
    const refreshed = await refreshCurrentSession();
    if (!refreshed?.accessToken) {
      saveStoredSession(null);
      onSessionExpiredHandler?.();
      throw new MedPilotApiError({
        message: 'Your session has expired. Please sign in again.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    accessToken = refreshed.accessToken;
    response = await sendChatRequest(accessToken);
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      code?: string;
    };
    throw new MedPilotApiError({
      message:
        errBody.error ||
        errBody.message ||
        (response.status === 402
          ? 'Insufficient credits. Sending a new chat message costs 1 credit.'
          : `Unable to complete AI chat request (HTTP ${response.status}).`),
      status: response.status,
      code:
        errBody.code ||
        (response.status === 402 ? 'INSUFFICIENT_CREDITS' : 'CHAT_ERROR'),
    });
  }

  const contentType = response.headers.get('content-type') || '';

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

    if (typeof envelope.data.credits?.balance === 'number') {
      cachedEffectiveCredits = envelope.data.credits.balance;
    }
    invalidateProfileAndCreditsCache();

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
          if (typeof creditsInfo.balance === 'number') {
            cachedEffectiveCredits = creditsInfo.balance;
          }
        }
        invalidateProfileAndCreditsCache();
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

const subtopicModuleIdMap = new Map<string, string>();

async function callLocalApiJson<T>(
  path: string,
  init: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {},
  retriedRefresh = false,
): Promise<T> {
  const requireAuth = init.requireAuth !== false;
  const token = requireAuth ? await resolveValidAccessToken(retriedRefresh) : null;
  if (requireAuth && !token) {
    throw new MedPilotApiError({
      message: 'Authentication required. Please sign in to continue.',
      status: 401,
      code: 'UNAUTHORIZED',
      isSessionExpired: true,
    });
  }

  const res = await fetch(path, {
    method: init.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    cache: 'no-store',
  });

  if (res.status === 401 && !retriedRefresh && requireAuth) {
    const refreshed = await refreshCurrentSession();
    if (refreshed?.accessToken) {
      return callLocalApiJson<T>(path, init, true);
    }
    saveStoredSession(null);
    onSessionExpiredHandler?.();
  }

  const parsed = await parseLocalApiJson<Record<string, unknown>>(res);
  if (!res.ok) {
    const code =
      typeof parsed?.code === 'string'
        ? parsed.code
        : res.status === 401
        ? 'UNAUTHORIZED'
        : res.status === 402
        ? 'PAYMENT_REQUIRED'
        : res.status === 403
        ? 'FORBIDDEN'
        : 'API_ERROR';
    const message =
      (typeof parsed?.error === 'string' && parsed.error) ||
      (typeof parsed?.message === 'string' && parsed.message) ||
      `Request failed (HTTP ${res.status}).`;
    throw new MedPilotApiError({
      message,
      status: res.status,
      code,
      isSessionExpired: res.status === 401,
      details: parsed ?? undefined,
    });
  }

  return (parsed ?? {}) as T;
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
  const data = await callLocalApiJson<{
    overrides?: Record<string, ModulePricingOverride>;
  }>(getModulePricingEndpointUrl(), {
    method: 'POST',
    body: input,
    requireAuth: true,
  });
  if (data?.overrides && typeof data.overrides === 'object') {
    mergeServerModulePricingOverrides(data.overrides);
    lastModulePricingSyncAt = Date.now();
  }
}

async function deleteModulePricingFromServer(moduleId: string): Promise<void> {
  if (typeof fetch !== 'function' || !moduleId.trim()) return;
  await callLocalApiJson<{ ok?: boolean }>(
    getModulePricingEndpointUrl(`/${encodeURIComponent(moduleId.trim())}`),
    {
      method: 'DELETE',
      requireAuth: true,
    },
  );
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
  const uid = userId ?? cachedUserId;
  if (!uid) return;
  if (!force && Date.now() - lastActivitySyncAt < 30_000) {
    return;
  }

  const existing = activitySyncInFlight.get(uid);
  if (existing && !force) {
    return existing;
  }

  const run = (async () => {
    try {
      await hydrateUserActivityFromServer(uid);
      lastActivitySyncAt = Date.now();
    } catch {
      // Best-effort server activity hydration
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
      credentials: 'same-origin',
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
      credentials: 'same-origin',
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

  signOut: async (): Promise<{ signedOut: boolean }> => {
    const token = inMemorySession?.accessToken || null;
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
    saveStoredSession(null);

    try {
      if (typeof fetch === 'function') {
        await fetch('/api/auth/signout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'MedPilotAI',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
      }
    } catch {
      // Ignore network signOut errors after local cleanup
    }
    return { signedOut: true };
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

    const syncedRemoteCredits =
      creditSnap.syncedAny && creditSnap.remoteCredits !== null
        ? creditSnap.remoteCredits
        : normalized.credits;
    const baseEffectiveCredits = computeEffectiveCreditBalance({
      remoteCredits: syncedRemoteCredits,
      verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
      serverSpentCredits: creditSnap.serverSpentCredits,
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

  claimDailyStreak: async (input: {
    userId?: string | null;
    email?: string | null;
    location: StreakCheckInLocation;
  }) => {
    const res = await callLocalApiJson<{
      ok?: boolean;
      alreadyClaimed: boolean;
      streakDay: number;
      meritsAwarded: number;
      milestoneBonus: number;
      reputationDelta: number;
      bucket?: UserReputationBucket;
      summary: ReputationSummary;
    }>('/api/reputation-streak/claim', {
      method: 'POST',
      body: { location: input.location },
      requireAuth: true,
    });
    if (res.bucket) {
      applyServerReputationBucket(
        input.userId ?? cachedUserId,
        res.bucket,
        input.email,
        new Date(),
      );
    }
    return {
      alreadyClaimed: Boolean(res.alreadyClaimed),
      streakDay: Number(res.streakDay ?? res.summary?.streak?.currentStreak ?? 1),
      meritsAwarded: Number(res.meritsAwarded) || 0,
      milestoneBonus: Number(res.milestoneBonus) || 0,
      reputationDelta: Number(res.reputationDelta) || 0,
      summary: res.summary,
    };
  },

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
      }) + creditSnap.creditDelta,
    );
    const balance = Math.max(
      0,
      computeEffectiveCreditBalance({
        remoteCredits: rawBalance,
        verifiedPurchasedCredits: creditSnap.verifiedPurchasedCredits,
        serverSpentCredits: creditSnap.serverSpentCredits,
      }) + creditSnap.creditDelta,
    );
    cachedEffectiveCredits = available;

    const remoteTx = Array.isArray(res.transactions) ? res.transactions : [];
    const serverTx = includeTransactions ? creditSnap.transactions : [];
    const mergedTx = [...serverTx, ...remoteTx]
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
    const res = await fetch('/api/cases/unlock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ caseId }),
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

  // Learning Modules (server-authoritative PostgreSQL endpoints with paywalls & grading)
  listModules: async (_userId?: string | null): Promise<{ modules: LearningModuleSummary[] }> => {
    const [, res] = await Promise.all([
      syncModulePricingFromServer().catch(() => undefined),
      callLocalApiJson<{ modules?: unknown[] }>('/api/modules/catalog', {
        method: 'GET',
        requireAuth: true,
      }),
    ]);

    const normalizedList = Array.isArray(res.modules)
      ? res.modules.map(normalizeModuleSummary).map((mod) => {
          const override = getModulePricingOverride({
            id: mod.id,
            title: mod.title,
            sourceFileName: mod.sourceFileName,
          });
          if (!override) return mod;
          const difficulty = override.difficulty ?? mod.difficulty ?? 'medium';
          const isPaid = override.isPaid;
          const creditCost = isPaid
            ? resolveEffectiveModuleCreditCost({
                isPaid: true,
                explicitCreditCost: override.creditCost ?? mod.creditCost,
                topicCount: mod.topicCount,
                subtopicCount: mod.subtopicCount,
                quizQuestionCount: mod.quizQuestionCount,
                difficulty,
              })
            : 0;
          return {
            ...mod,
            difficulty,
            isPaid,
            creditCost,
            isPurchased: !isPaid || creditCost <= 0 ? true : Boolean(mod.isPurchased),
          };
        })
      : [];

    remoteModuleSummariesCache.clear();
    for (const item of normalizedList) {
      remoteModuleSummariesCache.set(item.id, item);
    }

    return { modules: normalizedList };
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
    const unlockPath = `/api/modules/${encodeURIComponent(input.moduleId)}/unlock`;
    let raw: Record<string, unknown>;
    try {
      raw = await callLocalApiJson<Record<string, unknown>>(unlockPath, {
        method: 'POST',
        body: {},
        requireAuth: true,
      });
    } catch (err) {
      const isCreditErr = err instanceof MedPilotApiError && err.status === 402;
      if (isCreditErr && typeof fetch === 'function') {
        const synced = await medPilotApi.syncSelarUpstream().catch(() => null);
        if (synced && synced.syncedCount > 0) {
          raw = await callLocalApiJson<Record<string, unknown>>(unlockPath, {
            method: 'POST',
            body: {},
            requireAuth: true,
          });
        } else {
          invalidateProfileAndCreditsCache();
          throw err;
        }
      } else {
        throw err;
      }
    }

    const normalized = normalizeModulePurchaseResponse(raw);
    if (normalized.remainingCredits !== undefined) {
      cachedEffectiveCredits = normalized.remainingCredits;
    }
    invalidateProfileAndCreditsCache();

    const cached = remoteModuleSummariesCache.get(input.moduleId);
    const updated: LearningModuleSummary = {
      ...(cached ?? {
        id: input.moduleId,
        title: 'Paid Learning Module',
        description: '',
        isPaid: true,
        isPurchased: true,
        creditCost: 1,
        subtopicCount: 0,
        completedSubtopics: 0,
        completionPercent: 0,
        quizQuestionCount: 0,
      }),
      ...(normalized.module ?? {}),
      isPurchased: true,
    };
    remoteModuleSummariesCache.set(input.moduleId, updated);

    return {
      module: updated,
      alreadyPurchased: normalized.alreadyPurchased,
      creditsSpent: normalized.creditsSpent,
      remainingCredits: normalized.remainingCredits ?? cachedEffectiveCredits ?? 0,
    };
  },

  getModuleDetail: async (
    moduleId: string,
    userId?: string | null,
  ): Promise<LearningModuleDetailResponse> => {
    const uid = userId ?? cachedUserId;
    try {
      const raw = await callLocalApiJson<unknown>(
        `/api/modules/${encodeURIComponent(moduleId)}/content`,
        { method: 'GET', requireAuth: true },
      );
      const normalized = normalizeModuleDetail(raw);
      for (const topic of normalized.topics) {
        for (const sub of topic.subtopics) {
          subtopicModuleIdMap.set(sub.id, normalized.module.id || moduleId);
        }
      }
      return normalized;
    } catch (err) {
      if (err instanceof MedPilotApiError && err.status === 402) {
        let summary = remoteModuleSummariesCache.get(moduleId);
        if (!summary) {
          const listRes = await medPilotApi.listModules(uid).catch(() => null);
          summary = listRes?.modules.find((m) => m.id === moduleId);
        }
        const detailsObj =
          err.details && typeof err.details === 'object'
            ? (err.details as Record<string, unknown>)
            : null;
        const requiredCredits = Number(detailsObj?.requiredCredits ?? summary?.creditCost ?? 1) || 1;
        const lockedSummary: LearningModuleSummary = summary ?? {
          id: moduleId,
          title: 'Paid Learning Module',
          description: '',
          isPaid: true,
          isPurchased: false,
          creditCost: requiredCredits,
          subtopicCount: 0,
          completedSubtopics: 0,
          completionPercent: 0,
          quizQuestionCount: 0,
        };
        throw new ModulePaymentRequiredError(lockedSummary, requiredCredits);
      }
      throw err;
    }
  },

  completeSubtopic: async (subtopicId: string, completed = true, _userId?: string | null) => {
    const resolvedModuleId = subtopicModuleIdMap.get(subtopicId) || 'auto';
    const res = await callLocalApiJson<{
      progress: {
        completedTopics?: number;
        topicCount?: number;
        completedSubtopics: number;
        subtopicCount: number;
        completionPercent: number;
      };
    }>(`/api/modules/${encodeURIComponent(resolvedModuleId)}/subtopic-complete`, {
      method: 'POST',
      body: { subtopicId, completed },
      requireAuth: true,
    });

    if (resolvedModuleId !== 'auto' && res.progress) {
      const existingSummary = remoteModuleSummariesCache.get(resolvedModuleId);
      if (existingSummary) {
        remoteModuleSummariesCache.set(resolvedModuleId, {
          ...existingSummary,
          completedSubtopics: res.progress.completedSubtopics,
          subtopicCount: res.progress.subtopicCount,
          completionPercent: res.progress.completionPercent,
        });
      }
    }

    return res;
  },

  getModuleQuiz: async (
    moduleId: string,
    userId?: string | null,
  ): Promise<{ questions: ModuleQuizQuestion[] }> => {
    const uid = userId ?? cachedUserId;
    try {
      const raw = await callLocalApiJson<unknown>(
        `/api/modules/${encodeURIComponent(moduleId)}/quiz`,
        { method: 'GET', requireAuth: true },
      );
      return {
        questions: normalizeModuleQuizQuestions(raw),
      };
    } catch (err) {
      if (err instanceof MedPilotApiError && err.status === 402) {
        let summary = remoteModuleSummariesCache.get(moduleId);
        if (!summary) {
          const listRes = await medPilotApi.listModules(uid).catch(() => null);
          summary = listRes?.modules.find((m) => m.id === moduleId);
        }
        const detailsObj =
          err.details && typeof err.details === 'object'
            ? (err.details as Record<string, unknown>)
            : null;
        const requiredCredits = Number(detailsObj?.requiredCredits ?? summary?.creditCost ?? 1) || 1;
        const lockedSummary: LearningModuleSummary = summary ?? {
          id: moduleId,
          title: 'Paid Learning Module',
          description: '',
          isPaid: true,
          isPurchased: false,
          creditCost: requiredCredits,
          subtopicCount: 0,
          completedSubtopics: 0,
          completionPercent: 0,
          quizQuestionCount: 0,
        };
        throw new ModulePaymentRequiredError(lockedSummary, requiredCredits);
      }
      throw err;
    }
  },

  submitModuleQuiz: async (
    moduleId: string,
    answers: Array<{ questionId: string; selectedIndex: number | null }>,
    _userId?: string | null,
  ) => {
    const res = await callLocalApiJson<{
      score: number;
      passed: boolean;
      results: ModuleQuizResultItem[];
      attemptNumber?: number;
    }>(`/api/modules/${encodeURIComponent(moduleId)}/quiz/submit`, {
      method: 'POST',
      body: { answers },
      requireAuth: true,
    });

    if (answers.length > 1) {
      const cachedSummary = remoteModuleSummariesCache.get(moduleId);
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
    }

    return res;
  },

  // Practice Tests (server-authoritative PostgreSQL endpoints with paywalls & grading)
  listTests: async (_userId?: string | null): Promise<{ tests: PracticeTestSummary[] }> => {
    const res = await callLocalApiJson<{ tests?: unknown[] }>('/api/tests/catalog', {
      method: 'GET',
      requireAuth: true,
    });
    const tests = normalizePracticeTestsList(res);
    remoteTestSummariesCache.clear();
    for (const item of tests) {
      remoteTestSummariesCache.set(item.id, item);
    }
    return { tests };
  },

  getTestAccessSummary: (testId: string): PracticeTestSummary | null => {
    return remoteTestSummariesCache.get(testId) ?? null;
  },

  purchaseTest: async (input: {
    testId: string;
    userId?: string | null;
    availableCredits?: number;
  }) => {
    const unlockPath = `/api/tests/${encodeURIComponent(input.testId)}/unlock`;
    let raw: Record<string, unknown>;
    try {
      raw = await callLocalApiJson<Record<string, unknown>>(unlockPath, {
        method: 'POST',
        body: {},
        requireAuth: true,
      });
    } catch (err) {
      const isCreditErr = err instanceof MedPilotApiError && err.status === 402;
      if (isCreditErr && typeof fetch === 'function') {
        const synced = await medPilotApi.syncSelarUpstream().catch(() => null);
        if (synced && synced.syncedCount > 0) {
          raw = await callLocalApiJson<Record<string, unknown>>(unlockPath, {
            method: 'POST',
            body: {},
            requireAuth: true,
          });
        } else {
          invalidateProfileAndCreditsCache();
          if (synced && synced.unsyncedPurchasedCredits > 0) {
            throw new MedPilotApiError({
              status: 402,
              code: 'CREDIT_SYNC_PENDING',
              message: `${err.message} (${synced.unsyncedPurchasedCredits} local Selar credits pending sync.)`,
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
    invalidateProfileAndCreditsCache();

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

    return {
      test: updatedTest,
      alreadyPurchased: normalized.alreadyPurchased,
      creditsSpent: normalized.creditsSpent,
      remainingCredits: normalized.remainingCredits ?? cachedEffectiveCredits ?? 0,
    };
  },

  startTestAttempt: async (testId: string, userId?: string | null): Promise<PracticeTestAttemptStart> => {
    const uid = userId ?? cachedUserId;
    try {
      const raw = await callLocalApiJson<{
        attemptId: string;
        testId: string;
        title: string;
        isTimed: boolean;
        timeLimitMinutes: number | null;
        difficulty: TestDifficulty;
        isPaid: boolean;
        questionCount: number;
        startedAt: string;
        expiresAt: string | null;
        questions: Array<{ id: string; question: string; options: string[] }>;
      }>(`/api/tests/${encodeURIComponent(testId)}/start`, {
        method: 'POST',
        body: {},
        requireAuth: true,
      });

      const cachedSummary = remoteTestSummariesCache.get(testId);
      const testSummary: PracticeTestSummary = {
        ...(cachedSummary ?? {}),
        id: raw.testId || testId,
        title: raw.title || cachedSummary?.title || 'Practice Test',
        is_timed: Boolean(raw.isTimed),
        time_limit_minutes: raw.timeLimitMinutes ?? null,
        difficulty: raw.difficulty ?? cachedSummary?.difficulty ?? 'medium',
        isPaid: Boolean(raw.isPaid),
        isPurchased: true,
        questionCount: raw.questionCount ?? raw.questions?.length ?? 0,
      };

      persistAttemptMeta(raw.attemptId, {
        testId: testSummary.id,
        testTitle: testSummary.title,
        isPaid: Boolean(testSummary.isPaid),
        difficulty: (testSummary.difficulty || 'medium') as TestDifficulty,
        questionCount: testSummary.questionCount,
        userId: uid,
      });

      return {
        attemptId: raw.attemptId,
        test: testSummary,
        startedAt: raw.startedAt,
        expiresAt: raw.expiresAt ?? null,
        questions: Array.isArray(raw.questions) ? raw.questions : [],
      };
    } catch (err) {
      if (err instanceof MedPilotApiError && err.status === 402) {
        let summary = remoteTestSummariesCache.get(testId);
        if (!summary) {
          const listRes = await medPilotApi.listTests(uid).catch(() => null);
          summary = listRes?.tests.find((t) => t.id === testId);
        }
        const detailsObj =
          err.details && typeof err.details === 'object'
            ? (err.details as Record<string, unknown>)
            : null;
        const fallbackSummary: PracticeTestSummary = summary ?? {
          id: testId,
          title: 'Paid Practice Test',
          isPaid: true,
          isPurchased: false,
          creditCost: Number(detailsObj?.requiredCredits ?? 1) || 1,
          questionCount: 0,
        };
        const creditCost =
          Number(detailsObj?.requiredCredits ?? 0) ||
          fallbackSummary.creditCost ||
          resolveEffectiveTestCreditCost({
            isPaid: true,
            questionCount: Math.max(1, fallbackSummary.questionCount),
            difficulty: fallbackSummary.difficulty,
          });

        throw new PracticeTestPaymentRequiredError(fallbackSummary, creditCost);
      }
      throw err;
    }
  },

  checkTestQuestion: async (
    attemptId: string,
    questionId: string,
    selectedIndex: number,
  ): Promise<{
    questionId: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation?: string;
  }> => {
    return callLocalApiJson<{
      questionId: string;
      selectedIndex: number;
      correctIndex: number;
      isCorrect: boolean;
      explanation?: string;
    }>(`/api/tests/attempts/${encodeURIComponent(attemptId)}/check-question`, {
      method: 'POST',
      body: { questionId, selectedIndex },
      requireAuth: true,
    });
  },

  submitTestAttempt: async (
    attemptId: string,
    answers: Array<{ questionId: string; selectedIndex: number | null }>,
  ): Promise<PracticeTestSubmitResponse> => {
    const meta = readAttemptMeta(attemptId);
    const timeTakenFallback =
      meta?.startedAtMs ? Math.max(0, Math.round((Date.now() - meta.startedAtMs) / 1000)) : undefined;

    const raw = await callLocalApiJson<{
      attempt: {
        id: string;
        testId: string;
        testTitle: string;
        score: number;
        correctCount: number;
        totalQuestions: number;
        timeExpired: boolean;
        submittedAt: string;
      };
      results: Array<{
        questionId: string;
        correctIndex: number;
        isCorrect: boolean;
        explanation?: string;
      }>;
      summary: {
        percentage: number;
        correctCount: number;
        totalQuestions: number;
        timeExpired: boolean;
      };
      rewardsEarned?: PracticeTestSubmitResponse['rewardsEarned'];
    }>(`/api/tests/attempts/${encodeURIComponent(attemptId)}/submit`, {
      method: 'POST',
      body: {
        answers,
        ...(timeTakenFallback !== undefined ? { timeTakenSeconds: timeTakenFallback } : {}),
      },
      requireAuth: true,
    });

    const effectiveUid = meta?.userId ?? cachedUserId;
    const resolvedTestId = raw.attempt?.testId || meta?.testId || '';
    const resolvedTestTitle = raw.attempt?.testTitle || meta?.testTitle || 'Practice Test';
    const score = raw.summary?.percentage ?? raw.attempt?.score ?? 0;
    const correct = raw.summary?.correctCount ?? raw.attempt?.correctCount ?? 0;
    const total = raw.summary?.totalQuestions ?? raw.attempt?.totalQuestions ?? answers.length;

    if (resolvedTestId) {
      markUserTestCompleted({
        userId: effectiveUid,
        testId: resolvedTestId,
        score,
      });
      const prev = remoteTestSummariesCache.get(resolvedTestId);
      remoteTestSummariesCache.set(resolvedTestId, {
        ...(prev ?? {
          id: resolvedTestId,
          title: resolvedTestTitle,
          questionCount: total,
        }),
        attempts: Math.max((prev?.attempts ?? 0) + 1, 1),
        bestScore: Math.max(prev?.bestScore ?? 0, score),
        lastScore: score,
        isCompleted: true,
        completedAt: raw.attempt?.submittedAt || new Date().toISOString(),
      });
    }
    clearAttemptMeta(attemptId);

    if (effectiveUid) {
      void syncReputationFromServer({ userId: effectiveUid }).catch(() => undefined);
    }

    return {
      total,
      correct,
      score,
      ...(timeTakenFallback !== undefined ? { timeTakenSeconds: timeTakenFallback } : {}),
      timeExpired: Boolean(raw.summary?.timeExpired ?? raw.attempt?.timeExpired),
      ...(raw.rewardsEarned ? { rewardsEarned: raw.rewardsEarned } : {}),
      results: Array.isArray(raw.results) ? raw.results : [],
    };
  },

  listTestHistory: async (testId?: string, limit = 20) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (testId) qs.set('testId', testId);
    const res = await callLocalApiJson<{ attempts?: unknown[] }>(
      `/api/tests/history?${qs.toString()}`,
      { method: 'GET', requireAuth: true },
    );
    const history = normalizeTestHistoryList(res.attempts ?? res).slice(0, limit);
    const uid = cachedUserId;
    if (uid && history.length > 0) {
      hydrateUserTestCompletionsFromHistory(uid, history);
      if (!testId) {
        remoteTestHistoryCache.set(uid, history);
      }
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
    const token = await resolveValidAccessToken(false);
    if (!token) {
      throw new MedPilotApiError({
        message: 'Authentication required. Please sign in to continue.',
        status: 401,
        code: 'UNAUTHORIZED',
        isSessionExpired: true,
      });
    }
    const res = await fetch('/api/drugs/quiz/submit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ category, answers }),
    });
    const parsed = await parseLocalApiJson<unknown>(res);
    const envelope = parseApiJsonEnvelope<{ score: number; results: DrugQuizResultItem[] }>(
      res.status,
      parsed,
    );
    return envelope.data;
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
    const res = await callLocalApiJson<{ modules?: unknown[] }>('/api/admin/modules', {
      method: 'GET',
      requireAuth: true,
    });
    return {
      modules: normalizeAdminModulesList(res).sort(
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
    const parsed = parseMarkdownCourse(payload.rawMarkdown, {
      fileName: payload.fileName,
      titleOverride: payload.titleOverride,
      descriptionOverride: payload.descriptionOverride,
    });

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

    const res = await callLocalApiJson<{ module?: unknown }>('/api/admin/modules', {
      method: 'POST',
      body: {
        title: parsed.title || payload.titleOverride || 'Learning Module',
        description: parsed.description || payload.descriptionOverride || '',
        ...(payload.fileName ? { sourceFileName: payload.fileName } : {}),
        sortOrder: payload.sortOrder ?? 1,
        isPublished: payload.isPublished ?? true,
        difficulty,
        isPaid,
        creditCost,
        preserveVerbatim,
        topics: parsed.topics,
        quizQuestions: parsed.quizQuestions,
      },
      requireAuth: true,
    });

    const saved = normalizeAdminModule(res.module ?? res);
    await pushModulePricingToServer({
      moduleId: saved.id,
      title: saved.title,
      sourceFileName: saved.sourceFileName,
      isPaid: Boolean(saved.isPaid),
      creditCost: saved.creditCost ?? 0,
      difficulty: saved.difficulty ?? difficulty,
    });
    invalidateModuleCaches(saved.id);
    return { module: saved };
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

    const patchBody: Record<string, unknown> = {
      ...(payload.title !== undefined ? { title: payload.title } : {}),
      ...(payload.description !== undefined ? { description: payload.description } : {}),
      ...(payload.sourceFileName !== undefined ? { sourceFileName: payload.sourceFileName } : {}),
      ...(payload.sort_order !== undefined ? { sortOrder: payload.sort_order } : {}),
      ...(payload.is_published !== undefined ? { isPublished: payload.is_published } : {}),
      ...(payload.difficulty !== undefined ? { difficulty: resolvedDifficulty } : {}),
      ...(payload.isPaid !== undefined ? { isPaid: resolvedIsPaid } : {}),
      ...(payload.creditCost !== undefined || payload.isPaid !== undefined
        ? { creditCost: resolvedCost }
        : {}),
    };

    const res = await callLocalApiJson<{ module?: unknown }>(
      `/api/admin/modules/${encodeURIComponent(payload.moduleId)}`,
      {
        method: 'PATCH',
        body: patchBody,
        requireAuth: true,
      },
    );

    invalidateModuleCaches(payload.moduleId);
    const normalized = normalizeAdminModule(res.module ?? res);
    return { module: normalized };
  },

  adminDeleteModule: async (moduleId: string) => {
    const res = await callLocalApiJson<{ deleted?: boolean }>(
      `/api/admin/modules/${encodeURIComponent(moduleId)}`,
      { method: 'DELETE', requireAuth: true },
    );
    await deleteModulePricingFromServer(moduleId).catch(() => undefined);
    invalidateModuleCaches(moduleId);
    return { deleted: Boolean(res.deleted), moduleId };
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
      await syncModulePricingFromServer().catch(() => undefined);
      const existingRemote = (
        await medPilotApi.adminListModules().catch(() => ({ modules: [] as AdminLearningModule[] }))
      ).modules;
      const missing = findMissingInitialModules(existingRemote);

      const uploaded: AdminLearningModule[] = [];
      const errors: string[] = [];

      for (const seed of missing) {
        try {
          const res = await callLocalApiJson<{ module?: unknown }>('/api/admin/modules', {
            method: 'POST',
            body: {
              id: seed.id,
              title: seed.title,
              description: seed.description,
              sourceFileName: seed.sourceFileName,
              sortOrder: seed.sortOrder,
              isPublished: true,
              difficulty: seed.difficulty,
              isPaid: seed.isPaid,
              creditCost: seed.creditCost,
              preserveVerbatim: true,
              topics: seed.topics,
              quizQuestions: seed.quizQuestions,
            },
            requireAuth: true,
          });
          const normalized = normalizeAdminModule(res.module ?? res);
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
        modules: options?.existingModules ?? existingRemote,
      }));

      return { uploaded, modules: latest.modules, errors };
    };

    initialModuleSyncPromise = runSync().finally(() => {
      initialModuleSyncPromise = null;
    });

    return initialModuleSyncPromise;
  },

  // Admin Practice Tests (server-authoritative PostgreSQL endpoints)
  adminListTests: async (): Promise<{ tests: AdminPracticeTest[] }> => {
    const res = await callLocalApiJson<{ tests?: unknown[] }>('/api/admin/tests', {
      method: 'GET',
      requireAuth: true,
    });
    return { tests: normalizeAdminPracticeTestsList(res) };
  },

  adminUploadTest: async (payload: {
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
      ...(payload.id ? { id: payload.id } : {}),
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

    const res = await callLocalApiJson<{ test?: unknown }>('/api/admin/tests', {
      method: 'POST',
      body,
      requireAuth: true,
    });
    const normalized = normalizeAdminPracticeTest(res.test ?? res);
    if (!normalized.id) {
      throw new Error(
        `Backend did not return a valid test ID when saving "${payload.title}".`,
      );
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
    const body: Record<string, unknown> = {};
    if (payload.title !== undefined) body.title = payload.title;
    if (payload.description !== undefined) body.description = payload.description;
    if (payload.difficulty !== undefined) body.difficulty = payload.difficulty;
    if (payload.isPaid !== undefined) body.isPaid = payload.isPaid;
    if (payload.creditCost !== undefined) body.creditCost = payload.creditCost;
    if (payload.isTimed !== undefined) body.isTimed = payload.isTimed;
    if (payload.timeLimitMinutes !== undefined) body.timeLimitMinutes = payload.timeLimitMinutes;
    if (payload.isPublished !== undefined) body.isPublished = payload.isPublished;
    if (payload.questions !== undefined) body.questions = payload.questions;

    const res = await callLocalApiJson<{ test?: unknown }>(
      `/api/admin/tests/${encodeURIComponent(payload.testId)}`,
      {
        method: 'PATCH',
        body,
        requireAuth: true,
      },
    );
    return { test: normalizeAdminPracticeTest(res.test ?? res) };
  },

  adminDeleteTest: async (testId: string): Promise<{ deleted: boolean; testId: string }> => {
    const res = await callLocalApiJson<{ deleted?: boolean }>(
      `/api/admin/tests/${encodeURIComponent(testId)}`,
      { method: 'DELETE', requireAuth: true },
    );
    return {
      deleted: Boolean(res.deleted),
      testId,
    };
  },

  adminRestoreA4Test: async (): Promise<{ test: AdminPracticeTest }> => {
    const a4 = createSeededA4PracticeTest();
    return medPilotApi.adminUploadTest({
      id: a4.id,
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
