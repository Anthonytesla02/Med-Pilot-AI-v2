import type {
  AdminCaseGradingItem,
  AdminComprehensiveAnalyticsResponse,
  AdminConditionPerformance,
  AdminDailyActivityPoint,
  AdminDrugQuizAttemptDetail,
  AdminModuleQuizAttemptDetail,
  AdminRecentGradingEntry,
  AdminTestAttemptDetail,
  AdminUserAnalyticsDetail,
  AdminUserModuleProgress,
  AdminUserRecord,
  AdminUserTestProgress,
  PostHogAdminSummary,
  PostHogEventStreamItem,
} from '../types/medpilot';
import type { UserActivityStoreState } from './adminUsersStore.ts';
import type { CasePoolStoreState, PoolCaseEntry } from './casePoolEngine.ts';
import type { CreditLedgerStoreState } from './creditLedger.ts';
import type { PostHogConfig, PostHogDeliveryStats, PostHogQueryAnalyticsResult } from './posthogClient.ts';
import type { SelarPaymentStoreState } from './selarPayments.ts';

export const TEST_PASS_THRESHOLD = 70;
export const CASE_PASS_THRESHOLD = 60;
export const DRUG_QUIZ_PASS_THRESHOLD = 70;

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_STORED_EVENTS = 2_500;
const MAX_USER_ATTEMPTS_STORED = 200;

export interface AnalyticsEventRecord {
  id: string;
  event: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  timestamp: string;
  properties: Record<string, unknown>;
}

export interface UserTestStartedEntry {
  testId: string;
  testTitle: string;
  startedCount: number;
  lastStartedAt: string;
}

export interface UserCaseDrawnEntry {
  caseId: string;
  caseTitle: string;
  topic: string;
  drawnCount: number;
  lastDrawnAt: string;
}

export interface UserAnalyticsLedgerBucket {
  userId: string;
  email?: string;
  testsStarted: Record<string, UserTestStartedEntry>;
  testAttempts: AdminTestAttemptDetail[];
  moduleQuizAttempts: AdminModuleQuizAttemptDetail[];
  drugQuizzes: AdminDrugQuizAttemptDetail[];
  casesDrawn: Record<string, UserCaseDrawnEntry>;
  creditsSpentTotal: number;
  chatMessagesCount: number;
  lastActiveAt: string | null;
}

export interface AnalyticsLedgerStoreState {
  events: AnalyticsEventRecord[];
  userBuckets: Record<string, UserAnalyticsLedgerBucket>;
  emailAliases: Record<string, string>;
}

export function createEmptyAnalyticsLedgerStore(): AnalyticsLedgerStoreState {
  return {
    events: [],
    userBuckets: {},
    emailAliases: {},
  };
}

function isSafeKey(key: string): boolean {
  return Boolean(key) && !FORBIDDEN_OBJECT_KEYS.has(key);
}

function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanEmail(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().toLowerCase().slice(0, 160);
}

function clampPct(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function safeIso(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val.trim()) {
    const ms = Date.parse(val.trim());
    if (Number.isFinite(ms)) {
      return new Date(ms).toISOString();
    }
  }
  return fallback || new Date().toISOString();
}

function sanitizeProperties(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isSafeKey(k) || k.length > 80) continue;
    if (
      typeof v === 'string' ||
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      v === null
    ) {
      out[k] = typeof v === 'string' ? v.slice(0, 400) : v;
    } else if (Array.isArray(v)) {
      out[k] = v.slice(0, 20).map((item) => (typeof item === 'string' ? item.slice(0, 200) : item));
    }
  }
  return out;
}

function createEmptyUserBucket(userId: string, email?: string): UserAnalyticsLedgerBucket {
  return {
    userId,
    ...(email ? { email } : {}),
    testsStarted: {},
    testAttempts: [],
    moduleQuizAttempts: [],
    drugQuizzes: [],
    casesDrawn: {},
    creditsSpentTotal: 0,
    chatMessagesCount: 0,
    lastActiveAt: null,
  };
}

