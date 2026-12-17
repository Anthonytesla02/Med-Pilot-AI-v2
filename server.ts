import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type { GoogleGenAI } from '@google/genai';
import {
  ensureUniqueTestTitle,
  parseJsonFromAiResponse,
  sanitizeAndDeduplicateGeneratedQuestions,
  type RawGeneratedQuestionCandidate,
} from './src/utils/aiTestGenerator.ts';
import {
  buildPharmacyCaseGenerationPrompt,
  buildPharmacyCaseGradingPrompt,
  LOCAL_PHARMACY_CASE_ID_PREFIX,
} from './src/utils/pharmacyCasePrompt.ts';
import {
  gradePharmacyCaseAgainstAnswerKey,
  reconcileGenerousCaseGrading,
} from './src/utils/diagnosisFairness.ts';
import {
  isReputationBucketEmpty,
  mergeReputationBuckets,
  normalizeReputationBucket,
  type UserReputationBucket,
} from './src/utils/reputationSync.ts';
import {
  DEFAULT_CREDIT_COSTS,
  DEFAULT_CREDIT_PACKS,
  applyVerifiedSelarSettlement,
  buildSelarCheckoutUrl,
  computeUserVerifiedPurchasedCredits,
  convertSelarOrdersToTransactions,
  createEmptySelarStore,
  evaluateSelarSettlement,
  findConflictingSelarReceiptOwner,
  findMatchingPendingOrderForWebhook,
  findReusableSelarOrder,
  generateSelarClientReference,
  listAllSelarOrdersForAdmin,
  listUserSelarOrders,
  matchSelarPack,
  normalizeSelarReceiptId,
  normalizeSelarStore,
  parseSelarGmailReceipt,
  parseSelarWebhookPayload,
  resolveAuthoritativePack,
  resolveSelarEnvConfig,
  submitSelarReceiptClaim,
  tryClaimUnassignedVerifiedSelarOrder,
  verifySelarWebhookAuth,
  type PackCode,
  type SelarPaymentStoreState,
  type StoredSelarOrderRecord,
} from './src/utils/selarPayments.ts';
import {
  CASE_UNLOCK_CREDIT_COST,
  CHAT_MESSAGE_CREDIT_COST,
  buildSeededPoolCases,
  computeUserPoolStats,
  evaluateUserCaseVisibility,
  getLatestDailyDropBoundary,
  hasUserDrawnCase,
  normalizeCaseDifficultyValue,
  pickRandomUnsolvedCaseFromPool,
  sanitizePoolCaseForUser,
  shuffleCasesRandomly,
  type CasePoolStoreState,
  type PoolCaseEntry,
  type StoredPharmacyAnswerKey,
  type UserCaseVisibilityState,
} from './src/utils/casePoolEngine.ts';
import {
  applyCaseUnlockCharge,
  applyChatMessageCharge,
  computeEffectiveCreditBalance,
  computeUserServerSpentCredits,
  createEmptyCreditLedgerStore,
  listUserServerCreditTransactions,
  normalizeCreditLedgerStore,
  type CreditLedgerStoreState,
} from './src/utils/creditLedger.ts';
import {
  UPSTREAM_ADMIN_USERS_STRATEGIES,
  createEmptyAdminUsersStore,
  createEmptyUserActivityStore,
  extractUpstreamUserRecord,
  extractUpstreamUsersCollection,
  getUserProfileOverride,
  isUserDeletedInAdminStore,
  mergeAdminUserDirectory,
  mergeUserActivityBucket,
  normalizeAdminUsersStore,
  normalizeUserActivityStore,
  purgeDeletedUserAcrossStores,
  resolveUserEmailAcrossStores,
  sanitizeRolesList,
  shouldRetryNextAdminUsersStrategy,
  upsertKnownUserRecord,
  validateAdminPasswordReset,
  validateAdminUserPatch,
  type AdminUsersStoreState,
  type StoredAdminUserOverride,
  type UserActivityStoreState,
} from './src/utils/adminUsersStore.ts';
import {
  STG_ILLNESS_CATALOG,
  isDuplicatePoolCase,
  pickWeightedStgTopicsForTest,
  pickWeightedUnusedStgCondition,
  resolvePoolCaseConditionKeys,
} from './src/utils/stgConditionCatalog.ts';
import {
  buildParticipantRecordsFromStores,
  computeCompletionAnalytics,
  type CompletionActivityType,
} from './src/utils/completionAnalytics.ts';
import type { AdminPracticeTest } from './src/types/medpilot.ts';
import {
  buildComprehensiveAdminAnalytics,
  createEmptyAnalyticsLedgerStore,
  enrichAdminUsersWithComprehensiveAnalytics,
  hydrateAnalyticsLedgerFromPostHogEvents,
  normalizeAnalyticsLedgerStore,
  purgeUserFromAnalyticsLedger,
  recordAnalyticsEvent,
  type AnalyticsLedgerStoreState,
} from './src/utils/adminAnalyticsEngine.ts';
import {
  capturePostHogEvent,
  fetchPostHogAnalyticsSummary,
  getPostHogDeliveryStats,
  resolvePostHogConfig,
  verifyPostHogConnection,
} from './src/utils/posthogClient.ts';
import { resolveDirectSignUpOutcome } from './src/utils/authValidation.ts';
import {
  appendReleaseNotice,
  createEmptyReleaseNoticeStore,
  listPendingReleaseNoticesForUser,
  markReleaseNoticeDismissed,
  normalizeReleaseNoticeKind,
  normalizeReleaseNoticeStore,
  purgeUserFromReleaseNoticeStore,
  type CreateReleaseNoticeInput,
  type ReleaseNoticeRecord,
  type ReleaseNoticeStoreState,
} from './src/utils/releaseNotices.ts';
import type {
  AdminUserModuleProgress,
  AdminUserTestProgress,
  CaseDifficulty,
  ChatSourceCitation,
  ClinicalCaseGrading,
  ClinicalCaseRecord,
  SelarPaymentOrder,
} from './src/types/medpilot.ts';

function readCliArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    const val = process.argv[idx + 1]?.trim();
    if (val && !val.startsWith('--')) return val;
  }
  const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return prefixed ? prefixed.slice(flag.length + 1).trim() : undefined;
}

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const cliPort = readCliArgValue('--port');
const envPort = process.env.PORT;
const isAiStudioDevSandbox = fs.existsSync('/app/control-plane-api');
const isExplicitDevCommand = process.env.npm_lifecycle_event === 'dev';
const hasDistIndex = fs.existsSync(path.resolve(ROOT_DIR, 'dist', 'index.html'));
const isProductionMode =
  process.env.NODE_ENV === 'production' ||
  process.env.npm_lifecycle_event === 'start' ||
  (!isAiStudioDevSandbox && hasDistIndex && !isExplicitDevCommand);
const PORT =
  Number(
    cliPort ||
      (isProductionMode || !isAiStudioDevSandbox
        ? envPort
        : envPort && envPort !== '8080'
        ? envPort
        : undefined),
  ) || 3000;
const HOST = readCliArgValue('--host') || process.env.HOST || '0.0.0.0';
const ANSWER_BATCH_SIZE = 20;
const GENERATION_BATCH_SIZE = 10;
const MEDPILOT_UPSTREAM_API_URL = (
  process.env.VITE_MEDPILOT_API_URL ||
  'https://med-pilot-ai-v2.lovable.app/api/public/medpilot-api'
)
  .trim()
  .replace(/\/+$/, '');

interface IncomingAnswerRequestQuestion {
  id: string;
  question: string;
  options: string[];
}

interface GeneratedAnswerItem {
  questionId: string;
  correctIndex: number;
  explanation: string;
}

function hasConfiguredGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim());
}

let genAiSdkPromise: Promise<typeof import('@google/genai')> | null = null;
async function getGenAiSdk(): Promise<typeof import('@google/genai')> {
  if (!genAiSdkPromise) {
    genAiSdkPromise = import('@google/genai');
  }
  return genAiSdkPromise;
}

async function getGeminiClient(): Promise<GoogleGenAI> {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach a Gemini API key and try again.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const { GoogleGenAI: GoogleGenAICtor } = await getGenAiSdk();
  return new GoogleGenAICtor({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractUpstreamErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number' && rec.status >= 400 && rec.status < 600) {
      return rec.status;
    }
    if (typeof rec.code === 'number' && rec.code >= 400 && rec.code < 600) {
      return rec.code;
    }
  }
  return 500;
}

function formatGeminiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'AI generation failed.');
  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return 'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Gemini API rate limit reached. Please wait a moment and try again.';
  }
  return raw;
}

function formatLovableAiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Lovable AI generation failed.');
  if (/401|UNAUTHORIZED|Session expired/i.test(raw)) {
    return 'Your administrator session expired. Please sign in again to generate content with Lovable AI.';
  }
  if (/402|INSUFFICIENT_CREDITS/i.test(raw)) {
    return 'Lovable AI credit balance is insufficient for generation. Please top up credits and retry.';
  }
  if (/GEMINI_API_KEY/i.test(raw)) {
    return 'Unable to reach Lovable AI knowledge generator right now. Please try again.';
  }
  return raw;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateBatchAnswers(
  ai: GoogleGenAI,
  batch: IncomingAnswerRequestQuestion[],
): Promise<GeneratedAnswerItem[]> {
  const formattedQuestions = batch
    .map((q, idx) => {
      const optionLines = q.options.map((opt, optIdx) => `  ${optIdx}: ${opt}`).join('\n');
      return `Item ${idx + 1} (questionId: "${q.id}")\nQuestion: ${q.question}\nOptions:\n${optionLines}`;
    })
    .join('\n\n');

  const prompt = [
    'Select the single best answer (0-based correctIndex into each item\'s Options array) for every pharmacy / medical MCQ below.',
    'Write a crisp 1-2 sentence clinical, pharmaceutical calculation, or Ghana pharmacy law (Act 857 / Act 851 / Ghana STG) rationale.',
    'Return one JSON array entry per item, matching its exact questionId.',
    '',
    formattedQuestions,
  ].join('\n');

  const { ThinkingLevel, Type } = await getGenAiSdk();

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a senior clinical pharmacist and medical educator aligned with the Ghana Standard Treatment Guidelines (STG) and Ghana Health Professions Regulatory Bodies Act 857 / Public Health Act 851. Provide exact 0-based option indices and concise 1-2 sentence explanations.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: {
                  type: Type.STRING,
                  description: 'Exact questionId from the prompt item.',
                },
                correctIndex: {
                  type: Type.INTEGER,
                  description: '0-based index of the single best option in the options list.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Concise 1-2 sentence rationale explaining why the option is correct.',
                },
              },
              required: ['questionId', 'correctIndex', 'explanation'],
            },
          },
        },
      });

      const parsed = parseJsonFromAiResponse(response.text ?? '[]');
      if (!Array.isArray(parsed)) {
        throw new Error('AI response was not a JSON array.');
      }

      const byId = new Map<string, IncomingAnswerRequestQuestion>(batch.map((q) => [q.id, q]));
      const validated: GeneratedAnswerItem[] = [];

      for (const entry of parsed) {
        if (!entry || typeof entry !== 'object') continue;
        const row = entry as Record<string, unknown>;
        const qId = typeof row.questionId === 'string' ? row.questionId.trim() : '';
        const sourceQ = byId.get(qId);
        if (!sourceQ) continue;

        const idx = typeof row.correctIndex === 'number' ? row.correctIndex : Number(row.correctIndex);
        if (!Number.isInteger(idx) || idx < 0 || idx >= sourceQ.options.length) continue;

        const explanation =
          typeof row.explanation === 'string' && row.explanation.trim()
            ? row.explanation.trim()
            : '';

        validated.push({
          questionId: qId,
          correctIndex: idx,
          explanation,
        });
      }

      return validated;
    } catch (err) {
      lastError = err;
      const status = extractUpstreamErrorStatus(err);
      const retryable = status === 429 || status >= 500;
      if (!retryable || attempt === 2) {
        throw err;
      }
      await sleep(500 * Math.pow(2, attempt));
    }
  }

  throw lastError;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.get('/api/health', async (req: Request, res: Response) => {
    const config = resolvePostHogConfig(process.env);
    const shouldVerify =
      req.query.verifyPosthog === '1' || req.query.verifyPosthog === 'true';
    if (!shouldVerify) {
      res.json({
        ok: true,
        status: 'healthy',
        posthog: {
          captureConfigured: config.captureConfigured,
          queryConfigured: config.queryConfigured,
          projectIdSet: Boolean(config.projectId),
          captureHost: config.captureHost,
          apiHost: config.apiHost,
        },
      });
      return;
    }

    const verification = await verifyPostHogConnection({
      sendTestEvent: false,
      config,
    });
    res.json({
      ok: true,
      status: 'healthy',
      posthog: {
        verifiedAt: verification.verifiedAt,
        captureConfigured: verification.captureConfigured,
        queryConfigured: verification.queryConfigured,
        projectIdSet: verification.projectIdSet,
        captureHost: verification.captureHost,
        apiHost: verification.apiHost,
        captureOk: verification.captureOk,
        captureError: verification.captureError,
        queryOk: verification.queryOk,
        queryError: verification.queryError,
        totalEvents30d: verification.totalEvents30d,
        uniqueUsers30d: verification.uniqueUsers30d,
      },
    });
  });

  app.post('/api/ai/generate-test-answers', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const bearerToken = getBearerTokenFromRequest(req);

    try {
      const body = req.body as { questions?: unknown } | undefined;
      const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];
      const sanitized: IncomingAnswerRequestQuestion[] = [];

      for (const item of rawQuestions) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? rec.id.trim() : '';
        const question = typeof rec.question === 'string' ? rec.question.trim() : '';
        const options = Array.isArray(rec.options)
          ? rec.options.map((opt) => String(opt ?? '').trim()).filter(Boolean)
          : [];
        if (id && question && options.length >= 2) {
          sanitized.push({ id, question, options });
        }
      }

      if (sanitized.length === 0) {
        res.status(400).json({
          error: 'Provide at least one valid multiple-choice question with 2+ options.',
        });
        return;
      }

      const answers: GeneratedAnswerItem[] = [];
      for (let i = 0; i < sanitized.length; i += ANSWER_BATCH_SIZE) {
        const batch = sanitized.slice(i, i + ANSWER_BATCH_SIZE);
        const batchResults = await generateTestAnswersViaLovable(bearerToken, batch);
        answers.push(...batchResults);
      }

      res.json({ answers });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatLovableAiErrorMessage(err),
      });
    }
  });

  app.post('/api/ai/generate-practice-test', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const bearerToken = getBearerTokenFromRequest(req);

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawCount =
        typeof body.questionCount === 'number'
          ? body.questionCount
          : Number(body.questionCount ?? 20);
      if (!Number.isFinite(rawCount) || rawCount < 3 || rawCount > 75) {
        res.status(400).json({ error: 'Provide a valid questionCount between 3 and 75.' });
        return;
      }
      const targetCount = Math.max(3, Math.min(75, Math.round(rawCount)));

      const rawDifficulty =
        typeof body.difficulty === 'string' ? body.difficulty.toLowerCase().trim() : 'medium';
      const difficulty: 'easy' | 'medium' | 'hard' =
        rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'medium';

      const requestedTopicFocus =
        typeof body.topicFocus === 'string' ? body.topicFocus.trim().slice(0, 300) : '';
      const inspirationSummary =
        typeof body.inspirationSummary === 'string'
          ? body.inspirationSummary.trim().slice(0, 4000)
          : '';
      const variationSeed =
        typeof body.variationSeed === 'string' && body.variationSeed.trim()
          ? body.variationSeed.trim().slice(0, 80)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const avoidTitlesRaw = Array.isArray(body.avoidTitles)
        ? body.avoidTitles.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 120)
        : [];
      const seededTests = await getSeededMediumUntimedTests();
      const seededTitles = seededTests.map((t) => t.title);
      const avoidTitles = Array.from(new Set([...avoidTitlesRaw, ...seededTitles]));

      const initialAvoidStems = Array.isArray(body.avoidQuestionStems)
        ? body.avoidQuestionStems.map((q) => String(q ?? '').trim()).filter(Boolean).slice(0, 180)
        : [];
      const seededSampleStems = seededTests.flatMap((t) =>
        t.questions.slice(0, 4).map((q) => q.question),
      );

      // Weighted STG catalog picks when topicFocus is empty (ensuring rare & common illnesses both get covered with zero repeats)
      const pickedCatalogConditions = requestedTopicFocus
        ? []
        : pickWeightedStgTopicsForTest(
            avoidTitles.map((title) => ({ title, description: '' })),
            Math.min(6, Math.max(3, Math.ceil(targetCount / 5))),
          );

      const resolvedTopicLabel = requestedTopicFocus
        ? requestedTopicFocus
        : pickedCatalogConditions.map((c) => c.name).join(', ');

      // Pull verbatim STG knowledge-base passages from Lovable vector index
      const searchQueries = requestedTopicFocus
        ? [requestedTopicFocus]
        : pickedCatalogConditions.slice(0, 6).map((c) => c.name);
      const stgPassages = await searchLovableStgPassagesMulti(bearerToken, searchQueries, 8);
      const stgKnowledgeBlock =
        stgPassages.length > 0
          ? `Ghana Standard Treatment Guidelines (STG) Knowledge Base Excerpts:\n${stgPassages
              .map(
                (p, i) =>
                  `[${i + 1}] ${p.documentTitle}${p.chapter ? ` · ${p.chapter}` : ''}${p.section ? ` · ${p.section}` : ''}: ${(p.excerpt || '').slice(0, 380)}`,
              )
              .join('\n')}`
          : 'Ground every question strictly in the Ghana Standard Treatment Guidelines (7th Ed) saved in the Med Pilot STG knowledge base and Ghana Pharmacy Council Act 857.';

      const difficultyGuidance =
        difficulty === 'easy'
          ? 'Foundational recall, mechanism identification, essential Ghana STG first-line drug choices, and straightforward single-step pharmacy checks.'
          : difficulty === 'hard'
          ? 'Complex multi-step clinical patient vignettes, renal/hepatic dose adjustments, polypharmacy drug interactions, multi-step pharmaceutical calculations, and nuanced Ghana Health Professions Regulatory Bodies Act 857 / Public Health Act 851 law & ethics scenarios.'
          : 'Applied clinical decision-making, Ghana STG empirical therapy selection, dosing calculations, contraindications, and OTC/prescription triage.';

      const collectedQuestions: Array<{
        id: string;
        questionNumber: number;
        question: string;
        options: string[];
        correctIndex: number | null;
        explanation?: string;
      }> = [];
      let proposedTitle = '';
      let proposedDescription = '';
      const runningAvoidStems = [...initialAvoidStems, ...seededSampleStems];
      const maxBatchCalls = Math.ceil(targetCount / GENERATION_BATCH_SIZE) + 2;

      for (
        let callIdx = 0;
        callIdx < maxBatchCalls && collectedQuestions.length < targetCount;
        callIdx += 1
      ) {
        const remaining = targetCount - collectedQuestions.length;
        const askCount = Math.min(GENERATION_BATCH_SIZE + 2, remaining + 2);
        const includeMetadata = callIdx === 0;

        const avoidTitleBlock =
          avoidTitles.length > 0
            ? `Existing titles you MUST NOT reuse or paraphrase:\n${avoidTitles
                .slice(0, 35)
                .map((t) => `- ${t}`)
                .join('\n')}`
            : '';

        const avoidStemsSample = runningAvoidStems.slice(-45);
        const avoidQuestionsBlock =
          avoidStemsSample.length > 0
            ? `Already-used stems (NEVER repeat, copy, or lightly rephrase these):\n${avoidStemsSample
                .map((s, idx) => `${idx + 1}. ${s.slice(0, 160)}`)
                .join('\n')}`
            : '';

        const prompt = [
          `You are generating an authoritative Ghanaian clinical & pharmacy MCQ paper grounded strictly in the Ghana Standard Treatment Guidelines (STG) knowledge base.`,
          `Create ${askCount} completely original, non-repeating multiple-choice questions at "${difficulty.toUpperCase()}" difficulty.`,
          `Difficulty calibration: ${difficultyGuidance}`,
          requestedTopicFocus
            ? `Requested exam topic / focus: ${requestedTopicFocus}`
            : `Selected Ghana STG conditions for this exam (weighted mix covering common & under-tested illnesses): ${resolvedTopicLabel}`,
          stgKnowledgeBlock,
          inspirationSummary || '',
          avoidTitleBlock,
          avoidQuestionsBlock,
          `Output Requirements (seed: ${variationSeed}-b${callIdx + 1}):`,
          '- Return ONLY a valid JSON object matching this exact schema (no markdown commentary outside JSON):',
          '  { "title": string, "description": string, "questions": [{ "question": string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanation": string }] }',
          '- Each question must have 4 plausible, distinct options (no "All of the above" or "None of the above"), 0-based correctIndex (0..3), and a concise 1-2 sentence Ghana STG rationale.',
          '- Invent fresh patient ages, clinical scenarios, dosages, and question angles so there is ZERO repetition.',
          includeMetadata
            ? '- Propose a distinct, concise exam title and 1-sentence description not matching any existing title.'
            : '- Continue generating fresh non-overlapping questions for the same exam.',
        ]
          .filter(Boolean)
          .join('\n\n');

        interface GeneratedBatchPayload {
          title?: unknown;
          description?: unknown;
          questions?: RawGeneratedQuestionCandidate[];
        }
        let batchRaw: GeneratedBatchPayload | null = null;
        let lastErr: unknown;

        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const lovableReply = await invokeLovableAiChat(bearerToken, prompt, { timeoutMs: 70_000 });
            const parsed = parseJsonFromAiResponse(lovableReply.text);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              throw new Error('Lovable AI response was not a valid JSON object.');
            }
            batchRaw = parsed as GeneratedBatchPayload;
            break;
          } catch (err) {
            lastErr = err;
            const status = extractUpstreamErrorStatus(err);
            const retryable = status === 429 || status >= 500 || err instanceof SyntaxError;
            if (!retryable || attempt === 2) {
              throw err;
            }
            await sleep(500 * Math.pow(2, attempt));
          }
        }

        if (!batchRaw) {
          throw lastErr || new Error('Lovable AI test generation failed.');
        }

        if (includeMetadata) {
          if (typeof batchRaw.title === 'string' && batchRaw.title.trim()) {
            proposedTitle = batchRaw.title.trim();
          }
          if (typeof batchRaw.description === 'string' && batchRaw.description.trim()) {
            proposedDescription = batchRaw.description.trim();
          }
        }

        const rawList = Array.isArray(batchRaw.questions) ? batchRaw.questions : [];
        const accepted = sanitizeAndDeduplicateGeneratedQuestions(rawList, {
          existingStems: runningAvoidStems,
          targetCount: remaining,
          idPrefix: `ai-${Date.now().toString(36)}-b${callIdx + 1}`,
        });

        for (const item of accepted) {
          runningAvoidStems.push(item.question);
          collectedQuestions.push({
            ...item,
            questionNumber: collectedQuestions.length + 1,
            id: `ai-q-${collectedQuestions.length + 1}`,
          });
        }
      }

      if (collectedQuestions.length === 0) {
        res.status(502).json({
          error: 'Lovable AI returned no valid unique questions. Please try generating again.',
        });
        return;
      }

      const fallbackTitle = requestedTopicFocus
        ? `${requestedTopicFocus} Clinical Mock`
        : pickedCatalogConditions[0]
        ? `${pickedCatalogConditions[0].name} & Ghana STG Mastery Mock`
        : 'Ghana STG Pharmacy Mastery Exam';

      const finalTitle = ensureUniqueTestTitle(
        proposedTitle || fallbackTitle,
        avoidTitles,
        avoidTitles.length + 1,
      );
      const finalDescription =
        proposedDescription ||
        `${collectedQuestions.length}-question ${difficulty} practice assessment grounded in the Ghana STG knowledge base (${resolvedTopicLabel}).`;

      res.json({
        title: finalTitle,
        description: finalDescription,
        questions: collectedQuestions,
        selectedTopics: pickedCatalogConditions.map((c) => c.name),
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatLovableAiErrorMessage(err),
      });
    }
  });

  app.post('/api/admin/tests/generate-from-modules', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawCount =
        typeof body.questionCount === 'number'
          ? body.questionCount
          : Number(body.questionCount ?? 10);
      if (!Number.isFinite(rawCount) || rawCount < 3 || rawCount > 75) {
        res.status(400).json({ error: 'Provide a valid questionCount between 3 and 75.' });
        return;
      }
      const targetCount = Math.max(3, Math.min(75, Math.round(rawCount)));

      const rawDifficulty =
        typeof body.difficulty === 'string' ? body.difficulty.toLowerCase().trim() : 'medium';
      const difficulty: 'easy' | 'medium' | 'hard' =
        rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'medium';

      interface IncomingSampledLesson {
        id: string;
        moduleId: string;
        moduleTitle: string;
        topicTitle: string;
        subtopicTitle: string;
        content: string;
      }

      const rawLessons = Array.isArray(body.sampledLessons) ? body.sampledLessons : [];
      const sampledLessons: IncomingSampledLesson[] = [];
      for (const entry of rawLessons.slice(0, 40)) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 128) : '';
        const moduleId = typeof rec.moduleId === 'string' ? rec.moduleId.trim().slice(0, 128) : '';
        const moduleTitle = typeof rec.moduleTitle === 'string' ? rec.moduleTitle.trim().slice(0, 240) : '';
        const topicTitle = typeof rec.topicTitle === 'string' ? rec.topicTitle.trim().slice(0, 240) : '';
        const subtopicTitle = typeof rec.subtopicTitle === 'string' ? rec.subtopicTitle.trim().slice(0, 240) : '';
        const content = typeof rec.content === 'string' ? rec.content.trim().slice(0, 4000) : '';
        if (id && moduleTitle && content.length >= 20) {
          sampledLessons.push({
            id,
            moduleId: moduleId || id,
            moduleTitle,
            topicTitle: topicTitle || 'Curriculum Topic',
            subtopicTitle: subtopicTitle || 'Lesson',
            content,
          });
        }
      }

      if (sampledLessons.length === 0) {
        res.status(400).json({
          error: 'No curriculum module lessons were supplied from Firestore. Sync modules to Firestore and try again.',
        });
        return;
      }

      const avoidTitles = Array.isArray(body.avoidTitles)
        ? body.avoidTitles.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 120)
        : [];
      const initialAvoidStems = Array.isArray(body.avoidQuestionStems)
        ? body.avoidQuestionStems.map((q) => String(q ?? '').trim()).filter(Boolean).slice(0, 200)
        : [];
      const variationSeed =
        typeof body.variationSeed === 'string' && body.variationSeed.trim()
          ? body.variationSeed.trim().slice(0, 80)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const difficultyGuidance =
        difficulty === 'easy'
          ? 'Foundational recall, medicine classifications, basic dispensing/communication rules, and direct first-line facts explicitly taught in the excerpts.'
          : difficulty === 'hard'
          ? 'Complex multi-step clinical patient vignettes, drug interactions, organ-impairment adjustments, pharmacy calculations, red-flag triage/escalation, and nuanced Ghana pharmacy law (Act 857 / Ghana STG) decisions synthesized from the excerpts.'
          : 'Applied pharmacy counter triage, practical dispensing checks, mechanism-to-indication reasoning, ADR monitoring, and Ghana STG therapy choices grounded in the excerpts.';

      const ai = await getGeminiClient();
      const MODULE_BATCH_SIZE = 15;
      const maxBatches = Math.ceil(targetCount / MODULE_BATCH_SIZE) + 1;
      const runningAvoidStems = [...initialAvoidStems];
      const collectedQuestions: Array<{
        id: string;
        questionNumber: number;
        question: string;
        options: string[];
        correctIndex: number | null;
        explanation?: string;
      }> = [];
      let proposedTitle = '';
      let proposedDescription = '';

      for (let callIdx = 0; callIdx < maxBatches && collectedQuestions.length < targetCount; callIdx += 1) {
        const remaining = targetCount - collectedQuestions.length;
        const askCount = Math.min(MODULE_BATCH_SIZE, remaining + 2);
        const includeMetadata = callIdx === 0;

        // Partition sampled lessons across batches so each batch covers distinct modules/topics
        const batchLessons = sampledLessons.filter((_, idx) =>
          maxBatches <= 1 ? true : idx % maxBatches === callIdx % maxBatches,
        );
        const activeLessons = batchLessons.length > 0 ? batchLessons : sampledLessons;
        const maxPerLesson = activeLessons.length > 14 ? 950 : 1450;
        const lessonContextBlock = activeLessons
          .map(
            (lesson, i) =>
              `[Source ${i + 1} | ${lesson.moduleTitle} › ${lesson.topicTitle} › ${lesson.subtopicTitle}]\n${lesson.content.slice(0, maxPerLesson)}`,
          )
          .join('\n\n---\n\n');

        const avoidTitleBlock =
          avoidTitles.length > 0
            ? `Existing exam titles you MUST NOT reuse or closely imitate:\n${avoidTitles
                .slice(0, 40)
                .map((t) => `- ${t}`)
                .join('\n')}`
            : '';

        const avoidStemsBlock =
          runningAvoidStems.length > 0
            ? `Previously tested stems (NEVER copy, reword, or ask the same clinical angle):\n${runningAvoidStems
                .slice(-65)
                .map((s, idx) => `${idx + 1}. ${s.slice(0, 170)}`)
                .join('\n')}`
            : '';

        const prompt = [
          `Generate ${askCount} original, high-quality multiple-choice questions calibrated to "${difficulty.toUpperCase()}" difficulty using ONLY the curriculum module excerpts supplied below.`,
          `Difficulty calibration: ${difficultyGuidance}`,
          `Spread questions evenly across as many distinct [Source N] excerpts below as possible so the exam genuinely tests mixed knowledge across modules.`,
          `Vary patient demographics, clinical vignettes, calculation values, and question stem phrasing completely (seed: ${variationSeed}-b${callIdx + 1}).`,
          'Each question must have 4 plausible distinct options (never "All of the above" or "None of the above"), an exact 0-based correctIndex (0..3), and a concise 1-2 sentence explanation citing the clinical/module rationale.',
          includeMetadata
            ? 'Also craft a clear, concise, unique test title and 1-sentence description reflecting the blended curriculum modules.'
            : 'Keep generating fresh non-overlapping questions for the same multi-module exam.',
          avoidTitleBlock,
          avoidStemsBlock,
          `Curriculum Module Excerpts:\n${lessonContextBlock}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        interface GeneratedModuleTestPayload {
          title?: unknown;
          description?: unknown;
          questions?: RawGeneratedQuestionCandidate[];
        }

        let parsedBatch: GeneratedModuleTestPayload | null = null;
        let lastErr: unknown;

        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const interaction = await ai.interactions.create({
              model: 'gemini-4-hydrogen',
              system_instruction:
                'You are a senior clinical pharmacist and pharmacy educator in Ghana (Ghana Standard Treatment Guidelines, Act 857, Public Health Act 851). Create non-repetitive, clinically rigorous multiple-choice assessments strictly grounded in the provided Firestore curriculum module excerpts. Return strict JSON only.',
              input: prompt,
              store: false,
              generation_config: {
                thinking_level: 'low',
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                    questions: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          question: { type: 'string' },
                          options: {
                            type: 'array',
                            items: { type: 'string' },
                          },
                          correctIndex: { type: 'integer' },
                          explanation: { type: 'string' },
                        },
                        required: ['question', 'options', 'correctIndex', 'explanation'],
                      },
                    },
                  },
                  required: ['title', 'description', 'questions'],
                },
              },
            });

            const rawText = interaction.output_text?.trim() || '';
            if (!rawText) {
              throw new Error('Gemini returned an empty response while generating module questions.');
            }
            const decoded = parseJsonFromAiResponse(rawText);
            if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
              throw new Error('Gemini returned malformed JSON structure.');
            }
            parsedBatch = decoded as GeneratedModuleTestPayload;
            break;
          } catch (err) {
            lastErr = err;
            const status = extractUpstreamErrorStatus(err);
            const retryable = status === 429 || status >= 500 || err instanceof SyntaxError;
            if (!retryable || attempt === 2) {
              throw err;
            }
            await sleep(500 * Math.pow(2, attempt));
          }
        }

        if (!parsedBatch) {
          throw lastErr || new Error('Gemini module test generation failed.');
        }

        if (includeMetadata) {
          if (typeof parsedBatch.title === 'string' && parsedBatch.title.trim()) {
            proposedTitle = parsedBatch.title.trim();
          }
          if (typeof parsedBatch.description === 'string' && parsedBatch.description.trim()) {
            proposedDescription = parsedBatch.description.trim();
          }
        }

        const rawList = Array.isArray(parsedBatch.questions) ? parsedBatch.questions : [];
        const accepted = sanitizeAndDeduplicateGeneratedQuestions(rawList, {
          existingStems: runningAvoidStems,
          targetCount: remaining,
          idPrefix: `mod-${Date.now().toString(36)}-b${callIdx + 1}`,
        });

        for (const item of accepted) {
          runningAvoidStems.push(item.question);
          collectedQuestions.push({
            ...item,
            questionNumber: collectedQuestions.length + 1,
            id: `mod-q-${collectedQuestions.length + 1}`,
          });
        }
      }

      if (collectedQuestions.length === 0) {
        res.status(502).json({
          error: 'Gemini returned no valid unique MCQs from the selected module lessons. Please try again.',
        });
        return;
      }

      const selectedModules = Array.from(new Set(sampledLessons.map((l) => l.moduleTitle)));
      const sampledLessonIds = sampledLessons.map((l) => l.id);
      const fallbackTitle =
        selectedModules.length === 1
          ? `${selectedModules[0]} Practice Test`
          : `Cross-Module Pharmacy & STG Synthesis (${selectedModules.length} Courses)`;

      const finalTitle = ensureUniqueTestTitle(
        proposedTitle || fallbackTitle,
        avoidTitles,
        avoidTitles.length + 1,
      );
      const finalDescription =
        proposedDescription ||
        `${collectedQuestions.length}-question ${difficulty} randomized assessment drawn across ${selectedModules.length} stored curriculum modules (${selectedModules.slice(0, 3).join(', ')}${selectedModules.length > 3 ? ', ...' : ''}).`;

      res.json({
        title: finalTitle,
        description: finalDescription,
        questions: collectedQuestions,
        selectedModules,
        sampledLessonIds,
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatGeminiErrorMessage(err),
      });
    }
  });

  // Persistent module pricing & paid/free registry across browsers/sessions
  const PRICING_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-module-pricing.json');

  interface ServerModulePricingEntry {
    isPaid: boolean;
    creditCost: number;
    difficulty: 'easy' | 'medium' | 'hard';
    updatedAt: string;
  }

  function normalizeTitleKey(title?: unknown): string {
    if (typeof title !== 'string') return '';
    const cleaned = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return cleaned ? `title:${cleaned}` : '';
  }

  function normalizeSourceKey(sourceFileName?: unknown): string {
    if (typeof sourceFileName !== 'string') return '';
    const cleaned = sourceFileName.trim().toLowerCase();
    return cleaned ? `src:${cleaned}` : '';
  }

  function readServerModulePricing(): Record<string, ServerModulePricingEntry> {
    try {
      if (!fs.existsSync(PRICING_STORE_PATH)) return {};
      const raw = fs.readFileSync(PRICING_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, ServerModulePricingEntry>)
        : {};
    } catch {
      return {};
    }
  }

  function writeServerModulePricing(data: Record<string, ServerModulePricingEntry>): void {
    try {
      const tmpPath = `${PRICING_STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, PRICING_STORE_PATH);
    } catch {
      try {
        fs.writeFileSync(PRICING_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors in restricted environments
      }
    }
  }

  const serverPricingCache: Record<string, ServerModulePricingEntry> = readServerModulePricing();

  app.get('/api/modules/pricing', (_req: Request, res: Response) => {
    res.json({ overrides: serverPricingCache });
  });

  app.post('/api/modules/pricing', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const moduleId = typeof body.moduleId === 'string' ? body.moduleId.trim() : '';
    const isPaid = Boolean(body.isPaid);
    const rawDifficulty = typeof body.difficulty === 'string' ? body.difficulty.toLowerCase().trim() : 'medium';
    const difficulty: 'easy' | 'medium' | 'hard' =
      rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'medium';
    const rawCost = typeof body.creditCost === 'number' ? body.creditCost : Number(body.creditCost ?? 0);
    const creditCost = isPaid ? Math.max(1, Math.round(Number.isFinite(rawCost) && rawCost > 0 ? rawCost : 10)) : 0;

    const entry: ServerModulePricingEntry = {
      isPaid,
      creditCost,
      difficulty,
      updatedAt:
        typeof body.updatedAt === 'string' && body.updatedAt.trim()
          ? body.updatedAt
          : new Date().toISOString(),
    };

    if (moduleId) {
      serverPricingCache[`id:${moduleId}`] = entry;
    }
    const srcKey = normalizeSourceKey(body.sourceFileName);
    if (srcKey) {
      serverPricingCache[srcKey] = entry;
    }
    const titleKey = normalizeTitleKey(body.title);
    if (titleKey) {
      serverPricingCache[titleKey] = entry;
    }

    writeServerModulePricing(serverPricingCache);
    res.json({ ok: true, entry, overrides: serverPricingCache });
  });

  app.delete('/api/modules/pricing/:moduleId', (req: Request, res: Response) => {
    const moduleId = String(req.params.moduleId || '').trim();
    if (moduleId) {
      delete serverPricingCache[`id:${moduleId}`];
      writeServerModulePricing(serverPricingCache);
    }
    res.json({ ok: true });
  });

  // Persistent shared community pharmacy case pool & server-side credit ledger
  const PHARMACY_CASES_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-pharmacy-cases.json');
  const CREDIT_LEDGER_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-credit-ledger.json');

  // Persistent daily streak & reputation points store across browsers/origins/rebuilds
  const REPUTATION_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-reputation-streak.json');

  interface StoredReputationFile {
    buckets: Record<string, UserReputationBucket>;
    emailAliases: Record<string, string>;
  }

  function readStoredReputationFile(): StoredReputationFile {
    try {
      if (!fs.existsSync(REPUTATION_STORE_PATH)) {
        return { buckets: {}, emailAliases: {} };
      }
      const raw = fs.readFileSync(REPUTATION_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredReputationFile>;
      return {
        buckets:
          parsed && parsed.buckets && typeof parsed.buckets === 'object' && !Array.isArray(parsed.buckets)
            ? (parsed.buckets as Record<string, UserReputationBucket>)
            : {},
        emailAliases:
          parsed &&
          parsed.emailAliases &&
          typeof parsed.emailAliases === 'object' &&
          !Array.isArray(parsed.emailAliases)
            ? (parsed.emailAliases as Record<string, string>)
            : {},
      };
    } catch {
      return { buckets: {}, emailAliases: {} };
    }
  }

  function writeStoredReputationFile(data: StoredReputationFile): void {
    const tmpPath = `${REPUTATION_STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, REPUTATION_STORE_PATH);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        fs.writeFileSync(REPUTATION_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  let reputationStoreCache: StoredReputationFile = readStoredReputationFile();
  const reputationMutexMap = new Map<string, Promise<unknown>>();

  function resolveMergedServerBucket(userIdRaw: unknown, emailRaw: unknown): {
    userKey: string;
    emailKey: string;
    merged: UserReputationBucket;
  } {
    const userKey = typeof userIdRaw === 'string' ? userIdRaw.trim() : '';
    const emailKey = typeof emailRaw === 'string' ? emailRaw.trim().toLowerCase() : '';

    const candidateKeys = new Set<string>();
    if (userKey) candidateKeys.add(userKey);
    if (emailKey) {
      candidateKeys.add(`email:${emailKey}`);
      candidateKeys.add(emailKey);
      const aliasedUserKey = reputationStoreCache.emailAliases[emailKey];
      if (aliasedUserKey) candidateKeys.add(aliasedUserKey);
    }

    let merged = normalizeReputationBucket(null);
    for (const key of candidateKeys) {
      if (reputationStoreCache.buckets[key]) {
        merged = mergeReputationBuckets(merged, reputationStoreCache.buckets[key]);
      }
    }

    return { userKey, emailKey, merged };
  }

  app.get('/api/reputation-streak', async (req: Request, res: Response) => {
    const userId = req.query.userId;
    const email = req.query.email;
    const lockKey =
      (typeof userId === 'string' && userId.trim()) ||
      (typeof email === 'string' && email.trim().toLowerCase()) ||
      'anon';

    const outcome = await runSerialized(reputationMutexMap, lockKey, async () => {
      const { userKey, emailKey, merged } = resolveMergedServerBucket(userId, email);
      if (!userKey && !emailKey) {
        return { status: 200, body: { bucket: null } };
      }

      if (isUserDeletedInAdminStore(adminUsersStoreCache, userKey, emailKey)) {
        return {
          status: 403,
          body: {
            bucket: null,
            code: 'ACCOUNT_DELETED',
            error: 'This account has been deleted by an administrator.',
          },
        };
      }

      if (userKey && emailKey && !isReputationBucketEmpty(merged)) {
        reputationStoreCache.buckets[userKey] = merged;
        reputationStoreCache.emailAliases[emailKey] = userKey;
        writeStoredReputationFile(reputationStoreCache);
      }

      return {
        status: 200,
        body: { bucket: isReputationBucketEmpty(merged) ? null : merged },
      };
    });

    res.status(outcome.status).json(outcome.body);
  });

  app.post('/api/reputation-streak/sync', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      userId?: unknown;
      email?: unknown;
      bucket?: unknown;
    };
    const lockKey =
      (typeof body.userId === 'string' && body.userId.trim()) ||
      (typeof body.email === 'string' && body.email.trim().toLowerCase()) ||
      'anon';

    const outcome = await runSerialized(reputationMutexMap, lockKey, async () => {
      const { userKey, emailKey, merged: existingMerged } = resolveMergedServerBucket(
        body.userId,
        body.email,
      );

      if (!userKey && !emailKey) {
        return { status: 400, body: { error: 'userId or email is required.' } };
      }

      if (isUserDeletedInAdminStore(adminUsersStoreCache, userKey, emailKey)) {
        return {
          status: 403,
          body: {
            code: 'ACCOUNT_DELETED',
            error: 'This account has been deleted by an administrator.',
          },
        };
      }

      const incoming = normalizeReputationBucket(body.bucket);
      const finalMerged = mergeReputationBuckets(existingMerged, incoming);

      if (!isReputationBucketEmpty(finalMerged)) {
        if (userKey) {
          reputationStoreCache.buckets[userKey] = finalMerged;
        }
        if (emailKey) {
          reputationStoreCache.buckets[`email:${emailKey}`] = finalMerged;
          if (userKey) {
            reputationStoreCache.emailAliases[emailKey] = userKey;
          }
        }
        writeStoredReputationFile(reputationStoreCache);
      }

      return { status: 200, body: { ok: true, bucket: finalMerged } };
    });

    res.status(outcome.status).json(outcome.body);
  });

  // =========================================================================
  // Selar.co Payment Gateway (Test Sandbox & Live Selar Product Checkout + Webhook)
  // =========================================================================
  const rawStorePathEnv = (process.env.SELAR_STORE_PATH || '').trim();
  const candidateStorePath = rawStorePathEnv
    ? path.resolve(ROOT_DIR, rawStorePathEnv)
    : path.resolve(ROOT_DIR, '.medpilot-selar-payments.json');
  const SELAR_STORE_PATH = candidateStorePath.startsWith(`${ROOT_DIR}${path.sep}`)
    ? candidateStorePath
    : path.resolve(ROOT_DIR, '.medpilot-selar-payments.json');

  function readSelarStore(): SelarPaymentStoreState {
    try {
      if (!fs.existsSync(SELAR_STORE_PATH)) return createEmptySelarStore();
      const raw = fs.readFileSync(SELAR_STORE_PATH, 'utf8');
      return normalizeSelarStore(JSON.parse(raw));
    } catch {
      return createEmptySelarStore();
    }
  }

  function writeSelarStore(data: SelarPaymentStoreState): void {
    try {
      const tmpPath = `${SELAR_STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, SELAR_STORE_PATH);
    } catch {
      try {
        fs.writeFileSync(SELAR_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors in restricted environments
      }
    }
  }

  let selarStoreCache: SelarPaymentStoreState = readSelarStore();
  const orderMutexMap = new Map<string, Promise<unknown>>();
  const userInitMutexMap = new Map<string, Promise<unknown>>();
  const userSyncMutexMap = new Map<string, Promise<unknown>>();
  const webhookMutexMap = new Map<string, Promise<unknown>>();

  async function runSerialized<T>(
    mutexMap: Map<string, Promise<unknown>>,
    key: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const prev = mutexMap.get(key) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    mutexMap.set(key, run);
    try {
      return await run;
    } finally {
      if (mutexMap.get(key) === run) {
        mutexMap.delete(key);
      }
    }
  }

  const creditMutexMap = new Map<string, Promise<unknown>>();

  const ADMIN_USERS_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-admin-users.json');
  const USER_ACTIVITY_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-user-activity.json');
  const ANALYTICS_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-analytics-events.json');
  const adminUsersMutex = new Map<string, Promise<unknown>>();
  const analyticsMutex = new Map<string, Promise<unknown>>();

  function readAdminUsersStore(): AdminUsersStoreState {
    try {
      if (!fs.existsSync(ADMIN_USERS_STORE_PATH)) return createEmptyAdminUsersStore();
      const raw = fs.readFileSync(ADMIN_USERS_STORE_PATH, 'utf8');
      return normalizeAdminUsersStore(JSON.parse(raw));
    } catch {
      return createEmptyAdminUsersStore();
    }
  }

  function writeAdminUsersStore(data: AdminUsersStoreState): void {
    const tmpPath = `${ADMIN_USERS_STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, ADMIN_USERS_STORE_PATH);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        fs.writeFileSync(ADMIN_USERS_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  function readUserActivityStore(): UserActivityStoreState {
    try {
      if (!fs.existsSync(USER_ACTIVITY_STORE_PATH)) return createEmptyUserActivityStore();
      const raw = fs.readFileSync(USER_ACTIVITY_STORE_PATH, 'utf8');
      return normalizeUserActivityStore(JSON.parse(raw));
    } catch {
      return createEmptyUserActivityStore();
    }
  }

  function writeUserActivityStore(data: UserActivityStoreState): void {
    const tmpPath = `${USER_ACTIVITY_STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, USER_ACTIVITY_STORE_PATH);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        fs.writeFileSync(USER_ACTIVITY_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  function readAnalyticsLedgerStore(): AnalyticsLedgerStoreState {
    try {
      if (!fs.existsSync(ANALYTICS_STORE_PATH)) return createEmptyAnalyticsLedgerStore();
      const raw = fs.readFileSync(ANALYTICS_STORE_PATH, 'utf8');
      return normalizeAnalyticsLedgerStore(JSON.parse(raw));
    } catch {
      return createEmptyAnalyticsLedgerStore();
    }
  }

  function writeAnalyticsLedgerStore(data: AnalyticsLedgerStoreState): void {
    const tmpPath = `${ANALYTICS_STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, ANALYTICS_STORE_PATH);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        fs.writeFileSync(ANALYTICS_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  let adminUsersStoreCache: AdminUsersStoreState = readAdminUsersStore();
  let userActivityStoreCache: UserActivityStoreState = readUserActivityStore();
  let analyticsLedgerCache: AnalyticsLedgerStoreState = readAnalyticsLedgerStore();

  const RELEASE_NOTICES_STORE_PATH = path.resolve(ROOT_DIR, '.medpilot-release-notices.json');
  const releaseNoticeMutex = new Map<string, Promise<unknown>>();

  function readReleaseNoticesStore(): ReleaseNoticeStoreState {
    try {
      if (!fs.existsSync(RELEASE_NOTICES_STORE_PATH)) return createEmptyReleaseNoticeStore();
      const raw = fs.readFileSync(RELEASE_NOTICES_STORE_PATH, 'utf8');
      return normalizeReleaseNoticeStore(JSON.parse(raw));
    } catch {
      return createEmptyReleaseNoticeStore();
    }
  }

  function writeReleaseNoticesStore(data: ReleaseNoticeStoreState): void {
    const tmpPath = `${RELEASE_NOTICES_STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, RELEASE_NOTICES_STORE_PATH);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      try {
        fs.writeFileSync(RELEASE_NOTICES_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  let releaseNoticeStoreCache: ReleaseNoticeStoreState = readReleaseNoticesStore();

  interface ReleaseNoticeSseSubscriber {
    id: string;
    userId: string;
    isAdmin: boolean;
    res: Response;
  }

  const releaseNoticeSubscribers = new Set<ReleaseNoticeSseSubscriber>();

  function writeSseEvent(res: Response, eventName: string, payload: unknown, eventId?: string): boolean {
    if (res.writableEnded || res.destroyed) return false;
    try {
      const idLine = eventId ? `id: ${eventId}\n` : '';
      res.write(`${idLine}event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
      return true;
    } catch {
      return false;
    }
  }

  function pushReleaseNoticeToSseClients(notice: ReleaseNoticeRecord): void {
    for (const sub of Array.from(releaseNoticeSubscribers)) {
      const ok = writeSseEvent(sub.res, 'release_notice', { notice }, notice.id);
      if (!ok) {
        releaseNoticeSubscribers.delete(sub);
      }
    }
  }

  async function emitAndPersistReleaseNotice(
    input: CreateReleaseNoticeInput,
  ): Promise<{ notice: ReleaseNoticeRecord | null; created: boolean }> {
    return runSerialized(releaseNoticeMutex, 'global', async () => {
      const outcome = appendReleaseNotice(releaseNoticeStoreCache, input);
      if (outcome.created && outcome.notice) {
        releaseNoticeStoreCache = outcome.store;
        writeReleaseNoticesStore(releaseNoticeStoreCache);
        pushReleaseNoticeToSseClients(outcome.notice);
      }
      return { notice: outcome.notice, created: outcome.created };
    });
  }

  const CLIENT_ALLOWED_ANALYTICS_EVENTS = new Set([
    'test_started',
    'test_completed',
    'module_opened',
    'module_subtopic_completed',
    'module_quiz_submitted',
    'drug_quiz_completed',
    'case_started',
    'page_viewed',
  ]);

  async function trackServerAnalyticsEvent(params: {
    id?: string;
    event: string;
    user: { id: string; email?: string | null; fullName?: string | null; schoolName?: string | null };
    properties?: Record<string, unknown>;
    timestamp?: string;
    skipPostHog?: boolean;
  }): Promise<void> {
    const nowIso = params.timestamp || new Date().toISOString();
    const props = params.properties ?? {};

    await runSerialized(analyticsMutex, 'ledger', async () => {
      const recorded = recordAnalyticsEvent(analyticsLedgerCache, {
        id: params.id,
        event: params.event,
        userId: params.user.id,
        userEmail: params.user.email,
        userName: params.user.fullName,
        timestamp: nowIso,
        properties: {
          ...props,
          ...(params.user.email ? { userEmail: params.user.email } : {}),
          ...(params.user.fullName ? { userName: params.user.fullName } : {}),
          ...(params.user.schoolName ? { schoolName: params.user.schoolName } : {}),
        },
      });
      if (!recorded.deduped && recorded.recordedEvent) {
        analyticsLedgerCache = recorded.store;
        writeAnalyticsLedgerStore(analyticsLedgerCache);
      }
    });

    // Atomically mirror test & module completions into userActivityStoreCache so counts never drop to 0
    if (
      params.event === 'test_completed' ||
      params.event === 'module_subtopic_completed' ||
      params.event === 'module_quiz_submitted'
    ) {
      await runSerialized(adminUsersMutex, params.user.id, async () => {
        const existingUser = userActivityStoreCache.users[params.user.id];
        if (params.event === 'test_completed' && typeof props.testId === 'string' && props.testId.trim()) {
          const testId = props.testId.trim();
          const score = Math.max(0, Math.min(100, Math.round(Number(props.score ?? 0) || 0)));
          const prevTest = existingUser?.testsCompleted[testId];
          const nextAttemptCount = prevTest ? prevTest.attempts + 1 : 1;
          userActivityStoreCache = mergeUserActivityBucket(userActivityStoreCache, {
            userId: params.user.id,
            email: params.user.email,
            testsCompleted: [
              {
                testId,
                testTitle:
                  (typeof props.testTitle === 'string' && props.testTitle.trim()) ||
                  prevTest?.testTitle ||
                  'Practice Test',
                attempts: nextAttemptCount,
                bestScore: Math.max(prevTest?.bestScore ?? 0, score),
                lastScore: score,
                passed: score >= 70,
                difficulty:
                  typeof props.difficulty === 'string' ? props.difficulty : prevTest?.difficulty,
                completedAt: nowIso,
                isPurchased: Boolean(prevTest?.isPurchased || props.isPaid),
              },
            ],
          });
          writeUserActivityStore(userActivityStoreCache);
        } else if (
          (params.event === 'module_subtopic_completed' || params.event === 'module_quiz_submitted') &&
          typeof props.moduleId === 'string' &&
          props.moduleId.trim()
        ) {
          const moduleId = props.moduleId.trim();
          const prevMod = existingUser?.modules[moduleId];
          const score =
            params.event === 'module_quiz_submitted'
              ? Math.max(0, Math.min(100, Math.round(Number(props.score ?? 0) || 0)))
              : prevMod?.bestQuizScore ?? null;
          const quizPassed =
            params.event === 'module_quiz_submitted'
              ? Boolean(prevMod?.quizPassed || props.passed || (score !== null && score >= 70))
              : Boolean(prevMod?.quizPassed);
          userActivityStoreCache = mergeUserActivityBucket(userActivityStoreCache, {
            userId: params.user.id,
            email: params.user.email,
            modules: [
              {
                moduleId,
                moduleTitle:
                  (typeof props.moduleTitle === 'string' && props.moduleTitle.trim()) ||
                  prevMod?.moduleTitle ||
                  'Learning Module',
                completedSubtopics: Math.max(
                  prevMod?.completedSubtopics ?? 0,
                  Math.max(0, Math.floor(Number(props.completedSubtopics ?? 0) || 0)),
                ),
                subtopicCount: Math.max(
                  prevMod?.subtopicCount ?? 0,
                  Math.max(0, Math.floor(Number(props.subtopicCount ?? 0) || 0)),
                ),
                completionPercent: Math.max(
                  prevMod?.completionPercent ?? 0,
                  Math.max(0, Math.min(100, Math.round(Number(props.completionPercent ?? 0) || 0))),
                ),
                bestQuizScore:
                  prevMod?.bestQuizScore != null && score != null
                    ? Math.max(prevMod.bestQuizScore, score)
                    : score ?? prevMod?.bestQuizScore ?? null,
                quizPassed,
                isPurchased: Boolean(prevMod?.isPurchased || props.isPurchased),
                updatedAt: nowIso,
              },
            ],
          });
          writeUserActivityStore(userActivityStoreCache);
        }
      });
    }

    if (!params.skipPostHog) {
      void capturePostHogEvent({
        event: params.event,
        distinctId: params.user.id,
        timestamp: nowIso,
        properties: {
          ...props,
          ...(params.user.email ? { userEmail: params.user.email } : {}),
          ...(params.user.fullName ? { userName: params.user.fullName } : {}),
          ...(params.user.schoolName ? { schoolName: params.user.schoolName } : {}),
        },
        personProperties: {
          ...(params.user.email ? { email: params.user.email } : {}),
          ...(params.user.fullName ? { name: params.user.fullName } : {}),
          ...(params.user.schoolName ? { school: params.user.schoolName } : {}),
        },
      });
    }
  }

  function getBearerTokenFromRequest(req: Request): string {
    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    return match ? match[1].trim() : '';
  }

  function evictCachedTokensForUser(userId: string, email?: string): void {
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    for (const [tokenHash, cached] of verifiedTokenCache.entries()) {
      if (cached.user.id === userId || (cleanEmail && cached.user.email === cleanEmail)) {
        verifiedTokenCache.delete(tokenHash);
      }
    }
    for (const sub of Array.from(releaseNoticeSubscribers)) {
      if (sub.userId === userId) {
        releaseNoticeSubscribers.delete(sub);
        try {
          sub.res.end();
        } catch {
          // Ignore already closed stream
        }
      }
    }
  }

  interface VerifiedAuthUser {
    id: string;
    email: string;
    fullName: string;
    schoolName?: string;
    remoteCredits: number;
    isAdmin: boolean;
    isDeleted?: boolean;
  }

  const verifiedTokenCache = new Map<string, { user: VerifiedAuthUser; expiresAt: number }>();

  async function authenticateMedPilotRequest(
    req: Request,
    options?: { fresh?: boolean; allowDeletedFlag?: boolean },
  ): Promise<VerifiedAuthUser | null> {
    const token = getBearerTokenFromRequest(req);
    if (!token || token.length < 12) return null;

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    if (!options?.fresh && !options?.allowDeletedFlag) {
      const cached = verifiedTokenCache.get(tokenHash);
      if (cached && cached.expiresAt > Date.now()) {
        if (isUserDeletedInAdminStore(adminUsersStoreCache, cached.user.id, cached.user.email)) {
          verifiedTokenCache.delete(tokenHash);
          return null;
        }
        return cached.user;
      }
    }

    try {
      const upstreamRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'profile.get', payload: {} }),
        signal: AbortSignal.timeout(10000),
      });

      if (!upstreamRes.ok) {
        verifiedTokenCache.delete(tokenHash);
        return null;
      }

      const json = (await upstreamRes.json()) as {
        success?: boolean;
        data?: {
          profile?: Record<string, unknown>;
          roles?: string[];
          isAdmin?: boolean;
          credits?: number | { balance?: number; available?: number };
        };
      };
      const profile = json?.data?.profile;
      if (!json?.success || !profile) return null;

      const userId = String(profile.id ?? profile.user_id ?? '').trim();
      const email = String(profile.email ?? '').trim().toLowerCase();
      const rawFullName = String(profile.full_name ?? profile.fullName ?? '').trim();
      const rawDisplayName = String(profile.display_name ?? profile.displayName ?? '').trim();
      const rawSchoolName = String(
        profile.custom_school_name ?? profile.customSchoolName ?? profile.school_name ?? profile.schoolName ?? '',
      ).trim();
      if (!userId) return null;

      const isDeleted = isUserDeletedInAdminStore(adminUsersStoreCache, userId, email);

      const rawRoles = Array.isArray(json.data?.roles)
        ? json.data.roles
        : Array.isArray(profile.roles)
        ? profile.roles
        : [];
      const normalizedRoles = rawRoles.map((r) => String(r).trim().toLowerCase());
      const rawRoleStr = String(profile.role ?? '').trim().toLowerCase();
      const upstreamIsAdmin =
        Boolean(json.data?.isAdmin) ||
        Boolean(profile.is_admin ?? profile.isAdmin) ||
        normalizedRoles.includes('admin') ||
        normalizedRoles.includes('super_admin') ||
        rawRoleStr === 'admin' ||
        rawRoleStr === 'super_admin';

      const rawCredits = json.data?.credits;
      const remoteCredits =
        typeof rawCredits === 'number'
          ? rawCredits
          : rawCredits && typeof rawCredits === 'object'
          ? Number(rawCredits.available ?? rawCredits.balance ?? 0) || 0
          : 0;

      const override = getUserProfileOverride(adminUsersStoreCache, userId, email);
      const effectiveIsAdmin =
        override?.roles && override.roles.length > 0
          ? override.roles.includes('admin')
          : upstreamIsAdmin;

      const verified: VerifiedAuthUser = {
        id: userId,
        email,
        fullName: override?.fullName ?? rawFullName,
        schoolName: override?.schoolName ?? rawSchoolName,
        remoteCredits: Math.max(0, Math.floor(remoteCredits)),
        isAdmin: effectiveIsAdmin,
        ...(isDeleted ? { isDeleted: true } : {}),
      };

      if (isDeleted) {
        verifiedTokenCache.delete(tokenHash);
        return options?.allowDeletedFlag ? verified : null;
      }

      const prevKnown = adminUsersStoreCache.knownUsers[userId];
      const nextSanitizedRoles = sanitizeRolesList(
        normalizedRoles.length > 0 ? normalizedRoles : rawRoleStr ? [rawRoleStr] : ['student'],
      );
      const safeRoles = nextSanitizedRoles.length > 0 ? nextSanitizedRoles : ['student'];
      const knownChanged =
        !prevKnown ||
        prevKnown.email !== email ||
        (rawFullName && prevKnown.full_name !== rawFullName) ||
        (rawSchoolName && prevKnown.school_name !== rawSchoolName) ||
        prevKnown.credits !== verified.remoteCredits ||
        JSON.stringify(prevKnown.roles ?? []) !== JSON.stringify(safeRoles);

      if (knownChanged || prevKnown?.pendingConfirmation) {
        await runSerialized(adminUsersMutex, userId, async () => {
          adminUsersStoreCache = upsertKnownUserRecord(adminUsersStoreCache, {
            userId,
            email,
            fullName: rawFullName || null,
            displayName: rawDisplayName || null,
            schoolName: rawSchoolName || null,
            roles: safeRoles,
            credits: verified.remoteCredits,
            createdAt: typeof profile.created_at === 'string' && profile.created_at ? profile.created_at : null,
            lastSeenAt: new Date().toISOString(),
            pendingConfirmation: false,
          });
          writeAdminUsersStore(adminUsersStoreCache);
        });
      }

      verifiedTokenCache.set(tokenHash, {
        user: verified,
        expiresAt: Date.now() + 45_000,
      });
      if (email) {
        selarStoreCache.emailAliases[email] = userId;
      }
      return verified;
    } catch {
      return null;
    }
  }

  async function fetchUpstreamProfileByToken(bearerToken: string): Promise<{
    userId: string;
    email: string;
    fullName?: string;
    displayName?: string;
    schoolName?: string;
    roles: string[];
    credits: number;
    createdAt?: string;
  } | null> {
    try {
      const upstreamRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ action: 'profile.get', payload: {} }),
        signal: AbortSignal.timeout(10000),
      });
      if (!upstreamRes.ok) return null;
      const json = (await upstreamRes.json()) as {
        success?: boolean;
        data?: {
          profile?: Record<string, unknown>;
          roles?: string[];
          credits?: number | { balance?: number; available?: number };
        };
      };
      const profile = json?.data?.profile;
      if (!json?.success || !profile) return null;
      const userId = String(profile.id ?? profile.user_id ?? '').trim();
      if (!userId) return null;
      const email = String(profile.email ?? '').trim().toLowerCase();
      const rawRoles = Array.isArray(json.data?.roles)
        ? json.data.roles
        : Array.isArray(profile.roles)
        ? profile.roles
        : profile.role
        ? [profile.role]
        : ['student'];
      const roles = sanitizeRolesList(rawRoles);
      const rawCredits = json.data?.credits;
      const credits =
        typeof rawCredits === 'number'
          ? rawCredits
          : rawCredits && typeof rawCredits === 'object'
          ? Number(rawCredits.available ?? rawCredits.balance ?? 0) || 0
          : 0;
      return {
        userId,
        email,
        fullName: String(profile.full_name ?? profile.fullName ?? '').trim() || undefined,
        displayName: String(profile.display_name ?? profile.displayName ?? '').trim() || undefined,
        schoolName: String(profile.school_name ?? profile.schoolName ?? '').trim() || undefined,
        roles: roles.length > 0 ? roles : ['student'],
        credits: Math.max(0, Math.floor(credits)),
        createdAt: typeof profile.created_at === 'string' && profile.created_at ? profile.created_at : undefined,
      };
    } catch {
      return null;
    }
  }

  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
    const rawRole = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'student';
    const allowedSignupRoles = new Set(['student', 'teacher', 'worker_intern']);
    const role = allowedSignupRoles.has(rawRole) ? rawRole : 'student';
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim().slice(0, 160) : '';
    const customSchoolName =
      typeof body.customSchoolName === 'string' ? body.customSchoolName.trim().slice(0, 160) : '';

    if (!email || !email.includes('@') || !email.includes('.')) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email address.' },
      });
      return;
    }
    if (!password || password.length < 6 || password.length > 256) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Password must be between 6 and 256 characters.' },
      });
      return;
    }
    if (!fullName || fullName.length < 2) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Full name must be at least 2 characters.' },
      });
      return;
    }
    if (isUserDeletedInAdminStore(adminUsersStoreCache, null, email)) {
      res.status(403).json({
        success: false,
        error: {
          code: 'ACCOUNT_DELETED',
          message: 'This email belongs to a deactivated account. Please contact an administrator.',
        },
      });
      return;
    }

    try {
      const upstreamRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          action: 'auth.signUp',
          payload: {
            email,
            password,
            fullName,
            role,
            schoolName,
            ...(customSchoolName ? { customSchoolName } : {}),
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });

      const json = (await upstreamRes.json().catch(() => null)) as {
        success?: boolean;
        data?: {
          userId?: string;
          emailConfirmationRequired?: boolean;
          session?: {
            accessToken?: string;
            refreshToken?: string;
            expiresAt?: number;
            expiresIn?: number;
          } | null;
        };
        error?: { code?: string; message?: string; details?: unknown };
        requestId?: string;
      } | null;

      if (!upstreamRes.ok || !json?.success) {
        res.status(upstreamRes.status >= 400 ? upstreamRes.status : 400).json(
          json ?? {
            success: false,
            error: { code: 'SIGNUP_FAILED', message: 'Unable to create account.' },
          },
        );
        return;
      }

      const data = json.data ?? {};
      let resolvedUserId = typeof data.userId === 'string' ? data.userId.trim() : '';

      let fallbackSignInOk = false;
      let fallbackSignInStatus = 0;
      let fallbackSignInSession: {
        accessToken?: string;
        refreshToken?: string;
        expiresAt?: number;
        expiresIn?: number;
      } | null = null;
      let fallbackSignInError: { code?: string; message?: string } | null = null;

      if (!data.session?.accessToken) {
        try {
          const signInRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              action: 'auth.signIn',
              payload: { email, password },
            }),
            signal: AbortSignal.timeout(15_000),
          });
          fallbackSignInStatus = signInRes.status;
          const signInJson = (await signInRes.json().catch(() => null)) as {
            success?: boolean;
            data?: {
              session?: {
                accessToken?: string;
                refreshToken?: string;
                expiresAt?: number;
                expiresIn?: number;
              } | null;
            };
            error?: { code?: string; message?: string };
          } | null;

          if (signInRes.ok && signInJson?.success && signInJson.data?.session?.accessToken) {
            fallbackSignInOk = true;
            fallbackSignInSession = signInJson.data.session;
          } else {
            fallbackSignInError = signInJson?.error ?? null;
          }
        } catch {
          fallbackSignInStatus = 502;
          fallbackSignInError = {
            code: 'NETWORK_ERROR',
            message: 'Account created, but automatic sign-in failed to reach the authentication service.',
          };
        }
      }

      const outcome = resolveDirectSignUpOutcome({
        userId: resolvedUserId,
        signUpSession: data.session ?? null,
        fallbackSignInOk,
        fallbackSignInStatus,
        fallbackSignInSession,
        fallbackSignInError,
      });

      let resolvedCredits = 0;
      const activeAccessToken = outcome.ok ? String(outcome.session.accessToken ?? '') : '';
      if (activeAccessToken) {
        const fetchedProfile = await fetchUpstreamProfileByToken(activeAccessToken);
        if (fetchedProfile) {
          resolvedUserId = resolvedUserId || fetchedProfile.userId;
          resolvedCredits = fetchedProfile.credits;
        }
      }

      if (resolvedUserId) {
        const effectiveSchool =
          schoolName === 'Other' && customSchoolName ? customSchoolName : schoolName;
        const nowIso = new Date().toISOString();
        await runSerialized(adminUsersMutex, resolvedUserId, async () => {
          adminUsersStoreCache = upsertKnownUserRecord(adminUsersStoreCache, {
            userId: resolvedUserId,
            email,
            fullName,
            schoolName: effectiveSchool || null,
            roles: [role],
            credits: resolvedCredits,
            createdAt: nowIso,
            lastSeenAt: nowIso,
            pendingConfirmation: false,
          });
          writeAdminUsersStore(adminUsersStoreCache);
        });
      }

      if (!outcome.ok) {
        res.status(outcome.status).json({
          success: false,
          error: {
            code: outcome.code,
            message: outcome.message,
          },
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          userId: resolvedUserId || outcome.userId,
          emailConfirmationRequired: false,
          session: outcome.session,
        },
        requestId: json.requestId,
      });
    } catch {
      res.status(502).json({
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Unable to reach the authentication service. Please try again.',
        },
      });
    }
  });

  app.post('/api/auth/signin', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Email and password are required.' },
      });
      return;
    }

    if (isUserDeletedInAdminStore(adminUsersStoreCache, null, email)) {
      res.status(403).json({
        success: false,
        error: {
          code: 'ACCOUNT_DELETED',
          message: 'This account has been deleted by an administrator.',
        },
      });
      return;
    }

    try {
      const upstreamRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          action: 'auth.signIn',
          payload: { email, password },
        }),
        signal: AbortSignal.timeout(15_000),
      });

      const json = (await upstreamRes.json().catch(() => null)) as {
        success?: boolean;
        data?: { session?: { accessToken?: string } };
        error?: { code?: string; message?: string; details?: unknown };
      } | null;

      if (!upstreamRes.ok || !json?.success) {
        res.status(upstreamRes.status >= 400 ? upstreamRes.status : 401).json(
          json ?? {
            success: false,
            error: { code: 'SIGNIN_FAILED', message: 'Invalid email or password.' },
          },
        );
        return;
      }

      const accessToken = json.data?.session?.accessToken
        ? String(json.data.session.accessToken)
        : '';
      if (accessToken) {
        const fetchedProfile = await fetchUpstreamProfileByToken(accessToken);
        if (fetchedProfile) {
          if (isUserDeletedInAdminStore(adminUsersStoreCache, fetchedProfile.userId, fetchedProfile.email || email)) {
            res.status(403).json({
              success: false,
              error: {
                code: 'ACCOUNT_DELETED',
                message: 'This account has been deleted by an administrator.',
              },
            });
            return;
          }
          await runSerialized(adminUsersMutex, fetchedProfile.userId, async () => {
            adminUsersStoreCache = upsertKnownUserRecord(adminUsersStoreCache, {
              userId: fetchedProfile.userId,
              email: fetchedProfile.email || email,
              fullName: fetchedProfile.fullName ?? null,
              displayName: fetchedProfile.displayName ?? null,
              schoolName: fetchedProfile.schoolName ?? null,
              roles: fetchedProfile.roles,
              credits: fetchedProfile.credits,
              createdAt: fetchedProfile.createdAt ?? null,
              lastSeenAt: new Date().toISOString(),
              pendingConfirmation: false,
            });
            writeAdminUsersStore(adminUsersStoreCache);
          });
        }
      }

      res.status(upstreamRes.status).json(json);
    } catch {
      res.status(502).json({
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Unable to reach the authentication service. Please try again.',
        },
      });
    }
  });

  function toPublicOrder(order: StoredSelarOrderRecord): SelarPaymentOrder {
    const { idempotencyKey: _omit, ...rest } = order;
    return rest;
  }

  function doesUserOwnOrder(order: StoredSelarOrderRecord, user: VerifiedAuthUser): boolean {
    if (order.userId === user.id) return true;
    if (user.email && order.userEmail && order.userEmail.toLowerCase() === user.email) {
      return true;
    }
    return false;
  }

  app.get('/api/payments/selar/config', (_req: Request, res: Response) => {
    const cfg = resolveSelarEnvConfig(process.env);
    res.json({
      provider: 'selar',
      mode: cfg.mode,
      liveConfigured: cfg.liveConfigured,
      webhookSecretConfigured: cfg.webhookSecretConfigured,
      missingRequirements: cfg.missingRequirements,
      packs: DEFAULT_CREDIT_PACKS,
      costs: DEFAULT_CREDIT_COSTS,
      supportedChannels: [
        'MTN Mobile Money',
        'Telecel Cash',
        'Visa / Mastercard',
        'Bank Transfer',
      ],
      configuredPackLinks: {
        basic: Boolean(cfg.productUrls.basic),
        standard: Boolean(cfg.productUrls.standard),
        premium: Boolean(cfg.productUrls.premium),
      },
    });
  });

  function resolveRegisteredUserIdByEmail(email?: string | null): string | null {
    const clean = (email || '').trim().toLowerCase();
    if (!clean) return null;
    if (selarStoreCache.emailAliases[clean] && !selarStoreCache.emailAliases[clean].startsWith('email:')) {
      return selarStoreCache.emailAliases[clean];
    }
    const knownMatch = Object.values(adminUsersStoreCache.knownUsers).find(
      (u) => u.email && u.email.toLowerCase() === clean,
    );
    return knownMatch?.id || null;
  }

  async function syncSelarOrderToUpstreamLovable(
    order: StoredSelarOrderRecord,
    options?: { adminBearerToken?: string | null; userBearerToken?: string | null },
  ): Promise<{ synced: boolean; method: string | null }> {
    if (
      order.mode !== 'live' ||
      order.status !== 'paid' ||
      !order.creditsAwarded ||
      order.syncedToUpstream
    ) {
      return { synced: Boolean(order.syncedToUpstream), method: order.syncedToUpstream ? 'already_synced' : null };
    }

    const cfg = resolveSelarEnvConfig(process.env);
    let resolvedUid = order.userId && !order.userId.startsWith('email:') ? order.userId : null;
    if (!resolvedUid && order.userEmail) {
      resolvedUid = resolveRegisteredUserIdByEmail(order.userEmail);
    }

    // 1) Preferred idempotent Selar sync action on Lovable backend (authenticated with SELAR_WEBHOOK_SECRET)
    let upstreamUnknownAction = false;
    if (cfg.webhookSecret) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-selar-webhook-secret': cfg.webhookSecret,
        };
        const bearer = options?.adminBearerToken || options?.userBearerToken;
        if (bearer) {
          headers.Authorization = `Bearer ${bearer}`;
        }
        const upstreamRes = await fetch(MEDPILOT_UPSTREAM_API_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'payments.selar.credit',
            payload: {
              clientReference: order.clientReference,
              selarOrderId: order.selarOrderId || order.clientReference,
              selarTransactionRef: order.selarTransactionRef || order.selarOrderId || order.clientReference,
              ...(resolvedUid ? { userId: resolvedUid } : {}),
              userEmail: order.userEmail,
              packId: order.packId,
              packCode: order.packCode,
              packName: order.packName,
              credits: order.credits,
              amountGhs: order.amountGhs,
              currency: order.currency || 'GHS',
              verifiedBy: order.verifiedBy || 'selar-server-sync',
              paidAt: order.creditedAt || order.updatedAt || order.createdAt,
            },
          }),
          signal: AbortSignal.timeout(8_000),
        });
        const json = (await upstreamRes.json().catch(() => null)) as {
          success?: boolean;
          error?: { code?: string };
        } | null;
        if (upstreamRes.ok && json?.success) {
          const current = selarStoreCache.orders[order.clientReference];
          if (current) {
            selarStoreCache.orders[order.clientReference] = {
              ...current,
              ...(resolvedUid ? { userId: resolvedUid } : {}),
              syncedToUpstream: true,
              upstreamSyncedAt: new Date().toISOString(),
            };
            writeSelarStore(selarStoreCache);
          }
          return { synced: true, method: 'payments.selar.credit' };
        }
        const errCode = json?.error?.code;
        if (upstreamRes.status === 404 || errCode === 'UNKNOWN_ACTION' || errCode === 'NOT_FOUND') {
          upstreamUnknownAction = true;
        }
      } catch {
        // Ignore transient network failures; order stays safely queued for next sync
      }
    } else {
      upstreamUnknownAction = true;
    }

    // 2) Fallback when an Admin explicitly approved/granted a Selar order before Lovable adds payments.selar.credit
    if (upstreamUnknownAction && options?.adminBearerToken && resolvedUid) {
      const upRes = await callUpstreamAdminApi(options.adminBearerToken, 'admin.users.update', {
        userId: resolvedUid,
        creditAdjustment: {
          amount: Math.max(0, Math.floor(order.credits)),
          reason: `Selar verified ${order.packName} purchase (${order.selarOrderId || order.clientReference})`,
        },
      });
      if (upRes.ok) {
        const current = selarStoreCache.orders[order.clientReference];
        if (current) {
          selarStoreCache.orders[order.clientReference] = {
            ...current,
            userId: resolvedUid,
            syncedToUpstream: true,
            upstreamSyncedAt: new Date().toISOString(),
          };
          writeSelarStore(selarStoreCache);
        }
        return { synced: true, method: 'admin.users.update' };
      }
    }

    return { synced: false, method: null };
  }

  async function syncUnsyncedUserSelarOrdersToUpstream(
    user: VerifiedAuthUser,
    userBearerToken?: string | null,
  ): Promise<{ syncedCount: number }> {
    const initialOrders = listUserSelarOrders(selarStoreCache, user.id, user.email).filter(
      (o) => o.mode === 'live' && o.status === 'paid' && o.creditsAwarded && !o.syncedToUpstream,
    );
    if (initialOrders.length === 0) {
      return { syncedCount: 0 };
    }
    return runSerialized(userSyncMutexMap, user.id, async () => {
      const userOrders = listUserSelarOrders(selarStoreCache, user.id, user.email).filter(
        (o) => o.mode === 'live' && o.status === 'paid' && o.creditsAwarded && !o.syncedToUpstream,
      );
      let syncedCount = 0;
      for (const o of userOrders) {
        const stored = selarStoreCache.orders[o.clientReference];
        if (!stored || stored.syncedToUpstream) continue;
        const result = await syncSelarOrderToUpstreamLovable(stored, {
          userBearerToken: userBearerToken ?? null,
        });
        if (result.synced) {
          syncedCount += 1;
        }
      }
      return { syncedCount };
    });
  }

  async function fetchUpstreamSelarOrdersForUser(
    bearerToken?: string | null,
  ): Promise<SelarPaymentOrder[]> {
    if (!bearerToken) return [];
    try {
      const res = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          action: 'payments.selar.orders',
          payload: {},
        }),
        signal: AbortSignal.timeout(4_500),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { orders?: unknown[] };
      } | null;
      if (!res.ok || !json?.success || !Array.isArray(json.data?.orders)) {
        return [];
      }
      return json.data.orders
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const clientReference = String(item.clientReference ?? item.client_reference ?? item.id ?? '');
          const credits = Math.max(0, Math.floor(Number(item.credits ?? 0) || 0));
          const amountGhs = Number(item.amountGhs ?? item.amount_ghs ?? 0) || 0;
          return {
            clientReference,
            userId: String(item.userId ?? item.user_id ?? ''),
            userEmail: String(item.userEmail ?? item.user_email ?? ''),
            packId: String(item.packId ?? item.pack_id ?? ''),
            packCode: String(item.packCode ?? item.pack_code ?? 'basic'),
            packName: String(item.packName ?? item.pack_name ?? 'Credit Pack'),
            credits,
            amountGhs,
            amountPesewas: Number(item.amountPesewas ?? item.amount_pesewas ?? Math.round(amountGhs * 100)) || 0,
            paidAmountPesewas:
              typeof item.paidAmountPesewas === 'number'
                ? item.paidAmountPesewas
                : typeof item.paid_amount_pesewas === 'number'
                ? item.paid_amount_pesewas
                : Math.round(amountGhs * 100),
            currency: String(item.currency ?? 'GHS'),
            status: (String(item.status ?? 'paid') as SelarPaymentOrder['status']),
            mode: (String(item.mode ?? 'live') as SelarPaymentOrder['mode']),
            provider: 'selar' as const,
            selarOrderId: typeof item.selarOrderId === 'string' ? item.selarOrderId : typeof item.selar_order_id === 'string' ? item.selar_order_id : null,
            selarTransactionRef: typeof item.selarTransactionRef === 'string' ? item.selarTransactionRef : typeof item.selar_transaction_ref === 'string' ? item.selar_transaction_ref : null,
            verifiedBy: typeof item.verifiedBy === 'string' ? item.verifiedBy : typeof item.verified_by === 'string' ? item.verified_by : null,
            creditsAwarded: Boolean(item.creditsAwarded ?? item.credits_awarded ?? true),
            creditedAt: typeof item.creditedAt === 'string' ? item.creditedAt : typeof item.credited_at === 'string' ? item.credited_at : null,
            syncedToUpstream: true,
            createdAt: String(item.createdAt ?? item.created_at ?? new Date().toISOString()),
            updatedAt: String(item.updatedAt ?? item.updated_at ?? new Date().toISOString()),
          };
        })
        .filter((o) => Boolean(o.clientReference));
    } catch {
      return [];
    }
  }

  app.get('/api/payments/selar/orders', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    const { syncedCount } = await syncUnsyncedUserSelarOrdersToUpstream(user, token);
    const activeUser =
      syncedCount > 0 ? (await authenticateMedPilotRequest(req, { fresh: true })) ?? user : user;

    const cfg = resolveSelarEnvConfig(process.env);
    const localOrders = listUserSelarOrders(selarStoreCache, activeUser.id, activeUser.email);
    const remoteOrders = await fetchUpstreamSelarOrdersForUser(token);

    const seenRefs = new Set(localOrders.map((o) => o.clientReference));
    const seenReceipts = new Set(
      localOrders.map((o) => (o.selarOrderId || '').trim().toLowerCase()).filter(Boolean),
    );
    const mergedOrders = [...localOrders];
    for (const ro of remoteOrders) {
      const receiptKey = (ro.selarOrderId || '').trim().toLowerCase();
      if (!seenRefs.has(ro.clientReference) && (!receiptKey || !seenReceipts.has(receiptKey))) {
        mergedOrders.push(ro);
        seenRefs.add(ro.clientReference);
        if (receiptKey) seenReceipts.add(receiptKey);
      }
    }
    mergedOrders.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

    const unsyncedPurchasedCredits = computeUserVerifiedPurchasedCredits(
      selarStoreCache,
      activeUser.id,
      activeUser.email,
    );
    const totalVerifiedDisplayCredits = mergedOrders.reduce((sum, o) => {
      if (o.status === 'paid' && o.creditsAwarded) {
        return sum + Math.max(0, Math.floor(o.credits));
      }
      return sum;
    }, 0);
    const transactions = convertSelarOrdersToTransactions(localOrders.filter((o) => !o.syncedToUpstream));

    res.json({
      orders: mergedOrders,
      verifiedPurchasedCredits: unsyncedPurchasedCredits,
      totalVerifiedSelarCredits: totalVerifiedDisplayCredits,
      unsyncedPurchasedCredits,
      syncedCount,
      transactions,
      mode: cfg.mode,
      liveConfigured: cfg.liveConfigured,
      webhookSecretConfigured: cfg.webhookSecretConfigured,
    });
  });

  app.post('/api/payments/selar/sync-upstream', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = getBearerTokenFromRequest(req);
    const { syncedCount } = await syncUnsyncedUserSelarOrdersToUpstream(user, token);
    const freshUser = syncedCount > 0 ? await authenticateMedPilotRequest(req, { fresh: true }) : user;
    const activeUser = freshUser ?? user;
    const balance = computeServerBalanceForUser(activeUser);
    res.json({
      ok: true,
      syncedCount,
      remoteCredits: activeUser.remoteCredits,
      unsyncedPurchasedCredits: balance.verifiedPurchasedCredits,
      availableCredits: balance.availableBeforeLocalModule,
    });
  });

  app.post('/api/payments/selar/initialize', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to initiate a payment.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const pack = resolveAuthoritativePack({
      packId: body.packId,
      packCode: body.packCode,
    });
    if (!pack) {
      res.status(400).json({ error: 'Select a valid credit pack.' });
      return;
    }

    const headerIdem = String(req.headers['idempotency-key'] || '').trim();
    const bodyIdem = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const idempotencyKey = (headerIdem || bodyIdem).slice(0, 128);

    try {
      const result = await runSerialized(userInitMutexMap, user.id, async () => {
        const cfg = resolveSelarEnvConfig(process.env);

        const reusable = findReusableSelarOrder(selarStoreCache, {
          userId: user.id,
          packCode: pack.code,
          idempotencyKey: idempotencyKey || undefined,
        });

        if (reusable && reusable.mode === cfg.mode) {
          const fallbackUrl = `/payment-callback?clientReference=${encodeURIComponent(
            reusable.clientReference,
          )}${reusable.mode === 'test' ? '&mode=test' : ''}`;
          const productUrl = cfg.productUrls[pack.code as PackCode];
          const refreshedLiveCheckout =
            reusable.mode === 'live' && productUrl
              ? buildSelarCheckoutUrl({
                  productUrl,
                  customerEmail: user.email,
                  customerName: user.fullName,
                  includeAddToCart: true,
                })
              : reusable.checkoutUrl || fallbackUrl;
          const refreshedFallbackCheckout =
            reusable.mode === 'live' && productUrl
              ? buildSelarCheckoutUrl({
                  productUrl,
                  customerEmail: user.email,
                  customerName: user.fullName,
                  includeAddToCart: false,
                })
              : null;
          return {
            reference: reusable.clientReference,
            clientReference: reusable.clientReference,
            authorizationUrl: refreshedLiveCheckout,
            checkoutUrl: refreshedLiveCheckout,
            fallbackCheckoutUrl: refreshedFallbackCheckout,
            mode: reusable.mode,
            reusedExisting: true,
            order: {
              ...toPublicOrder(reusable),
              checkoutUrl: refreshedLiveCheckout,
              fallbackCheckoutUrl: refreshedFallbackCheckout,
            },
          };
        }

        const clientReference = generateSelarClientReference('MP');
        const nowIso = new Date().toISOString();

        let checkoutUrl = `/payment-callback?clientReference=${encodeURIComponent(
          clientReference,
        )}&mode=test`;
        let fallbackCheckoutUrl: string | null = null;
        let initialStatus: 'pending' | 'initiated' = 'pending';

        if (cfg.mode === 'live') {
          const productUrl = cfg.productUrls[pack.code as PackCode];
          if (!productUrl) {
            throw new Error(`Selar checkout URL for "${pack.name}" is not configured.`);
          }
          checkoutUrl = buildSelarCheckoutUrl({
            productUrl,
            customerEmail: user.email,
            customerName: user.fullName,
            includeAddToCart: true,
          });
          fallbackCheckoutUrl = buildSelarCheckoutUrl({
            productUrl,
            customerEmail: user.email,
            customerName: user.fullName,
            includeAddToCart: false,
          });
          initialStatus = 'initiated';
        }

        const newOrder: StoredSelarOrderRecord = {
          clientReference,
          userId: user.id,
          userEmail: user.email,
          customerName: user.fullName || null,
          packId: pack.id,
          packCode: pack.code,
          packName: pack.name,
          credits: pack.credits,
          amountGhs: pack.price,
          amountPesewas: pack.pricePesewas,
          paidAmountPesewas: null,
          currency: pack.currency || 'GHS',
          status: initialStatus,
          mode: cfg.mode,
          provider: 'selar',
          selarOrderId: null,
          selarTransactionRef: null,
          receiptNote: null,
          receiptSubmittedAt: null,
          verifiedBy: null,
          failureReason: null,
          creditsAwarded: false,
          creditedAt: null,
          checkoutUrl,
          fallbackCheckoutUrl,
          createdAt: nowIso,
          updatedAt: nowIso,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        };

        selarStoreCache.orders[clientReference] = newOrder;
        if (idempotencyKey) {
          selarStoreCache.idempotencyIndex[`${user.id}:${idempotencyKey}`] = clientReference;
        }
        if (user.email) {
          selarStoreCache.emailAliases[user.email] = user.id;
        }
        writeSelarStore(selarStoreCache);

        return {
          reference: clientReference,
          clientReference,
          authorizationUrl: checkoutUrl,
          checkoutUrl,
          fallbackCheckoutUrl,
          mode: cfg.mode,
          reusedExisting: false,
          order: toPublicOrder(newOrder),
        };
      });

      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to initialize Selar checkout.',
      });
    }
  });

  app.post('/api/payments/selar/verify', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to verify payments.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const clientReference = String(body.clientReference ?? body.reference ?? '').trim();
    const cancelledFlag = Boolean(body.cancelled);

    // If the student was redirected back from Selar without clientReference in query params,
    // inspect their most recent order on file.
    let targetRef = clientReference;
    if (!targetRef) {
      const userOrders = listUserSelarOrders(selarStoreCache, user.id, user.email);
      if (userOrders.length > 0) {
        targetRef = userOrders[0].clientReference;
      }
    }

    if (!targetRef) {
      res.status(404).json({ error: 'No Selar checkout order was found for this account.' });
      return;
    }

    try {
      const cfg = resolveSelarEnvConfig(process.env);
      const responsePayload = await runSerialized(orderMutexMap, targetRef, async () => {
        const order = selarStoreCache.orders[targetRef];
        if (!order) {
          return { statusCode: 404, body: { error: 'Payment order was not found.' } };
        }
        if (!doesUserOwnOrder(order, user)) {
          return { statusCode: 403, body: { error: 'Access denied for this payment order.' } };
        }

        if (order.creditsAwarded) {
          let activeUser = user;
          let activeOrder = order;
          if (order.mode === 'live' && !order.syncedToUpstream) {
            const { syncedCount } = await syncUnsyncedUserSelarOrdersToUpstream(
              user,
              getBearerTokenFromRequest(req),
            );
            activeOrder = selarStoreCache.orders[order.clientReference] ?? order;
            if (syncedCount > 0) {
              activeUser = (await authenticateMedPilotRequest(req, { fresh: true })) ?? user;
            }
          }
          const totalPurchased = computeUserVerifiedPurchasedCredits(
            selarStoreCache,
            activeUser.id,
            activeUser.email,
          );
          return {
            statusCode: 200,
            body: {
              creditsAdded: 0,
              alreadyCredited: true,
              status: 'paid',
              provider: 'selar',
              webhookSecretConfigured: cfg.webhookSecretConfigured,
              message: `Payment ${activeOrder.clientReference} is verified and credited (+${activeOrder.credits} credits).`,
              order: toPublicOrder(activeOrder),
              credits: {
                balance: activeUser.remoteCredits + totalPurchased,
                available: activeUser.remoteCredits + totalPurchased,
              },
            },
          };
        }

        if (order.status === 'failed' || order.status === 'cancelled' || order.status === 'expired') {
          const totalPurchased = computeUserVerifiedPurchasedCredits(
            selarStoreCache,
            user.id,
            user.email,
          );
          return {
            statusCode: 200,
            body: {
              creditsAdded: 0,
              alreadyCredited: false,
              status: order.status,
              provider: 'selar',
              webhookSecretConfigured: cfg.webhookSecretConfigured,
              message: order.failureReason || `Payment ${order.status}. No credits were added.`,
              order: toPublicOrder(order),
              credits: {
                balance: user.remoteCredits + totalPurchased,
                available: user.remoteCredits + totalPurchased,
              },
            },
          };
        }

        // Handle explicit user cancellation before confirmation (never awards credits)
        if (cancelledFlag) {
          const decision = evaluateSelarSettlement({
            order,
            providerStatus: 'cancelled',
            failureReason: 'Payment was cancelled before completion. No credits were added.',
          });
          const settled = applyVerifiedSelarSettlement(selarStoreCache, order.clientReference, decision);
          selarStoreCache = settled.store;
          writeSelarStore(selarStoreCache);
          const totalPurchased = computeUserVerifiedPurchasedCredits(
            selarStoreCache,
            user.id,
            user.email,
          );
          return {
            statusCode: 200,
            body: {
              creditsAdded: 0,
              alreadyCredited: false,
              status: settled.order.status,
              provider: 'selar',
              webhookSecretConfigured: cfg.webhookSecretConfigured,
              message: decision.reason,
              order: toPublicOrder(settled.order),
              credits: {
                balance: user.remoteCredits + totalPurchased,
                available: user.remoteCredits + totalPurchased,
              },
            },
          };
        }

        // If an auto-synced webhook or Gmail receipt for the SAME buyer and SAME pack settled right
        // after checkout started, surface that confirmed paid order so the user sees immediate confirmation.
        if (order.mode === 'live') {
          const orderCreatedMs = Date.parse(order.createdAt) || 0;
          const buyerOrders = listUserSelarOrders(selarStoreCache, user.id, user.email).filter(
            (candidate) => {
              if (candidate.clientReference === order.clientReference) return false;
              if (candidate.mode !== 'live' || candidate.status !== 'paid' || !candidate.creditsAwarded) {
                return false;
              }
              if (candidate.packCode !== order.packCode) return false;
              const isAutoSynced =
                candidate.clientReference.startsWith('MPGM-') ||
                candidate.clientReference.startsWith('MPWH-');
              if (!isAutoSynced) return false;
              const creditedMs = Date.parse(candidate.creditedAt || candidate.updatedAt) || 0;
              return (
                creditedMs >= orderCreatedMs - 60_000 &&
                creditedMs <= orderCreatedMs + 2 * 60 * 60 * 1000
              );
            },
          );
          const recentPaidMatch = buyerOrders[0];
          if (recentPaidMatch) {
            let activeUser = user;
            if (!recentPaidMatch.syncedToUpstream) {
              const { syncedCount } = await syncUnsyncedUserSelarOrdersToUpstream(
                user,
                getBearerTokenFromRequest(req),
              );
              if (syncedCount > 0) {
                activeUser = (await authenticateMedPilotRequest(req, { fresh: true })) ?? user;
              }
            }
            const refreshedMatch =
              selarStoreCache.orders[recentPaidMatch.clientReference] ?? recentPaidMatch;
            const totalPurchased = computeUserVerifiedPurchasedCredits(
              selarStoreCache,
              activeUser.id,
              activeUser.email,
            );
            return {
              statusCode: 200,
              body: {
                creditsAdded: 0,
                alreadyCredited: true,
                status: 'paid',
                provider: 'selar',
                webhookSecretConfigured: cfg.webhookSecretConfigured,
                message: `Selar payment ${refreshedMatch.selarOrderId || refreshedMatch.clientReference} is confirmed (+${refreshedMatch.credits} credits).`,
                order: toPublicOrder(refreshedMatch),
                credits: {
                  balance: activeUser.remoteCredits + totalPurchased,
                  available: activeUser.remoteCredits + totalPurchased,
                },
              },
            };
          }
        }

        const totalPurchased = computeUserVerifiedPurchasedCredits(
          selarStoreCache,
          user.id,
          user.email,
        );
        return {
          statusCode: 200,
          body: {
            creditsAdded: 0,
            alreadyCredited: false,
            status: order.status,
            provider: 'selar',
            webhookSecretConfigured: cfg.webhookSecretConfigured,
            message:
              order.mode === 'test'
                ? 'Awaiting test payment action in Selar Sandbox Terminal.'
                : order.receiptSubmittedAt
                ? 'Receipt submitted and awaiting administrator verification.'
                : cfg.webhookSecretConfigured
                ? 'Awaiting Selar webhook confirmation. This page refreshes automatically once Selar confirms your payment.'
                : 'Completed your Selar checkout? Submit your Selar Receipt / Order ID below to unlock your credits.',
            order: toPublicOrder(order),
            credits: {
              balance: user.remoteCredits + totalPurchased,
              available: user.remoteCredits + totalPurchased,
            },
          },
        };
      });

      res.status(responsePayload.statusCode).json(responsePayload.body);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to verify Selar payment status.',
      });
    }
  });

  app.post('/api/payments/selar/submit-receipt', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to submit a payment receipt.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const clientReference = String(body.clientReference ?? body.reference ?? '').trim();
    const selarOrderId = normalizeSelarReceiptId(body.selarOrderId ?? body.receiptId);
    const receiptNote = typeof body.receiptNote === 'string' ? body.receiptNote.trim() : '';
    const fallbackPack = resolveAuthoritativePack({
      packId: body.packId,
      packCode: body.packCode,
    });

    if (selarOrderId.length < 4) {
      res.status(400).json({
        error: 'Enter your valid Selar Receipt / Order ID (at least 4 characters).',
      });
      return;
    }

    const cfg = resolveSelarEnvConfig(process.env);
    const mutexKey = clientReference || `claim:${user.id}:${selarOrderId.toLowerCase()}`;

    try {
      const responsePayload = await runSerialized(orderMutexMap, mutexKey, async () => {
        let targetRef = clientReference;
        let order = targetRef ? selarStoreCache.orders[targetRef] : undefined;

        if (order && !doesUserOwnOrder(order, user)) {
          return { statusCode: 403, body: { error: 'Access denied for this payment order.' } };
        }
        if (order && order.mode === 'test') {
          return {
            statusCode: 400,
            body: { error: 'Use the Selar Sandbox Terminal buttons for test payments.' },
          };
        }

        // If Gmail Auto-Sync already verified this Selar receipt (e.g. buyer paid under a second email),
        // immediately link and credit it to this signed-in user once without waiting for Admin action.
        const autoClaim = tryClaimUnassignedVerifiedSelarOrder(selarStoreCache, {
          selarOrderId,
          claimingUserId: user.id,
          claimingUserEmail: user.email,
        });
        if (autoClaim.status === 'conflict') {
          return {
            statusCode: 409,
            body: {
              error: `Selar Receipt ID "${selarOrderId}" has already been credited to another account.`,
            },
          };
        }
        if (autoClaim.status === 'claimed' || autoClaim.status === 'already_owned') {
          let activeOrder = autoClaim.order;
          if (autoClaim.status === 'claimed') {
            selarStoreCache = autoClaim.store;
            writeSelarStore(selarStoreCache);
            await syncSelarOrderToUpstreamLovable(activeOrder, {
              userBearerToken: getBearerTokenFromRequest(req),
            });
            activeOrder = selarStoreCache.orders[activeOrder.clientReference] ?? activeOrder;
          }
          const freshUser = activeOrder.syncedToUpstream
            ? (await authenticateMedPilotRequest(req, { fresh: true })) ?? user
            : user;
          const totalPurchased = computeUserVerifiedPurchasedCredits(
            selarStoreCache,
            freshUser.id,
            freshUser.email,
          );
          const creditsNow = autoClaim.status === 'claimed' ? activeOrder.credits : 0;
          return {
            statusCode: 200,
            body: {
              creditsAdded: creditsNow,
              alreadyCredited: autoClaim.status === 'already_owned',
              status: 'paid',
              provider: 'selar',
              webhookSecretConfigured: cfg.webhookSecretConfigured,
              message:
                autoClaim.status === 'claimed'
                  ? `Verified automatically via Gmail Sync! +${activeOrder.credits} credits unlocked for your account.`
                  : `Selar payment ${activeOrder.selarOrderId || activeOrder.clientReference} is already verified and credited (+${activeOrder.credits} credits).`,
              order: toPublicOrder(activeOrder),
              credits: {
                balance: freshUser.remoteCredits + totalPurchased,
                available: freshUser.remoteCredits + totalPurchased,
              },
            },
          };
        }

        if (!order) {
          if (!fallbackPack) {
            return {
              statusCode: 404,
              body: { error: 'Select the credit pack you purchased on Selar and submit your receipt ID.' },
            };
          }

          const conflictBeforeCreate = findConflictingSelarReceiptOwner(selarStoreCache, selarOrderId);
          if (conflictBeforeCreate) {
            return {
              statusCode: 409,
              body: {
                error: `Selar Receipt ID "${selarOrderId}" has already been submitted or credited on another order.`,
              },
            };
          }

          const nowIso = new Date().toISOString();
          targetRef = generateSelarClientReference('MP');
          const createdOrder: StoredSelarOrderRecord = {
            clientReference: targetRef,
            userId: user.id,
            userEmail: user.email,
            customerName: user.fullName || null,
            packId: fallbackPack.id,
            packCode: fallbackPack.code,
            packName: fallbackPack.name,
            credits: fallbackPack.credits,
            amountGhs: fallbackPack.price,
            amountPesewas: fallbackPack.pricePesewas,
            paidAmountPesewas: null,
            currency: fallbackPack.currency || 'GHS',
            status: 'initiated',
            mode: cfg.mode,
            provider: 'selar',
            selarOrderId: null,
            selarTransactionRef: null,
            receiptNote: null,
            receiptSubmittedAt: null,
            verifiedBy: null,
            failureReason: null,
            creditsAwarded: false,
            creditedAt: null,
            checkoutUrl: cfg.productUrls[fallbackPack.code as PackCode] || null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          selarStoreCache.orders[targetRef] = createdOrder;
          order = createdOrder;
        }

        const conflictRef = findConflictingSelarReceiptOwner(
          selarStoreCache,
          selarOrderId,
          order.clientReference,
        );
        if (conflictRef) {
          return {
            statusCode: 409,
            body: {
              error: `Selar Receipt ID "${selarOrderId}" has already been submitted or credited on another order.`,
            },
          };
        }

        const claimed = submitSelarReceiptClaim(selarStoreCache, {
          clientReference: order.clientReference,
          selarOrderId,
          receiptNote,
        });
        selarStoreCache = claimed.store;
        writeSelarStore(selarStoreCache);

        const totalPurchased = computeUserVerifiedPurchasedCredits(
          selarStoreCache,
          user.id,
          user.email,
        );

        return {
          statusCode: 200,
          body: {
            creditsAdded: 0,
            alreadyCredited: false,
            status: claimed.order.status,
            provider: 'selar',
            webhookSecretConfigured: cfg.webhookSecretConfigured,
            message:
              'Selar receipt submitted! Your credits will be added immediately once verified.',
            order: toPublicOrder(claimed.order),
            credits: {
              balance: user.remoteCredits + totalPurchased,
              available: user.remoteCredits + totalPurchased,
            },
          },
        };
      });

      res.status(responsePayload.statusCode).json(responsePayload.body);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to submit Selar receipt.',
      });
    }
  });

  app.get('/api/payments/selar/admin/orders', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const cfg = resolveSelarEnvConfig(process.env);
    const summary = listAllSelarOrdersForAdmin(selarStoreCache);
    res.json({
      ...summary,
      mode: cfg.mode,
      liveConfigured: cfg.liveConfigured,
      webhookSecretConfigured: cfg.webhookSecretConfigured,
    });
  });

  app.post('/api/payments/selar/admin/resolve', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const clientReference = String(body.clientReference ?? '').trim();
    const action = String(body.action ?? '').trim().toLowerCase();
    const customReceipt = normalizeSelarReceiptId(body.selarOrderId);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    if (!clientReference) {
      res.status(400).json({ error: 'clientReference is required.' });
      return;
    }
    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Invalid action. Expected approve or reject.' });
      return;
    }

    const adminLabel = user.email || user.id;

    try {
      const responsePayload = await runSerialized(orderMutexMap, clientReference, async () => {
        const order = selarStoreCache.orders[clientReference];
        if (!order) {
          return { statusCode: 404, body: { error: 'Payment order was not found.' } };
        }

        if (action === 'reject') {
          const decision = evaluateSelarSettlement({
            order,
            providerStatus: 'failed',
            failureReason:
              note || 'Selar receipt could not be verified. No credits were added.',
          });
          const settled = applyVerifiedSelarSettlement(
            selarStoreCache,
            order.clientReference,
            decision,
            { verifiedBy: adminLabel },
          );
          selarStoreCache = settled.store;
          writeSelarStore(selarStoreCache);

          return {
            statusCode: 200,
            body: {
              creditsAdded: 0,
              alreadyCredited: false,
              status: settled.order.status,
              provider: 'selar',
              message: decision.reason,
              order: toPublicOrder(settled.order),
            },
          };
        }

        if (order.creditsAwarded) {
          return {
            statusCode: 200,
            body: {
              creditsAdded: 0,
              alreadyCredited: true,
              status: 'paid',
              provider: 'selar',
              message: `Order ${order.clientReference} was already credited.`,
              order: toPublicOrder(order),
            },
          };
        }

        const resolvedReceipt =
          customReceipt || normalizeSelarReceiptId(order.selarOrderId) || `ADM-${order.clientReference}`;

        const conflictRef = findConflictingSelarReceiptOwner(
          selarStoreCache,
          resolvedReceipt,
          order.clientReference,
        );
        if (conflictRef) {
          return {
            statusCode: 409,
            body: {
              error: `Selar Receipt ID "${resolvedReceipt}" is already linked to order ${conflictRef}.`,
            },
          };
        }

        const decision = evaluateSelarSettlement({
          order,
          providerStatus: 'paid',
          paidAmountMajor: order.amountGhs,
          currency: order.currency,
        });

        const settled = applyVerifiedSelarSettlement(
          selarStoreCache,
          order.clientReference,
          decision,
          {
            selarOrderId: resolvedReceipt,
            selarTransactionRef: resolvedReceipt,
            verifiedBy: adminLabel,
          },
        );
        selarStoreCache = settled.store;
        writeSelarStore(selarStoreCache);

        await syncSelarOrderToUpstreamLovable(settled.order, {
          adminBearerToken: getBearerTokenFromRequest(req),
        });
        const finalOrder = selarStoreCache.orders[settled.order.clientReference] ?? settled.order;

        return {
          statusCode: 200,
          body: {
            creditsAdded: settled.creditsAdded,
            alreadyCredited: decision.alreadyCredited,
            status: finalOrder.status,
            provider: 'selar',
            message: `Verified Selar order ${finalOrder.clientReference} (+${settled.creditsAdded} credits for ${finalOrder.userEmail || finalOrder.userId}).`,
            order: toPublicOrder(finalOrder),
          },
        };
      });

      res.status(responsePayload.statusCode).json(responsePayload.body);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to resolve Selar payment order.',
      });
    }
  });

  app.post('/api/payments/selar/admin/grant', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const buyerEmail = String(body.buyerEmail ?? '').trim().toLowerCase();
    const selarOrderId = normalizeSelarReceiptId(body.selarOrderId ?? body.receiptId);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';
    const pack = resolveAuthoritativePack({
      packId: body.packId,
      packCode: body.packCode,
    });

    if (!buyerEmail || !buyerEmail.includes('@') || !buyerEmail.includes('.')) {
      res.status(400).json({ error: 'Enter a valid student account email address.' });
      return;
    }
    if (!pack) {
      res.status(400).json({ error: 'Select a valid credit pack (Basic, Standard, or Premium).' });
      return;
    }
    if (selarOrderId.length < 4) {
      res.status(400).json({
        error: 'Enter the Selar Receipt / Order ID (at least 4 characters).',
      });
      return;
    }

    const cfg = resolveSelarEnvConfig(process.env);
    const adminLabel = user.email || user.id;

    try {
      const responsePayload = await runSerialized(webhookMutexMap, selarOrderId, async () => {
        const conflictRef = findConflictingSelarReceiptOwner(selarStoreCache, selarOrderId);
        if (conflictRef) {
          return {
            statusCode: 409,
            body: {
              error: `Selar Receipt ID "${selarOrderId}" has already been credited (${conflictRef}).`,
            },
          };
        }

        const nowIso = new Date().toISOString();
        const generatedRef = generateSelarClientReference('MPAD');
        const resolvedUserId =
          resolveRegisteredUserIdByEmail(buyerEmail) || `email:${buyerEmail}`;

        const directOrder: StoredSelarOrderRecord = {
          clientReference: generatedRef,
          userId: resolvedUserId,
          userEmail: buyerEmail,
          customerName: null,
          packId: pack.id,
          packCode: pack.code,
          packName: pack.name,
          credits: pack.credits,
          amountGhs: pack.price,
          amountPesewas: pack.pricePesewas,
          paidAmountPesewas: null,
          currency: pack.currency || 'GHS',
          status: 'initiated',
          mode: cfg.mode,
          provider: 'selar',
          selarOrderId,
          selarTransactionRef: selarOrderId,
          receiptNote: note || null,
          receiptSubmittedAt: nowIso,
          verifiedBy: adminLabel,
          failureReason: null,
          creditsAwarded: false,
          creditedAt: null,
          checkoutUrl: cfg.productUrls[pack.code as PackCode] || null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        selarStoreCache.orders[generatedRef] = directOrder;
        const decision = evaluateSelarSettlement({
          order: directOrder,
          providerStatus: 'paid',
          paidAmountMajor: pack.price,
          currency: pack.currency || 'GHS',
        });

        const settled = applyVerifiedSelarSettlement(
          selarStoreCache,
          generatedRef,
          decision,
          {
            selarOrderId,
            selarTransactionRef: selarOrderId,
            verifiedBy: adminLabel,
            nowIso,
          },
        );
        selarStoreCache = settled.store;
        writeSelarStore(selarStoreCache);

        await syncSelarOrderToUpstreamLovable(settled.order, {
          adminBearerToken: getBearerTokenFromRequest(req),
        });
        const finalOrder = selarStoreCache.orders[settled.order.clientReference] ?? settled.order;

        return {
          statusCode: 200,
          body: {
            creditsAdded: settled.creditsAdded,
            alreadyCredited: false,
            status: finalOrder.status,
            provider: 'selar',
            message: `Credited +${settled.creditsAdded} credits (${pack.name} · ${pack.currency} ${pack.price.toFixed(2)}) to ${buyerEmail}.`,
            order: toPublicOrder(finalOrder),
          },
        };
      });

      res.status(responsePayload.statusCode).json(responsePayload.body);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to credit Selar purchase.',
      });
    }
  });

  app.post('/api/payments/selar/test-complete', async (req: Request, res: Response) => {
    const cfg = resolveSelarEnvConfig(process.env);
    if (cfg.mode !== 'test') {
      res.status(403).json({
        error: 'Test payment simulation is disabled while Selar Live mode is active.',
      });
      return;
    }

    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to simulate test payments.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const clientReference = String(body.clientReference ?? body.reference ?? '').trim();
    const outcome = String(body.outcome ?? '').trim().toLowerCase();
    const customReason = typeof body.failureReason === 'string' ? body.failureReason.trim() : '';

    if (!clientReference) {
      res.status(400).json({ error: 'clientReference is required.' });
      return;
    }
    if (!['paid', 'failed', 'cancelled', 'amount_mismatch'].includes(outcome)) {
      res.status(400).json({
        error: 'Invalid test outcome. Expected paid, failed, cancelled, or amount_mismatch.',
      });
      return;
    }

    const responsePayload = await runSerialized(orderMutexMap, clientReference, async () => {
      const order = selarStoreCache.orders[clientReference];
      if (!order) {
        return { statusCode: 404, body: { error: 'Payment order was not found.' } };
      }
      if (!doesUserOwnOrder(order, user)) {
        return { statusCode: 403, body: { error: 'Access denied for this payment order.' } };
      }
      if (order.mode !== 'test') {
        return { statusCode: 403, body: { error: 'Live payment orders cannot be simulated.' } };
      }

      const decision =
        outcome === 'paid'
          ? evaluateSelarSettlement({
              order,
              providerStatus: 'paid',
              paidAmountMajor: order.amountGhs,
              currency: order.currency,
            })
          : outcome === 'amount_mismatch'
          ? evaluateSelarSettlement({
              order,
              providerStatus: 'paid',
              paidAmountMajor: Math.max(0.01, Number((order.amountGhs * 0.1).toFixed(2))),
              currency: order.currency,
            })
          : outcome === 'cancelled'
          ? evaluateSelarSettlement({
              order,
              providerStatus: 'cancelled',
              failureReason: customReason || 'Customer cancelled the Selar test checkout. No credits added.',
            })
          : evaluateSelarSettlement({
              order,
              providerStatus: 'failed',
              failureReason:
                customReason ||
                'Card / Mobile Money authorization declined on test checkout. No credits added.',
            });

      const testSelarId =
        outcome === 'paid'
          ? `SLR-TEST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
          : null;

      const settled = applyVerifiedSelarSettlement(selarStoreCache, clientReference, decision, {
        selarOrderId: testSelarId,
        selarTransactionRef: testSelarId,
      });
      selarStoreCache = settled.store;
      writeSelarStore(selarStoreCache);

      const totalPurchased = computeUserVerifiedPurchasedCredits(
        selarStoreCache,
        user.id,
        user.email,
      );

      return {
        statusCode: 200,
        body: {
          creditsAdded: settled.creditsAdded,
          alreadyCredited: decision.alreadyCredited,
          status: settled.order.status,
          provider: 'selar',
          message: decision.reason,
          order: toPublicOrder(settled.order),
          credits: {
            balance: user.remoteCredits + totalPurchased,
            available: user.remoteCredits + totalPurchased,
          },
        },
      };
    });

    res.status(responsePayload.statusCode).json(responsePayload.body);
  });

  app.post('/api/payments/selar/webhook', async (req: Request, res: Response) => {
    const cfg = resolveSelarEnvConfig(process.env);
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    const authCheck = verifySelarWebhookAuth({
      webhookSecret: cfg.webhookSecret,
      rawBody: rawBody ?? JSON.stringify(req.body ?? {}),
      headers: req.headers,
      queryToken: typeof req.query.token === 'string' ? req.query.token : null,
    });

    if (!authCheck.authorized) {
      res.status(401).json({
        received: false,
        error:
          authCheck.method === 'missing_secret'
            ? 'Selar webhook secret is not configured on this server.'
            : 'Invalid Selar webhook signature or secret token.',
      });
      return;
    }

    let parsedEvent;
    try {
      parsedEvent = parseSelarWebhookPayload(req.body);
    } catch (err) {
      res.status(400).json({
        received: false,
        error: err instanceof Error ? err.message : 'Invalid Selar webhook payload.',
      });
      return;
    }

    try {
      const outcome = await runSerialized(webhookMutexMap, parsedEvent.selarOrderId, async () => {
        // 1) Fast idempotency check by Selar Order ID
        const existingReceipt = selarStoreCache.processedSelarReceipts[parsedEvent.selarOrderId];
        if (existingReceipt) {
          return {
            received: true,
            status: 'paid',
            creditsAdded: 0,
            alreadyCredited: true,
            clientReference: existingReceipt.clientReference,
          };
        }

        // 2) Resolve authoritative pack from Selar product ID / URL slug / name / exact GHS amount
        const matchedPack = matchSelarPack(parsedEvent, cfg);

        // 3) Match existing pending/initiated order or record an unclaimed verified order for the buyer email
        let targetOrder = findMatchingPendingOrderForWebhook(selarStoreCache, {
          clientReferenceHint: parsedEvent.clientReferenceHint,
          buyerEmail: parsedEvent.buyerEmail,
          packCode: matchedPack?.code ?? null,
        });

        if (!targetOrder) {
          if (!matchedPack) {
            return {
              received: false,
              statusCode: 400,
              error: 'Unable to match Selar product to a Med Pilot AI credit pack.',
            };
          }
          if (!parsedEvent.buyerEmail) {
            return {
              received: false,
              statusCode: 400,
              error: 'Selar webhook payload is missing buyer email for credit attribution.',
            };
          }

          const nowIso = new Date().toISOString();
          const generatedRef = generateSelarClientReference('MPWH');
          const resolvedUserId =
            resolveRegisteredUserIdByEmail(parsedEvent.buyerEmail) || `email:${parsedEvent.buyerEmail}`;

          const directOrder: StoredSelarOrderRecord = {
            clientReference: generatedRef,
            userId: resolvedUserId,
            userEmail: parsedEvent.buyerEmail,
            packId: matchedPack.id,
            packCode: matchedPack.code,
            packName: matchedPack.name,
            credits: matchedPack.credits,
            amountGhs: matchedPack.price,
            amountPesewas: matchedPack.pricePesewas,
            paidAmountPesewas: null,
            currency: matchedPack.currency || 'GHS',
            status: 'initiated',
            mode: cfg.mode,
            provider: 'selar',
            selarOrderId: parsedEvent.selarOrderId,
            selarTransactionRef: parsedEvent.selarTransactionRef,
            failureReason: null,
            creditsAwarded: false,
            creditedAt: null,
            checkoutUrl: cfg.productUrls[matchedPack.code as PackCode] || null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          selarStoreCache.orders[generatedRef] = directOrder;
          targetOrder = directOrder;
        }

        const decision = evaluateSelarSettlement({
          order: targetOrder,
          providerStatus: parsedEvent.providerStatus,
          paidAmountMajor: parsedEvent.amountMajor,
          currency: parsedEvent.currency,
          failureReason: parsedEvent.message,
        });

        const settled = applyVerifiedSelarSettlement(
          selarStoreCache,
          targetOrder.clientReference,
          decision,
          {
            selarOrderId: parsedEvent.selarOrderId,
            selarTransactionRef: parsedEvent.selarTransactionRef,
          },
        );
        selarStoreCache = settled.store;
        writeSelarStore(selarStoreCache);

        if (settled.creditsAdded > 0) {
          await syncSelarOrderToUpstreamLovable(settled.order);
        }

        return {
          received: true,
          status: settled.order.status,
          creditsAdded: settled.creditsAdded,
          alreadyCredited: decision.alreadyCredited,
          clientReference: settled.order.clientReference,
        };
      });

      if ('statusCode' in outcome && outcome.statusCode && outcome.statusCode >= 400) {
        res.status(outcome.statusCode).json({ received: false, error: outcome.error });
        return;
      }

      res.json(outcome);
    } catch (err) {
      res.status(500).json({
        received: false,
        error: err instanceof Error ? err.message : 'Failed to process Selar webhook.',
      });
    }
  });

  app.post('/api/payments/selar/admin/test-gmail-parse', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const cfg = resolveSelarEnvConfig(process.env);
    const parsed = parseSelarGmailReceipt({
      messageId: body.messageId || 'preview-msg',
      subject: body.subject,
      from: body.from || 'receipts@selar.co',
      textBody: body.textBody,
      htmlBody: body.htmlBody,
      merchantEmail: user.email || null,
    });
    const matchedPack = parsed.isSelarSaleReceipt ? matchSelarPack(parsed, cfg) : null;

    res.json({
      parsed,
      matchedPack,
    });
  });

  app.post('/api/payments/selar/gmail-sync', async (req: Request, res: Response) => {
    const cfg = resolveSelarEnvConfig(process.env);
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    const authCheck = verifySelarWebhookAuth({
      webhookSecret: cfg.webhookSecret,
      rawBody: rawBody ?? JSON.stringify(req.body ?? {}),
      headers: req.headers,
      queryToken: typeof req.query.token === 'string' ? req.query.token : null,
    });

    if (!authCheck.authorized) {
      res.status(401).json({
        received: false,
        error:
          authCheck.method === 'missing_secret'
            ? 'SELAR_WEBHOOK_SECRET is not configured on this server.'
            : 'Invalid webhook secret for Gmail receipt sync.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const merchantEmailHint =
      (typeof body.merchantEmail === 'string' ? body.merchantEmail.trim() : '') ||
      (process.env.SELAR_MERCHANT_EMAIL || '').trim() ||
      null;
    const boundedTextBody =
      typeof body.textBody === 'string' ? body.textBody.slice(0, 100_000) : body.textBody;
    const boundedHtmlBody =
      typeof body.htmlBody === 'string' ? body.htmlBody.slice(0, 100_000) : body.htmlBody;
    const parsed = parseSelarGmailReceipt({
      messageId: body.messageId,
      subject: body.subject,
      from: body.from,
      textBody: boundedTextBody,
      htmlBody: boundedHtmlBody,
      merchantEmail: merchantEmailHint,
    });

    if (!parsed.isSelarSaleReceipt || parsed.providerStatus === 'pending') {
      res.json({
        received: true,
        ignored: true,
        creditsAdded: 0,
        reason: parsed.ignoreReason || 'Non-sale or unconfirmed email ignored.',
      });
      return;
    }

    try {
      const outcome = await runSerialized(webhookMutexMap, parsed.selarOrderId, async () => {
        const existingReceipt =
          selarStoreCache.processedSelarReceipts[parsed.selarOrderId] ||
          (parsed.gmailMessageKey
            ? selarStoreCache.processedSelarReceipts[parsed.gmailMessageKey]
            : undefined);
        if (existingReceipt) {
          return {
            received: true,
            status: 'paid',
            creditsAdded: 0,
            alreadyCredited: true,
            clientReference: existingReceipt.clientReference,
            selarOrderId: existingReceipt.selarOrderId,
            buyerEmail: existingReceipt.userEmail,
            packCode: existingReceipt.packCode,
          };
        }

        const matchedPack = matchSelarPack(parsed, cfg);
        let targetOrder = findMatchingPendingOrderForWebhook(selarStoreCache, {
          buyerEmail: parsed.buyerEmail,
          packCode: matchedPack?.code ?? null,
          selarOrderId: parsed.selarOrderId,
        });

        if (!targetOrder) {
          if (!matchedPack) {
            return {
              received: false,
              statusCode: 400,
              error: `Unable to match Selar email (${parsed.productName || 'unknown product'} / ${parsed.currency || ''} ${parsed.amountMajor ?? ''}) to Basic, Standard, or Premium pack.`,
            };
          }
          if (!parsed.buyerEmail) {
            return {
              received: false,
              statusCode: 400,
              error: 'Selar receipt email did not include a buyer email address.',
            };
          }

          const nowIso = new Date().toISOString();
          const generatedRef = generateSelarClientReference('MPGM');
          const resolvedUserId =
            resolveRegisteredUserIdByEmail(parsed.buyerEmail) || `email:${parsed.buyerEmail}`;

          const directOrder: StoredSelarOrderRecord = {
            clientReference: generatedRef,
            userId: resolvedUserId,
            userEmail: parsed.buyerEmail,
            customerName: parsed.buyerName,
            packId: matchedPack.id,
            packCode: matchedPack.code,
            packName: matchedPack.name,
            credits: matchedPack.credits,
            amountGhs: matchedPack.price,
            amountPesewas: matchedPack.pricePesewas,
            paidAmountPesewas: null,
            currency: matchedPack.currency || 'GHS',
            status: 'initiated',
            mode: cfg.mode,
            provider: 'selar',
            selarOrderId: parsed.selarOrderId,
            selarTransactionRef: parsed.selarOrderId,
            receiptNote: 'Synced automatically from Gmail receipt',
            receiptSubmittedAt: nowIso,
            verifiedBy: 'gmail-auto-sync',
            failureReason: null,
            creditsAwarded: false,
            creditedAt: null,
            checkoutUrl: cfg.productUrls[matchedPack.code as PackCode] || null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          selarStoreCache.orders[generatedRef] = directOrder;
          targetOrder = directOrder;
        }

        const decision = evaluateSelarSettlement({
          order: targetOrder,
          providerStatus: parsed.providerStatus,
          paidAmountMajor: parsed.amountMajor,
          currency: parsed.currency,
          failureReason:
            parsed.providerStatus !== 'paid'
              ? `Selar Gmail alert status: ${parsed.providerStatus}`
              : null,
        });

        const settled = applyVerifiedSelarSettlement(
          selarStoreCache,
          targetOrder.clientReference,
          decision,
          {
            selarOrderId: parsed.selarOrderId,
            selarTransactionRef: parsed.selarOrderId,
            verifiedBy: 'gmail-auto-sync',
          },
        );

        const nextStore = { ...settled.store };
        if (settled.creditsAdded > 0 && parsed.gmailMessageKey) {
          nextStore.processedSelarReceipts = {
            ...nextStore.processedSelarReceipts,
            [parsed.gmailMessageKey]: {
              clientReference: settled.order.clientReference,
              selarOrderId: parsed.selarOrderId,
              userId: settled.order.userId,
              userEmail: settled.order.userEmail,
              packCode: settled.order.packCode,
              creditsAwarded: settled.order.credits,
              settledAt: settled.order.creditedAt || new Date().toISOString(),
            },
          };
        }

        selarStoreCache = nextStore;
        writeSelarStore(selarStoreCache);

        if (settled.creditsAdded > 0) {
          await syncSelarOrderToUpstreamLovable(settled.order);
        }

        return {
          received: true,
          status: settled.order.status,
          creditsAdded: settled.creditsAdded,
          alreadyCredited: decision.alreadyCredited,
          clientReference: settled.order.clientReference,
          selarOrderId: parsed.selarOrderId,
          buyerEmail: settled.order.userEmail,
          packCode: settled.order.packCode,
        };
      });

      if ('statusCode' in outcome && outcome.statusCode && outcome.statusCode >= 400) {
        res.status(outcome.statusCode).json({ received: false, error: outcome.error });
        return;
      }

      res.json(outcome);
    } catch (err) {
      res.status(500).json({
        received: false,
        error: err instanceof Error ? err.message : 'Failed to sync Selar Gmail receipt.',
      });
    }
  });

  // =========================================================================
  // Server-Side Credit Ledger, Chat Charging & Shared Case Pool (Daily 10am + 24h Rotation)
  // =========================================================================
  function readCreditLedger(): CreditLedgerStoreState {
    try {
      if (!fs.existsSync(CREDIT_LEDGER_STORE_PATH)) return createEmptyCreditLedgerStore();
      const raw = fs.readFileSync(CREDIT_LEDGER_STORE_PATH, 'utf8');
      return normalizeCreditLedgerStore(JSON.parse(raw));
    } catch {
      return createEmptyCreditLedgerStore();
    }
  }

  function writeCreditLedger(data: CreditLedgerStoreState): void {
    try {
      const tmpPath = `${CREDIT_LEDGER_STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, CREDIT_LEDGER_STORE_PATH);
    } catch {
      try {
        fs.writeFileSync(CREDIT_LEDGER_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  let creditLedgerCache: CreditLedgerStoreState = readCreditLedger();

  function readCasePoolStore(): CasePoolStoreState {
    const seeded = buildSeededPoolCases();
    try {
      if (!fs.existsSync(PHARMACY_CASES_STORE_PATH)) {
        const fresh: CasePoolStoreState = {
          pool: seeded,
          userStates: {},
          emailAliases: {},
          lastDailyDropDateKey: null,
          lastDailyDropAt: null,
        };
        writeCasePoolStore(fresh);
        return fresh;
      }

      const raw = fs.readFileSync(PHARMACY_CASES_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      // Migrate legacy user-bucketed map format if present
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !Array.isArray(parsed.pool)) {
        const migratedPool: PoolCaseEntry[] = [...seeded];
        const seenIds = new Set(migratedPool.map((c) => c.id));
        const userStates: Record<string, Record<string, UserCaseVisibilityState>> = {};

        for (const [bucket, items] of Object.entries(parsed)) {
          if (!Array.isArray(items)) continue;
          const bucketState: Record<string, UserCaseVisibilityState> = {};
          for (const rawItem of items) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const rec = rawItem as Record<string, unknown>;
            const id = typeof rec.id === 'string' ? rec.id : '';
            if (!id) continue;
            if (!seenIds.has(id)) {
              seenIds.add(id);
              const rawKey = (rec.answerKey || {}) as Record<string, unknown>;
              migratedPool.push({
                id,
                difficulty: normalizeCaseDifficultyValue(rec.difficulty),
                topic: String(rec.topic ?? 'Community Pharmacy'),
                title: String(rec.title ?? 'Community Pharmacy Case'),
                case: (rec.case ?? {}) as PoolCaseEntry['case'],
                citations: Array.isArray(rec.citations) ? (rec.citations as PoolCaseEntry['citations']) : [],
                created_at:
                  typeof rec.created_at === 'string' ? rec.created_at : new Date().toISOString(),
                releasedAt:
                  typeof rec.created_at === 'string' ? rec.created_at : new Date().toISOString(),
                createdBy: 'admin',
                createdByUserId: bucket,
                answerKey: {
                  expectedDiagnosis: String(rawKey.expectedDiagnosis ?? rec.title ?? ''),
                  expectedDisposition: String(rawKey.expectedDisposition ?? ''),
                  expectedTreatment: Array.isArray(rawKey.expectedTreatment)
                    ? rawKey.expectedTreatment.map(String)
                    : [],
                  keyReasoningPoints: Array.isArray(rawKey.keyReasoningPoints)
                    ? rawKey.keyReasoningPoints.map(String)
                    : [],
                },
              });
            }
            const attempts = Array.isArray(rec.attempts)
              ? (rec.attempts as UserCaseVisibilityState['attempts'])
              : [];
            bucketState[id] = {
              appearedAt:
                typeof rec.created_at === 'string' ? rec.created_at : new Date().toISOString(),
              cycle: 0,
              unlocked: true,
              unlockedAt:
                typeof rec.created_at === 'string' ? rec.created_at : new Date().toISOString(),
              solved: attempts.length > 0,
              solvedAt: attempts[0]?.created_at ?? null,
              attempts,
            };
          }
          userStates[bucket] = bucketState;
        }

        const migrated: CasePoolStoreState = {
          pool: migratedPool,
          userStates,
          emailAliases: {},
          lastDailyDropDateKey: null,
          lastDailyDropAt: null,
        };
        writeCasePoolStore(migrated);
        return migrated;
      }

      const poolRaw = Array.isArray(parsed?.pool) ? (parsed.pool as PoolCaseEntry[]) : [];
      const seen = new Set(poolRaw.map((c) => c.id));
      const mergedPool = [...poolRaw];
      let addedSeeded = false;
      for (const s of seeded) {
        if (!seen.has(s.id)) {
          mergedPool.push(s);
          addedSeeded = true;
        }
      }

      const loaded: CasePoolStoreState = {
        pool: mergedPool,
        userStates:
          parsed?.userStates && typeof parsed.userStates === 'object' && !Array.isArray(parsed.userStates)
            ? (parsed.userStates as Record<string, Record<string, UserCaseVisibilityState>>)
            : {},
        emailAliases:
          parsed?.emailAliases &&
          typeof parsed.emailAliases === 'object' &&
          !Array.isArray(parsed.emailAliases)
            ? (parsed.emailAliases as Record<string, string>)
            : {},
        lastDailyDropDateKey:
          typeof parsed?.lastDailyDropDateKey === 'string' ? parsed.lastDailyDropDateKey : null,
        lastDailyDropAt:
          typeof parsed?.lastDailyDropAt === 'string' ? parsed.lastDailyDropAt : null,
      };
      if (addedSeeded) {
        writeCasePoolStore(loaded);
      }
      return loaded;
    } catch {
      return {
        pool: seeded,
        userStates: {},
        emailAliases: {},
        lastDailyDropDateKey: null,
        lastDailyDropAt: null,
      };
    }
  }

  function writeCasePoolStore(store: CasePoolStoreState): void {
    try {
      const tmpPath = `${PHARMACY_CASES_STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmpPath, PHARMACY_CASES_STORE_PATH);
    } catch {
      try {
        fs.writeFileSync(PHARMACY_CASES_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
      } catch {
        // Ignore read-only fs errors
      }
    }
  }

  let casePoolStoreCache: CasePoolStoreState = readCasePoolStore();

  interface StgPassageResult {
    documentTitle: string;
    chapter?: string;
    section?: string;
    pageStart?: number;
    excerpt?: string;
  }

  function isLikelyTocOrIndexExcerpt(excerpt: string): boolean {
    const clean = excerpt.trim();
    if (!clean) return true;
    if (/^table of contents\b/i.test(clean)) return true;
    const dotLeaderLines = (clean.match(/\.{4,}\s*\d+/g) || []).length;
    const lines = clean.split('\n').filter((l) => l.trim().length > 0);
    if (dotLeaderLines >= 2 && dotLeaderLines >= Math.floor(lines.length / 2)) {
      return true;
    }
    if (clean.length < 120 && /\bsee\s+(?:also\s+)?(?:chapter|section|page)\b/i.test(clean)) {
      return true;
    }
    return false;
  }

  async function searchLovableStgKnowledge(
    bearerToken: string,
    query: string,
    maxResults = 4,
  ): Promise<StgPassageResult[]> {
    const cleanQuery = query.trim();
    if (!cleanQuery || !bearerToken) return [];
    const result = await callUpstreamAdminApi(bearerToken, 'admin.knowledge.testSearch', {
      query: cleanQuery,
    });
    if (!result.ok || !result.data) return [];
    const rawPassages = Array.isArray(result.data.passages) ? result.data.passages : [];
    const substantive: StgPassageResult[] = [];
    const fallbackPassages: StgPassageResult[] = [];
    for (const p of rawPassages) {
      if (!p || typeof p !== 'object') continue;
      const rec = p as Record<string, unknown>;
      const excerpt = String(rec.excerpt ?? rec.content ?? rec.text ?? '').trim();
      const documentTitle =
        String(rec.documentTitle ?? rec.document_title ?? 'Ghana Standard Treatment Guidelines').trim() ||
        'Ghana Standard Treatment Guidelines';
      const mappedItem: StgPassageResult = {
        documentTitle,
        ...(rec.chapter ? { chapter: String(rec.chapter).trim() } : {}),
        ...(rec.section ? { section: String(rec.section).trim() } : {}),
        ...(typeof rec.pageStart === 'number'
          ? { pageStart: rec.pageStart }
          : typeof rec.page_start === 'number'
          ? { pageStart: rec.page_start }
          : {}),
        ...(excerpt ? { excerpt } : {}),
      };
      if (isLikelyTocOrIndexExcerpt(excerpt)) {
        fallbackPassages.push(mappedItem);
      } else {
        substantive.push(mappedItem);
      }
    }
    const ordered = substantive.length > 0 ? substantive : fallbackPassages;
    return ordered.slice(0, maxResults);
  }

  async function searchLovableStgPassagesMulti(
    bearerToken: string,
    queries: readonly string[],
    maxTotal = 6,
  ): Promise<StgPassageResult[]> {
    const cleanQueries = queries.map((q) => q.trim()).filter(Boolean).slice(0, 4);
    if (cleanQueries.length === 0) return [];
    const results = await Promise.all(
      cleanQueries.map((q) => searchLovableStgKnowledge(bearerToken, q, 3)),
    );
    const seen = new Set<string>();
    const combined: StgPassageResult[] = [];
    for (const list of results) {
      for (const item of list) {
        const key = `${item.documentTitle}|${item.section ?? ''}|${(item.excerpt ?? '').slice(0, 80)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push(item);
        if (combined.length >= maxTotal) return combined;
      }
    }
    return combined;
  }

  function parseSseTextPayload(rawSse: string): {
    text: string;
    conversationId: string | null;
    citations: ChatSourceCitation[];
    errorMessage: string | null;
  } {
    const normalized = rawSse.replace(/\r\n/g, '\n');
    const blocks = normalized.split('\n\n');
    let text = '';
    let conversationId: string | null = null;
    let citations: ChatSourceCitation[] = [];
    let errorMessage: string | null = null;

    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of trimmed.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      const dataStr = dataLines.join('\n');
      if (!dataStr || dataStr === '[DONE]') continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(dataStr) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (typeof parsed.conversationId === 'string' && parsed.conversationId) {
        conversationId = parsed.conversationId;
      }
      if (Array.isArray(parsed.citations)) {
        citations = parsed.citations as ChatSourceCitation[];
      }
      if (eventName === 'delta') {
        const chunk =
          (typeof parsed.content === 'string' ? parsed.content : '') ||
          (typeof parsed.delta === 'string' ? parsed.delta : '');
        if (chunk) text += chunk;
      } else if (eventName === 'error') {
        errorMessage =
          typeof parsed.message === 'string'
            ? parsed.message
            : typeof parsed.error === 'string'
            ? parsed.error
            : 'Lovable AI streaming error.';
      }
    }

    return { text, conversationId, citations, errorMessage };
  }

  async function invokeLovableAiChat(
    bearerToken: string,
    message: string,
    options?: { timeoutMs?: number },
  ): Promise<{ text: string; citations: ChatSourceCitation[] }> {
    if (!bearerToken) {
      const err = new Error('Authentication required for Lovable AI.') as Error & { status?: number };
      err.status = 401;
      throw err;
    }

    const res = await fetch(MEDPILOT_UPSTREAM_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        action: 'chat.send',
        payload: {
          message,
          stream: false,
        },
      }),
      signal: AbortSignal.timeout(options?.timeoutMs ?? 65_000),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    let conversationId: string | null = null;
    let assistantText = '';
    let citations: ChatSourceCitation[] = [];

    if (contentType.includes('text/event-stream')) {
      const rawStreamText = await res.text();
      const parsedSse = parseSseTextPayload(rawStreamText);
      conversationId = parsedSse.conversationId;
      citations = parsedSse.citations;
      assistantText = parsedSse.text.trim();
      if (parsedSse.errorMessage && !assistantText) {
        const err = new Error(parsedSse.errorMessage) as Error & { status?: number };
        err.status = res.ok ? 502 : res.status;
        throw err;
      }
    } else {
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const errObj =
        json?.error && typeof json.error === 'object'
          ? (json.error as Record<string, unknown>)
          : null;
      if (!res.ok || json?.success === false) {
        const errMsg = errObj?.message
          ? String(errObj.message)
          : typeof json?.error === 'string'
          ? json.error
          : `Lovable AI chat returned HTTP ${res.status}.`;
        const err = new Error(errMsg) as Error & { status?: number };
        err.status = res.status || 502;
        throw err;
      }
      const data =
        json?.data && typeof json.data === 'object'
          ? (json.data as Record<string, unknown>)
          : (json ?? {});
      conversationId =
        typeof data.conversationId === 'string' && data.conversationId ? data.conversationId : null;
      const assistantMsg =
        data.assistantMessage && typeof data.assistantMessage === 'object'
          ? (data.assistantMessage as Record<string, unknown>)
          : null;
      assistantText = String(assistantMsg?.content ?? data.content ?? '').trim();
      const rawCitations = data.citations ?? assistantMsg?.citations;
      if (Array.isArray(rawCitations)) {
        citations = rawCitations as ChatSourceCitation[];
      }
    }

    if (conversationId) {
      void callUpstreamAdminApi(bearerToken, 'chat.delete', { conversationId }).catch(() => undefined);
    }

    if (!assistantText) {
      const err = new Error('Lovable AI returned an empty response.') as Error & { status?: number };
      err.status = 502;
      throw err;
    }

    return { text: assistantText, citations };
  }

  async function generateTestAnswersViaLovable(
    bearerToken: string,
    batch: IncomingAnswerRequestQuestion[],
  ): Promise<GeneratedAnswerItem[]> {
    const formattedQuestions = batch
      .map((q, idx) => {
        const optionLines = q.options.map((opt, optIdx) => `  ${optIdx}: ${opt}`).join('\n');
        return `Item ${idx + 1} (questionId: "${q.id}")\nQuestion: ${q.question}\nOptions:\n${optionLines}`;
      })
      .join('\n\n');

    const searchSample = batch
      .slice(0, 3)
      .map((q) => q.question.slice(0, 90))
      .join(' ');
    const stgPassages = await searchLovableStgKnowledge(bearerToken, searchSample, 4);
    const stgContext =
      stgPassages.length > 0
        ? `Ghana STG Reference Excerpts:\n${stgPassages
            .map((p, i) => `[${i + 1}] ${p.documentTitle}: ${(p.excerpt ?? '').slice(0, 320)}`)
            .join('\n')}\n\n`
        : '';

    const prompt = [
      'You are a senior Ghanaian clinical pharmacist and educator aligned with the Ghana Standard Treatment Guidelines (STG) and Pharmacy Act 857 / Public Health Act 851.',
      stgContext +
        'Select the single best answer (0-based correctIndex into each item\'s Options array) for every MCQ below, and write a crisp 1-2 sentence Ghana STG rationale.',
      'Return ONLY a valid JSON array matching each exact questionId (no text outside the JSON array):',
      '[{"questionId": string, "correctIndex": number, "explanation": string}]',
      '',
      formattedQuestions,
    ].join('\n');

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const reply = await invokeLovableAiChat(bearerToken, prompt, { timeoutMs: 65_000 });
        const parsed = parseJsonFromAiResponse(reply.text);
        if (!Array.isArray(parsed)) {
          throw new Error('Lovable AI response was not a JSON array.');
        }

        const byId = new Map<string, IncomingAnswerRequestQuestion>(batch.map((q) => [q.id, q]));
        const validated: GeneratedAnswerItem[] = [];

        for (const entry of parsed) {
          if (!entry || typeof entry !== 'object') continue;
          const row = entry as Record<string, unknown>;
          const qId = typeof row.questionId === 'string' ? row.questionId.trim() : '';
          const sourceQ = byId.get(qId);
          if (!sourceQ) continue;

          const idx =
            typeof row.correctIndex === 'number' ? row.correctIndex : Number(row.correctIndex);
          if (!Number.isInteger(idx) || idx < 0 || idx >= sourceQ.options.length) continue;

          const explanation =
            typeof row.explanation === 'string' && row.explanation.trim()
              ? row.explanation.trim()
              : '';

          validated.push({
            questionId: qId,
            correctIndex: idx,
            explanation,
          });
        }

        return validated;
      } catch (err) {
        lastError = err;
        const status = extractUpstreamErrorStatus(err);
        const retryable = status === 429 || status >= 500 || err instanceof SyntaxError;
        if (!retryable || attempt === 2) {
          throw err;
        }
        await sleep(500 * Math.pow(2, attempt));
      }
    }

    throw lastError;
  }

  async function generateSingleStgCaseViaLovable(params: {
    bearerToken: string;
    difficulty: CaseDifficulty;
    topic?: string;
    createdBy: 'admin' | 'daily_drop';
    createdByUserId: string | null;
    releasedAtIso?: string;
    extraExcludedKeys?: string[];
  }): Promise<PoolCaseEntry> {
    const cleanList = (val: unknown): string[] =>
      Array.isArray(val) ? val.map((item) => String(item ?? '').trim()).filter(Boolean) : [];

    const extraExcluded = [...(params.extraExcludedKeys ?? [])];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const picked = pickWeightedUnusedStgCondition(casePoolStoreCache.pool, {
        requestedTopic: params.topic,
        extraExcludedKeys: extraExcluded,
      });
      const condition = picked.condition;

      // Gather existing vignettes on this same condition & recent pool summaries to strictly prevent repetition
      const sameConditionCases = casePoolStoreCache.pool.filter((c) =>
        resolvePoolCaseConditionKeys(c).includes(condition.key),
      );
      const avoidSamples = [
        ...sameConditionCases.slice(0, 6),
        ...casePoolStoreCache.pool.slice(0, 8),
      ]
        .map((c) => `${c.title} — ${c.case?.presentingComplaint || ''}`.trim())
        .filter(Boolean);
      const recentSummaries = Array.from(new Set(avoidSamples)).slice(0, 12);

      // Query Lovable's saved Ghana STG vector store for authoritative clinical guidance
      const stgQueries = [condition.name, ...condition.aliases.slice(0, 1)];
      const stgPassages = await searchLovableStgPassagesMulti(params.bearerToken, stgQueries, 5);
      const stgReferenceBlock =
        stgPassages.length > 0
          ? `Ghana Standard Treatment Guidelines (STG) Knowledge Base Excerpts for "${condition.name}":\n${stgPassages
              .map(
                (p, idx) =>
                  `[${idx + 1}] ${p.documentTitle}${p.chapter ? ` · ${p.chapter}` : ''}${p.section ? ` · ${p.section}` : ''}: ${(p.excerpt ?? '').slice(0, 420)}`,
              )
              .join('\n')}`
          : `Use the Ghana Standard Treatment Guidelines (7th Ed) stored in the Med Pilot knowledge base for "${condition.name}".`;

      const variationSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const basePrompt = buildPharmacyCaseGenerationPrompt({
        difficulty: params.difficulty,
        topic: condition.name,
        recentSummaries,
        variationSeed: `${variationSeed}-cycle${picked.cycleNumber}`,
      });

      const fullPrompt = [
        basePrompt,
        stgReferenceBlock,
        picked.cycleNumber > 1
          ? `Repetition Prevention Notice: Previous cases in the pool already covered "${condition.name}". You MUST invent a completely different patient demographic (age/sex/pregnancy or comorbidity status), different presenting counter complaint, and different clinical twist.`
          : '',
        'Return ONLY a single valid JSON object matching this exact schema (no conversational text outside JSON):',
        JSON.stringify({
          title: 'Short non-revealing clinical case title (save diagnostic answer for answerKey)',
          topic: condition.name,
          patient: 'Age, sex, relevant context at pharmacy counter',
          presentingComplaint: 'What customer asks/complains of without spoiling diagnosis',
          history: 'Concise WWHAM history, medicines, allergies, red-flag negatives/positives',
          symptoms: ['Symptom 1', 'Symptom 2'],
          vitalSigns: ['Pharmacy vital check e.g. Temp / BP / HR'],
          examinationFindings: ['Externally visible pharmacy counter finding'],
          investigations: ['Point-of-care test available in pharmacy if applicable (RDT/glucometer) or none'],
          task: 'State your working impression/differential diagnosis and outline your pharmacy management, counseling, and referral plan.',
          citations: [{ documentTitle: 'Ghana Standard Treatment Guidelines', chapter: '...', section: '...' }],
          answerKey: {
            expectedDiagnosis: condition.name,
            expectedDisposition: 'OTC / Pharmacist-guided STG therapy OR Prompt Hospital Referral',
            expectedTreatment: ['Step 1...', 'Step 2...'],
            keyReasoningPoints: ['Point 1...', 'Point 2...'],
          },
        }),
      ]
        .filter(Boolean)
        .join('\n\n');

      const lovableReply = await invokeLovableAiChat(params.bearerToken, fullPrompt, {
        timeoutMs: 70_000,
      });
      const parsed = parseJsonFromAiResponse(lovableReply.text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        continue;
      }

      const title = String(parsed.title ?? `${condition.name} Pharmacy Vignette`).trim();
      const presentingComplaint = String(parsed.presentingComplaint ?? '').trim();
      const rawKey =
        parsed.answerKey && typeof parsed.answerKey === 'object'
          ? (parsed.answerKey as Record<string, unknown>)
          : {};
      const expectedDiagnosis = String(rawKey.expectedDiagnosis ?? condition.name).trim();

      if (
        attempt < 2 &&
        isDuplicatePoolCase(
          {
            title,
            topic: condition.name,
            conditionKey: condition.key,
            presentingComplaint,
            expectedDiagnosis,
          },
          casePoolStoreCache.pool,
        )
      ) {
        extraExcluded.push(condition.key);
        continue;
      }

      const rawCitations = Array.isArray(parsed.citations) ? parsed.citations : [];
      const modelCitations: ChatSourceCitation[] = rawCitations
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          documentTitle: String(c.documentTitle ?? 'Ghana Standard Treatment Guidelines').trim(),
          ...(c.chapter ? { chapter: String(c.chapter).trim() } : {}),
          ...(c.section ? { section: String(c.section).trim() } : {}),
        }));

      const kbCitations: ChatSourceCitation[] = stgPassages.slice(0, 2).map((p) => ({
        documentTitle: p.documentTitle,
        ...(p.chapter ? { chapter: p.chapter } : {}),
        ...(p.section ? { section: p.section } : {}),
        ...(typeof p.pageStart === 'number' ? { pageStart: p.pageStart } : {}),
      }));

      const citations =
        kbCitations.length > 0
          ? kbCitations
          : lovableReply.citations.length > 0
          ? lovableReply.citations
          : modelCitations;

      const nowIso = params.releasedAtIso ?? new Date().toISOString();
      return {
        id: `${LOCAL_PHARMACY_CASE_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        difficulty: params.difficulty,
        topic: condition.name,
        title,
        conditionKey: condition.key,
        conditionStars: condition.stars,
        case: {
          patient: String(parsed.patient ?? '').trim(),
          presentingComplaint,
          history: String(parsed.history ?? '').trim(),
          symptoms: cleanList(parsed.symptoms),
          vitalSigns: cleanList(parsed.vitalSigns),
          examinationFindings: cleanList(parsed.examinationFindings),
          investigations: cleanList(parsed.investigations),
          task:
            String(parsed.task ?? '').trim() ||
            'State your working impression/differential diagnosis and outline your pharmacy management, patient counseling, and referral plan.',
        },
        citations,
        created_at: new Date().toISOString(),
        releasedAt: nowIso,
        createdBy: params.createdBy,
        createdByUserId: params.createdByUserId,
        answerKey: {
          expectedDiagnosis,
          expectedDisposition: String(rawKey.expectedDisposition ?? '').trim(),
          expectedTreatment: cleanList(rawKey.expectedTreatment),
          keyReasoningPoints: cleanList(rawKey.keyReasoningPoints),
        },
      };
    }

    const err = new Error('Unable to generate a unique STG case study after retries.') as Error & {
      status?: number;
    };
    err.status = 502;
    throw err;
  }

  async function generateSingleGeminiCase(params: {
    difficulty: CaseDifficulty;
    topic?: string;
    createdBy: 'admin' | 'daily_drop';
    createdByUserId: string | null;
    releasedAtIso?: string;
  }): Promise<PoolCaseEntry> {
    const picked = pickWeightedUnusedStgCondition(casePoolStoreCache.pool, {
      requestedTopic: params.topic,
    });
    const recentSummaries = casePoolStoreCache.pool
      .slice(0, 12)
      .map((c) => `${c.title} — ${c.case?.presentingComplaint || ''}`.trim())
      .filter(Boolean);

    const ai = await getGeminiClient();
    const { ThinkingLevel, Type } = await getGenAiSdk();
    const variationSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const prompt = buildPharmacyCaseGenerationPrompt({
      difficulty: params.difficulty,
      topic: picked.condition.name,
      recentSummaries,
      variationSeed,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a senior Ghanaian community pharmacist and clinical pharmacy educator writing authentic walk-in pharmacy counter case vignettes aligned with the Ghana Standard Treatment Guidelines (7th Ed), GHS Malaria Case Management Guidelines (RDT before antimalarials), and Ghana Act 857 / Pharmacy Council scope of practice. Every generated scenario MUST take place at a community/retail pharmacy counter (NEVER a hospital ward or ICU) and must use pharmacy-accessible observations only.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            topic: { type: Type.STRING },
            patient: { type: Type.STRING },
            presentingComplaint: { type: Type.STRING },
            history: { type: Type.STRING },
            symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
            vitalSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
            examinationFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
            investigations: { type: Type.ARRAY, items: { type: Type.STRING } },
            task: { type: Type.STRING },
            citations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  documentTitle: { type: Type.STRING },
                  chapter: { type: Type.STRING },
                  section: { type: Type.STRING },
                },
                required: ['documentTitle'],
              },
            },
            answerKey: {
              type: Type.OBJECT,
              properties: {
                expectedDiagnosis: { type: Type.STRING },
                expectedDisposition: { type: Type.STRING },
                expectedTreatment: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyReasoningPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'expectedDiagnosis',
                'expectedDisposition',
                'expectedTreatment',
                'keyReasoningPoints',
              ],
            },
          },
          required: [
            'title',
            'topic',
            'patient',
            'presentingComplaint',
            'history',
            'symptoms',
            'vitalSigns',
            'examinationFindings',
            'investigations',
            'task',
            'answerKey',
          ],
        },
      },
    });

    const parsed = parseJsonFromAiResponse(response.text ?? '{}') as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('AI returned an invalid pharmacy case payload.');
    }

    const cleanList = (val: unknown): string[] =>
      Array.isArray(val) ? val.map((item) => String(item ?? '').trim()).filter(Boolean) : [];

    const rawCitations = Array.isArray(parsed.citations) ? parsed.citations : [];
    const citations = rawCitations
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .map((c) => ({
        documentTitle: String(c.documentTitle ?? 'Ghana Standard Treatment Guidelines').trim(),
        ...(c.chapter ? { chapter: String(c.chapter).trim() } : {}),
        ...(c.section ? { section: String(c.section).trim() } : {}),
      }));

    const rawKey =
      parsed.answerKey && typeof parsed.answerKey === 'object'
        ? (parsed.answerKey as Record<string, unknown>)
        : {};

    const nowIso = params.releasedAtIso ?? new Date().toISOString();
    return {
      id: `${LOCAL_PHARMACY_CASE_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      difficulty: params.difficulty,
      topic: picked.condition.name,
      title: String(parsed.title ?? 'Community Pharmacy Counter Vignette').trim(),
      conditionKey: picked.condition.key,
      conditionStars: picked.condition.stars,
      case: {
        patient: String(parsed.patient ?? '').trim(),
        presentingComplaint: String(parsed.presentingComplaint ?? '').trim(),
        history: String(parsed.history ?? '').trim(),
        symptoms: cleanList(parsed.symptoms),
        vitalSigns: cleanList(parsed.vitalSigns),
        examinationFindings: cleanList(parsed.examinationFindings),
        investigations: cleanList(parsed.investigations),
        task:
          String(parsed.task ?? '').trim() ||
          'State your working impression/differential diagnosis and outline your pharmacy management, patient counseling, and referral plan.',
      },
      citations,
      created_at: new Date().toISOString(),
      releasedAt: nowIso,
      createdBy: params.createdBy,
      createdByUserId: params.createdByUserId,
      answerKey: {
        expectedDiagnosis: String(rawKey.expectedDiagnosis ?? parsed.title ?? '').trim(),
        expectedDisposition: String(rawKey.expectedDisposition ?? '').trim(),
        expectedTreatment: cleanList(rawKey.expectedTreatment),
        keyReasoningPoints: cleanList(rawKey.keyReasoningPoints),
      },
    };
  }

  let dailyDropInFlight = false;
  async function ensureDaily10AmCaseDrop(): Promise<void> {
    if (dailyDropInFlight) return;
    const boundary = getLatestDailyDropBoundary(new Date());
    if (!boundary.isAfterTodayDrop || casePoolStoreCache.lastDailyDropDateKey === boundary.dateKey) {
      return;
    }

    dailyDropInFlight = true;
    try {
      casePoolStoreCache.lastDailyDropDateKey = boundary.dateKey;
      casePoolStoreCache.lastDailyDropAt = new Date().toISOString();

      const hasAiKey = Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim());
      if (hasAiKey) {
        const difficulties: CaseDifficulty[] = ['easy', 'medium'];
        for (const diff of difficulties) {
          try {
            const generated = await generateSingleGeminiCase({
              difficulty: diff,
              createdBy: 'daily_drop',
              createdByUserId: null,
              releasedAtIso: boundary.latestDropAtIso,
            });
            casePoolStoreCache.pool = [generated, ...casePoolStoreCache.pool];
          } catch {
            // Skip failed auto-drop item silently; seeded & admin cases remain available
          }
        }
      }
      writeCasePoolStore(casePoolStoreCache);
    } finally {
      dailyDropInFlight = false;
    }
  }

  const startupDropTimer = setTimeout(() => {
    void ensureDaily10AmCaseDrop();
  }, 5_000);
  startupDropTimer.unref();
  const dailyDropTimer = setInterval(() => {
    void ensureDaily10AmCaseDrop();
  }, 60_000);
  dailyDropTimer.unref();

  function resolveUserCaseStateMap(user: VerifiedAuthUser): Record<string, UserCaseVisibilityState> {
    if (user.email) {
      casePoolStoreCache.emailAliases[user.email] = user.id;
    }
    if (!casePoolStoreCache.userStates[user.id]) {
      casePoolStoreCache.userStates[user.id] = {};
    }
    return casePoolStoreCache.userStates[user.id];
  }

  function computeServerBalanceForUser(user: VerifiedAuthUser): {
    verifiedPurchasedCredits: number;
    serverSpentCredits: number;
    creditDelta: number;
    availableBeforeLocalModule: number;
  } {
    const verifiedPurchasedCredits = computeUserVerifiedPurchasedCredits(
      selarStoreCache,
      user.id,
      user.email,
    );
    const serverSpentCredits = computeUserServerSpentCredits(creditLedgerCache, user.id);
    const override = getUserProfileOverride(adminUsersStoreCache, user.id, user.email);
    const creditDelta = override?.creditDelta ?? 0;
    const base = computeEffectiveCreditBalance({
      remoteCredits: user.remoteCredits,
      verifiedPurchasedCredits,
      serverSpentCredits,
    });
    return {
      verifiedPurchasedCredits,
      serverSpentCredits,
      creditDelta,
      availableBeforeLocalModule: Math.max(0, base + creditDelta),
    };
  }

  function buildVisibleAndSolvedListsForUser(user: VerifiedAuthUser): {
    availableCases: ClinicalCaseRecord[];
    solvedCases: ClinicalCaseRecord[];
    visiblePoolEntries: PoolCaseEntry[];
    hiddenInCooldownCount: number;
    totalPoolCount: number;
    solvedInPoolCount: number;
    remainingUnsolvedCount: number;
    allPoolCasesSolved: boolean;
    stateChanged: boolean;
  } {
    const userStateMap = resolveUserCaseStateMap(user);
    const nowMs = Date.now();
    const availableCases: ClinicalCaseRecord[] = [];
    const solvedCases: Array<{ record: ClinicalCaseRecord; solvedAtMs: number }> = [];
    const visiblePoolEntries: PoolCaseEntry[] = [];
    let hiddenInCooldownCount = 0;
    let stateChanged = false;

    for (const entry of casePoolStoreCache.pool) {
      const existingState = userStateMap[entry.id];

      if (existingState?.solved) {
        const sanitized = sanitizePoolCaseForUser(entry, {
          unlocked: true,
          solved: true,
          isAdmin: user.isAdmin,
          attempts: existingState.attempts ?? [],
          solvedAtIso: existingState.solvedAt ?? null,
        });
        const solvedMs = existingState.solvedAt
          ? Date.parse(existingState.solvedAt) || 0
          : 0;
        solvedCases.push({ record: sanitized, solvedAtMs: solvedMs });
        continue;
      }

      // Non-admin learners only see unsolved cases they have explicitly drawn via Generate Case
      // (or already unlocked/attempted earlier). New users start with 0 visible cases.
      if (!user.isAdmin && !hasUserDrawnCase(existingState)) {
        continue;
      }

      const vis = evaluateUserCaseVisibility({
        userKey: user.id,
        caseId: entry.id,
        releasedAtIso: entry.releasedAt || entry.created_at,
        state: existingState,
        nowMs,
      });
      const updatedState: UserCaseVisibilityState = existingState?.drawn
        ? { ...vis.updatedState, drawn: true, drawnAt: existingState.drawnAt ?? existingState.appearedAt }
        : vis.updatedState;
      if (vis.stateChanged) {
        userStateMap[entry.id] = updatedState;
        stateChanged = true;
      }

      if (!vis.visible && !user.isAdmin) {
        hiddenInCooldownCount += 1;
        continue;
      }

      visiblePoolEntries.push(entry);
      availableCases.push(
        sanitizePoolCaseForUser(entry, {
          unlocked: Boolean(updatedState.unlocked),
          solved: false,
          isAdmin: user.isAdmin,
          attempts: updatedState.attempts,
          visibleUntilIso: vis.visibleUntilIso,
        }),
      );
    }

    const poolStats = computeUserPoolStats(casePoolStoreCache.pool, userStateMap);
    solvedCases.sort((a, b) => b.solvedAtMs - a.solvedAtMs);
    return {
      availableCases: shuffleCasesRandomly(availableCases),
      solvedCases: solvedCases.map((s) => s.record),
      visiblePoolEntries,
      hiddenInCooldownCount,
      totalPoolCount: poolStats.totalPoolCount,
      solvedInPoolCount: poolStats.solvedCount,
      remainingUnsolvedCount: poolStats.remainingUnsolvedCount,
      allPoolCasesSolved: poolStats.allPoolCasesSolved,
      stateChanged,
    };
  }

  app.get('/api/credits/ledger', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true, allowDeletedFlag: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.isDeleted) {
      res.status(403).json({
        code: 'ACCOUNT_DELETED',
        deleted: true,
        error: 'This account has been deactivated by an administrator.',
      });
      return;
    }

    const { syncedCount } = await syncUnsyncedUserSelarOrdersToUpstream(
      user,
      getBearerTokenFromRequest(req),
    );
    const activeUser =
      syncedCount > 0
        ? (await authenticateMedPilotRequest(req, { fresh: true, allowDeletedFlag: true })) ?? user
        : user;

    const { verifiedPurchasedCredits, serverSpentCredits, creditDelta, availableBeforeLocalModule } =
      computeServerBalanceForUser(activeUser);
    const override = getUserProfileOverride(adminUsersStoreCache, activeUser.id, activeUser.email);
    const transactions = listUserServerCreditTransactions(creditLedgerCache, activeUser.id);

    res.json({
      remoteCredits: activeUser.remoteCredits,
      verifiedPurchasedCredits,
      serverSpentCredits,
      creditDelta,
      availableBeforeLocalModule,
      transactions,
      costs: DEFAULT_CREDIT_COSTS,
      deleted: false,
      profileOverrides: override
        ? {
            email: override.email ?? null,
            fullName: override.fullName ?? null,
            displayName: override.displayName ?? null,
            avatarUrl: override.avatarUrl ?? null,
            schoolName: override.schoolName ?? null,
            customSchoolName: override.customSchoolName ?? null,
            leaderboardOptIn:
              override.leaderboardOptIn !== undefined ? override.leaderboardOptIn : null,
            roles: override.roles ?? null,
          }
        : null,
    });
  });

  // =========================================================================
  // Seeded Medium Untimed Practice Tests (5 Tests × 50 Qs = 250 Questions)
  // =========================================================================
  let seededMediumTestsPromise: Promise<AdminPracticeTest[]> | null = null;
  function getSeededMediumUntimedTests(): Promise<AdminPracticeTest[]> {
    if (!seededMediumTestsPromise) {
      seededMediumTestsPromise = import('./src/utils/generatedMediumTests.ts').then((mod) =>
        mod.createAllGeneratedMediumUntimedTests(),
      );
    }
    return seededMediumTestsPromise;
  }

  app.get('/api/tests/seeded', async (_req: Request, res: Response) => {
    const seededTests = await getSeededMediumUntimedTests();
    res.json({
      tests: seededTests.map((t) => ({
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
      })),
    });
  });

  app.get('/api/tests/seeded/:testId', async (req: Request, res: Response) => {
    const testId = String(req.params.testId || '').trim();
    const seededTests = await getSeededMediumUntimedTests();
    const found = seededTests.find((t) => t.id === testId);
    if (!found) {
      res.status(404).json({ error: 'Practice test not found.' });
      return;
    }
    res.json({
      test: {
        id: found.id,
        title: found.title,
        description: found.description,
        is_timed: found.isTimed,
        time_limit_minutes: found.isTimed ? found.timeLimitMinutes : null,
        difficulty: found.difficulty,
        isPaid: found.isPaid,
        creditCost: found.creditCost,
        isPurchased: !found.isPaid,
        questionCount: found.questions.length,
      },
      questions: found.questions.map((q) => ({
        id: q.id,
        question: q.question,
        options: q.options,
        ...(!found.isTimed
          ? {
              correctIndex: q.correctIndex,
              ...(q.explanation ? { explanation: q.explanation } : {}),
            }
          : {}),
      })),
    });
  });

  // =========================================================================
  // Authenticated User Activity Sync & Telemetry (Analytics + PostHog)
  // =========================================================================
  app.get('/api/user-activity/me', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const bucket = userActivityStoreCache.users[user.id];
    const ledgerBucket = analyticsLedgerCache.userBuckets[user.id];
    const modules = bucket ? Object.values(bucket.modules) : [];
    const testMap = new Map<string, AdminUserTestProgress>(
      bucket ? Object.values(bucket.testsCompleted).map((t) => [t.testId, t]) : [],
    );

    if (ledgerBucket) {
      for (const att of ledgerBucket.testAttempts) {
        const prev = testMap.get(att.testId);
        if (!prev) {
          testMap.set(att.testId, {
            testId: att.testId,
            testTitle: att.testTitle,
            attempts: 1,
            bestScore: att.score,
            lastScore: att.score,
            passed: att.passed,
            difficulty: att.difficulty,
            completedAt: att.timestamp,
          });
        } else {
          testMap.set(att.testId, {
            ...prev,
            bestScore: Math.max(prev.bestScore, att.score),
            passed: Math.max(prev.bestScore, att.score) >= 70,
          });
        }
      }
    }

    res.json({
      modules,
      testsCompleted: Array.from(testMap.values()),
    });
  });

  app.post('/api/user-activity/sync', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as {
      modules?: AdminUserModuleProgress[];
      testsCompleted?: AdminUserTestProgress[];
    };
    const modules = Array.isArray(body.modules) ? body.modules.slice(0, 120) : [];
    const testsCompleted = Array.isArray(body.testsCompleted) ? body.testsCompleted.slice(0, 250) : [];

    await runSerialized(adminUsersMutex, user.id, async () => {
      userActivityStoreCache = mergeUserActivityBucket(userActivityStoreCache, {
        userId: user.id,
        email: user.email,
        modules,
        testsCompleted,
      });
      writeUserActivityStore(userActivityStoreCache);
    });

    const syncedBucket = userActivityStoreCache.users[user.id];
    res.json({
      ok: true,
      modules: syncedBucket ? Object.values(syncedBucket.modules) : [],
      testsCompleted: syncedBucket ? Object.values(syncedBucket.testsCompleted) : [],
    });
  });

  app.post('/api/analytics/track', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as {
      id?: string;
      event?: string;
      properties?: Record<string, unknown>;
      timestamp?: string;
      events?: Array<{
        id?: string;
        event?: string;
        properties?: Record<string, unknown>;
        timestamp?: string;
      }>;
    };

    const rawItems = Array.isArray(body.events)
      ? body.events.slice(0, 25)
      : body.event
      ? [{ id: body.id, event: body.event, properties: body.properties, timestamp: body.timestamp }]
      : [];

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Event name or events array is required.' });
      return;
    }

    let accepted = 0;
    for (const item of rawItems) {
      const eventName = typeof item.event === 'string' ? item.event.trim() : '';
      if (!CLIENT_ALLOWED_ANALYTICS_EVENTS.has(eventName)) {
        continue;
      }
      await trackServerAnalyticsEvent({
        id: typeof item.id === 'string' ? item.id.trim() : undefined,
        event: eventName,
        user,
        properties:
          item.properties && typeof item.properties === 'object' && !Array.isArray(item.properties)
            ? item.properties
            : {},
        timestamp: typeof item.timestamp === 'string' ? item.timestamp : undefined,
      });
      accepted += 1;
    }

    res.json({ ok: true, accepted });
  });

  // =========================================================================
  // Admin Backend User Management (Full Directory, Points, Courses, Tests, Edit, Delete)
  // =========================================================================
  async function callUpstreamAdminApi(
    bearerToken: string,
    action: string,
    payload: Record<string, unknown>,
  ): Promise<{
    ok: boolean;
    status: number;
    data: Record<string, unknown> | null;
    rawJson: Record<string, unknown> | null;
    error: string | null;
    code: string | null;
  }> {
    try {
      const res = await fetch(MEDPILOT_UPSTREAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ action, payload }),
        signal: AbortSignal.timeout(12_000),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const success = res.ok && Boolean(json?.success);
      const errObj =
        json?.error && typeof json.error === 'object'
          ? (json.error as Record<string, unknown>)
          : null;
      const normalizedData = Array.isArray(json?.data)
        ? { users: json.data }
        : json?.data && typeof json.data === 'object'
        ? (json.data as Record<string, unknown>)
        : null;
      return {
        ok: success,
        status: res.status,
        data: normalizedData,
        rawJson: json,
        error: errObj?.message
          ? String(errObj.message)
          : typeof json?.error === 'string'
          ? json.error
          : typeof json?.message === 'string' && !success
          ? json.message
          : null,
        code: errObj?.code ? String(errObj.code) : null,
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        data: null,
        rawJson: null,
        error: err instanceof Error ? err.message : 'Upstream admin call failed.',
        code: 'UPSTREAM_ERROR',
      };
    }
  }

  async function fetchAllUpstreamAdminUsers(bearerToken: string): Promise<{
    users: Array<Record<string, unknown>>;
    upstreamOk: boolean;
    upstreamError: string | null;
    upstreamStatus: number;
    upstreamTotal: number | null;
  }> {
    const allUsers: Array<Record<string, unknown>> = [];
    const seenIds = new Set<string>();
    let activeStrategyIndex = 0;
    let upstreamOk = false;
    let upstreamError: string | null = null;
    let upstreamStatus = 200;
    let upstreamTotal: number | null = null;
    let offset = 0;

    for (let page = 0; page < 40; page += 1) {
      let strategy = UPSTREAM_ADMIN_USERS_STRATEGIES[activeStrategyIndex];
      let result = await callUpstreamAdminApi(
        bearerToken,
        'admin.users.list',
        strategy.buildPayload(page, offset),
      );

      // If page 0 failed with a validation/payload error, try fallback pagination shapes
      while (
        page === 0 &&
        shouldRetryNextAdminUsersStrategy(result) &&
        activeStrategyIndex + 1 < UPSTREAM_ADMIN_USERS_STRATEGIES.length
      ) {
        activeStrategyIndex += 1;
        strategy = UPSTREAM_ADMIN_USERS_STRATEGIES[activeStrategyIndex];
        result = await callUpstreamAdminApi(
          bearerToken,
          'admin.users.list',
          strategy.buildPayload(page, offset),
        );
      }

      upstreamStatus = result.status;
      if (!result.ok) {
        if (page === 0) {
          upstreamError =
            result.error || result.code || `Upstream admin.users.list returned HTTP ${result.status}.`;
          console.warn(
            `[admin.users.list] upstream returned ${result.status} (${result.code || 'ERROR'}): ${upstreamError}`,
          );
        }
        break;
      }

      upstreamOk = true;
      const extractedCollection = extractUpstreamUsersCollection(result.data, result.rawJson);
      if (extractedCollection.total !== null) {
        upstreamTotal = extractedCollection.total;
      }

      const pageUsersRaw = extractedCollection.users;
      if (pageUsersRaw.length === 0) break;

      let addedOnPage = 0;
      for (const u of pageUsersRaw) {
        if (!u || typeof u !== 'object') continue;
        const parsed = extractUpstreamUserRecord(u);
        if (!parsed.id || seenIds.has(parsed.id)) continue;
        seenIds.add(parsed.id);
        addedOnPage += 1;
        allUsers.push(u);
      }

      offset += pageUsersRaw.length;
      if (strategy.singleShot || addedOnPage === 0) break;
      if (upstreamTotal !== null && upstreamTotal > 0 && allUsers.length >= upstreamTotal) {
        break;
      }
    }

    if (allUsers.length > 0) {
      const pendingRepHydrations: Array<{
        userId: string;
        email: string;
        bucket: UserReputationBucket;
      }> = [];

      await runSerialized(adminUsersMutex, 'upstream-sync', async () => {
        let nextAdminStore = adminUsersStoreCache;
        let storeChanged = false;

        for (const u of allUsers) {
          const parsed = extractUpstreamUserRecord(u);
          if (!parsed.id) continue;
          if (isUserDeletedInAdminStore(nextAdminStore, parsed.id, parsed.email)) continue;

          const prevKnown = nextAdminStore.knownUsers[parsed.id];
          const roles =
            parsed.roles.length > 0 ? parsed.roles : prevKnown?.roles ?? ['student'];
          const resolvedEmail = parsed.email || prevKnown?.email || '';

          if (
            !prevKnown ||
            (resolvedEmail && prevKnown.email !== resolvedEmail) ||
            prevKnown.credits !== parsed.credits ||
            (parsed.fullName && prevKnown.full_name !== parsed.fullName) ||
            (parsed.displayName && prevKnown.display_name !== parsed.displayName) ||
            (parsed.avatarUrl && prevKnown.avatar_url !== parsed.avatarUrl) ||
            (parsed.schoolName && prevKnown.school_name !== parsed.schoolName) ||
            (parsed.customSchoolName && prevKnown.custom_school_name !== parsed.customSchoolName) ||
            (parsed.leaderboardOptIn !== undefined &&
              prevKnown.leaderboard_opt_in !== parsed.leaderboardOptIn) ||
            (parsed.lastSeenAt && prevKnown.lastSeenAt !== parsed.lastSeenAt) ||
            prevKnown.pendingConfirmation ||
            JSON.stringify(prevKnown.roles ?? []) !== JSON.stringify(roles)
          ) {
            nextAdminStore = upsertKnownUserRecord(nextAdminStore, {
              userId: parsed.id,
              email: resolvedEmail,
              fullName: parsed.fullName ?? null,
              displayName: parsed.displayName ?? null,
              avatarUrl: parsed.avatarUrl ?? null,
              schoolName: parsed.schoolName ?? null,
              customSchoolName: parsed.customSchoolName ?? null,
              leaderboardOptIn: parsed.leaderboardOptIn,
              roles,
              credits: parsed.credits,
              createdAt: parsed.createdAt ?? null,
              lastSeenAt: parsed.lastSeenAt ?? prevKnown?.lastSeenAt ?? null,
              pendingConfirmation: false,
            });
            storeChanged = true;
          }

          if (
            parsed.rareCredits !== undefined ||
            parsed.regularCredits !== undefined ||
            parsed.currentStreak !== undefined ||
            parsed.longestStreak !== undefined
          ) {
            const incomingBucket = normalizeReputationBucket({
              rareCredits: parsed.rareCredits ?? 0,
              regularCredits: parsed.regularCredits ?? 0,
              currentStreak: parsed.currentStreak ?? 0,
              longestStreak: parsed.longestStreak ?? parsed.currentStreak ?? 0,
            });
            if (!isReputationBucketEmpty(incomingBucket)) {
              pendingRepHydrations.push({
                userId: parsed.id,
                email: resolvedEmail,
                bucket: incomingBucket,
              });
            }
          }
        }

        if (storeChanged) {
          adminUsersStoreCache = nextAdminStore;
          writeAdminUsersStore(adminUsersStoreCache);
        }
      });

      let repChanged = false;
      for (const item of pendingRepHydrations) {
        await runSerialized(reputationMutexMap, item.userId, async () => {
          const existingRep = reputationStoreCache.buckets[item.userId]
            ? normalizeReputationBucket(reputationStoreCache.buckets[item.userId])
            : null;
          if (existingRep?.adminOverrideAt) return;
          const mergedBucket = mergeReputationBuckets(existingRep, item.bucket);
          if (JSON.stringify(mergedBucket) !== JSON.stringify(existingRep)) {
            reputationStoreCache.buckets[item.userId] = mergedBucket;
            if (item.email) {
              reputationStoreCache.buckets[`email:${item.email}`] = mergedBucket;
              reputationStoreCache.emailAliases[item.email] = item.userId;
            }
            repChanged = true;
          }
        });
      }
      if (repChanged) {
        writeStoredReputationFile(reputationStoreCache);
      }
    }

    return {
      users: allUsers,
      upstreamOk,
      upstreamError,
      upstreamStatus,
      upstreamTotal,
    };
  }

  async function buildAdminComprehensiveAnalyticsPayload(params: {
    token: string;
    search?: string;
    refreshPostHog?: boolean;
  }) {
    const upstreamResult = await fetchAllUpstreamAdminUsers(params.token);
    const posthogConfig = resolvePostHogConfig(process.env);
    const posthogQueryResult = posthogConfig.queryConfigured
      ? await fetchPostHogAnalyticsSummary({
          forceRefresh: Boolean(params.refreshPostHog),
          config: posthogConfig,
        }).catch(() => null)
      : null;

    let hydratedEventsCount = 0;
    if (posthogQueryResult && posthogQueryResult.recentEvents.length > 0) {
      const activeEmailToId: Record<string, string> = {
        ...adminUsersStoreCache.emailAliases,
      };
      for (const u of upstreamResult.users) {
        const parsed = extractUpstreamUserRecord(u);
        if (parsed.id && parsed.email) {
          activeEmailToId[parsed.email] = parsed.id;
        }
      }
      const filteredEvents = posthogQueryResult.recentEvents.filter((evt) => {
        const em = typeof evt.properties.userEmail === 'string' ? evt.properties.userEmail : evt.userEmail;
        return !isUserDeletedInAdminStore(adminUsersStoreCache, evt.distinctId, em);
      });
      if (filteredEvents.length > 0) {
        await runSerialized(analyticsMutex, 'ledger', async () => {
          const hydrated = hydrateAnalyticsLedgerFromPostHogEvents(
            analyticsLedgerCache,
            filteredEvents,
            activeEmailToId,
          );
          hydratedEventsCount = hydrated.hydratedCount;
          if (hydrated.hydratedCount > 0) {
            analyticsLedgerCache = hydrated.store;
            writeAnalyticsLedgerStore(analyticsLedgerCache);
          }
        });
      }
    }

    const baseUsers = mergeAdminUserDirectory({
      upstreamUsers: upstreamResult.users,
      adminStore: adminUsersStoreCache,
      reputationStore: reputationStoreCache.buckets,
      selarStore: selarStoreCache,
      creditLedger: creditLedgerCache,
      userActivityStore: userActivityStoreCache,
      casePoolStore: casePoolStoreCache,
      search: params.search,
    });

    const analytics = buildComprehensiveAdminAnalytics({
      users: baseUsers,
      userActivityStore: userActivityStoreCache,
      casePoolStore: casePoolStoreCache,
      analyticsLedger: analyticsLedgerCache,
      creditLedger: creditLedgerCache,
      selarStore: selarStoreCache,
      posthogConfig,
      posthogDeliveryStats: getPostHogDeliveryStats(),
      posthogQueryResult,
      hydratedEventsCount,
    });

    const enrichedUsers = enrichAdminUsersWithComprehensiveAnalytics(baseUsers, analytics);
    return {
      upstreamResult,
      analytics,
      users: enrichedUsers,
    };
  }

  app.get('/api/admin/users', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const hasPagination =
      Number.isFinite(rawLimit) && rawLimit > 0;
    const limit = hasPagination ? Math.min(200, Math.floor(rawLimit)) : undefined;
    const offset =
      Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

    const { upstreamResult, users } = await buildAdminComprehensiveAnalyticsPayload({
      token,
      search,
      refreshPostHog: false,
    });
    const pagedUsers =
      limit !== undefined ? users.slice(offset, offset + limit) : users;

    res.json({
      users: pagedUsers,
      total: users.length,
      limit: limit ?? users.length,
      offset,
      upstreamOk: upstreamResult.upstreamOk,
      upstreamError: upstreamResult.upstreamError,
      upstreamCount: upstreamResult.users.length,
      upstreamTotal: upstreamResult.upstreamTotal,
    });
  });

  app.get('/api/admin/analytics', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const refreshPostHog = req.query.refreshPostHog === '1' || req.query.refreshPostHog === 'true';
    const { analytics } = await buildAdminComprehensiveAnalyticsPayload({
      token,
      search,
      refreshPostHog,
    });

    res.json(analytics);
  });

  app.post('/api/admin/posthog/verify', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const verification = await verifyPostHogConnection({
      sendTestEvent: true,
      distinctId: adminUser.id,
      bypassCache: true,
    });
    res.json(verification);
  });

  app.patch('/api/admin/users/:userId', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const targetUserId = String(req.params.userId || '').trim();
    if (
      !targetUserId ||
      targetUserId === '__proto__' ||
      targetUserId === 'constructor' ||
      targetUserId === 'prototype'
    ) {
      res.status(400).json({ error: 'Valid userId parameter is required.' });
      return;
    }

    const validation = validateAdminUserPatch(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const patch = validation.patch;

    if (targetUserId === adminUser.id && patch.roles && !patch.roles.includes('admin')) {
      res.status(400).json({
        error: 'You cannot remove your own administrator role.',
      });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    const upstreamResult = await fetchAllUpstreamAdminUsers(token);
    const upstreamMatch = upstreamResult.users.find(
      (u) => extractUpstreamUserRecord(u).id === targetUserId,
    );
    const upstreamParsed = upstreamMatch ? extractUpstreamUserRecord(upstreamMatch) : null;
    const knownMatch = adminUsersStoreCache.knownUsers[targetUserId];
    const overrideMatch = adminUsersStoreCache.overrides[targetUserId];

    if (!upstreamMatch && !knownMatch && !overrideMatch) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const targetEmail = String(
      upstreamParsed?.email || knownMatch?.email || overrideMatch?.email || '',
    )
      .trim()
      .toLowerCase();

    if (isUserDeletedInAdminStore(adminUsersStoreCache, targetUserId, targetEmail)) {
      res.status(404).json({ error: 'This user account has already been deleted.' });
      return;
    }

    if (patch.email && patch.email !== targetEmail) {
      const duplicateInUpstream = upstreamResult.users.some((u) => {
        const parsed = extractUpstreamUserRecord(u);
        return (
          parsed.id !== targetUserId &&
          parsed.email === patch.email &&
          !isUserDeletedInAdminStore(adminUsersStoreCache, parsed.id, parsed.email)
        );
      });
      const duplicateInKnown = Object.values(adminUsersStoreCache.knownUsers).some(
        (u) =>
          u.id !== targetUserId &&
          u.email.toLowerCase() === patch.email &&
          !isUserDeletedInAdminStore(adminUsersStoreCache, u.id, u.email),
      );
      if (duplicateInUpstream || duplicateInKnown) {
        res.status(409).json({
          error: 'Another account already uses that email address.',
          code: 'CONFLICT',
        });
        return;
      }
    }

    const updateResult = await runSerialized(creditMutexMap, targetUserId, async () => {
      const prevOverride: StoredAdminUserOverride = adminUsersStoreCache.overrides[targetUserId] ?? {
        userId: targetUserId,
      };
      const verifiedPurchasedCredits = computeUserVerifiedPurchasedCredits(
        selarStoreCache,
        targetUserId,
        targetEmail,
      );
      const serverSpentCredits = computeUserServerSpentCredits(creditLedgerCache, targetUserId);
      const initialRemoteCredits = Math.max(
        0,
        upstreamParsed?.credits ?? knownMatch?.credits ?? 0,
      );
      const initialBase = computeEffectiveCreditBalance({
        remoteCredits: initialRemoteCredits,
        verifiedPurchasedCredits,
        serverSpentCredits,
      });
      const currentEffectiveCredits = Math.max(0, initialBase + (prevOverride.creditDelta ?? 0));

      if (
        patch.creditAdjustmentAmount !== undefined &&
        currentEffectiveCredits + patch.creditAdjustmentAmount < 0
      ) {
        return {
          ok: false as const,
          status: 400,
          code: 'VALIDATION_ERROR',
          error: `Credit adjustment of ${patch.creditAdjustmentAmount} would result in a negative balance (current balance: ${currentEffectiveCredits}).`,
        };
      }

      let desiredEffectiveCredits: number | undefined;
      if (patch.targetCredits !== undefined) {
        desiredEffectiveCredits = patch.targetCredits;
      } else if (patch.creditAdjustmentAmount !== undefined) {
        desiredEffectiveCredits = currentEffectiveCredits + patch.creditAdjustmentAmount;
      }

      const upstreamPayload: Record<string, unknown> = { userId: targetUserId };
      if (patch.email !== undefined) upstreamPayload.email = patch.email;
      if (patch.fullName !== undefined) upstreamPayload.fullName = patch.fullName;
      if (patch.displayName !== undefined) upstreamPayload.displayName = patch.displayName;
      if (patch.avatarUrl !== undefined) upstreamPayload.avatarUrl = patch.avatarUrl;
      if (patch.schoolName !== undefined) upstreamPayload.schoolName = patch.schoolName;
      if (patch.customSchoolName !== undefined) {
        upstreamPayload.customSchoolName = patch.customSchoolName;
      }
      if (patch.leaderboardOptIn !== undefined) {
        upstreamPayload.leaderboardOptIn = patch.leaderboardOptIn;
      }
      if (patch.roles !== undefined) upstreamPayload.roles = patch.roles;
      if (desiredEffectiveCredits !== undefined && desiredEffectiveCredits !== currentEffectiveCredits) {
        upstreamPayload.creditAdjustment = {
          amount: desiredEffectiveCredits - currentEffectiveCredits,
          reason: patch.creditReason || 'Admin adjustment',
        };
      }

      let latestRemoteCredits = initialRemoteCredits;
      if (Object.keys(upstreamPayload).length > 1) {
        const upRes = await callUpstreamAdminApi(token, 'admin.users.update', upstreamPayload);
        if (!upRes.ok) {
          if (
            [400, 401, 403, 409, 422].includes(upRes.status) ||
            (upRes.status === 404 && Boolean(upstreamMatch))
          ) {
            return {
              ok: false as const,
              status: upRes.status,
              code: upRes.code || 'UPSTREAM_ERROR',
              error: upRes.error || `Upstream admin.users.update failed (HTTP ${upRes.status}).`,
            };
          }
        }
        if (upRes.ok && upRes.data) {
          const returnedUser =
            upRes.data.user && typeof upRes.data.user === 'object'
              ? (upRes.data.user as Record<string, unknown>)
              : upRes.data;
          const parsedReturned = extractUpstreamUserRecord(returnedUser);
          if (typeof upRes.data.balance === 'number' && Number.isFinite(upRes.data.balance)) {
            latestRemoteCredits = Math.max(0, Math.floor(upRes.data.balance));
          } else if (
            returnedUser.credits !== undefined ||
            returnedUser.creditBalance !== undefined ||
            returnedUser.credit_balance !== undefined
          ) {
            latestRemoteCredits = parsedReturned.credits;
          } else if (
            desiredEffectiveCredits !== undefined &&
            upstreamPayload.creditAdjustment
          ) {
            // Re-fetch user list quickly only if upstream didn't echo credits or balance in response
            const refreshedRes = await fetchAllUpstreamAdminUsers(token);
            const refreshedUser = refreshedRes.users.find(
              (u) => extractUpstreamUserRecord(u).id === targetUserId,
            );
            if (refreshedUser) {
              latestRemoteCredits = extractUpstreamUserRecord(refreshedUser).credits;
            }
          }
        }
      }

      const afterBase = computeEffectiveCreditBalance({
        remoteCredits: latestRemoteCredits,
        verifiedPurchasedCredits,
        serverSpentCredits,
      });
      const nextCreditDelta =
        desiredEffectiveCredits !== undefined
          ? desiredEffectiveCredits - afterBase
          : prevOverride.creditDelta ?? 0;

      const nextEffectiveEmail = patch.email ?? targetEmail;
      const nowIso = new Date().toISOString();
      const nextOverride: StoredAdminUserOverride = {
        ...prevOverride,
        userId: targetUserId,
        ...(nextEffectiveEmail ? { email: nextEffectiveEmail } : {}),
        ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
        ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
        ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
        ...(patch.schoolName !== undefined ? { schoolName: patch.schoolName } : {}),
        ...(patch.customSchoolName !== undefined ? { customSchoolName: patch.customSchoolName } : {}),
        ...(patch.leaderboardOptIn !== undefined ? { leaderboardOptIn: patch.leaderboardOptIn } : {}),
        ...(patch.roles !== undefined ? { roles: patch.roles } : {}),
        ...(nextCreditDelta !== 0 ? { creditDelta: nextCreditDelta } : {}),
        deleted: false,
        updatedAt: nowIso,
        updatedBy: adminUser.email || adminUser.id,
      };
      if (nextCreditDelta === 0) {
        delete nextOverride.creditDelta;
      }

      adminUsersStoreCache.overrides[targetUserId] = nextOverride;
      if (targetEmail && nextEffectiveEmail && targetEmail !== nextEffectiveEmail) {
        if (adminUsersStoreCache.emailAliases[targetEmail] === targetUserId) {
          delete adminUsersStoreCache.emailAliases[targetEmail];
        }
      }
      if (nextEffectiveEmail) {
        adminUsersStoreCache.emailAliases[nextEffectiveEmail] = targetUserId;
      }
      if (knownMatch) {
        adminUsersStoreCache.knownUsers[targetUserId] = {
          ...knownMatch,
          ...(patch.email !== undefined ? { email: patch.email } : {}),
          ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
          ...(patch.displayName !== undefined ? { display_name: patch.displayName } : {}),
          ...(patch.avatarUrl !== undefined ? { avatar_url: patch.avatarUrl } : {}),
          ...(patch.schoolName !== undefined ? { school_name: patch.schoolName } : {}),
          ...(patch.customSchoolName !== undefined
            ? { custom_school_name: patch.customSchoolName }
            : {}),
          ...(patch.leaderboardOptIn !== undefined
            ? { leaderboard_opt_in: patch.leaderboardOptIn }
            : {}),
          ...(patch.roles !== undefined ? { roles: patch.roles } : {}),
          credits: latestRemoteCredits,
        };
      }
      writeAdminUsersStore(adminUsersStoreCache);
      evictCachedTokensForUser(targetUserId);

      // Persist points / merits / marks / streak edits with adminOverrideAt timestamp
      if (
        patch.rareCredits !== undefined ||
        patch.regularCredits !== undefined ||
        patch.currentStreak !== undefined ||
        patch.longestStreak !== undefined
      ) {
        await runSerialized(reputationMutexMap, targetUserId, async () => {
          const { merged: existingRep } = resolveMergedServerBucket(targetUserId, nextEffectiveEmail);
          const nextCurrentStreak =
            patch.currentStreak !== undefined ? patch.currentStreak : existingRep.currentStreak;
          const nextLongestStreak =
            patch.longestStreak !== undefined
              ? patch.longestStreak
              : Math.max(existingRep.longestStreak, nextCurrentStreak);
          const updatedBucket: UserReputationBucket = {
            ...existingRep,
            rareCredits:
              patch.rareCredits !== undefined ? patch.rareCredits : existingRep.rareCredits,
            regularCredits:
              patch.regularCredits !== undefined ? patch.regularCredits : existingRep.regularCredits,
            currentStreak: nextCurrentStreak,
            longestStreak: nextLongestStreak,
            adminOverrideAt: nowIso,
          };
          reputationStoreCache.buckets[targetUserId] = updatedBucket;
          if (nextEffectiveEmail) {
            reputationStoreCache.buckets[`email:${nextEffectiveEmail}`] = updatedBucket;
            reputationStoreCache.emailAliases[nextEffectiveEmail] = targetUserId;
          }
          writeStoredReputationFile(reputationStoreCache);
        });
      }

      const rawCombined: Record<string, unknown> = {
        ...(upstreamMatch ?? knownMatch ?? { id: targetUserId, email: nextEffectiveEmail }),
        credits: latestRemoteCredits,
      };
      const mergedList = mergeAdminUserDirectory({
        upstreamUsers: [rawCombined],
        adminStore: adminUsersStoreCache,
        reputationStore: reputationStoreCache.buckets,
        selarStore: selarStoreCache,
        creditLedger: creditLedgerCache,
        userActivityStore: userActivityStoreCache,
        casePoolStore: casePoolStoreCache,
      });
      const updatedUser = mergedList[0] ?? null;
      return {
        ok: true as const,
        user: updatedUser,
        balance: updatedUser?.credits ?? Math.max(0, afterBase + nextCreditDelta),
      };
    });

    if (!updateResult.ok) {
      res.status(updateResult.status).json({
        error: updateResult.error,
        code: updateResult.code,
      });
      return;
    }

    res.json({
      ok: true,
      userId: targetUserId,
      updated: true,
      balance: updateResult.balance,
      user: updateResult.user,
    });
  });

  app.post('/api/admin/users/:userId/password', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const targetUserId = String(req.params.userId || '').trim();
    if (
      !targetUserId ||
      targetUserId === '__proto__' ||
      targetUserId === 'constructor' ||
      targetUserId === 'prototype'
    ) {
      res.status(400).json({ error: 'Valid userId parameter is required.' });
      return;
    }

    const pwValidation = validateAdminPasswordReset(req.body);
    if (!pwValidation.ok) {
      res.status(400).json({ error: pwValidation.error, code: 'VALIDATION_ERROR' });
      return;
    }

    if (isUserDeletedInAdminStore(adminUsersStoreCache, targetUserId)) {
      res.status(404).json({ error: 'This user account has already been deleted.', code: 'NOT_FOUND' });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    const upRes = await callUpstreamAdminApi(token, 'admin.users.updatePassword', {
      userId: targetUserId,
      newPassword: pwValidation.newPassword,
    });

    if (!upRes.ok) {
      const status = [400, 401, 403, 404, 409, 422].includes(upRes.status) ? upRes.status : 502;
      res.status(status).json({
        error: upRes.error || `Unable to update user password (HTTP ${status}).`,
        code: upRes.code || 'UPSTREAM_ERROR',
      });
      return;
    }

    res.json({
      ok: true,
      userId: targetUserId,
      passwordUpdated: true,
    });
  });

  app.delete('/api/admin/users/:userId', async (req: Request, res: Response) => {
    const adminUser = await authenticateMedPilotRequest(req, { fresh: true });
    if (!adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminUser.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const targetUserId = String(req.params.userId || '').trim();
    if (
      !targetUserId ||
      targetUserId === '__proto__' ||
      targetUserId === 'constructor' ||
      targetUserId === 'prototype'
    ) {
      res.status(400).json({ error: 'Valid userId parameter is required.' });
      return;
    }

    if (targetUserId === adminUser.id) {
      res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
      return;
    }

    const token = getBearerTokenFromRequest(req);
    let targetEmail = resolveUserEmailAcrossStores({
      userId: targetUserId,
      adminStore: adminUsersStoreCache,
      userActivityStore: userActivityStoreCache,
      selarStore: selarStoreCache,
    });

    if (!targetEmail) {
      const upstreamRes = await fetchAllUpstreamAdminUsers(token);
      targetEmail = resolveUserEmailAcrossStores({
        userId: targetUserId,
        adminStore: adminUsersStoreCache,
        userActivityStore: userActivityStoreCache,
        selarStore: selarStoreCache,
        upstreamUsers: upstreamRes.users,
      });
    }

    // Attempt upstream deletion or deactivation
    const delRes = await callUpstreamAdminApi(token, 'admin.users.delete', {
      userId: targetUserId,
      ...(targetEmail ? { email: targetEmail } : {}),
    });
    let updateDeactivated = false;
    if (!delRes.ok) {
      const updRes = await callUpstreamAdminApi(token, 'admin.users.update', {
        userId: targetUserId,
        isActive: false,
        deleted: true,
      });
      updateDeactivated = updRes.ok;
    }

    const purgeOutcome = await runSerialized(creditMutexMap, targetUserId, () =>
      runSerialized(adminUsersMutex, targetUserId, () =>
        runSerialized(reputationMutexMap, targetUserId, async () => {
          const purged = purgeDeletedUserAcrossStores({
            targetUserId,
            targetEmail,
            deletedBy: adminUser.email || adminUser.id,
            adminStore: adminUsersStoreCache,
            userActivityStore: userActivityStoreCache,
            reputationStore: reputationStoreCache,
            casePoolStore: casePoolStoreCache,
            creditLedger: creditLedgerCache,
            selarStore: selarStoreCache,
          });

          adminUsersStoreCache = purged.adminStore;
          writeAdminUsersStore(adminUsersStoreCache);

          if (purged.removedActivity) {
            userActivityStoreCache = purged.userActivityStore;
            writeUserActivityStore(userActivityStoreCache);
          }
          if (purged.removedReputation) {
            reputationStoreCache = purged.reputationStore;
            writeStoredReputationFile(reputationStoreCache);
          }
          if (purged.removedCaseStates) {
            casePoolStoreCache = purged.casePoolStore;
            writeCasePoolStore(casePoolStoreCache);
          }
          const purgedAnalytics = purgeUserFromAnalyticsLedger(
            analyticsLedgerCache,
            targetUserId,
            targetEmail,
          );
          if (purgedAnalytics.removed) {
            analyticsLedgerCache = purgedAnalytics.store;
            writeAnalyticsLedgerStore(analyticsLedgerCache);
          }
          creditLedgerCache = purged.creditLedger;
          writeCreditLedger(creditLedgerCache);
          selarStoreCache = purged.selarStore;
          writeSelarStore(selarStoreCache);
          const purgedNotices = purgeUserFromReleaseNoticeStore(releaseNoticeStoreCache, targetUserId);
          if (purgedNotices.removed) {
            releaseNoticeStoreCache = purgedNotices.store;
            writeReleaseNoticesStore(releaseNoticeStoreCache);
          }

          evictCachedTokensForUser(targetUserId, targetEmail);
          return { ...purged, removedAnalytics: purgedAnalytics.removed };
        }),
      ),
    );

    res.json({
      ok: true,
      deleted: true,
      userId: targetUserId,
      email: targetEmail || null,
      upstreamDeleted: delRes.ok,
      upstreamDeactivated: updateDeactivated,
      upstreamError: !delRes.ok ? delRes.error || delRes.code || 'Upstream delete unavailable' : null,
      purged: {
        knownUser: purgeOutcome.removedKnownUser,
        activity: purgeOutcome.removedActivity,
        reputation: purgeOutcome.removedReputation,
        caseStates: purgeOutcome.removedCaseStates,
        analytics: purgeOutcome.removedAnalytics,
        creditSpends: purgeOutcome.removedCreditSpends,
      },
    });
  });

  app.post('/api/credits/chat-charge', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const chargeKey =
      typeof body.chargeKey === 'string' && body.chargeKey.trim()
        ? body.chargeKey.trim().slice(0, 128)
        : `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const remoteChargedRaw = Number(body.remoteCharged ?? 0);
    const explicitRemoteCharged =
      Number.isFinite(remoteChargedRaw) && remoteChargedRaw > 0 ? Math.floor(remoteChargedRaw) : 0;
    const remoteBeforeRaw = Number(body.remoteCreditsBefore);
    const measuredRemoteDelta =
      Number.isFinite(remoteBeforeRaw) && remoteBeforeRaw >= user.remoteCredits
        ? Math.floor(remoteBeforeRaw - user.remoteCredits)
        : 0;
    const remoteCharged = Math.max(explicitRemoteCharged, measuredRemoteDelta);

    if (remoteCharged >= CHAT_MESSAGE_CREDIT_COST) {
      const { availableBeforeLocalModule } = computeServerBalanceForUser(user);
      void trackServerAnalyticsEvent({
        id: `chat-remote-${chargeKey}`,
        event: 'chat_message_sent',
        user,
        properties: { creditsSpent: remoteCharged, source: 'remote' },
      });
      res.json({
        ok: true,
        creditsSpent: 0,
        accountedByRemote: remoteCharged,
        remainingCredits: availableBeforeLocalModule,
      });
      return;
    }

    const outcome = await runSerialized(creditMutexMap, user.id, async () => {
      const { availableBeforeLocalModule } = computeServerBalanceForUser(user);
      const localModuleDeduction = Math.max(0, Math.floor(Number(body.localModuleDeduction ?? 0) || 0));
      const available = Math.max(0, availableBeforeLocalModule - localModuleDeduction);

      const applied = applyChatMessageCharge({
        store: creditLedgerCache,
        userId: user.id,
        chargeKey,
        availableBalance: available,
      });
      if (!applied.ok) {
        return { statusCode: 402 as const, error: applied.error };
      }

      creditLedgerCache = applied.store;
      writeCreditLedger(creditLedgerCache);
      return {
        statusCode: 200 as const,
        ok: true,
        alreadyCharged: applied.alreadyCharged,
        creditsSpent: applied.creditsSpent,
        remainingCredits: applied.remainingBalance,
      };
    });

    if (outcome.statusCode !== 200) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    if (!outcome.alreadyCharged) {
      void trackServerAnalyticsEvent({
        id: `chat-srv-${chargeKey}`,
        event: 'chat_message_sent',
        user,
        properties: { creditsSpent: outcome.creditsSpent, source: 'server_ledger' },
      });
    }
    res.json(outcome);
  });

  app.post('/api/ai/chat-fallback', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const chargeKey =
      typeof body.chargeKey === 'string' && body.chargeKey.trim()
        ? body.chargeKey.trim().slice(0, 128)
        : `chat-fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const localModuleDeduction = Math.max(0, Math.floor(Number(body.localModuleDeduction ?? 0) || 0));

    if (!message) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    if (!hasConfiguredGeminiKey()) {
      res.status(503).json({
        error: user.isAdmin
          ? 'GEMINI_API_KEY is not configured on this runtime. Attach GEMINI_API_KEY in Settings > Secrets for live AI chat fallback.'
          : 'Live AI chat service is temporarily unavailable. Please try again shortly.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const { availableBeforeLocalModule } = computeServerBalanceForUser(user);
    const availableBeforeCharge = Math.max(0, availableBeforeLocalModule - localModuleDeduction);
    if (availableBeforeCharge < CHAT_MESSAGE_CREDIT_COST) {
      res.status(402).json({
        error: `Insufficient credits. Sending a new chat message costs ${CHAT_MESSAGE_CREDIT_COST} credit.`,
      });
      return;
    }

    try {
      const ai = await getGeminiClient();
      const { ThinkingLevel } = await getGenAiSdk();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: message,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Med Pilot AI, a senior Ghanaian clinical pharmacist educator grounded in the Ghana Standard Treatment Guidelines (7th Ed), GHS Malaria Guidelines (RDT-first policy), and Ghana Act 857 / Public Health Act 851. Provide clear, accurate, concise clinical pharmacy guidance with dosages, contraindications, counseling points, and referral red flags when relevant.',
        },
      });
      const replyText = (response.text || '').trim();
      if (!replyText) {
        throw new Error('Empty AI response.');
      }

      const chargeCheck = await runSerialized(creditMutexMap, user.id, async () => {
        const { availableBeforeLocalModule: freshAvail } = computeServerBalanceForUser(user);
        const available = Math.max(0, freshAvail - localModuleDeduction);
        const applied = applyChatMessageCharge({
          store: creditLedgerCache,
          userId: user.id,
          chargeKey,
          availableBalance: available,
        });
        if (!applied.ok) {
          return { ok: false as const, error: applied.error };
        }
        creditLedgerCache = applied.store;
        writeCreditLedger(creditLedgerCache);
        return { ok: true as const, remainingBalance: applied.remainingBalance };
      });

      if (!chargeCheck.ok) {
        res.status(402).json({ error: chargeCheck.error });
        return;
      }

      res.json({
        assistantMessage: {
          id: `local-msg-${Date.now().toString(36)}`,
          role: 'assistant',
          content: replyText,
          createdAt: new Date().toISOString(),
        },
        credits: {
          charged: CHAT_MESSAGE_CREDIT_COST,
          balance: chargeCheck.remainingBalance,
        },
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: user.isAdmin
          ? formatGeminiErrorMessage(err)
          : 'Live AI chat service is temporarily unavailable. Please try again shortly.',
      });
    }
  });

  app.get('/api/cases', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    void ensureDaily10AmCaseDrop();
    const {
      availableCases,
      solvedCases,
      hiddenInCooldownCount,
      totalPoolCount,
      solvedInPoolCount,
      remainingUnsolvedCount,
      allPoolCasesSolved,
      stateChanged,
    } = buildVisibleAndSolvedListsForUser(user);
    if (stateChanged) {
      writeCasePoolStore(casePoolStoreCache);
    }

    const boundary = getLatestDailyDropBoundary(new Date());
    const coveredKeys = new Set<string>();
    for (const c of casePoolStoreCache.pool) {
      for (const k of resolvePoolCaseConditionKeys(c)) {
        coveredKeys.add(k);
      }
    }
    res.json({
      availableCases,
      solvedCases,
      totalPoolCount,
      solvedInPoolCount,
      remainingUnsolvedCount,
      allPoolCasesSolved,
      hiddenInCooldownCount,
      nextDailyDropAt: boundary.nextDropAtIso,
      latestDailyDropAt: boundary.latestDropAtIso,
      unlockCost: CASE_UNLOCK_CREDIT_COST,
      isAdmin: user.isAdmin,
      aiConfigured: true,
      coveredCatalogCount: coveredKeys.size,
      catalogTotalCount: STG_ILLNESS_CATALOG.length,
    });
  });

  app.get('/api/cases/:caseId', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const caseId = String(req.params.caseId || '').trim();
    const entry = casePoolStoreCache.pool.find((c) => c.id === caseId);
    if (!entry) {
      res.status(404).json({ error: 'Case study not found in pool.' });
      return;
    }

    const userStateMap = resolveUserCaseStateMap(user);
    const vis = evaluateUserCaseVisibility({
      userKey: user.id,
      caseId: entry.id,
      releasedAtIso: entry.releasedAt || entry.created_at,
      state: userStateMap[entry.id],
      nowMs: Date.now(),
    });
    if (vis.stateChanged) {
      userStateMap[entry.id] = vis.updatedState;
      writeCasePoolStore(casePoolStoreCache);
    }

    if (!vis.visible && !vis.updatedState.solved && !user.isAdmin) {
      res.status(404).json({
        error: 'This unsolved case has temporarily rotated out after 24 hours and will reappear later.',
      });
      return;
    }

    res.json({
      case: sanitizePoolCaseForUser(entry, {
        unlocked: Boolean(vis.updatedState.unlocked),
        solved: Boolean(vis.updatedState.solved),
        isAdmin: user.isAdmin,
        attempts: vis.updatedState.attempts,
        visibleUntilIso: vis.visibleUntilIso,
        solvedAtIso: vis.updatedState.solvedAt ?? null,
      }),
    });
  });

  app.post('/api/cases/search', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    void ensureDaily10AmCaseDrop();
    const body = (req.body || {}) as Record<string, unknown>;
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : '';
    const userStateMap = resolveUserCaseStateMap(user);

    const pickOutcome = pickRandomUnsolvedCaseFromPool({
      pool: casePoolStoreCache.pool,
      userStateMap,
      topic,
    });

    if (pickOutcome.status === 'exhausted') {
      res.json({
        matches: [],
        matchedCase: null,
        exhausted: true,
        topicNoMatch: false,
        allPoolCasesSolved: true,
        totalPoolCount: pickOutcome.stats.totalPoolCount,
        solvedInPoolCount: pickOutcome.stats.solvedCount,
        remainingUnsolvedCount: 0,
        nextDailyDropAt: pickOutcome.nextDailyDropAt,
        message:
          'You have exhausted all available case studies for today. New case studies will appear at 10:00 AM tomorrow.',
      });
      return;
    }

    if (pickOutcome.status === 'topic_no_match') {
      res.json({
        matches: [],
        matchedCase: null,
        exhausted: false,
        topicNoMatch: true,
        allPoolCasesSolved: false,
        totalPoolCount: pickOutcome.stats.totalPoolCount,
        solvedInPoolCount: pickOutcome.stats.solvedCount,
        remainingUnsolvedCount: pickOutcome.stats.remainingUnsolvedCount,
        nextDailyDropAt: pickOutcome.nextDailyDropAt,
        message:
          'No unsolved cases in the pool matched that keyword. Clear the keyword and click Generate Case to draw a random unsolved case.',
      });
      return;
    }

    const picked = pickOutcome.entry;
    const nowIso = new Date().toISOString();
    const prev = userStateMap[picked.id];
    const nextState: UserCaseVisibilityState = {
      appearedAt: prev?.drawn ? prev.appearedAt : nowIso,
      cycle: prev?.drawn ? prev.cycle : 0,
      drawn: true,
      drawnAt: prev?.drawnAt ?? nowIso,
      disappearedAt: null,
      reappearAt: null,
      unlocked: Boolean(prev?.unlocked),
      unlockedAt: prev?.unlockedAt ?? null,
      solved: false,
      solvedAt: null,
      attempts: Array.isArray(prev?.attempts) ? prev.attempts : [],
    };
    userStateMap[picked.id] = nextState;
    writeCasePoolStore(casePoolStoreCache);

    const vis = evaluateUserCaseVisibility({
      userKey: user.id,
      caseId: picked.id,
      releasedAtIso: picked.releasedAt || picked.created_at,
      state: nextState,
      nowMs: Date.now(),
    });
    const sanitized = sanitizePoolCaseForUser(picked, {
      unlocked: Boolean(nextState.unlocked),
      solved: false,
      isAdmin: user.isAdmin,
      attempts: nextState.attempts,
      visibleUntilIso: vis.visibleUntilIso,
    });

    void trackServerAnalyticsEvent({
      event: 'case_drawn',
      user,
      properties: {
        caseId: picked.id,
        caseTitle: picked.title,
        topic: picked.topic,
        difficulty: picked.difficulty,
      },
    });

    res.json({
      matches: [sanitized],
      matchedCase: sanitized,
      exhausted: false,
      topicNoMatch: false,
      allPoolCasesSolved: false,
      totalPoolCount: pickOutcome.stats.totalPoolCount,
      solvedInPoolCount: pickOutcome.stats.solvedCount,
      remainingUnsolvedCount: pickOutcome.stats.remainingUnsolvedCount,
      nextDailyDropAt: pickOutcome.nextDailyDropAt,
      message: 'Selected a random unsolved case study from the pool.',
    });
  });

  app.post('/api/cases/unlock', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const caseId = typeof body.caseId === 'string' ? body.caseId.trim() : '';
    const localModuleDeduction = Math.max(0, Math.floor(Number(body.localModuleDeduction ?? 0) || 0));
    if (!caseId) {
      res.status(400).json({ error: 'caseId is required.' });
      return;
    }

    const entry = casePoolStoreCache.pool.find((c) => c.id === caseId);
    if (!entry) {
      res.status(404).json({ error: 'Case study not found in pool.' });
      return;
    }

    const outcome = await runSerialized(creditMutexMap, user.id, async () => {
      const userStateMap = resolveUserCaseStateMap(user);
      const vis = evaluateUserCaseVisibility({
        userKey: user.id,
        caseId: entry.id,
        releasedAtIso: entry.releasedAt || entry.created_at,
        state: userStateMap[entry.id],
        nowMs: Date.now(),
      });

      if (!vis.visible && !vis.updatedState.solved && !user.isAdmin) {
        return {
          statusCode: 404 as const,
          error: 'This case rotated out after 24 hours and will reappear later.',
        };
      }

      if (user.isAdmin || vis.updatedState.unlocked) {
        const nowIso = new Date().toISOString();
        userStateMap[entry.id] = {
          ...vis.updatedState,
          drawn: true,
          drawnAt: vis.updatedState.drawnAt ?? nowIso,
          unlocked: true,
          unlockedAt: vis.updatedState.unlockedAt ?? nowIso,
        };
        writeCasePoolStore(casePoolStoreCache);
        const { availableBeforeLocalModule } = computeServerBalanceForUser(user);
        return {
          statusCode: 200 as const,
          alreadyUnlocked: true,
          creditsSpent: 0,
          remainingCredits: Math.max(0, availableBeforeLocalModule - localModuleDeduction),
          case: sanitizePoolCaseForUser(entry, {
            unlocked: true,
            solved: Boolean(vis.updatedState.solved),
            isAdmin: user.isAdmin,
            attempts: vis.updatedState.attempts,
            visibleUntilIso: vis.visibleUntilIso,
            solvedAtIso: vis.updatedState.solvedAt ?? null,
          }),
        };
      }

      const { availableBeforeLocalModule } = computeServerBalanceForUser(user);
      const availableBalance = Math.max(0, availableBeforeLocalModule - localModuleDeduction);

      const applied = applyCaseUnlockCharge({
        store: creditLedgerCache,
        userId: user.id,
        caseId: entry.id,
        caseLabel: `${entry.difficulty} vignette`,
        availableBalance,
      });

      if (!applied.ok) {
        return {
          statusCode: 402 as const,
          error: applied.error,
          requiredCredits: applied.requiredCredits,
          availableCredits: applied.availableBalance,
        };
      }

      creditLedgerCache = applied.store;
      writeCreditLedger(creditLedgerCache);

      const nowIso = new Date().toISOString();
      userStateMap[entry.id] = {
        ...vis.updatedState,
        drawn: true,
        drawnAt: vis.updatedState.drawnAt ?? nowIso,
        unlocked: true,
        unlockedAt: nowIso,
      };
      writeCasePoolStore(casePoolStoreCache);

      return {
        statusCode: 200 as const,
        alreadyUnlocked: applied.alreadyCharged,
        creditsSpent: applied.creditsSpent,
        remainingCredits: applied.remainingBalance,
        case: sanitizePoolCaseForUser(entry, {
          unlocked: true,
          solved: false,
          isAdmin: false,
          attempts: vis.updatedState.attempts,
          visibleUntilIso: vis.visibleUntilIso,
        }),
      };
    });

    if (outcome.statusCode !== 200) {
      res.status(outcome.statusCode).json(outcome);
      return;
    }
    if (!outcome.alreadyUnlocked || outcome.creditsSpent > 0) {
      void trackServerAnalyticsEvent({
        event: 'case_unlocked',
        user,
        properties: {
          caseId: entry.id,
          caseTitle: entry.title,
          topic: entry.topic,
          difficulty: entry.difficulty,
          creditsSpent: outcome.creditsSpent,
        },
      });
    }
    res.json(outcome);
  });

  app.get('/api/admin/cases', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const coveredKeys = new Set<string>();
    for (const entry of casePoolStoreCache.pool) {
      for (const k of resolvePoolCaseConditionKeys(entry)) {
        coveredKeys.add(k);
      }
    }

    const cases = casePoolStoreCache.pool.map((entry) =>
      sanitizePoolCaseForUser(entry, {
        unlocked: true,
        solved: false,
        isAdmin: true,
        attempts: [],
      }),
    );

    res.json({
      totalPoolCount: casePoolStoreCache.pool.length,
      coveredCatalogCount: coveredKeys.size,
      catalogTotalCount: STG_ILLNESS_CATALOG.length,
      cases,
    });
  });

  app.post('/api/admin/cases/generate', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({
        error: 'Only administrators can generate STG case studies into the pool.',
      });
      return;
    }

    const bearerToken = getBearerTokenFromRequest(req);
    const body = (req.body || {}) as Record<string, unknown>;
    const difficulty = normalizeCaseDifficultyValue(body.difficulty);
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : '';
    const countRaw = Number(body.count ?? 1);
    const count = Number.isFinite(countRaw) ? Math.max(1, Math.min(5, Math.round(countRaw))) : 1;

    try {
      const createdCases: ClinicalCaseRecord[] = [];
      const userStateMap = resolveUserCaseStateMap(user);

      for (let i = 0; i < count; i += 1) {
        const entry = await generateSingleStgCaseViaLovable({
          bearerToken,
          difficulty,
          topic: i === 0 ? topic : '',
          createdBy: 'admin',
          createdByUserId: user.id,
        });

        casePoolStoreCache.pool = [entry, ...casePoolStoreCache.pool].slice(0, 500);
        userStateMap[entry.id] = {
          appearedAt: entry.releasedAt,
          cycle: 0,
          unlocked: true,
          unlockedAt: entry.created_at,
          solved: false,
          solvedAt: null,
          attempts: [],
        };
        createdCases.push(
          sanitizePoolCaseForUser(entry, {
            unlocked: true,
            solved: false,
            isAdmin: true,
            attempts: [],
          }),
        );
      }

      writeCasePoolStore(casePoolStoreCache);

      for (const createdItem of createdCases) {
        await emitAndPersistReleaseNotice({
          kind: 'case',
          itemId: createdItem.id,
          title: createdItem.title || createdItem.topic || 'New Clinical Case Study',
          topic: createdItem.topic,
          difficulty: createdItem.difficulty,
          isPaid: true,
          creditCost: CASE_UNLOCK_CREDIT_COST,
          caseSource: 'local',
          publishedById: user.id,
          publishedByName: user.fullName || user.email,
        });
      }

      const coveredKeys = new Set<string>();
      for (const item of casePoolStoreCache.pool) {
        for (const k of resolvePoolCaseConditionKeys(item)) {
          coveredKeys.add(k);
        }
      }

      res.json({
        case: createdCases[0],
        cases: createdCases,
        totalPoolCount: casePoolStoreCache.pool.length,
        coveredCatalogCount: coveredKeys.size,
        catalogTotalCount: STG_ILLNESS_CATALOG.length,
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatLovableAiErrorMessage(err),
      });
    }
  });

  app.post('/api/ai/generate-pharmacy-case', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({
        error:
          'Only administrators can generate fresh AI case studies. Use Generate Case to search existing cases in the shared pool.',
      });
      return;
    }

    try {
      const bearerToken = getBearerTokenFromRequest(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const difficulty = normalizeCaseDifficultyValue(body.difficulty);
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : '';

      const entry = await generateSingleStgCaseViaLovable({
        bearerToken,
        difficulty,
        topic,
        createdBy: 'admin',
        createdByUserId: user.id,
      });

      casePoolStoreCache.pool = [entry, ...casePoolStoreCache.pool].slice(0, 500);
      const userStateMap = resolveUserCaseStateMap(user);
      userStateMap[entry.id] = {
        appearedAt: entry.releasedAt,
        cycle: 0,
        unlocked: true,
        unlockedAt: entry.created_at,
        solved: false,
        solvedAt: null,
        attempts: [],
      };
      writeCasePoolStore(casePoolStoreCache);

      await emitAndPersistReleaseNotice({
        kind: 'case',
        itemId: entry.id,
        title: entry.title || entry.topic || 'New Clinical Case Study',
        topic: entry.topic,
        difficulty: entry.difficulty,
        isPaid: true,
        creditCost: CASE_UNLOCK_CREDIT_COST,
        caseSource: 'local',
        publishedById: user.id,
        publishedByName: user.fullName || user.email,
      });

      res.json({
        case: sanitizePoolCaseForUser(entry, {
          unlocked: true,
          solved: false,
          isAdmin: true,
          attempts: [],
        }),
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatLovableAiErrorMessage(err),
      });
    }
  });

  app.post('/api/analytics/completion', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as {
      activityType?: unknown;
      score?: unknown;
      itemId?: unknown;
      schoolName?: unknown;
    };

    const rawType = String(body.activityType ?? 'test').trim().toLowerCase();
    const activityType: CompletionActivityType =
      rawType === 'case' || rawType === 'course' ? rawType : 'test';
    const rawScore = Number(body.score ?? 0);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim().slice(0, 128) : undefined;

    const override = getUserProfileOverride(adminUsersStoreCache, user.id, user.email);
    const knownSchool = adminUsersStoreCache.knownUsers[user.id]?.school_name;
    const fallbackBodySchool =
      typeof body.schoolName === 'string' ? body.schoolName.trim().slice(0, 160) : '';
    const userSchool =
      override?.schoolName || user.schoolName || knownSchool || fallbackBodySchool || null;

    const participants = buildParticipantRecordsFromStores({
      activityType,
      adminUsersStore: adminUsersStoreCache,
      userActivityStore: userActivityStoreCache,
      casePoolStore: casePoolStoreCache,
      selarStore: selarStoreCache,
      creditLedgerStore: creditLedgerCache,
      reputationStore: reputationStoreCache,
      itemId,
    });

    const analytics = computeCompletionAnalytics({
      activityType,
      userId: user.id,
      score,
      userSchool,
      participants,
    });

    res.json({ analytics });
  });

  app.delete('/api/cases/:caseId', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Only administrators can remove cases from the pool.' });
      return;
    }
    const caseId = String(req.params.caseId || '').trim();
    const before = casePoolStoreCache.pool.length;
    casePoolStoreCache.pool = casePoolStoreCache.pool.filter((c) => c.id !== caseId);
    if (casePoolStoreCache.pool.length !== before) {
      writeCasePoolStore(casePoolStoreCache);
    }
    res.json({ ok: true, deleted: casePoolStoreCache.pool.length !== before });
  });

  app.post('/api/ai/grade-pharmacy-case', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const caseId = typeof body.caseId === 'string' ? body.caseId.trim() : '';
      const studentDiagnosis = typeof body.diagnosis === 'string' ? body.diagnosis.trim() : '';
      const studentTreatment = typeof body.treatment === 'string' ? body.treatment.trim() : '';

      if (!caseId || !studentDiagnosis || !studentTreatment) {
        res.status(400).json({ error: 'caseId, diagnosis, and treatment are required.' });
        return;
      }

      const targetEntry = casePoolStoreCache.pool.find((c) => c.id === caseId);
      if (!targetEntry) {
        res.status(404).json({ error: 'Pharmacy case record was not found in the pool.' });
        return;
      }

      const userStateMap = resolveUserCaseStateMap(user);
      const existingState = userStateMap[caseId];
      if (!user.isAdmin && !existingState?.unlocked) {
        res.status(402).json({
          error: `Unlock this case study (${CASE_UNLOCK_CREDIT_COST} credits) before submitting for STG grading.`,
          requiredCredits: CASE_UNLOCK_CREDIT_COST,
        });
        return;
      }

      let grading: ClinicalCaseGrading | null = null;

      if (hasConfiguredGeminiKey()) {
        try {
          const ai = await getGeminiClient();
          const { ThinkingLevel, Type } = await getGenAiSdk();
          const prompt = buildPharmacyCaseGradingPrompt({
            caseRecord: targetEntry,
            answerKey: targetEntry.answerKey,
            studentDiagnosis,
            studentTreatment,
          });

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                'You are a supportive, fair senior Ghanaian community pharmacy clinical preceptor grading a pharmacy student on differential diagnosis, safe OTC vs POM boundaries under Ghana Act 857, Ghana STG regimens, GHS RDT malaria rules, counseling, and red-flag referrals. Write all feedback in clear, simple English using "You/Your" (never "the user"). Be generous when a student names the right illness using a shorter, common, or clinically equivalent term rather than the exact full STG phrasing (give substantial partial credit and set diagnosisCorrect = true).',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  score: { type: Type.INTEGER },
                  diagnosisScore: { type: Type.INTEGER },
                  treatmentScore: { type: Type.INTEGER },
                  diagnosisCorrect: { type: Type.BOOLEAN },
                  diagnosisFeedback: { type: Type.STRING },
                  treatmentFeedback: { type: Type.STRING },
                  expectedDiagnosis: { type: Type.STRING },
                  expectedTreatment: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  missingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  corrections: { type: Type.ARRAY, items: { type: Type.STRING } },
                  explanation: { type: Type.STRING },
                  stgReferences: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        documentTitle: { type: Type.STRING },
                        chapter: { type: Type.STRING },
                        section: { type: Type.STRING },
                      },
                      required: ['documentTitle'],
                    },
                  },
                },
                required: [
                  'score',
                  'diagnosisScore',
                  'treatmentScore',
                  'diagnosisCorrect',
                  'diagnosisFeedback',
                  'treatmentFeedback',
                  'expectedDiagnosis',
                  'expectedTreatment',
                  'correctPoints',
                  'missingPoints',
                  'corrections',
                  'explanation',
                ],
              },
            },
          });

          const parsed = parseJsonFromAiResponse(response.text ?? '{}') as Record<string, unknown>;
          const cleanList = (val: unknown): string[] =>
            Array.isArray(val) ? val.map((item) => String(item ?? '').trim()).filter(Boolean) : [];
          const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));
          const diagnosisScore = Number.isFinite(Number(parsed.diagnosisScore))
            ? Math.max(0, Math.min(100, Math.round(Number(parsed.diagnosisScore))))
            : undefined;
          const treatmentScore = Number.isFinite(Number(parsed.treatmentScore))
            ? Math.max(0, Math.min(100, Math.round(Number(parsed.treatmentScore))))
            : undefined;

          const rawGrading: ClinicalCaseGrading = {
            score,
            diagnosisCorrect: Boolean(parsed.diagnosisCorrect),
            ...(diagnosisScore !== undefined ? { diagnosisScore } : {}),
            ...(treatmentScore !== undefined ? { treatmentScore } : {}),
            ...(typeof parsed.diagnosisFeedback === 'string' && parsed.diagnosisFeedback.trim()
              ? { diagnosisFeedback: parsed.diagnosisFeedback.trim() }
              : {}),
            ...(typeof parsed.treatmentFeedback === 'string' && parsed.treatmentFeedback.trim()
              ? { treatmentFeedback: parsed.treatmentFeedback.trim() }
              : {}),
            studentDiagnosis,
            studentTreatment,
            expectedDiagnosis: String(
              parsed.expectedDiagnosis ?? targetEntry.answerKey?.expectedDiagnosis ?? targetEntry.title,
            ).trim(),
            expectedTreatment: cleanList(parsed.expectedTreatment),
            correctPoints: cleanList(parsed.correctPoints),
            missingPoints: cleanList(parsed.missingPoints),
            corrections: cleanList(parsed.corrections),
            explanation: String(parsed.explanation ?? '').trim(),
            stgReferences: Array.isArray(parsed.stgReferences)
              ? (parsed.stgReferences as ClinicalCaseGrading['stgReferences'])
              : targetEntry.citations,
          };

          grading = reconcileGenerousCaseGrading(
            rawGrading,
            studentDiagnosis,
            targetEntry.title,
          );
        } catch (aiErr) {
          console.warn(
            'Gemini case grading unavailable; using Ghana STG answer-key rubric fallback:',
            aiErr instanceof Error ? aiErr.message : String(aiErr),
          );
        }
      }

      if (!grading) {
        grading = gradePharmacyCaseAgainstAnswerKey({
          caseRecord: targetEntry,
          answerKey: targetEntry.answerKey,
          studentDiagnosis,
          studentTreatment,
        });
      }

      const nowIso = new Date().toISOString();
      const attemptRecord = {
        id: `rx-att-${Date.now().toString(36)}`,
        diagnosis: studentDiagnosis,
        treatment: studentTreatment,
        score: grading.score,
        diagnosis_correct: grading.diagnosisCorrect,
        diagnosis_score: grading.diagnosisScore,
        treatment_score: grading.treatmentScore,
        grading,
        created_at: nowIso,
      };

      const prevState = existingState ?? {
        appearedAt: nowIso,
        cycle: 0,
        drawn: true,
        drawnAt: nowIso,
        unlocked: true,
        unlockedAt: nowIso,
        solved: false,
        solvedAt: null,
        attempts: [],
      };
      const updatedState: UserCaseVisibilityState = {
        ...prevState,
        drawn: true,
        drawnAt: prevState.drawnAt ?? nowIso,
        unlocked: true,
        solved: true,
        solvedAt: prevState.solvedAt ?? nowIso,
        disappearedAt: null,
        reappearAt: null,
        attempts: [attemptRecord, ...(prevState.attempts ?? [])],
      };
      userStateMap[caseId] = updatedState;
      writeCasePoolStore(casePoolStoreCache);
      const poolStats = computeUserPoolStats(casePoolStoreCache.pool, userStateMap);
      const boundary = getLatestDailyDropBoundary(new Date());

      await trackServerAnalyticsEvent({
        id: `case-grade-${attemptRecord.id}`,
        event: 'case_graded',
        user,
        timestamp: nowIso,
        properties: {
          attemptId: attemptRecord.id,
          caseId,
          caseTitle: targetEntry.title,
          topic: targetEntry.topic,
          difficulty: targetEntry.difficulty,
          score: grading.score,
          diagnosisScore: grading.diagnosisScore ?? (grading.diagnosisCorrect ? 100 : 0),
          treatmentScore: grading.treatmentScore ?? grading.score,
          diagnosisCorrect: grading.diagnosisCorrect,
          passed: grading.score >= 60,
        },
      });

      res.json({
        grading,
        solved: true,
        allPoolCasesSolved: poolStats.allPoolCasesSolved,
        remainingUnsolvedCount: poolStats.remainingUnsolvedCount,
        nextDailyDropAt: boundary.nextDropAtIso,
        case: sanitizePoolCaseForUser(targetEntry, {
          unlocked: true,
          solved: true,
          isAdmin: user.isAdmin,
          attempts: updatedState.attempts,
          solvedAtIso: updatedState.solvedAt ?? nowIso,
        }),
      });
    } catch (err) {
      const status = extractUpstreamErrorStatus(err);
      res.status(status).json({
        error: formatGeminiErrorMessage(err),
      });
    }
  });

  // Global Content Release Notice Endpoints (Real-time SSE + Offline Pending Queue)
  app.get('/api/release-notices/pending', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const sinceRaw = typeof req.query.since === 'string' ? req.query.since.trim() : '';
    const notices = listPendingReleaseNoticesForUser(releaseNoticeStoreCache, user.id, {
      ...(sinceRaw ? { sinceIso: sinceRaw } : {}),
    });
    res.json({
      notices,
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/release-notices/stream', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const subscriber: ReleaseNoticeSseSubscriber = {
      id: `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      userId: user.id,
      isAdmin: user.isAdmin,
      res,
    };
    releaseNoticeSubscribers.add(subscriber);

    writeSseEvent(res, 'connected', {
      userId: user.id,
      serverTime: new Date().toISOString(),
    });

    const lastEventIdHeader =
      typeof req.headers['last-event-id'] === 'string' ? req.headers['last-event-id'].trim() : '';
    const sinceQuery = typeof req.query.since === 'string' ? req.query.since.trim() : '';
    let catchupSinceIso: string | null = sinceQuery || null;
    if (!catchupSinceIso && lastEventIdHeader) {
      const matched = releaseNoticeStoreCache.notices.find((n) => n.id === lastEventIdHeader);
      if (matched) {
        catchupSinceIso = matched.publishedAt;
      }
    }
    if (catchupSinceIso) {
      const missed = listPendingReleaseNoticesForUser(releaseNoticeStoreCache, user.id, {
        sinceIso: catchupSinceIso,
      });
      for (const missedNotice of missed.slice().reverse()) {
        writeSseEvent(res, 'release_notice', { notice: missedNotice }, missedNotice.id);
      }
    }

    const keepaliveTimer = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepaliveTimer);
        releaseNoticeSubscribers.delete(subscriber);
        return;
      }
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepaliveTimer);
        releaseNoticeSubscribers.delete(subscriber);
      }
    }, 25_000);

    const cleanup = () => {
      clearInterval(keepaliveTimer);
      releaseNoticeSubscribers.delete(subscriber);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  app.post('/api/release-notices/:noticeId/dismiss', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const noticeId = String(req.params.noticeId || '').trim();
    if (!noticeId) {
      res.status(400).json({ error: 'noticeId is required.' });
      return;
    }

    await runSerialized(releaseNoticeMutex, 'global', async () => {
      releaseNoticeStoreCache = markReleaseNoticeDismissed(
        releaseNoticeStoreCache,
        user.id,
        noticeId,
      );
      writeReleaseNoticesStore(releaseNoticeStoreCache);
    });

    res.json({ ok: true, noticeId });
  });

  app.post('/api/admin/release-notices', async (req: Request, res: Response) => {
    const user = await authenticateMedPilotRequest(req, { fresh: true });
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!user.isAdmin) {
      res.status(403).json({ error: 'Only administrators can broadcast release notices.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const kind = normalizeReleaseNoticeKind(body.kind);
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';

    if (!kind || !itemId || !title) {
      res.status(400).json({ error: 'kind (test|module|case), itemId, and title are required.' });
      return;
    }

    const outcome = await emitAndPersistReleaseNotice({
      kind,
      itemId,
      title,
      description: typeof body.description === 'string' ? body.description : null,
      topic: typeof body.topic === 'string' ? body.topic : null,
      difficulty: typeof body.difficulty === 'string' ? body.difficulty : null,
      questionCount: typeof body.questionCount === 'number' ? body.questionCount : null,
      subtopicCount: typeof body.subtopicCount === 'number' ? body.subtopicCount : null,
      isPaid: Boolean(body.isPaid),
      creditCost: typeof body.creditCost === 'number' ? body.creditCost : 0,
      caseSource:
        body.caseSource === 'shared_pool'
          ? 'shared_pool'
          : kind === 'case'
            ? 'local'
            : null,
      publishedById: user.id,
      publishedByName: user.fullName || user.email,
    });

    if (!outcome.notice) {
      res.status(400).json({ error: 'Invalid release notice payload.' });
      return;
    }

    res.json({
      ok: true,
      created: outcome.created,
      notice: outcome.notice,
      activeSubscribers: releaseNoticeSubscribers.size,
    });
  });

  const httpServer = http.createServer(app);
  httpServer.on('error', (err) => {
    console.error('Med Pilot AI HTTP server error:', err);
    process.exit(1);
  });

  if (!isProductionMode) {
    let viteInstance: Awaited<ReturnType<typeof import('vite')['createServer']>> | null = null;
    let viteInitError: unknown = null;
    const disableHmr =
      process.env.DISABLE_HMR === 'true' || isAiStudioDevSandbox;

    const viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: disableHmr ? false : { server: httpServer },
            ...(disableHmr ? { ws: false as const } : {}),
            watch: disableHmr
              ? null
              : {
                  ignored: [
                    '**/.medpilot-*.json',
                    '**/.medpilot-*.tmp',
                    '**/.playwright-cli/**',
                    '**/dist/**',
                  ],
                },
          },
          appType: 'spa',
        }),
      )
      .then((vite) => {
        viteInstance = vite;
        return vite;
      })
      .catch((err) => {
        viteInitError = err;
        console.error('Failed to initialize Vite dev middleware:', err);
        return null;
      });

    app.use(async (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const vite = viteInstance ?? (await viteReadyPromise);
      if (!vite) {
        res
          .status(503)
          .send(
            viteInitError instanceof Error
              ? `Frontend dev server failed to start: ${viteInitError.message}`
              : 'Frontend dev server is starting...',
          );
        return;
      }
      vite.middlewares(req, res, next);
    });
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
        return;
      }
      res.status(404).send('Build output not found. Run npm run build first.');
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Med Pilot AI server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Med Pilot AI server:', err);
  process.exit(1);
});