export function normalizeAnalyticsLedgerStore(raw: unknown): AnalyticsLedgerStoreState {
  const empty = createEmptyAnalyticsLedgerStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const obj = raw as Record<string, unknown>;

  const events: AnalyticsEventRecord[] = [];
  if (Array.isArray(obj.events)) {
    const seen = new Set<string>();
    for (const item of obj.events) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const id = cleanStr(rec.id, 128);
      const event = cleanStr(rec.event, 80);
      const userId = cleanStr(rec.userId, 128);
      if (!id || !event || !userId || !isSafeKey(userId) || seen.has(id)) continue;
      seen.add(id);
      const email = cleanEmail(rec.userEmail);
      const userName = cleanStr(rec.userName, 140);
      events.push({
        id,
        event,
        userId,
        ...(email ? { userEmail: email } : {}),
        ...(userName ? { userName } : {}),
        timestamp: safeIso(rec.timestamp),
        properties: sanitizeProperties(rec.properties),
      });
    }
  }

  const userBuckets: Record<string, UserAnalyticsLedgerBucket> = {};
  if (obj.userBuckets && typeof obj.userBuckets === 'object' && !Array.isArray(obj.userBuckets)) {
    for (const [uid, rawBucket] of Object.entries(obj.userBuckets as Record<string, unknown>)) {
      if (!isSafeKey(uid) || !rawBucket || typeof rawBucket !== 'object' || Array.isArray(rawBucket)) {
        continue;
      }
      const b = rawBucket as Record<string, unknown>;
      const bucket = createEmptyUserBucket(cleanStr(b.userId, 128) || uid, cleanEmail(b.email) || undefined);

      if (b.testsStarted && typeof b.testsStarted === 'object' && !Array.isArray(b.testsStarted)) {
        for (const [tid, tsVal] of Object.entries(b.testsStarted as Record<string, unknown>)) {
          if (!isSafeKey(tid) || !tsVal || typeof tsVal !== 'object') continue;
          const ts = tsVal as Record<string, unknown>;
          bucket.testsStarted[tid] = {
            testId: cleanStr(ts.testId, 128) || tid,
            testTitle: cleanStr(ts.testTitle, 200) || 'Practice Test',
            startedCount: Math.max(1, Math.floor(Number(ts.startedCount ?? 1) || 1)),
            lastStartedAt: safeIso(ts.lastStartedAt),
          };
        }
      }

      if (Array.isArray(b.testAttempts)) {
        const seenAtt = new Set<string>();
        for (const att of b.testAttempts) {
          if (!att || typeof att !== 'object') continue;
          const a = att as Record<string, unknown>;
          const attemptId = cleanStr(a.attemptId, 160);
          const testId = cleanStr(a.testId, 128);
          if (!attemptId || !testId || seenAtt.has(attemptId)) continue;
          seenAtt.add(attemptId);
          const score = clampPct(a.score);
          bucket.testAttempts.push({
            attemptId,
            testId,
            testTitle: cleanStr(a.testTitle, 200) || 'Practice Test',
            difficulty: cleanStr(a.difficulty, 32) || 'medium',
            score,
            correct: Math.max(0, Math.floor(Number(a.correct ?? 0) || 0)),
            total: Math.max(0, Math.floor(Number(a.total ?? 0) || 0)),
            passed: typeof a.passed === 'boolean' ? a.passed : score >= TEST_PASS_THRESHOLD,
            ...(typeof a.timeTakenSeconds === 'number' && Number.isFinite(a.timeTakenSeconds)
              ? { timeTakenSeconds: Math.max(0, Math.round(a.timeTakenSeconds)) }
              : {}),
            timestamp: safeIso(a.timestamp),
          });
        }
      }

      if (Array.isArray(b.moduleQuizAttempts)) {
        const seenMq = new Set<string>();
        for (const mq of b.moduleQuizAttempts) {
          if (!mq || typeof mq !== 'object') continue;
          const q = mq as Record<string, unknown>;
          const id = cleanStr(q.id, 160);
          const moduleId = cleanStr(q.moduleId, 128);
          if (!id || !moduleId || seenMq.has(id)) continue;
          seenMq.add(id);
          const score = clampPct(q.score);
          bucket.moduleQuizAttempts.push({
            id,
            moduleId,
            moduleTitle: cleanStr(q.moduleTitle, 200) || 'Learning Module',
            score,
            correctCount: Math.max(0, Math.floor(Number(q.correctCount ?? 0) || 0)),
            totalQuestions: Math.max(0, Math.floor(Number(q.totalQuestions ?? 0) || 0)),
            passed: typeof q.passed === 'boolean' ? q.passed : score >= TEST_PASS_THRESHOLD,
            ...(typeof q.attemptNumber === 'number' && Number.isFinite(q.attemptNumber)
              ? { attemptNumber: Math.max(1, Math.floor(q.attemptNumber)) }
              : {}),
            timestamp: safeIso(q.timestamp),
          });
        }
      }

      if (Array.isArray(b.drugQuizzes)) {
        const seenDq = new Set<string>();
        for (const dq of b.drugQuizzes) {
          if (!dq || typeof dq !== 'object') continue;
          const d = dq as Record<string, unknown>;
          const id = cleanStr(d.id, 160);
          if (!id || seenDq.has(id)) continue;
          seenDq.add(id);
          const score = clampPct(d.score);
          bucket.drugQuizzes.push({
            id,
            category: cleanStr(d.category, 140) || 'All',
            score,
            correct: Math.max(0, Math.floor(Number(d.correct ?? 0) || 0)),
            total: Math.max(0, Math.floor(Number(d.total ?? 0) || 0)),
            passed: typeof d.passed === 'boolean' ? d.passed : score >= DRUG_QUIZ_PASS_THRESHOLD,
            timestamp: safeIso(d.timestamp),
          });
        }
      }

      if (b.casesDrawn && typeof b.casesDrawn === 'object' && !Array.isArray(b.casesDrawn)) {
        for (const [cid, cdVal] of Object.entries(b.casesDrawn as Record<string, unknown>)) {
          if (!isSafeKey(cid) || !cdVal || typeof cdVal !== 'object') continue;
          const c = cdVal as Record<string, unknown>;
          bucket.casesDrawn[cid] = {
            caseId: cleanStr(c.caseId, 128) || cid,
            caseTitle: cleanStr(c.caseTitle, 200) || 'Clinical Case',
            topic: cleanStr(c.topic, 140) || 'Community Pharmacy',
            drawnCount: Math.max(1, Math.floor(Number(c.drawnCount ?? 1) || 1)),
            lastDrawnAt: safeIso(c.lastDrawnAt),
          };
        }
      }

      bucket.creditsSpentTotal = Math.max(0, Math.floor(Number(b.creditsSpentTotal ?? 0) || 0));
      bucket.chatMessagesCount = Math.max(0, Math.floor(Number(b.chatMessagesCount ?? 0) || 0));
      bucket.lastActiveAt = b.lastActiveAt ? safeIso(b.lastActiveAt) : null;
      userBuckets[uid] = bucket;
    }
  }

  const emailAliases: Record<string, string> = {};
  if (obj.emailAliases && typeof obj.emailAliases === 'object' && !Array.isArray(obj.emailAliases)) {
    for (const [k, v] of Object.entries(obj.emailAliases as Record<string, unknown>)) {
      const em = cleanEmail(k);
      const uid = cleanStr(v, 128);
      if (em && uid && isSafeKey(em)) {
        emailAliases[em] = uid;
      }
    }
  }

  return {
    events: events.slice(0, MAX_STORED_EVENTS),
    userBuckets,
    emailAliases,
  };
}

export function recordAnalyticsEvent(
  store: AnalyticsLedgerStoreState,
  input: {
    id?: string;
    event: string;
    userId: string;
    userEmail?: string | null;
    userName?: string | null;
    timestamp?: string;
    properties?: Record<string, unknown>;
  },
): {
  store: AnalyticsLedgerStoreState;
  recordedEvent: AnalyticsEventRecord | null;
  deduped: boolean;
} {
  const userId = cleanStr(input.userId, 128);
  const event = cleanStr(input.event, 80);
  if (!userId || !event || !isSafeKey(userId)) {
    return { store, recordedEvent: null, deduped: false };
  }

  const email = cleanEmail(input.userEmail);
  const userName = cleanStr(input.userName, 140);
  const timestamp = safeIso(input.timestamp);
  const properties = sanitizeProperties(input.properties);
  const eventId =
    cleanStr(input.id, 128) ||
    `evt-${event}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  if (store.events.some((e) => e.id === eventId)) {
    return { store, recordedEvent: null, deduped: true };
  }

  const recordedEvent: AnalyticsEventRecord = {
    id: eventId,
    event,
    userId,
    ...(email ? { userEmail: email } : {}),
    ...(userName ? { userName } : {}),
    timestamp,
    properties,
  };

  const prevBucket = store.userBuckets[userId] ?? createEmptyUserBucket(userId, email || undefined);
  const nextBucket: UserAnalyticsLedgerBucket = {
    ...prevBucket,
    ...(email || prevBucket.email ? { email: email || prevBucket.email } : {}),
    testsStarted: { ...prevBucket.testsStarted },
    testAttempts: [...prevBucket.testAttempts],
    moduleQuizAttempts: [...prevBucket.moduleQuizAttempts],
    drugQuizzes: [...prevBucket.drugQuizzes],
    casesDrawn: { ...prevBucket.casesDrawn },
    lastActiveAt:
      !prevBucket.lastActiveAt || Date.parse(timestamp) >= Date.parse(prevBucket.lastActiveAt)
        ? timestamp
        : prevBucket.lastActiveAt,
  };

  if (event === 'test_started') {
    const testId = cleanStr(properties.testId, 128);
    if (testId && isSafeKey(testId)) {
      const prevStarted = nextBucket.testsStarted[testId];
      nextBucket.testsStarted[testId] = {
        testId,
        testTitle: cleanStr(properties.testTitle, 200) || prevStarted?.testTitle || 'Practice Test',
        startedCount: (prevStarted?.startedCount ?? 0) + 1,
        lastStartedAt: timestamp,
      };
    }
  } else if (event === 'test_completed') {
    const testId = cleanStr(properties.testId, 128);
    if (testId && isSafeKey(testId)) {
      const attemptId =
        cleanStr(properties.attemptId, 160) || `att-${testId}-${timestamp}-${Math.random().toString(36).slice(2, 6)}`;
      const score = clampPct(properties.score);
      const passed =
        typeof properties.passed === 'boolean' ? properties.passed : score >= TEST_PASS_THRESHOLD;
      if (!nextBucket.testAttempts.some((a) => a.attemptId === attemptId)) {
        nextBucket.testAttempts = [
          {
            attemptId,
            testId,
            testTitle: cleanStr(properties.testTitle, 200) || 'Practice Test',
            difficulty: cleanStr(properties.difficulty, 32) || 'medium',
            score,
            correct: Math.max(0, Math.floor(Number(properties.correct ?? 0) || 0)),
            total: Math.max(0, Math.floor(Number(properties.total ?? 0) || 0)),
            passed,
            ...(typeof properties.timeTakenSeconds === 'number' && Number.isFinite(properties.timeTakenSeconds)
              ? { timeTakenSeconds: Math.max(0, Math.round(properties.timeTakenSeconds)) }
              : {}),
            timestamp,
          },
          ...nextBucket.testAttempts,
        ].slice(0, MAX_USER_ATTEMPTS_STORED);
      }
      if (!nextBucket.testsStarted[testId]) {
        nextBucket.testsStarted[testId] = {
          testId,
          testTitle: cleanStr(properties.testTitle, 200) || 'Practice Test',
          startedCount: 1,
          lastStartedAt: timestamp,
        };
      }
    }
  } else if (event === 'module_quiz_submitted') {
    const moduleId = cleanStr(properties.moduleId, 128);
    if (moduleId && isSafeKey(moduleId)) {
      const id =
        cleanStr(properties.attemptId, 160) ||
        `mq-${moduleId}-${timestamp}-${Math.random().toString(36).slice(2, 6)}`;
      const score = clampPct(properties.score);
      const passed =
        typeof properties.passed === 'boolean' ? properties.passed : score >= TEST_PASS_THRESHOLD;
      if (!nextBucket.moduleQuizAttempts.some((a) => a.id === id)) {
        nextBucket.moduleQuizAttempts = [
          {
            id,
            moduleId,
            moduleTitle: cleanStr(properties.moduleTitle, 200) || 'Learning Module',
            score,
            correctCount: Math.max(0, Math.floor(Number(properties.correctCount ?? 0) || 0)),
            totalQuestions: Math.max(0, Math.floor(Number(properties.totalQuestions ?? 0) || 0)),
            passed,
            ...(typeof properties.attemptNumber === 'number' && Number.isFinite(properties.attemptNumber)
              ? { attemptNumber: Math.max(1, Math.floor(properties.attemptNumber)) }
              : {}),
            timestamp,
          },
          ...nextBucket.moduleQuizAttempts,
        ].slice(0, MAX_USER_ATTEMPTS_STORED);
      }
    }
  } else if (event === 'drug_quiz_completed') {
    const id =
      cleanStr(properties.attemptId, 160) ||
      `dq-${timestamp}-${Math.random().toString(36).slice(2, 6)}`;
    const score = clampPct(properties.score);
    const passed =
      typeof properties.passed === 'boolean' ? properties.passed : score >= DRUG_QUIZ_PASS_THRESHOLD;
    if (!nextBucket.drugQuizzes.some((a) => a.id === id)) {
      nextBucket.drugQuizzes = [
        {
          id,
          category: cleanStr(properties.category, 140) || 'All',
          score,
          correct: Math.max(0, Math.floor(Number(properties.correct ?? 0) || 0)),
          total: Math.max(0, Math.floor(Number(properties.total ?? 0) || 0)),
          passed,
          timestamp,
        },
        ...nextBucket.drugQuizzes,
      ].slice(0, MAX_USER_ATTEMPTS_STORED);
    }
  } else if (event === 'case_drawn' || event === 'case_unlocked') {
    const caseId = cleanStr(properties.caseId, 128);
    if (caseId && isSafeKey(caseId)) {
      const prevDrawn = nextBucket.casesDrawn[caseId];
      nextBucket.casesDrawn[caseId] = {
        caseId,
        caseTitle: cleanStr(properties.caseTitle, 200) || prevDrawn?.caseTitle || 'Clinical Case',
        topic: cleanStr(properties.topic, 140) || prevDrawn?.topic || 'Community Pharmacy',
        drawnCount: (prevDrawn?.drawnCount ?? 0) + (event === 'case_drawn' ? 1 : 0) || 1,
        lastDrawnAt: timestamp,
      };
    }
  } else if (event === 'chat_message_sent') {
    nextBucket.chatMessagesCount += 1;
  }

  const spentDelta = Math.max(0, Math.floor(Number(properties.creditsSpent ?? 0) || 0));
  if (spentDelta > 0) {
    nextBucket.creditsSpentTotal += spentDelta;
  }

  const nextEvents = [recordedEvent, ...store.events].slice(0, MAX_STORED_EVENTS);
  const nextAliases = { ...store.emailAliases };
  if (email && isSafeKey(email)) {
    nextAliases[email] = userId;
  }

  return {
    store: {
      events: nextEvents,
      userBuckets: {
        ...store.userBuckets,
        [userId]: nextBucket,
      },
      emailAliases: nextAliases,
    },
    recordedEvent,
    deduped: false,
  };
}

export function hydrateAnalyticsLedgerFromPostHogEvents(
  store: AnalyticsLedgerStoreState,
  posthogEvents: PostHogEventStreamItem[],
  knownEmailsToUserIds: Record<string, string>,
): { store: AnalyticsLedgerStoreState; hydratedCount: number } {
  let current = store;
  let hydratedCount = 0;

  // Replay oldest -> newest so counts and arrays stay ordered chronologically
  const ordered = [...posthogEvents].sort(
    (a, b) => (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0),
  );

  for (const phEvent of ordered) {
    const propEmail = cleanEmail(phEvent.properties.userEmail ?? phEvent.userEmail);
    const resolvedUid =
      cleanStr(phEvent.distinctId, 128) ||
      (propEmail ? knownEmailsToUserIds[propEmail] ?? current.emailAliases[propEmail] : '');
    if (!resolvedUid || !isSafeKey(resolvedUid)) continue;

    const outcome = recordAnalyticsEvent(current, {
      id: `ph:${phEvent.id}`,
      event: phEvent.event,
      userId: resolvedUid,
      userEmail: propEmail || undefined,
      userName: phEvent.userName,
      timestamp: phEvent.timestamp,
      properties: phEvent.properties,
    });
    current = outcome.store;
    if (outcome.recordedEvent && !outcome.deduped) {
      hydratedCount += 1;
    }
  }

  return { store: current, hydratedCount };
}

export function purgeUserFromAnalyticsLedger(
  store: AnalyticsLedgerStoreState,
  userId: string,
  email?: string | null,
): { store: AnalyticsLedgerStoreState; removed: boolean } {
  const uid = cleanStr(userId, 128);
  const em = cleanEmail(email);
  let removed = false;

  const nextBuckets: Record<string, UserAnalyticsLedgerBucket> = {};
  for (const [k, b] of Object.entries(store.userBuckets)) {
    if ((uid && (k === uid || b.userId === uid)) || (em && cleanEmail(b.email) === em)) {
      removed = true;
      continue;
    }
    nextBuckets[k] = b;
  }

  const nextEvents = store.events.filter((e) => {
    const match =
      (uid && e.userId === uid) || (em && cleanEmail(e.userEmail) === em);
    if (match) removed = true;
    return !match;
  });

  const nextAliases: Record<string, string> = {};
  for (const [k, v] of Object.entries(store.emailAliases)) {
    if ((uid && v === uid) || (em && cleanEmail(k) === em)) {
      removed = true;
      continue;
    }
    nextAliases[k] = v;
  }

  return {
    store: {
      events: nextEvents,
      userBuckets: nextBuckets,
      emailAliases: nextAliases,
    },
    removed,
  };
}

function resolveUserAnalyticsBucket(
  ledger: AnalyticsLedgerStoreState,
  userId: string,
  email: string,
): UserAnalyticsLedgerBucket | null {
  const keys = new Set<string>([userId]);
  if (email) {
    const alias = ledger.emailAliases[email];
    if (alias) keys.add(alias);
    keys.add(`email:${email}`);
  }
  const matched: UserAnalyticsLedgerBucket[] = [];
  for (const key of keys) {
    if (ledger.userBuckets[key]) matched.push(ledger.userBuckets[key]);
  }
  if (email) {
    for (const bucket of Object.values(ledger.userBuckets)) {
      if (cleanEmail(bucket.email) === email && !matched.includes(bucket)) {
        matched.push(bucket);
      }
    }
  }
  if (matched.length === 0) return null;
  if (matched.length === 1) return matched[0];

  const merged = createEmptyUserBucket(userId, email || undefined);
  const seenTestAtt = new Set<string>();
  const seenModQuiz = new Set<string>();
  const seenDrugQuiz = new Set<string>();
  for (const b of matched) {
    for (const [tid, ts] of Object.entries(b.testsStarted)) {
      const prev = merged.testsStarted[tid];
      merged.testsStarted[tid] = prev
        ? {
            ...prev,
            startedCount: Math.max(prev.startedCount, ts.startedCount),
            lastStartedAt:
              Date.parse(ts.lastStartedAt) > Date.parse(prev.lastStartedAt)
                ? ts.lastStartedAt
                : prev.lastStartedAt,
          }
        : ts;
    }
    for (const a of b.testAttempts) {
      if (!seenTestAtt.has(a.attemptId)) {
        seenTestAtt.add(a.attemptId);
        merged.testAttempts.push(a);
      }
    }
    for (const mq of b.moduleQuizAttempts) {
      if (!seenModQuiz.has(mq.id)) {
        seenModQuiz.add(mq.id);
        merged.moduleQuizAttempts.push(mq);
      }
    }
    for (const dq of b.drugQuizzes) {
      if (!seenDrugQuiz.has(dq.id)) {
        seenDrugQuiz.add(dq.id);
        merged.drugQuizzes.push(dq);
      }
    }
    for (const [cid, cd] of Object.entries(b.casesDrawn)) {
      const prev = merged.casesDrawn[cid];
      merged.casesDrawn[cid] = prev
        ? { ...prev, drawnCount: Math.max(prev.drawnCount, cd.drawnCount) }
        : cd;
    }
    merged.creditsSpentTotal += b.creditsSpentTotal;
    merged.chatMessagesCount += b.chatMessagesCount;
    if (
      b.lastActiveAt &&
      (!merged.lastActiveAt || Date.parse(b.lastActiveAt) > Date.parse(merged.lastActiveAt))
    ) {
      merged.lastActiveAt = b.lastActiveAt;
    }
  }
  return merged;
}

function resolveUserCaseStateMapForAnalytics(
  casePoolStore: CasePoolStoreState,
  userId: string,
  email: string,
) {
  const combined = { ...(casePoolStore.userStates[userId] ?? {}) };
  if (email) {
    const alias = casePoolStore.emailAliases[email];
    const extraKeys = [alias, `email:${email}`].filter(
      (k): k is string => Boolean(k) && k !== userId,
    );
    for (const key of extraKeys) {
      const st = casePoolStore.userStates[key];
      if (!st) continue;
      for (const [caseId, cState] of Object.entries(st)) {
        if (!cState) continue;
        const prev = combined[caseId];
        if (!prev) {
          combined[caseId] = cState;
        } else {
          combined[caseId] = {
            ...prev,
            drawn: Boolean(prev.drawn || cState.drawn),
            unlocked: Boolean(prev.unlocked || cState.unlocked),
            solved: Boolean(prev.solved || cState.solved),
            attempts: [...(prev.attempts ?? []), ...(cState.attempts ?? [])],
          };
        }
      }
    }
  }
  return combined;
}

function avgOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((sum, n) => sum + n, 0);
  return Math.round(total / values.length);
}

function getDateKeyUtc(isoString: string): string {
  const ms = Date.parse(isoString);
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();
  return d.toISOString().slice(0, 10);
}

export function buildComprehensiveAdminAnalytics(input: {
  users: AdminUserRecord[];
  userActivityStore: UserActivityStoreState;
  casePoolStore: CasePoolStoreState;
  analyticsLedger: AnalyticsLedgerStoreState;
  creditLedger: CreditLedgerStoreState;
  selarStore: SelarPaymentStoreState;
  posthogConfig: PostHogConfig;
  posthogDeliveryStats: PostHogDeliveryStats;
  posthogQueryResult?: PostHogQueryAnalyticsResult | null;
  hydratedEventsCount?: number;
  nowMs?: number;
}): AdminComprehensiveAnalyticsResponse {
  const nowMs = input.nowMs ?? Date.now();
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const caseLookup = new Map<string, PoolCaseEntry>(
    input.casePoolStore.pool.map((c) => [c.id, c]),
  );

  // Credits spent lookup from server credit ledger
  const creditSpendsByUser = new Map<string, number>();
  for (const sp of input.creditLedger.spends) {
    const prev = creditSpendsByUser.get(sp.userId) ?? 0;
    creditSpendsByUser.set(sp.userId, prev + Math.max(0, sp.amount));
  }

  const userDetails: AdminUserAnalyticsDetail[] = [];
  const allRecentGradings: AdminRecentGradingEntry[] = [];
  const conditionAggMap = new Map<
    string,
    {
      topic: string;
      attempts: number;
      passedCount: number;
      scores: number[];
      dxScores: number[];
      txScores: number[];
    }
  >();

  // Platform KPI accumulators
  let activeLearners = 0;
  let activeLearners7d = 0;

  let casesTriedTotal = 0;
  let casesUnlockedTotal = 0;
  let casesSolvedTotal = 0;
  let casesPassedTotal = 0;
  let casesFailedTotal = 0;
  let casesAttemptsTotal = 0;
  const allCaseScores: number[] = [];
  const allCaseDxScores: number[] = [];
  const allCaseTxScores: number[] = [];

  let testsTriedTotal = 0;
  let testsCompletedTotal = 0;
  let testsPassedTotal = 0;
  let testsFailedTotal = 0;
  let testsAttemptsTotal = 0;
  let uniqueUsersTestsCompleted = 0;
  const allTestScores: number[] = [];

  let modulesStartedTotal = 0;
  let modulesCompletedTotal = 0;
  let modulesLessonsCompletedTotal = 0;
  let modulesQuizTriedTotal = 0;
  let modulesQuizPassedTotal = 0;
  let modulesQuizFailedTotal = 0;
  const allModuleCompletions: number[] = [];
  const allModuleQuizScores: number[] = [];

  let drugQuizzesTotal = 0;
  let drugQuizzesPassedTotal = 0;
  let drugQuizzesFailedTotal = 0;
  let uniqueUsersDrugQuizzes = 0;
  const allDrugScores: number[] = [];

  let totalCreditsRemaining = 0;
  let totalServerSpent = 0;
  let totalSelarVerifiedPurchased = 0;

  // Build 14-day timeline scaffold
  const dayBuckets = new Map<string, AdminDailyActivityPoint>();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = new Date(nowMs - offset * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    dayBuckets.set(key, {
      dateKey: key,
      label,
      testsCompleted: 0,
      casesGraded: 0,
      moduleLessons: 0,
      drugQuizzes: 0,
      totalEvents: 0,
    });
  }

  for (const user of input.users) {
    const uid = user.id;
    const email = cleanEmail(user.email);
    const fullName = user.full_name || user.display_name || 'Learner';
    const displayName = user.display_name || fullName;
    const schoolName = user.school_name || 'Not set';

    const ledgerBucket = resolveUserAnalyticsBucket(input.analyticsLedger, uid, email);
    const userCases = resolveUserCaseStateMapForAnalytics(input.casePoolStore, uid, email);

    // 1. CASES
    const caseGradings: AdminCaseGradingItem[] = [];
    let cTried = 0;
    let cUnlocked = 0;
    let cSolved = 0;
    let cPassed = 0;
    let cFailed = 0;
    const cScores: number[] = [];
    const cDxScores: number[] = [];
    const cTxScores: number[] = [];

    const caseIdsTouched = new Set<string>([
      ...Object.keys(userCases),
      ...Object.keys(ledgerBucket?.casesDrawn ?? {}),
    ]);

    for (const caseId of caseIdsTouched) {
      const st = userCases[caseId];
      const drawnLedger = ledgerBucket?.casesDrawn[caseId];
      const poolCase = caseLookup.get(caseId);
      const caseTitle = poolCase?.title || drawnLedger?.caseTitle || 'Clinical Case';
      const topic = poolCase?.topic || drawnLedger?.topic || 'Community Pharmacy';
      const difficulty = poolCase?.difficulty || 'medium';

      const wasTried = Boolean(st?.drawn || st?.unlocked || st?.solved || drawnLedger || (st?.attempts?.length ?? 0) > 0);
      if (wasTried) cTried += 1;
      if (st?.unlocked) cUnlocked += 1;
      if (st?.solved) cSolved += 1;

      const attempts = Array.isArray(st?.attempts) ? st.attempts : [];
      if (attempts.length > 0) {
        let bestCaseScore = 0;
        let caseEverPassed = false;
        for (const att of attempts) {
          const score = clampPct(att.score ?? att.grading?.score ?? 0);
          const dxScore = clampPct(
            att.diagnosis_score ?? att.grading?.diagnosisScore ?? (att.diagnosis_correct ? 100 : 0),
          );
          const txScore = clampPct(att.treatment_score ?? att.grading?.treatmentScore ?? score);
          const dxCorrect = Boolean(att.diagnosis_correct ?? att.grading?.diagnosisCorrect);
          const passed = score >= CASE_PASS_THRESHOLD;
          const timestamp = safeIso(att.created_at || st?.solvedAt);

          if (score > bestCaseScore) bestCaseScore = score;
          if (passed) caseEverPassed = true;

          const gradingItem: AdminCaseGradingItem = {
            id: att.id || `cg-${caseId}-${timestamp}`,
            caseId,
            caseTitle,
            topic,
            difficulty,
            score,
            diagnosisScore: dxScore,
            treatmentScore: txScore,
            diagnosisCorrect: dxCorrect,
            passed,
            studentDiagnosis: att.diagnosis || att.grading?.studentDiagnosis || '',
            expectedDiagnosis:
              att.grading?.expectedDiagnosis || poolCase?.answerKey?.expectedDiagnosis || caseTitle,
            studentTreatment: att.treatment || att.grading?.studentTreatment || '',
            expectedTreatment:
              att.grading?.expectedTreatment ?? poolCase?.answerKey?.expectedTreatment ?? [],
            explanation: att.grading?.explanation || '',
            timestamp,
          };
          caseGradings.push(gradingItem);
          cScores.push(score);
          cDxScores.push(dxScore);
          cTxScores.push(txScore);
          allCaseScores.push(score);
          allCaseDxScores.push(dxScore);
          allCaseTxScores.push(txScore);

          allRecentGradings.push({
            id: gradingItem.id,
            userId: uid,
            userName: fullName,
            userEmail: email,
            schoolName,
            kind: 'case',
            title: caseTitle,
            topicOrCategory: topic,
            score,
            diagnosisScore: dxScore,
            treatmentScore: txScore,
            passed,
            summaryText: `Dx ${dxScore}% (${dxCorrect ? 'Match' : 'Miss'}) · Tx ${txScore}%`,
            timestamp,
          });

          const dayRow = dayBuckets.get(getDateKeyUtc(timestamp));
          if (dayRow) {
            dayRow.casesGraded += 1;
            dayRow.totalEvents += 1;
          }

          const condAgg = conditionAggMap.get(topic) ?? {
            topic,
            attempts: 0,
            passedCount: 0,
            scores: [],
            dxScores: [],
            txScores: [],
          };
          condAgg.attempts += 1;
          if (passed) condAgg.passedCount += 1;
          condAgg.scores.push(score);
          condAgg.dxScores.push(dxScore);
          condAgg.txScores.push(txScore);
          conditionAggMap.set(topic, condAgg);
        }
        if (caseEverPassed) {
          cPassed += 1;
        } else {
          cFailed += 1;
        }
      }
    }

    caseGradings.sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));
    const cSolvedCount = Math.max(cSolved, user.casesSolvedCount ?? 0);
    const cTriedCount = Math.max(cTried, cSolvedCount, user.casesUnlockedCount ?? 0);
    const cUnlockedCount = Math.max(cUnlocked, cSolvedCount, user.casesUnlockedCount ?? 0);

    casesTriedTotal += cTriedCount;
    casesUnlockedTotal += cUnlockedCount;
    casesSolvedTotal += cSolvedCount;
    casesPassedTotal += cPassed;
    casesFailedTotal += cFailed;
    casesAttemptsTotal += caseGradings.length;

    // 2. TESTS (combine activity store summaries + granular ledger attempts)
    const testSummaries = [...(user.testsCompleted ?? [])].map((t) => ({
      ...t,
      passed: t.bestScore >= TEST_PASS_THRESHOLD,
    }));
    const testAttempts = [...(ledgerBucket?.testAttempts ?? [])].sort(
      (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0),
    );

    // Ensure every test summary missing granular attemptHistory still appears cleanly in summaries & counts
    const summaryById = new Map<string, AdminUserTestProgress>(
      testSummaries.map((s) => [s.testId, s]),
    );
    for (const att of testAttempts) {
      const prev = summaryById.get(att.testId);
      if (!prev) {
        summaryById.set(att.testId, {
          testId: att.testId,
          testTitle: att.testTitle,
          attempts: 1,
          bestScore: att.score,
          lastScore: att.score,
          passed: att.score >= TEST_PASS_THRESHOLD,
          difficulty: att.difficulty,
          completedAt: att.timestamp,
        });
      } else {
        const nextBest = Math.max(prev.bestScore, att.score);
        summaryById.set(att.testId, {
          ...prev,
          bestScore: nextBest,
          passed: nextBest >= TEST_PASS_THRESHOLD,
        });
      }
    }

    const mergedTestSummaries = Array.from(summaryById.values()).sort(
      (a, b) => (Date.parse(b.completedAt) || 0) - (Date.parse(a.completedAt) || 0),
    );

    const startedTestIds = new Set<string>([
      ...Object.keys(ledgerBucket?.testsStarted ?? {}),
      ...mergedTestSummaries.map((s) => s.testId),
    ]);
    const tTried = Math.max(startedTestIds.size, mergedTestSummaries.length, user.testsCompletedCount ?? 0);
    const tCompleted = Math.max(mergedTestSummaries.length, user.testsCompletedCount ?? 0);
    const tPassed = mergedTestSummaries.filter((t) => t.bestScore >= TEST_PASS_THRESHOLD).length;
    const tFailed = mergedTestSummaries.filter((t) => t.bestScore < TEST_PASS_THRESHOLD).length;
    const tAttemptsCount = Math.max(
      testAttempts.length,
      mergedTestSummaries.reduce((sum, s) => sum + Math.max(1, s.attempts || 1), 0),
    );
    const tScoresForAvg =
      testAttempts.length > 0
        ? testAttempts.map((a) => a.score)
        : mergedTestSummaries.map((s) => s.bestScore);
    const tBestScore =
      tScoresForAvg.length > 0 ? Math.max(...tScoresForAvg) : null;

    allTestScores.push(...tScoresForAvg);
    testsTriedTotal += tTried;
    testsCompletedTotal += tCompleted;
    testsPassedTotal += tPassed;
    testsFailedTotal += tFailed;
    testsAttemptsTotal += tAttemptsCount;
    if (tCompleted > 0) uniqueUsersTestsCompleted += 1;

    if (testAttempts.length > 0) {
      for (const att of testAttempts) {
        allRecentGradings.push({
          id: att.attemptId,
          userId: uid,
          userName: fullName,
          userEmail: email,
          schoolName,
          kind: 'test',
          title: att.testTitle,
          topicOrCategory: att.difficulty || 'Practice Test',
          score: att.score,
          passed: att.passed,
          summaryText:
            att.total > 0
              ? `${att.correct}/${att.total} correct · ${att.score}%`
              : `${att.score}%`,
          timestamp: att.timestamp,
        });
        const dayRow = dayBuckets.get(getDateKeyUtc(att.timestamp));
        if (dayRow) {
          dayRow.testsCompleted += 1;
          dayRow.totalEvents += 1;
        }
      }
    } else {
      for (const s of mergedTestSummaries) {
        allRecentGradings.push({
          id: `ts-${uid}-${s.testId}`,
          userId: uid,
          userName: fullName,
          userEmail: email,
          schoolName,
          kind: 'test',
          title: s.testTitle,
          topicOrCategory: s.difficulty || 'Practice Test',
          score: s.lastScore,
          passed: s.lastScore >= TEST_PASS_THRESHOLD,
          summaryText: `Best ${s.bestScore}% · ${s.attempts} attempt${s.attempts === 1 ? '' : 's'}`,
          timestamp: safeIso(s.completedAt),
        });
        const dayRow = dayBuckets.get(getDateKeyUtc(s.completedAt));
        if (dayRow) {
          dayRow.testsCompleted += 1;
          dayRow.totalEvents += 1;
        }
      }
    }

    // 3. MODULES & MODULE QUIZZES
    const moduleQuizAttempts = [...(ledgerBucket?.moduleQuizAttempts ?? [])].sort(
      (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0),
    );
    const moduleProgress: AdminUserModuleProgress[] = [...(user.modules ?? [])].map((m) => {
      const mQuizAtts = moduleQuizAttempts.filter((q) => q.moduleId === m.moduleId);
      const bestFromAtts =
        mQuizAtts.length > 0 ? Math.max(...mQuizAtts.map((q) => q.score)) : null;
      const bestQuizScore =
        m.bestQuizScore != null && bestFromAtts != null
          ? Math.max(m.bestQuizScore, bestFromAtts)
          : m.bestQuizScore ?? bestFromAtts;
      const quizPassed = Boolean(
        m.quizPassed || (bestQuizScore != null && bestQuizScore >= TEST_PASS_THRESHOLD),
      );
      return {
        ...m,
        bestQuizScore,
        quizAttemptsCount: Math.max(m.quizAttemptsCount ?? 0, mQuizAtts.length),
        quizPassed,
      };
    });

    const mStarted = Math.max(moduleProgress.length, user.modulesCompletedCount ?? 0);
    const mCompleted = Math.max(
      moduleProgress.filter((m) => m.completionPercent >= 100 || m.quizPassed).length,
      user.modulesCompletedCount ?? 0,
    );
    const mLessonsCompleted = moduleProgress.reduce((s, m) => s + (m.completedSubtopics || 0), 0);
    const mQuizTried = new Set([
      ...moduleQuizAttempts.map((q) => q.moduleId),
      ...moduleProgress.filter((m) => m.bestQuizScore != null).map((m) => m.moduleId),
    ]).size;
    const mQuizPassed = new Set([
      ...moduleQuizAttempts.filter((q) => q.passed).map((q) => q.moduleId),
      ...moduleProgress.filter((m) => m.quizPassed).map((m) => m.moduleId),
    ]).size;
    const mQuizFailed = Math.max(0, mQuizTried - mQuizPassed);

    const modCompletionScores = moduleProgress.map((m) => m.completionPercent);
    const modQuizScores =
      moduleQuizAttempts.length > 0
        ? moduleQuizAttempts.map((q) => q.score)
        : moduleProgress
            .map((m) => m.bestQuizScore)
            .filter((s): s is number => typeof s === 'number');

    modulesStartedTotal += mStarted;
    modulesCompletedTotal += mCompleted;
    modulesLessonsCompletedTotal += mLessonsCompleted;
    modulesQuizTriedTotal += mQuizTried;
    modulesQuizPassedTotal += mQuizPassed;
    modulesQuizFailedTotal += mQuizFailed;
    allModuleCompletions.push(...modCompletionScores);
    allModuleQuizScores.push(...modQuizScores);

    for (const mq of moduleQuizAttempts) {
      allRecentGradings.push({
        id: mq.id,
        userId: uid,
        userName: fullName,
        userEmail: email,
        schoolName,
        kind: 'module_quiz',
        title: mq.moduleTitle,
        topicOrCategory: 'Module Quiz',
        score: mq.score,
        passed: mq.passed,
        summaryText:
          mq.totalQuestions > 0
            ? `${mq.correctCount}/${mq.totalQuestions} correct · ${mq.score}%`
            : `${mq.score}%`,
        timestamp: mq.timestamp,
      });
    }

    // 4. DRUG QUIZZES
    const drugHistory = [...(ledgerBucket?.drugQuizzes ?? [])].sort(
      (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0),
    );
    const dAttemptsCount = drugHistory.length;
    const dPassedCount = drugHistory.filter((d) => d.passed).length;
    const dFailedCount = Math.max(0, dAttemptsCount - dPassedCount);
    const dScores = drugHistory.map((d) => d.score);

    drugQuizzesTotal += dAttemptsCount;
    drugQuizzesPassedTotal += dPassedCount;
    drugQuizzesFailedTotal += dFailedCount;
    if (dAttemptsCount > 0) uniqueUsersDrugQuizzes += 1;
    allDrugScores.push(...dScores);

    for (const dq of drugHistory) {
      allRecentGradings.push({
        id: dq.id,
        userId: uid,
        userName: fullName,
        userEmail: email,
        schoolName,
        kind: 'drug_quiz',
        title: `${dq.category} Drug-Brand Quiz`,
        topicOrCategory: dq.category,
        score: dq.score,
        passed: dq.passed,
        summaryText:
          dq.total > 0 ? `${dq.correct}/${dq.total} correct · ${dq.score}%` : `${dq.score}%`,
        timestamp: dq.timestamp,
      });
      const dayRow = dayBuckets.get(getDateKeyUtc(dq.timestamp));
      if (dayRow) {
        dayRow.drugQuizzes += 1;
        dayRow.totalEvents += 1;
      }
    }

    // Credits & activity recency
    const creditsRemaining = Math.max(0, user.credits ?? 0);
    const creditsSpent = Math.max(
      creditSpendsByUser.get(uid) ?? 0,
      ledgerBucket?.creditsSpentTotal ?? 0,
    );
    const verifiedPurchased = Math.max(0, user.verifiedPurchasedCredits ?? 0);
    totalCreditsRemaining += creditsRemaining;
    totalServerSpent += creditsSpent;
    totalSelarVerifiedPurchased += verifiedPurchased;

    const activityTimestamps = [
      user.lastSeenAt,
      ledgerBucket?.lastActiveAt,
      ...caseGradings.map((g) => g.timestamp),
      ...testAttempts.map((a) => a.timestamp),
      ...mergedTestSummaries.map((s) => s.completedAt),
      ...moduleProgress.map((m) => m.updatedAt),
      ...drugHistory.map((d) => d.timestamp),
    ]
      .filter((t): t is string => Boolean(t))
      .map((t) => Date.parse(t))
      .filter((ms) => Number.isFinite(ms));

    const lastActiveMs = activityTimestamps.length > 0 ? Math.max(...activityTimestamps) : 0;
    const lastActiveAt = lastActiveMs > 0 ? new Date(lastActiveMs).toISOString() : null;

    const hasAnyActivity =
      cTriedCount > 0 ||
      tTried > 0 ||
      mStarted > 0 ||
      dAttemptsCount > 0 ||
      creditsSpent > 0;
    if (hasAnyActivity) activeLearners += 1;
    if (hasAnyActivity && lastActiveMs >= sevenDaysAgoMs) activeLearners7d += 1;

    userDetails.push({
      userId: uid,
      email,
      fullName,
      displayName,
      schoolName,
      roles: user.roles ?? ['student'],
      creditsRemaining,
      creditsSpent,
      verifiedPurchasedCredits: verifiedPurchased,
      reputationScore: user.reputationScore ?? 0,
      reputationTier: user.reputationTier || 'Apprentice',
      currentStreak: user.currentStreak ?? 0,
      longestStreak: user.longestStreak ?? 0,
      lastActiveAt,
      cases: {
        triedCount: cTriedCount,
        unlockedCount: cUnlockedCount,
        solvedCount: cSolvedCount,
        passedCount: cPassed,
        failedCount: cFailed,
        attemptsCount: caseGradings.length,
        avgScore: avgOrNull(cScores),
        avgDiagnosisScore: avgOrNull(cDxScores),
        avgTreatmentScore: avgOrNull(cTxScores),
        gradings: caseGradings,
      },
      tests: {
        triedCount: tTried,
        completedCount: tCompleted,
        passedCount: tPassed,
        failedCount: tFailed,
        attemptsCount: tAttemptsCount,
        avgScore: avgOrNull(tScoresForAvg),
        bestScore: tBestScore,
        summaries: mergedTestSummaries,
        attemptHistory: testAttempts,
      },
      modules: {
        startedCount: mStarted,
        completedCount: mCompleted,
        lessonsCompletedCount: mLessonsCompleted,
        quizTriedCount: mQuizTried,
        quizPassedCount: mQuizPassed,
        quizFailedCount: mQuizFailed,
        avgCompletionPercent: avgOrNull(modCompletionScores),
        avgQuizScore: avgOrNull(modQuizScores),
        progress: moduleProgress,
        quizAttempts: moduleQuizAttempts,
      },
      drugs: {
        attemptsCount: dAttemptsCount,
        passedCount: dPassedCount,
        failedCount: dFailedCount,
        avgScore: avgOrNull(dScores),
        bestScore: dScores.length > 0 ? Math.max(...dScores) : null,
        history: drugHistory,
      },
    });
  }

  // Add module_subtopic_completed events into daily series from analytics ledger
  const localBreakdownMap = new Map<string, number>();
  for (const evt of input.analyticsLedger.events) {
    localBreakdownMap.set(evt.event, (localBreakdownMap.get(evt.event) ?? 0) + 1);
    if (evt.event === 'module_subtopic_completed') {
      const dayRow = dayBuckets.get(getDateKeyUtc(evt.timestamp));
      if (dayRow) {
        dayRow.moduleLessons += 1;
        dayRow.totalEvents += 1;
      }
    }
  }

  // Revenue from Selar verified paid orders
  let totalRevenueGhs = 0;
  for (const ord of Object.values(input.selarStore.orders)) {
    if (ord.status === 'paid' && ord.creditsAwarded) {
      totalRevenueGhs += Math.max(0, Number(ord.amountGhs) || 0);
    }
  }

  // Sort userDetails by most active / most completions first
  userDetails.sort((a, b) => {
    const scoreA =
      a.tests.completedCount + a.cases.solvedCount + a.modules.completedCount + a.drugs.attemptsCount;
    const scoreB =
      b.tests.completedCount + b.cases.solvedCount + b.modules.completedCount + b.drugs.attemptsCount;
    if (scoreB !== scoreA) return scoreB - scoreA;
    const msA = a.lastActiveAt ? Date.parse(a.lastActiveAt) || 0 : 0;
    const msB = b.lastActiveAt ? Date.parse(b.lastActiveAt) || 0 : 0;
    return msB - msA;
  });

  allRecentGradings.sort(
    (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0),
  );

  const conditionPerformance: AdminConditionPerformance[] = Array.from(conditionAggMap.values())
    .map((c) => ({
      topic: c.topic,
      attempts: c.attempts,
      passedCount: c.passedCount,
      passRate: Math.round((c.passedCount / Math.max(1, c.attempts)) * 100),
      avgScore: avgOrNull(c.scores) ?? 0,
      avgDiagnosisScore: avgOrNull(c.dxScores) ?? 0,
      avgTreatmentScore: avgOrNull(c.txScores) ?? 0,
    }))
    .sort((a, b) => b.attempts - a.attempts || a.avgScore - b.avgScore);

  const userByIdMap = new Map(userDetails.map((u) => [u.userId, u]));
  const localRecentEvents: PostHogEventStreamItem[] = input.analyticsLedger.events
    .slice(0, 60)
    .map((e) => {
      const u = userByIdMap.get(e.userId);
      return {
        id: e.id,
        event: e.event,
        distinctId: e.userId,
        userName: e.userName || u?.fullName,
        userEmail: e.userEmail || u?.email,
        timestamp: e.timestamp,
        properties: e.properties,
      };
    });

  const posthog: PostHogAdminSummary = {
    captureConfigured: input.posthogConfig.captureConfigured,
    queryConfigured: input.posthogConfig.queryConfigured,
    captureHost: input.posthogConfig.captureHost,
    apiHost: input.posthogConfig.apiHost,
    projectId: input.posthogConfig.projectId,
    capturedSinceBoot: input.posthogDeliveryStats.capturedSinceBoot,
    failedSinceBoot: input.posthogDeliveryStats.failedSinceBoot,
    lastCaptureAt: input.posthogDeliveryStats.lastCaptureAt,
    lastCaptureError: input.posthogDeliveryStats.lastCaptureError,
    queriedAt: input.posthogQueryResult?.queriedAt ?? null,
    queriedTotalEvents30d: input.posthogQueryResult?.totalEvents30d ?? null,
    queriedUniqueUsers30d: input.posthogQueryResult?.uniqueUsers30d ?? null,
    queriedEventBreakdown: input.posthogQueryResult?.eventBreakdown ?? [],
    queriedRecentEvents: (input.posthogQueryResult?.recentEvents ?? []).slice(0, 60),
    hydratedEventsCount: input.hydratedEventsCount ?? 0,
    queryError: input.posthogQueryResult?.queryError ?? null,
    localMirroredTotal: input.analyticsLedger.events.length,
    localEventBreakdown: Array.from(localBreakdownMap.entries())
      .map(([event, count]) => ({ event, count }))
      .sort((a, b) => b.count - a.count),
    localRecentEvents,
  };

  const caseGradedEventsCount = casesPassedTotal + casesFailedTotal;
  const totalTestsResolved = testsPassedTotal + testsFailedTotal;
  const totalModQuizResolved = modulesQuizPassedTotal + modulesQuizFailedTotal;

  return {
    generatedAt: new Date(nowMs).toISOString(),
    overview: {
      totalUsers: userDetails.length,
      activeLearners,
      activeLearners7d,
      cases: {
        totalPoolCount: input.casePoolStore.pool.length,
        triedCount: casesTriedTotal,
        unlockedCount: casesUnlockedTotal,
        solvedCount: casesSolvedTotal,
        passedCount: casesPassedTotal,
        failedCount: casesFailedTotal,
        attemptsCount: casesAttemptsTotal,
        avgScore: avgOrNull(allCaseScores),
        avgDiagnosisScore: avgOrNull(allCaseDxScores),
        avgTreatmentScore: avgOrNull(allCaseTxScores),
        passRate:
          caseGradedEventsCount > 0
            ? Math.round((casesPassedTotal / caseGradedEventsCount) * 100)
            : null,
      },
      tests: {
        triedCount: testsTriedTotal,
        completedCount: testsCompletedTotal,
        passedCount: testsPassedTotal,
        failedCount: testsFailedTotal,
        attemptsCount: testsAttemptsTotal,
        uniqueUsersCompleted: uniqueUsersTestsCompleted,
        avgScore: avgOrNull(allTestScores),
        passRate:
          totalTestsResolved > 0
            ? Math.round((testsPassedTotal / totalTestsResolved) * 100)
            : null,
      },
      modules: {
        startedCount: modulesStartedTotal,
        completedCount: modulesCompletedTotal,
        quizTriedCount: modulesQuizTriedTotal,
        quizPassedCount: modulesQuizPassedTotal,
        quizFailedCount: modulesQuizFailedTotal,
        lessonsCompletedCount: modulesLessonsCompletedTotal,
        avgCompletionPercent: avgOrNull(allModuleCompletions),
        avgQuizScore: avgOrNull(allModuleQuizScores),
        quizPassRate:
          totalModQuizResolved > 0
            ? Math.round((modulesQuizPassedTotal / totalModQuizResolved) * 100)
            : null,
      },
      drugs: {
        quizzesCount: drugQuizzesTotal,
        passedCount: drugQuizzesPassedTotal,
        failedCount: drugQuizzesFailedTotal,
        avgScore: avgOrNull(allDrugScores),
        passRate:
          drugQuizzesTotal > 0
            ? Math.round((drugQuizzesPassedTotal / drugQuizzesTotal) * 100)
            : null,
        uniqueUsersCount: uniqueUsersDrugQuizzes,
      },
      credits: {
        totalRemaining: totalCreditsRemaining,
        totalServerSpent,
        totalSelarVerifiedPurchased,
        totalRevenueGhs: Math.round(totalRevenueGhs * 100) / 100,
      },
    },
    users: userDetails,
    recentGradings: allRecentGradings.slice(0, 100),
    dailyActivitySeries: Array.from(dayBuckets.values()),
    conditionPerformance,
    posthog,
  };
}

export function enrichAdminUsersWithComprehensiveAnalytics(
  users: AdminUserRecord[],
  analytics: AdminComprehensiveAnalyticsResponse,
): AdminUserRecord[] {
  const byId = new Map(analytics.users.map((u) => [u.userId, u]));
  return users.map((u) => {
    const detail = byId.get(u.id);
    if (!detail) return u;
    return {
      ...u,
      lastSeenAt: detail.lastActiveAt || u.lastSeenAt,
      creditsSpent: detail.creditsSpent,
      casesTriedCount: detail.cases.triedCount,
      casesSolvedCount: Math.max(u.casesSolvedCount ?? 0, detail.cases.solvedCount),
      casesUnlockedCount: Math.max(u.casesUnlockedCount ?? 0, detail.cases.unlockedCount),
      casesPassedCount: detail.cases.passedCount,
      casesAvgScore: detail.cases.avgScore,
      modulesStartedCount: detail.modules.startedCount,
      modulesCompletedCount: Math.max(u.modulesCompletedCount ?? 0, detail.modules.completedCount),
      modulesQuizTriedCount: detail.modules.quizTriedCount,
      modulesQuizPassedCount: detail.modules.quizPassedCount,
      testsTriedCount: detail.tests.triedCount,
      testsCompletedCount: Math.max(u.testsCompletedCount ?? 0, detail.tests.completedCount),
      testsPassedCount: detail.tests.passedCount,
      testsAvgScore: detail.tests.avgScore,
      drugQuizzesCount: detail.drugs.attemptsCount,
      drugQuizzesPassedCount: detail.drugs.passedCount,
      drugQuizAvgScore: detail.drugs.avgScore,
      modules: detail.modules.progress,
      testsCompleted: detail.tests.summaries,
      caseGradings: detail.cases.gradings,
      testAttempts: detail.tests.attemptHistory,
      moduleQuizAttempts: detail.modules.quizAttempts,
      drugQuizHistory: detail.drugs.history,
    };
  });
}

