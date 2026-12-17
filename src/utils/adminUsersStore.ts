import type {
  AdminUserModuleProgress,
  AdminUserRecord,
  AdminUserTestProgress,
  SelarPaymentOrder,
} from '../types/medpilot';
import { computeEffectiveCreditBalance, computeUserServerSpentCredits, type CreditLedgerStoreState } from './creditLedger.ts';
import { calculateReputationScore, resolveReputationTier } from './reputationEngine.ts';
import {
  createEmptyReputationBucket,
  isReputationBucketEmpty,
  mergeReputationBuckets,
  normalizeReputationBucket,
  type UserReputationBucket,
} from './reputationSync.ts';
import { computeUserVerifiedPurchasedCredits, type SelarPaymentStoreState } from './selarPayments.ts';
import type { CasePoolStoreState } from './casePoolEngine.ts';

export const ALLOWED_USER_ROLES = ['student', 'teacher', 'worker_intern', 'admin'] as const;
export type AllowedUserRole = (typeof ALLOWED_USER_ROLES)[number];

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface StoredAdminUserOverride {
  userId: string;
  email?: string | null;
  fullName?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  schoolName?: string | null;
  customSchoolName?: string | null;
  leaderboardOptIn?: boolean;
  roles?: string[] | null;
  /**
   * Direct backend delta added on top of upstream/Selar/spent credits whenever
   * upstream admin.users.update does not support or reject credit adjustments,
   * OR synced alongside upstream so total balance matches target immediately.
   */
  creditDelta?: number;
  deleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface StoredKnownUserRecord {
  id: string;
  email: string;
  full_name?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  school_name?: string | null;
  custom_school_name?: string | null;
  leaderboard_opt_in?: boolean;
  roles?: string[];
  credits?: number;
  created_at?: string;
  lastSeenAt?: string;
  pendingConfirmation?: boolean;
}

export interface AdminUsersStoreState {
  overrides: Record<string, StoredAdminUserOverride>;
  knownUsers: Record<string, StoredKnownUserRecord>;
  emailAliases: Record<string, string>;
}

export interface StoredUserActivityBucket {
  userId: string;
  email?: string | null;
  modules: Record<string, AdminUserModuleProgress>;
  testsCompleted: Record<string, AdminUserTestProgress>;
  updatedAt: string;
}

export interface UserActivityStoreState {
  users: Record<string, StoredUserActivityBucket>;
  emailAliases: Record<string, string>;
}

export function createEmptyAdminUsersStore(): AdminUsersStoreState {
  return {
    overrides: {},
    knownUsers: {},
    emailAliases: {},
  };
}

export function createEmptyUserActivityStore(): UserActivityStoreState {
  return {
    users: {},
    emailAliases: {},
  };
}

function cleanString(val: unknown, maxLen = 160): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanEmail(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().toLowerCase().slice(0, 160);
}

function isSafeRecordKey(key: string): boolean {
  return Boolean(key) && !FORBIDDEN_OBJECT_KEYS.has(key);
}

export function sanitizeRolesList(rawRoles: unknown): string[] {
  const input = Array.isArray(rawRoles)
    ? rawRoles
    : typeof rawRoles === 'string'
    ? [rawRoles]
    : [];
  const valid = new Set<string>();
  for (const r of input) {
    const clean = String(r ?? '').trim().toLowerCase();
    if ((ALLOWED_USER_ROLES as readonly string[]).includes(clean)) {
      valid.add(clean);
    }
  }
  return Array.from(valid);
}

export function normalizeAdminUsersStore(raw: unknown): AdminUsersStoreState {
  const empty = createEmptyAdminUsersStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }
  const obj = raw as Record<string, unknown>;
  const overrides: Record<string, StoredAdminUserOverride> = {};
  if (obj.overrides && typeof obj.overrides === 'object' && !Array.isArray(obj.overrides)) {
    for (const [k, v] of Object.entries(obj.overrides as Record<string, unknown>)) {
      if (!isSafeRecordKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const rec = v as Record<string, unknown>;
      const roles = Array.isArray(rec.roles) ? sanitizeRolesList(rec.roles) : null;
      const creditDeltaRaw = Number(rec.creditDelta ?? 0);
      overrides[k] = {
        userId: String(rec.userId ?? k).trim() || k,
        ...(rec.email !== undefined ? { email: cleanEmail(rec.email) || null } : {}),
        ...(rec.fullName !== undefined ? { fullName: cleanString(rec.fullName) ?? null } : {}),
        ...(rec.displayName !== undefined ? { displayName: cleanString(rec.displayName) ?? null } : {}),
        ...(rec.avatarUrl !== undefined ? { avatarUrl: cleanString(rec.avatarUrl, 500) ?? null } : {}),
        ...(rec.schoolName !== undefined ? { schoolName: cleanString(rec.schoolName) ?? null } : {}),
        ...(rec.customSchoolName !== undefined
          ? { customSchoolName: cleanString(rec.customSchoolName) ?? null }
          : {}),
        ...(typeof rec.leaderboardOptIn === 'boolean'
          ? { leaderboardOptIn: rec.leaderboardOptIn }
          : {}),
        ...(roles && roles.length > 0 ? { roles } : {}),
        ...(Number.isFinite(creditDeltaRaw) && creditDeltaRaw !== 0
          ? { creditDelta: Math.trunc(creditDeltaRaw) }
          : {}),
        deleted: Boolean(rec.deleted),
        deletedAt: cleanString(rec.deletedAt, 64) ?? null,
        deletedBy: cleanString(rec.deletedBy, 160) ?? null,
        updatedAt: cleanString(rec.updatedAt, 64) ?? null,
        updatedBy: cleanString(rec.updatedBy, 160) ?? null,
      };
    }
  }

  const knownUsers: Record<string, StoredKnownUserRecord> = {};
  if (obj.knownUsers && typeof obj.knownUsers === 'object' && !Array.isArray(obj.knownUsers)) {
    for (const [k, v] of Object.entries(obj.knownUsers as Record<string, unknown>)) {
      if (!isSafeRecordKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const rec = v as Record<string, unknown>;
      const id = cleanString(rec.id, 128) || k;
      const email = cleanEmail(rec.email);
      if (!id) continue;
      knownUsers[k] = {
        id,
        email,
        ...(cleanString(rec.full_name) ? { full_name: cleanString(rec.full_name) } : {}),
        ...(rec.display_name !== undefined
          ? { display_name: cleanString(rec.display_name) ?? null }
          : {}),
        ...(rec.avatar_url !== undefined
          ? { avatar_url: cleanString(rec.avatar_url, 500) ?? null }
          : {}),
        ...(rec.school_name !== undefined
          ? { school_name: cleanString(rec.school_name) ?? null }
          : {}),
        ...(rec.custom_school_name !== undefined
          ? { custom_school_name: cleanString(rec.custom_school_name) ?? null }
          : {}),
        ...(typeof rec.leaderboard_opt_in === 'boolean'
          ? { leaderboard_opt_in: rec.leaderboard_opt_in }
          : {}),
        ...(Array.isArray(rec.roles) ? { roles: sanitizeRolesList(rec.roles) } : {}),
        ...(typeof rec.credits === 'number' && Number.isFinite(rec.credits)
          ? { credits: Math.max(0, Math.floor(rec.credits)) }
          : {}),
        ...(cleanString(rec.created_at, 64) ? { created_at: cleanString(rec.created_at, 64) } : {}),
        ...(cleanString(rec.lastSeenAt, 64) ? { lastSeenAt: cleanString(rec.lastSeenAt, 64) } : {}),
        ...(typeof rec.pendingConfirmation === 'boolean'
          ? { pendingConfirmation: rec.pendingConfirmation }
          : {}),
      };
    }
  }

  const emailAliases: Record<string, string> = {};
  if (obj.emailAliases && typeof obj.emailAliases === 'object' && !Array.isArray(obj.emailAliases)) {
    for (const [k, v] of Object.entries(obj.emailAliases as Record<string, unknown>)) {
      const em = cleanEmail(k);
      const uid = cleanString(v, 128);
      if (em && uid && isSafeRecordKey(em)) {
        emailAliases[em] = uid;
      }
    }
  }

  return { overrides, knownUsers, emailAliases };
}

export function normalizeUserActivityStore(raw: unknown): UserActivityStoreState {
  const empty = createEmptyUserActivityStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }
  const obj = raw as Record<string, unknown>;
  const users: Record<string, StoredUserActivityBucket> = {};
  if (obj.users && typeof obj.users === 'object' && !Array.isArray(obj.users)) {
    for (const [uid, rawBucket] of Object.entries(obj.users as Record<string, unknown>)) {
      if (!isSafeRecordKey(uid) || !rawBucket || typeof rawBucket !== 'object' || Array.isArray(rawBucket)) {
        continue;
      }
      const b = rawBucket as Record<string, unknown>;
      const modules: Record<string, AdminUserModuleProgress> = {};
      if (b.modules && typeof b.modules === 'object' && !Array.isArray(b.modules)) {
        for (const [mid, mVal] of Object.entries(b.modules as Record<string, unknown>)) {
          if (!isSafeRecordKey(mid) || !mVal || typeof mVal !== 'object' || Array.isArray(mVal)) continue;
          const m = mVal as Record<string, unknown>;
          const subtopicCount = Math.max(0, Math.floor(Number(m.subtopicCount ?? 0) || 0));
          const completedSubtopics = Math.max(
            0,
            Math.min(
              subtopicCount > 0 ? subtopicCount : 1000,
              Math.floor(Number(m.completedSubtopics ?? 0) || 0),
            ),
          );
          const completionPercent = Math.max(
            0,
            Math.min(100, Math.round(Number(m.completionPercent ?? 0) || 0)),
          );
          modules[mid] = {
            moduleId: cleanString(m.moduleId, 128) || mid,
            moduleTitle: cleanString(m.moduleTitle, 200) || 'Learning Module',
            completedSubtopics,
            subtopicCount,
            completionPercent,
            bestQuizScore:
              typeof m.bestQuizScore === 'number' && Number.isFinite(m.bestQuizScore)
                ? Math.max(0, Math.min(100, Math.round(m.bestQuizScore)))
                : null,
            quizPassed: Boolean(m.quizPassed),
            isPurchased: Boolean(m.isPurchased),
            updatedAt: cleanString(m.updatedAt, 64) || new Date().toISOString(),
          };
        }
      }

      const testsCompleted: Record<string, AdminUserTestProgress> = {};
      if (b.testsCompleted && typeof b.testsCompleted === 'object' && !Array.isArray(b.testsCompleted)) {
        for (const [tid, tVal] of Object.entries(b.testsCompleted as Record<string, unknown>)) {
          if (!isSafeRecordKey(tid) || !tVal || typeof tVal !== 'object' || Array.isArray(tVal)) continue;
          const t = tVal as Record<string, unknown>;
          testsCompleted[tid] = {
            testId: cleanString(t.testId, 128) || tid,
            testTitle: cleanString(t.testTitle, 200) || 'Practice Test',
            attempts: Math.max(1, Math.floor(Number(t.attempts ?? 1) || 1)),
            bestScore: Math.max(0, Math.min(100, Math.round(Number(t.bestScore ?? 0) || 0))),
            lastScore: Math.max(0, Math.min(100, Math.round(Number(t.lastScore ?? 0) || 0))),
            completedAt: cleanString(t.completedAt, 64) || new Date().toISOString(),
            isPurchased: Boolean(t.isPurchased),
          };
        }
      }

      users[uid] = {
        userId: cleanString(b.userId, 128) || uid,
        ...(cleanEmail(b.email) ? { email: cleanEmail(b.email) } : {}),
        modules,
        testsCompleted,
        updatedAt: cleanString(b.updatedAt, 64) || new Date().toISOString(),
      };
    }
  }

  const emailAliases: Record<string, string> = {};
  if (obj.emailAliases && typeof obj.emailAliases === 'object' && !Array.isArray(obj.emailAliases)) {
    for (const [k, v] of Object.entries(obj.emailAliases as Record<string, unknown>)) {
      const em = cleanEmail(k);
      const uid = cleanString(v, 128);
      if (em && uid && isSafeRecordKey(em)) {
        emailAliases[em] = uid;
      }
    }
  }

  return { users, emailAliases };
}

export function mergeUserActivityBucket(
  store: UserActivityStoreState,
  input: {
    userId: string;
    email?: string | null;
    modules?: AdminUserModuleProgress[];
    testsCompleted?: AdminUserTestProgress[];
  },
): UserActivityStoreState {
  const uid = cleanString(input.userId, 128);
  if (!uid || !isSafeRecordKey(uid)) return store;
  const email = cleanEmail(input.email);
  const nowIso = new Date().toISOString();

  const existing = store.users[uid] ?? {
    userId: uid,
    ...(email ? { email } : {}),
    modules: {},
    testsCompleted: {},
    updatedAt: nowIso,
  };

  const nextModules: Record<string, AdminUserModuleProgress> = { ...existing.modules };
  if (Array.isArray(input.modules)) {
    for (const rawMod of input.modules) {
      if (!rawMod || typeof rawMod !== 'object') continue;
      const mid = cleanString(rawMod.moduleId, 128);
      if (!mid || !isSafeRecordKey(mid)) continue;
      const prev = nextModules[mid];
      const subtopicCount = Math.max(
        prev?.subtopicCount ?? 0,
        Math.max(0, Math.floor(Number(rawMod.subtopicCount ?? 0) || 0)),
      );
      const completedSubtopics = Math.max(
        prev?.completedSubtopics ?? 0,
        Math.max(0, Math.floor(Number(rawMod.completedSubtopics ?? 0) || 0)),
      );
      const completionPercent = Math.max(
        prev?.completionPercent ?? 0,
        Math.max(0, Math.min(100, Math.round(Number(rawMod.completionPercent ?? 0) || 0))),
      );
      const incomingQuiz =
        typeof rawMod.bestQuizScore === 'number' && Number.isFinite(rawMod.bestQuizScore)
          ? Math.max(0, Math.min(100, Math.round(rawMod.bestQuizScore)))
          : null;
      const bestQuizScore =
        prev?.bestQuizScore != null && incomingQuiz != null
          ? Math.max(prev.bestQuizScore, incomingQuiz)
          : incomingQuiz ?? prev?.bestQuizScore ?? null;

      nextModules[mid] = {
        moduleId: mid,
        moduleTitle: cleanString(rawMod.moduleTitle, 200) || prev?.moduleTitle || 'Learning Module',
        completedSubtopics:
          subtopicCount > 0 ? Math.min(subtopicCount, completedSubtopics) : completedSubtopics,
        subtopicCount,
        completionPercent,
        bestQuizScore,
        quizPassed: Boolean(prev?.quizPassed || rawMod.quizPassed),
        isPurchased: Boolean(prev?.isPurchased || rawMod.isPurchased),
        updatedAt: cleanString(rawMod.updatedAt, 64) || nowIso,
      };
    }
  }

  const nextTests: Record<string, AdminUserTestProgress> = { ...existing.testsCompleted };
  if (Array.isArray(input.testsCompleted)) {
    for (const rawTest of input.testsCompleted) {
      if (!rawTest || typeof rawTest !== 'object') continue;
      const tid = cleanString(rawTest.testId, 128);
      if (!tid || !isSafeRecordKey(tid)) continue;
      const prev = nextTests[tid];
      const incomingBest = Math.max(0, Math.min(100, Math.round(Number(rawTest.bestScore ?? 0) || 0)));
      const incomingLast = Math.max(0, Math.min(100, Math.round(Number(rawTest.lastScore ?? incomingBest) || 0)));
      const incomingAttempts = Math.max(1, Math.floor(Number(rawTest.attempts ?? 1) || 1));
      const prevCompletedMs = prev?.completedAt ? Date.parse(prev.completedAt) || 0 : 0;
      const nextCompletedMs = rawTest.completedAt ? Date.parse(rawTest.completedAt) || 0 : 0;
      const useIncomingLatest = nextCompletedMs >= prevCompletedMs;

      nextTests[tid] = {
        testId: tid,
        testTitle: cleanString(rawTest.testTitle, 200) || prev?.testTitle || 'Practice Test',
        attempts: Math.max(prev?.attempts ?? 0, incomingAttempts),
        bestScore: Math.max(prev?.bestScore ?? 0, incomingBest),
        lastScore: useIncomingLatest ? incomingLast : prev?.lastScore ?? incomingLast,
        completedAt:
          useIncomingLatest && rawTest.completedAt
            ? cleanString(rawTest.completedAt, 64) || nowIso
            : prev?.completedAt || nowIso,
        isPurchased: Boolean(prev?.isPurchased || rawTest.isPurchased),
      };
    }
  }

  const nextAliases = { ...store.emailAliases };
  if (email && isSafeRecordKey(email)) {
    nextAliases[email] = uid;
  }

  return {
    users: {
      ...store.users,
      [uid]: {
        userId: uid,
        ...(email || existing.email ? { email: email || existing.email } : {}),
        modules: nextModules,
        testsCompleted: nextTests,
        updatedAt: nowIso,
      },
    },
    emailAliases: nextAliases,
  };
}

export function isUserDeletedInAdminStore(
  store: AdminUsersStoreState,
  userId?: string | null,
  email?: string | null,
): boolean {
  const uid = cleanString(userId, 128);
  const em = cleanEmail(email);
  if (uid && store.overrides[uid]?.deleted) return true;
  if (em) {
    if (store.overrides[`email:${em}`]?.deleted) return true;
    const aliasedId = store.emailAliases[em];
    if (aliasedId && store.overrides[aliasedId]?.deleted) return true;
    for (const override of Object.values(store.overrides)) {
      if (override.deleted && override.email && override.email.toLowerCase() === em) {
        return true;
      }
    }
  }
  return false;
}

export function getUserProfileOverride(
  store: AdminUsersStoreState,
  userId?: string | null,
  email?: string | null,
): StoredAdminUserOverride | null {
  const uid = cleanString(userId, 128);
  const em = cleanEmail(email);
  if (uid && store.overrides[uid]) return store.overrides[uid];
  if (em) {
    const aliasId = store.emailAliases[em];
    if (aliasId && store.overrides[aliasId]) return store.overrides[aliasId];
    for (const ov of Object.values(store.overrides)) {
      if (ov.email && ov.email.toLowerCase() === em) return ov;
    }
  }
  return null;
}

export function upsertKnownUserRecord(
  store: AdminUsersStoreState,
  input: {
    userId: string;
    email?: string | null;
    fullName?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
    schoolName?: string | null;
    customSchoolName?: string | null;
    leaderboardOptIn?: boolean;
    roles?: unknown;
    credits?: number | null;
    createdAt?: string | null;
    lastSeenAt?: string | null;
    pendingConfirmation?: boolean;
  },
): AdminUsersStoreState {
  const uid = cleanString(input.userId, 128);
  if (!uid || !isSafeRecordKey(uid)) return store;
  const email = cleanEmail(input.email);
  if (isUserDeletedInAdminStore(store, uid, email)) {
    return store;
  }

  const prev = store.knownUsers[uid];
  const resolvedEmail = email || prev?.email || '';
  const sanitizedRoles = sanitizeRolesList(input.roles);
  const nextRoles =
    sanitizedRoles.length > 0
      ? sanitizedRoles
      : prev?.roles && prev.roles.length > 0
      ? prev.roles
      : ['student'];
  const nowIso = new Date().toISOString();
  const nextFullName = cleanString(input.fullName) ?? prev?.full_name;
  const nextDisplayName =
    input.displayName !== undefined
      ? cleanString(input.displayName) ?? null
      : prev?.display_name;
  const nextAvatarUrl =
    input.avatarUrl !== undefined
      ? cleanString(input.avatarUrl, 500) ?? null
      : prev?.avatar_url;
  const nextSchoolName =
    input.schoolName !== undefined
      ? cleanString(input.schoolName) ?? null
      : prev?.school_name;
  const nextCustomSchoolName =
    input.customSchoolName !== undefined
      ? cleanString(input.customSchoolName) ?? null
      : prev?.custom_school_name;
  const nextLeaderboardOptIn =
    typeof input.leaderboardOptIn === 'boolean'
      ? input.leaderboardOptIn
      : prev?.leaderboard_opt_in;
  const nextCreatedAt = cleanString(input.createdAt, 64) ?? prev?.created_at ?? nowIso;
  const nextLastSeenAt = cleanString(input.lastSeenAt, 64) ?? prev?.lastSeenAt ?? nowIso;
  const nextCredits =
    typeof input.credits === 'number' && Number.isFinite(input.credits)
      ? Math.max(0, Math.floor(input.credits))
      : prev?.credits ?? 0;
  const nextPending =
    input.pendingConfirmation !== undefined
      ? input.pendingConfirmation
      : prev?.pendingConfirmation;

  const nextKnown: StoredKnownUserRecord = {
    id: uid,
    email: resolvedEmail,
    ...(nextFullName ? { full_name: nextFullName } : {}),
    ...(nextDisplayName !== undefined ? { display_name: nextDisplayName } : {}),
    ...(nextAvatarUrl !== undefined ? { avatar_url: nextAvatarUrl } : {}),
    ...(nextSchoolName !== undefined ? { school_name: nextSchoolName } : {}),
    ...(nextCustomSchoolName !== undefined ? { custom_school_name: nextCustomSchoolName } : {}),
    ...(nextLeaderboardOptIn !== undefined ? { leaderboard_opt_in: nextLeaderboardOptIn } : {}),
    roles: nextRoles,
    credits: nextCredits,
    created_at: nextCreatedAt,
    lastSeenAt: nextLastSeenAt,
    ...(nextPending !== undefined ? { pendingConfirmation: nextPending } : {}),
  };

  const nextAliases = { ...store.emailAliases };
  if (resolvedEmail && isSafeRecordKey(resolvedEmail)) {
    nextAliases[resolvedEmail] = uid;
  }

  return {
    ...store,
    knownUsers: {
      ...store.knownUsers,
      [uid]: nextKnown,
    },
    emailAliases: nextAliases,
  };
}

export function resolveUserEmailAcrossStores(params: {
  userId: string;
  adminStore: AdminUsersStoreState;
  userActivityStore: UserActivityStoreState;
  selarStore: SelarPaymentStoreState;
  upstreamUsers?: Array<Record<string, unknown>>;
}): string {
  const uid = cleanString(params.userId, 128);
  if (!uid) return '';

  const fromKnown = cleanEmail(params.adminStore.knownUsers[uid]?.email);
  if (fromKnown) return fromKnown;

  const fromOverride = cleanEmail(params.adminStore.overrides[uid]?.email);
  if (fromOverride) return fromOverride;

  const fromActivity = cleanEmail(params.userActivityStore.users[uid]?.email);
  if (fromActivity) return fromActivity;

  if (Array.isArray(params.upstreamUsers)) {
    for (const u of params.upstreamUsers) {
      if (!u || typeof u !== 'object') continue;
      const extracted = extractUpstreamUserRecord(u);
      if (extracted.id === uid && extracted.email) {
        return extracted.email;
      }
    }
  }

  for (const order of Object.values(params.selarStore.orders) as SelarPaymentOrder[]) {
    if (cleanString(order.userId, 128) === uid) {
      const em = cleanEmail(order.userEmail);
      if (em) return em;
    }
  }

  for (const [em, mappedId] of Object.entries(params.adminStore.emailAliases)) {
    if (mappedId === uid && cleanEmail(em)) return cleanEmail(em);
  }
  for (const [em, mappedId] of Object.entries(params.userActivityStore.emailAliases)) {
    if (mappedId === uid && cleanEmail(em)) return cleanEmail(em);
  }
  for (const [em, mappedId] of Object.entries(params.selarStore.emailAliases)) {
    if (mappedId === uid && cleanEmail(em)) return cleanEmail(em);
  }

  return '';
}

export interface NormalizedUpstreamUser {
  id: string;
  email: string;
  fullName?: string;
  displayName?: string;
  avatarUrl?: string;
  schoolName?: string;
  customSchoolName?: string;
  leaderboardOptIn?: boolean;
  roles: string[];
  credits: number;
  createdAt?: string;
  lastSeenAt?: string;
  rareCredits?: number;
  regularCredits?: number;
  reputationScore?: number;
  currentStreak?: number;
  longestStreak?: number;
  modulesCompletedCount?: number;
  testsCompletedCount?: number;
  casesSolvedCount?: number;
}

function asPlainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseNonNegIntOrUndefined(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value.trim());
    if (Number.isFinite(num)) {
      return Math.max(0, Math.floor(num));
    }
  }
  return undefined;
}

function extractCreditsValue(raw: Record<string, unknown>): number {
  const candidates: unknown[] = [
    raw.credits,
    raw.creditBalance,
    raw.credit_balance,
    raw.availableCredits,
    raw.available_credits,
    asPlainObject(raw.profile)?.credits,
    asPlainObject(raw.wallet)?.credits,
    asPlainObject(raw.wallet)?.balance,
  ];
  for (const c of candidates) {
    const obj = asPlainObject(c);
    if (obj) {
      const nested =
        parseNonNegIntOrUndefined(obj.available) ??
        parseNonNegIntOrUndefined(obj.balance) ??
        parseNonNegIntOrUndefined(obj.credits) ??
        parseNonNegIntOrUndefined(obj.remaining);
      if (nested !== undefined) return nested;
    }
    const direct = parseNonNegIntOrUndefined(c);
    if (direct !== undefined) return direct;
  }
  return 0;
}

export function extractUpstreamUserRecord(rawInput: unknown): NormalizedUpstreamUser {
  const raw = asPlainObject(rawInput) ?? {};
  const nestedProfile = asPlainObject(raw.profile);
  const nestedUser = asPlainObject(raw.user);
  const userMeta =
    asPlainObject(raw.user_metadata) ??
    asPlainObject(raw.userMetadata) ??
    asPlainObject(raw.metadata) ??
    asPlainObject(nestedUser?.user_metadata);
  const appMeta = asPlainObject(raw.app_metadata) ?? asPlainObject(raw.appMetadata);
  const stats =
    asPlainObject(raw.stats) ??
    asPlainObject(raw.analytics) ??
    asPlainObject(raw.summary) ??
    asPlainObject(raw.progress);

  const id =
    cleanString(
      raw.id ??
        raw.user_id ??
        raw.userId ??
        raw.uid ??
        nestedProfile?.id ??
        nestedUser?.id,
      128,
    ) ?? '';

  const email =
    cleanEmail(raw.email) ||
    cleanEmail(nestedProfile?.email) ||
    cleanEmail(nestedUser?.email) ||
    cleanEmail(userMeta?.email);

  const fullName = cleanString(
    raw.full_name ??
      raw.fullName ??
      raw.name ??
      nestedProfile?.full_name ??
      nestedProfile?.fullName ??
      userMeta?.full_name ??
      userMeta?.fullName ??
      userMeta?.name,
  );
  const displayName = cleanString(
    raw.display_name ??
      raw.displayName ??
      nestedProfile?.display_name ??
      nestedProfile?.displayName ??
      userMeta?.display_name ??
      userMeta?.displayName,
  );
  const avatarUrl = cleanString(
    raw.avatar_url ??
      raw.avatarUrl ??
      nestedProfile?.avatar_url ??
      nestedProfile?.avatarUrl ??
      userMeta?.avatar_url ??
      userMeta?.avatarUrl,
    500,
  );
  const explicitSchoolName = cleanString(
    raw.school_name ??
      raw.schoolName ??
      raw.school ??
      nestedProfile?.school_name ??
      nestedProfile?.schoolName ??
      userMeta?.school_name ??
      userMeta?.schoolName,
  );
  const customSchoolName = cleanString(
    raw.custom_school_name ??
      raw.customSchoolName ??
      nestedProfile?.custom_school_name ??
      nestedProfile?.customSchoolName ??
      userMeta?.custom_school_name ??
      userMeta?.customSchoolName,
  );
  const schoolName = explicitSchoolName ?? customSchoolName;
  const rawLeaderboardOptIn =
    raw.leaderboard_opt_in ??
    raw.leaderboardOptIn ??
    nestedProfile?.leaderboard_opt_in ??
    nestedProfile?.leaderboardOptIn ??
    userMeta?.leaderboard_opt_in ??
    userMeta?.leaderboardOptIn;
  const leaderboardOptIn =
    typeof rawLeaderboardOptIn === 'boolean' ? rawLeaderboardOptIn : undefined;

  const rawRolesList: unknown[] = [];
  for (const source of [
    raw.roles,
    raw.role,
    nestedProfile?.roles,
    nestedProfile?.role,
    appMeta?.roles,
    appMeta?.role,
    userMeta?.roles,
    userMeta?.role,
  ]) {
    if (Array.isArray(source)) rawRolesList.push(...source);
    else if (typeof source === 'string' && source.trim()) rawRolesList.push(source);
  }
  if (Boolean(raw.is_admin ?? raw.isAdmin ?? nestedProfile?.is_admin ?? nestedProfile?.isAdmin)) {
    rawRolesList.push('admin');
  }
  const roles = sanitizeRolesList(rawRolesList);

  const createdAt = cleanString(
    raw.created_at ??
      raw.createdAt ??
      nestedProfile?.created_at ??
      nestedUser?.created_at,
    64,
  );
  const lastSeenAt = cleanString(
    raw.lastSeenAt ??
      raw.last_seen_at ??
      raw.last_sign_in_at ??
      raw.lastSignInAt ??
      raw.last_active_at ??
      raw.lastActiveAt ??
      nestedUser?.last_sign_in_at ??
      raw.updated_at ??
      raw.updatedAt,
    64,
  );

  const rareCredits = parseNonNegIntOrUndefined(
    raw.rareCredits ?? raw.rare_credits ?? raw.clinicalMerits ?? raw.clinical_merits ?? stats?.rareCredits,
  );
  const regularCredits = parseNonNegIntOrUndefined(
    raw.regularCredits ?? raw.regular_credits ?? raw.studyMarks ?? raw.study_marks ?? stats?.regularCredits,
  );
  const reputationScore = parseNonNegIntOrUndefined(
    raw.reputationScore ??
      raw.reputation_score ??
      raw.points ??
      raw.totalPoints ??
      raw.total_points ??
      stats?.reputationScore ??
      stats?.points,
  );
  const currentStreak = parseNonNegIntOrUndefined(
    raw.currentStreak ??
      raw.current_streak ??
      raw.streakDays ??
      raw.streak_days ??
      raw.streak ??
      stats?.currentStreak ??
      stats?.streak,
  );
  const longestStreak = parseNonNegIntOrUndefined(
    raw.longestStreak ??
      raw.longest_streak ??
      raw.bestStreak ??
      raw.best_streak ??
      stats?.longestStreak,
  );
  const modulesCompletedCount = parseNonNegIntOrUndefined(
    raw.modulesCompletedCount ??
      raw.modules_completed_count ??
      raw.modulesCompleted ??
      raw.modules_completed ??
      stats?.modulesCompleted ??
      stats?.modules_completed,
  );
  const testsCompletedCount = parseNonNegIntOrUndefined(
    raw.testsCompletedCount ??
      raw.tests_completed_count ??
      raw.testsCompleted ??
      raw.tests_completed ??
      raw.testAttempts ??
      stats?.testsCompleted ??
      stats?.tests_completed,
  );
  const casesSolvedCount = parseNonNegIntOrUndefined(
    raw.casesSolvedCount ??
      raw.cases_solved_count ??
      raw.casesSolved ??
      raw.cases_solved ??
      stats?.casesSolved ??
      stats?.cases_solved,
  );

  return {
    id,
    email,
    ...(fullName ? { fullName } : {}),
    ...(displayName ? { displayName } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(schoolName ? { schoolName } : {}),
    ...(customSchoolName ? { customSchoolName } : {}),
    ...(leaderboardOptIn !== undefined ? { leaderboardOptIn } : {}),
    roles,
    credits: extractCreditsValue(raw),
    ...(createdAt ? { createdAt } : {}),
    ...(lastSeenAt ? { lastSeenAt } : {}),
    ...(rareCredits !== undefined ? { rareCredits } : {}),
    ...(regularCredits !== undefined ? { regularCredits } : {}),
    ...(reputationScore !== undefined ? { reputationScore } : {}),
    ...(currentStreak !== undefined ? { currentStreak } : {}),
    ...(longestStreak !== undefined ? { longestStreak } : {}),
    ...(modulesCompletedCount !== undefined ? { modulesCompletedCount } : {}),
    ...(testsCompletedCount !== undefined ? { testsCompletedCount } : {}),
    ...(casesSolvedCount !== undefined ? { casesSolvedCount } : {}),
  };
}

export function extractUpstreamUsersCollection(
  data: unknown,
  rawJson?: unknown,
): { users: Array<Record<string, unknown>>; total: number | null } {
  const candidateContainers: Array<Record<string, unknown>> = [];
  const pushContainer = (val: unknown) => {
    const obj = asPlainObject(val);
    if (obj) candidateContainers.push(obj);
  };

  if (Array.isArray(data)) {
    return {
      users: data.filter((item): item is Record<string, unknown> => Boolean(asPlainObject(item))),
      total: null,
    };
  }

  pushContainer(data);
  if (asPlainObject(data)?.data) {
    if (Array.isArray(asPlainObject(data)?.data)) {
      return {
        users: (asPlainObject(data)!.data as unknown[]).filter(
          (item): item is Record<string, unknown> => Boolean(asPlainObject(item)),
        ),
        total: parseNonNegIntOrUndefined(asPlainObject(data)?.total) ?? null,
      };
    }
    pushContainer(asPlainObject(data)?.data);
  }
  pushContainer(rawJson);
  if (Array.isArray(asPlainObject(rawJson)?.data)) {
    return {
      users: (asPlainObject(rawJson)!.data as unknown[]).filter(
        (item): item is Record<string, unknown> => Boolean(asPlainObject(item)),
      ),
      total: parseNonNegIntOrUndefined(asPlainObject(rawJson)?.total) ?? null,
    };
  }

  const arrayKeys = ['users', 'items', 'records', 'profiles', 'accounts', 'members', 'rows'];
  let total: number | null = null;
  for (const container of candidateContainers) {
    if (total === null) {
      total =
        parseNonNegIntOrUndefined(
          container.total ?? container.totalCount ?? container.total_count ?? container.count,
        ) ?? null;
    }
  }
  for (const container of candidateContainers) {
    for (const key of arrayKeys) {
      const val = container[key];
      if (Array.isArray(val)) {
        return {
          users: val.filter((item): item is Record<string, unknown> => Boolean(asPlainObject(item))),
          total,
        };
      }
    }
  }

  return { users: [], total };
}

export interface UpstreamAdminUsersStrategy {
  name: 'limit_offset' | 'page_limit' | 'empty';
  singleShot: boolean;
  buildPayload: (page: number, offset: number) => Record<string, unknown>;
}

export const UPSTREAM_ADMIN_USERS_STRATEGIES: ReadonlyArray<UpstreamAdminUsersStrategy> = [
  {
    name: 'limit_offset',
    singleShot: false,
    buildPayload: (_page, offset) => ({ limit: 50, offset }),
  },
  {
    name: 'page_limit',
    singleShot: false,
    buildPayload: (page) => ({ page: page + 1, limit: 50 }),
  },
  {
    name: 'empty',
    singleShot: true,
    buildPayload: () => ({}),
  },
];

export function shouldRetryNextAdminUsersStrategy(result: {
  ok: boolean;
  status: number;
}): boolean {
  if (result.ok) return false;
  // Do not fallback if auth failed (401/403) — token/role issue won't be fixed by another payload shape.
  if (result.status === 401 || result.status === 403) return false;
  return true;
}

export function purgeDeletedUserAcrossStores(params: {
  targetUserId: string;
  targetEmail?: string | null;
  deletedBy: string;
  nowIso?: string;
  adminStore: AdminUsersStoreState;
  userActivityStore: UserActivityStoreState;
  reputationStore: {
    buckets: Record<string, UserReputationBucket>;
    emailAliases: Record<string, string>;
  };
  casePoolStore: CasePoolStoreState;
  creditLedger: CreditLedgerStoreState;
  selarStore: SelarPaymentStoreState;
}): {
  adminStore: AdminUsersStoreState;
  userActivityStore: UserActivityStoreState;
  reputationStore: {
    buckets: Record<string, UserReputationBucket>;
    emailAliases: Record<string, string>;
  };
  casePoolStore: CasePoolStoreState;
  creditLedger: CreditLedgerStoreState;
  selarStore: SelarPaymentStoreState;
  removedKnownUser: boolean;
  removedActivity: boolean;
  removedReputation: boolean;
  removedCaseStates: boolean;
  removedCreditSpends: number;
} {
  const uid = cleanString(params.targetUserId, 128) ?? '';
  const em = cleanEmail(params.targetEmail);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const actor = cleanString(params.deletedBy, 160) || 'admin';

  // 1) Admin Users Store: mark deleted on userId + email:userId and purge knownUsers
  const nextOverrides: Record<string, StoredAdminUserOverride> = {
    ...params.adminStore.overrides,
  };
  if (uid && isSafeRecordKey(uid)) {
    nextOverrides[uid] = {
      userId: uid,
      ...(em ? { email: em } : {}),
      deleted: true,
      deletedAt: nowIso,
      deletedBy: actor,
      updatedAt: nowIso,
      updatedBy: actor,
    };
  }
  if (em && isSafeRecordKey(`email:${em}`)) {
    nextOverrides[`email:${em}`] = {
      userId: uid || `email:${em}`,
      email: em,
      deleted: true,
      deletedAt: nowIso,
      deletedBy: actor,
      updatedAt: nowIso,
      updatedBy: actor,
    };
  }

  const nextKnownUsers: Record<string, StoredKnownUserRecord> = {};
  let removedKnownUser = false;
  for (const [k, rec] of Object.entries(params.adminStore.knownUsers)) {
    if ((uid && (k === uid || rec.id === uid)) || (em && cleanEmail(rec.email) === em)) {
      removedKnownUser = true;
      continue;
    }
    nextKnownUsers[k] = rec;
  }

  const nextAdminAliases = { ...params.adminStore.emailAliases };
  if (uid && em && isSafeRecordKey(em)) {
    nextAdminAliases[em] = uid;
  }

  const adminStore: AdminUsersStoreState = {
    overrides: nextOverrides,
    knownUsers: nextKnownUsers,
    emailAliases: nextAdminAliases,
  };

  // 2) User Activity Store: purge userId, matching emails, and email aliases
  const nextActivityUsers: Record<string, StoredUserActivityBucket> = {};
  let removedActivity = false;
  for (const [k, bucket] of Object.entries(params.userActivityStore.users)) {
    if ((uid && (k === uid || bucket.userId === uid)) || (em && cleanEmail(bucket.email) === em)) {
      removedActivity = true;
      continue;
    }
    nextActivityUsers[k] = bucket;
  }
  const nextActivityAliases: Record<string, string> = {};
  for (const [aliasEmail, mappedUid] of Object.entries(params.userActivityStore.emailAliases)) {
    if ((uid && mappedUid === uid) || (em && cleanEmail(aliasEmail) === em)) {
      removedActivity = true;
      continue;
    }
    nextActivityAliases[aliasEmail] = mappedUid;
  }
  const userActivityStore: UserActivityStoreState = {
    users: nextActivityUsers,
    emailAliases: nextActivityAliases,
  };

  // 3) Reputation Store: purge uid, raw email, email: prefix, and emailAliases
  const nextRepBuckets: Record<string, UserReputationBucket> = {};
  let removedReputation = false;
  for (const [k, bucket] of Object.entries(params.reputationStore.buckets)) {
    const cleanKey = k.trim().toLowerCase();
    if (
      (uid && k === uid) ||
      (em && (cleanKey === em || cleanKey === `email:${em}`))
    ) {
      removedReputation = true;
      continue;
    }
    nextRepBuckets[k] = bucket;
  }
  const nextRepAliases: Record<string, string> = {};
  for (const [aliasEmail, mappedUid] of Object.entries(params.reputationStore.emailAliases)) {
    if ((uid && mappedUid === uid) || (em && cleanEmail(aliasEmail) === em)) {
      removedReputation = true;
      continue;
    }
    nextRepAliases[aliasEmail] = mappedUid;
  }
  const reputationStore = {
    buckets: nextRepBuckets,
    emailAliases: nextRepAliases,
  };

  // 4) Case Pool Store: purge userStates and emailAliases
  const nextCaseStates = { ...params.casePoolStore.userStates };
  let removedCaseStates = false;
  if (uid && nextCaseStates[uid]) {
    delete nextCaseStates[uid];
    removedCaseStates = true;
  }
  if (em && nextCaseStates[`email:${em}`]) {
    delete nextCaseStates[`email:${em}`];
    removedCaseStates = true;
  }
  const nextCaseAliases: Record<string, string> = {};
  for (const [aliasEmail, mappedUid] of Object.entries(params.casePoolStore.emailAliases)) {
    if (mappedUid === uid || (em && cleanEmail(aliasEmail) === em)) {
      removedCaseStates = true;
      continue;
    }
    nextCaseAliases[aliasEmail] = mappedUid;
  }
  const casePoolStore: CasePoolStoreState = {
    ...params.casePoolStore,
    userStates: nextCaseStates,
    emailAliases: nextCaseAliases,
  };

  // 5) Credit Ledger: remove spend records & aliases for userId / email:userId
  const beforeSpends = params.creditLedger.spends.length;
  const nextSpends = params.creditLedger.spends.filter(
    (entry) =>
      entry.userId !== uid &&
      !(em && entry.userId === `email:${em}`),
  );
  const removedCreditSpends = beforeSpends - nextSpends.length;
  const nextLedgerAliases: Record<string, string> = {};
  for (const [aliasEmail, mappedUid] of Object.entries(params.creditLedger.emailAliases)) {
    if (mappedUid === uid || (em && cleanEmail(aliasEmail) === em)) {
      continue;
    }
    nextLedgerAliases[aliasEmail] = mappedUid;
  }
  const creditLedger: CreditLedgerStoreState = {
    spends: nextSpends,
    emailAliases: nextLedgerAliases,
  };

  // 6) Selar Store: unlink emailAliases so deleted accounts are never matched back to directory
  const nextSelarAliases: Record<string, string> = {};
  for (const [aliasEmail, mappedUid] of Object.entries(params.selarStore.emailAliases)) {
    if (mappedUid === uid || (em && cleanEmail(aliasEmail) === em)) {
      continue;
    }
    nextSelarAliases[aliasEmail] = mappedUid;
  }
  const selarStore: SelarPaymentStoreState = {
    ...params.selarStore,
    emailAliases: nextSelarAliases,
  };

  return {
    adminStore,
    userActivityStore,
    reputationStore,
    casePoolStore,
    creditLedger,
    selarStore,
    removedKnownUser,
    removedActivity,
    removedReputation,
    removedCaseStates,
    removedCreditSpends,
  };
}

export interface ValidatedAdminUserPatch {
  email?: string;
  fullName?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  schoolName?: string | null;
  customSchoolName?: string | null;
  leaderboardOptIn?: boolean;
  roles?: string[];
  targetCredits?: number;
  creditAdjustmentAmount?: number;
  creditReason?: string;
  rareCredits?: number;
  regularCredits?: number;
  currentStreak?: number;
  longestStreak?: number;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAdminUserPatch(
  rawBody: unknown,
): { ok: true; patch: ValidatedAdminUserPatch } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Invalid request body.' };
  }
  const body = rawBody as Record<string, unknown>;
  const patch: ValidatedAdminUserPatch = {};

  if (body.email !== undefined) {
    const clean = cleanEmail(body.email);
    if (!clean || !SIMPLE_EMAIL_PATTERN.test(clean)) {
      return { ok: false, error: 'Provide a valid email address.' };
    }
    patch.email = clean;
  }

  if (body.fullName !== undefined) {
    const clean = cleanString(body.fullName, 120);
    if (!clean || clean.length < 2) {
      return { ok: false, error: 'Full name must be at least 2 characters.' };
    }
    patch.fullName = clean;
  }

  if (body.displayName !== undefined) {
    if (body.displayName === null || String(body.displayName).trim() === '') {
      patch.displayName = null;
    } else {
      const clean = cleanString(body.displayName, 120);
      patch.displayName = clean ?? null;
    }
  }

  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl === null || String(body.avatarUrl).trim() === '') {
      patch.avatarUrl = null;
    } else {
      const rawUrl = String(body.avatarUrl).trim();
      if (rawUrl.length > 500) {
        return { ok: false, error: 'Avatar URL must be 500 characters or fewer.' };
      }
      try {
        const parsedUrl = new URL(rawUrl);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          return { ok: false, error: 'Avatar URL must start with http:// or https://.' };
        }
      } catch {
        return { ok: false, error: 'Avatar URL must be a valid URL (http:// or https://).' };
      }
      patch.avatarUrl = rawUrl;
    }
  }

  if (body.schoolName !== undefined) {
    if (body.schoolName === null || String(body.schoolName).trim() === '') {
      patch.schoolName = null;
    } else {
      const clean = cleanString(body.schoolName, 160);
      if (!clean || clean.length < 2) {
        return { ok: false, error: 'School or institution name must be at least 2 characters.' };
      }
      patch.schoolName = clean;
    }
  }

  if (body.customSchoolName !== undefined) {
    if (body.customSchoolName === null || String(body.customSchoolName).trim() === '') {
      patch.customSchoolName = null;
    } else {
      const clean = cleanString(body.customSchoolName, 160);
      patch.customSchoolName = clean ?? null;
    }
  }

  if (patch.schoolName === 'Other' && !patch.customSchoolName) {
    return {
      ok: false,
      error: 'Custom school name is required when School is set to Other.',
    };
  }

  if (body.leaderboardOptIn !== undefined) {
    if (typeof body.leaderboardOptIn !== 'boolean') {
      return { ok: false, error: 'leaderboardOptIn must be a boolean.' };
    }
    patch.leaderboardOptIn = body.leaderboardOptIn;
  }

  if (body.roles !== undefined) {
    const roles = sanitizeRolesList(body.roles);
    if (roles.length === 0) {
      return {
        ok: false,
        error: `Select at least one valid role (${ALLOWED_USER_ROLES.join(', ')}).`,
      };
    }
    patch.roles = roles;
  }

  if (body.credits !== undefined) {
    const val = Number(body.credits);
    if (!Number.isFinite(val) || val < 0 || val > 1_000_000) {
      return { ok: false, error: 'Target credit balance must be between 0 and 1,000,000.' };
    }
    patch.targetCredits = Math.floor(val);
  }

  if (body.creditAdjustment !== undefined) {
    if (!body.creditAdjustment || typeof body.creditAdjustment !== 'object') {
      return { ok: false, error: 'Invalid creditAdjustment payload.' };
    }
    const adj = body.creditAdjustment as Record<string, unknown>;
    const amt = Number(adj.amount);
    if (!Number.isFinite(amt) || !Number.isInteger(amt) || amt === 0 || Math.abs(amt) > 100_000) {
      return {
        ok: false,
        error: 'Credit adjustment amount must be a non-zero whole number between -100,000 and 100,000.',
      };
    }
    const reason = cleanString(adj.reason, 200);
    if (!reason || reason.length < 3) {
      return {
        ok: false,
        error: 'Credit adjustment reason must be at least 3 characters.',
      };
    }
    patch.creditAdjustmentAmount = amt;
    patch.creditReason = reason;
  }

  const parsePointField = (raw: unknown, label: string, max = 100_000): number | string | undefined => {
    if (raw === undefined) return undefined;
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0 || val > max) {
      return `${label} must be a number between 0 and ${max}.`;
    }
    return Math.floor(val);
  };

  const rareRes = parsePointField(body.rareCredits, 'Clinical Merits');
  if (typeof rareRes === 'string') return { ok: false, error: rareRes };
  if (rareRes !== undefined) patch.rareCredits = rareRes;

  const regRes = parsePointField(body.regularCredits, 'Study Marks');
  if (typeof regRes === 'string') return { ok: false, error: regRes };
  if (regRes !== undefined) patch.regularCredits = regRes;

  const streakRes = parsePointField(body.currentStreak, 'Current Streak', 10_000);
  if (typeof streakRes === 'string') return { ok: false, error: streakRes };
  if (streakRes !== undefined) patch.currentStreak = streakRes;

  const longestRes = parsePointField(body.longestStreak, 'Longest Streak', 10_000);
  if (typeof longestRes === 'string') return { ok: false, error: longestRes };
  if (longestRes !== undefined) patch.longestStreak = longestRes;

  return { ok: true, patch };
}

export function validateAdminPasswordReset(
  rawBody: unknown,
): { ok: true; newPassword: string } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Invalid request body.' };
  }
  const body = rawBody as Record<string, unknown>;
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (newPassword.length < 8 || newPassword.length > 128) {
    return {
      ok: false,
      error: 'New password must be between 8 and 128 characters.',
    };
  }
  if (!newPassword.trim()) {
    return {
      ok: false,
      error: 'New password cannot be whitespace only.',
    };
  }
  return { ok: true, newPassword };
}

function resolveUserReputationBucket(
  reputationStore: Record<string, UserReputationBucket>,
  userId: string,
  email: string,
): UserReputationBucket {
  let bucket = reputationStore[userId]
    ? normalizeReputationBucket(reputationStore[userId])
    : createEmptyReputationBucket();
  if (email) {
    for (const candidate of [email, `email:${email}`]) {
      const b = reputationStore[candidate];
      if (b && !isReputationBucketEmpty(b)) {
        bucket = mergeReputationBuckets(bucket, normalizeReputationBucket(b));
      }
    }
  }
  return bucket;
}

function resolveUserActivityBucket(
  activityStore: UserActivityStoreState,
  userId: string,
  email: string,
): StoredUserActivityBucket | null {
  const candidates: StoredUserActivityBucket[] = [];
  if (activityStore.users[userId]) {
    candidates.push(activityStore.users[userId]);
  }
  if (email) {
    const aliasUid = activityStore.emailAliases[email];
    if (aliasUid && aliasUid !== userId && activityStore.users[aliasUid]) {
      candidates.push(activityStore.users[aliasUid]);
    }
    if (activityStore.users[`email:${email}`]) {
      candidates.push(activityStore.users[`email:${email}`]);
    }
    for (const bucket of Object.values(activityStore.users)) {
      if (
        bucket.userId !== userId &&
        cleanEmail(bucket.email) === email &&
        !candidates.includes(bucket)
      ) {
        candidates.push(bucket);
      }
    }
  }

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  let combinedStore = createEmptyUserActivityStore();
  for (const bucket of candidates) {
    combinedStore = mergeUserActivityBucket(combinedStore, {
      userId,
      email: email || bucket.email,
      modules: Object.values(bucket.modules),
      testsCompleted: Object.values(bucket.testsCompleted),
    });
  }
  return combinedStore.users[userId] ?? candidates[0];
}

function resolveUserCaseStates(
  casePoolStore: CasePoolStoreState,
  userId: string,
  email: string,
): CasePoolStoreState['userStates'][string] {
  const merged = { ...(casePoolStore.userStates[userId] ?? {}) };
  if (email) {
    const aliasUid = casePoolStore.emailAliases[email];
    const extraKeys = [aliasUid, `email:${email}`].filter(
      (k): k is string => Boolean(k) && k !== userId,
    );
    for (const key of extraKeys) {
      const stateMap = casePoolStore.userStates[key];
      if (!stateMap) continue;
      for (const [caseId, cState] of Object.entries(stateMap)) {
        if (!cState) continue;
        const prev = merged[caseId];
        if (!prev) {
          merged[caseId] = cState;
        } else {
          merged[caseId] = {
            ...prev,
            unlocked: Boolean(prev.unlocked || cState.unlocked),
            solved: Boolean(prev.solved || cState.solved),
          };
        }
      }
    }
  }
  return merged;
}

export function mergeAdminUserDirectory(input: {
  upstreamUsers: Array<Record<string, unknown>>;
  adminStore: AdminUsersStoreState;
  reputationStore: Record<string, UserReputationBucket>;
  selarStore: SelarPaymentStoreState;
  creditLedger: CreditLedgerStoreState;
  userActivityStore: UserActivityStoreState;
  casePoolStore: CasePoolStoreState;
  search?: string;
}): AdminUserRecord[] {
  const upstreamById = new Map<string, NormalizedUpstreamUser>();
  const byId = new Map<string, Record<string, unknown>>();

  for (const raw of input.upstreamUsers) {
    if (!raw || typeof raw !== 'object') continue;
    const normalized = extractUpstreamUserRecord(raw);
    if (!normalized.id) continue;
    upstreamById.set(normalized.id, normalized);
    byId.set(normalized.id, raw);
  }

  for (const [uid, known] of Object.entries(input.adminStore.knownUsers)) {
    if (!uid || byId.has(uid)) continue;
    byId.set(uid, known as unknown as Record<string, unknown>);
  }

  // Also include users who appear in userActivityStore or Selar orders
  for (const act of Object.values(input.userActivityStore.users)) {
    if (act.userId && !act.userId.startsWith('email:') && !byId.has(act.userId)) {
      byId.set(act.userId, { id: act.userId, email: act.email || '' });
    }
  }
  for (const order of Object.values(input.selarStore.orders) as SelarPaymentOrder[]) {
    const uid = cleanString(order.userId, 128);
    if (!uid || uid.startsWith('email:') || byId.has(uid)) continue;
    if (isUserDeletedInAdminStore(input.adminStore, uid, order.userEmail)) continue;
    byId.set(uid, {
      id: uid,
      email: order.userEmail || '',
      full_name: order.customerName || undefined,
      created_at: order.createdAt,
    });
  }

  const results: AdminUserRecord[] = [];
  const searchTerm = (input.search || '').trim().toLowerCase();

  for (const [uid, raw] of byId.entries()) {
    const up = upstreamById.get(uid) ?? extractUpstreamUserRecord({ id: uid, ...raw });
    const knownRecord = input.adminStore.knownUsers[uid];
    const email =
      up.email ||
      cleanEmail(knownRecord?.email) ||
      cleanEmail(input.adminStore.overrides[uid]?.email);

    if (isUserDeletedInAdminStore(input.adminStore, uid, email)) {
      continue;
    }

    const override = getUserProfileOverride(input.adminStore, uid, email);
    const resolvedEmail = override?.email || email;
    const fullName = override?.fullName ?? (up.fullName || knownRecord?.full_name || undefined);
    const displayName =
      override && 'displayName' in override
        ? override.displayName
        : up.displayName ?? knownRecord?.display_name ?? fullName ?? null;
    const avatarUrl =
      override && 'avatarUrl' in override
        ? override.avatarUrl
        : up.avatarUrl ?? knownRecord?.avatar_url ?? null;
    const schoolName =
      override && 'schoolName' in override
        ? override.schoolName
        : up.schoolName ?? knownRecord?.school_name ?? null;
    const customSchoolName =
      override && 'customSchoolName' in override
        ? override.customSchoolName
        : up.customSchoolName ?? knownRecord?.custom_school_name ?? null;
    const leaderboardOptIn =
      override && typeof override.leaderboardOptIn === 'boolean'
        ? override.leaderboardOptIn
        : up.leaderboardOptIn ?? knownRecord?.leaderboard_opt_in ?? true;

    const knownRoles = Array.isArray(knownRecord?.roles) ? sanitizeRolesList(knownRecord.roles) : [];
    const roles =
      override?.roles && override.roles.length > 0
        ? override.roles
        : up.roles.length > 0
        ? up.roles
        : knownRoles.length > 0
        ? knownRoles
        : ['student'];

    const remoteCredits = Math.max(0, up.credits || (knownRecord?.credits ?? 0));
    const verifiedPurchasedCredits = computeUserVerifiedPurchasedCredits(
      input.selarStore,
      uid,
      resolvedEmail,
    );
    const serverSpentCredits = computeUserServerSpentCredits(input.creditLedger, uid);
    const creditDelta = override?.creditDelta ?? 0;
    const effectiveCredits = Math.max(
      0,
      computeEffectiveCreditBalance({
        remoteCredits,
        verifiedPurchasedCredits,
        serverSpentCredits,
      }) + creditDelta,
    );

    const repBucket = resolveUserReputationBucket(input.reputationStore, uid, resolvedEmail);
    const hasAdminRepOverride = Boolean(repBucket.adminOverrideAt);
    const rareCredits = hasAdminRepOverride
      ? repBucket.rareCredits
      : Math.max(repBucket.rareCredits, up.rareCredits ?? 0);
    const regularCredits = hasAdminRepOverride
      ? repBucket.regularCredits
      : Math.max(repBucket.regularCredits, up.regularCredits ?? 0);
    const currentStreak = hasAdminRepOverride
      ? repBucket.currentStreak
      : Math.max(repBucket.currentStreak, up.currentStreak ?? 0);
    const longestStreak = hasAdminRepOverride
      ? repBucket.longestStreak
      : Math.max(repBucket.longestStreak, currentStreak, up.longestStreak ?? 0);

    const calculatedRepScore = calculateReputationScore({
      rareCredits,
      regularCredits,
      longestStreak,
    });
    const reputationScore = hasAdminRepOverride
      ? calculatedRepScore
      : Math.max(calculatedRepScore, up.reputationScore ?? 0);
    const tier = resolveReputationTier(reputationScore).tierLabel;

    const activity = resolveUserActivityBucket(input.userActivityStore, uid, resolvedEmail);
    const modules = activity
      ? Object.values(activity.modules).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || ''),
        )
      : [];
    const testsCompleted = activity
      ? Object.values(activity.testsCompleted).sort((a, b) =>
          (b.completedAt || '').localeCompare(a.completedAt || ''),
        )
      : [];

    const userCases = resolveUserCaseStates(input.casePoolStore, uid, resolvedEmail);
    let casesSolvedCount = 0;
    let casesUnlockedCount = 0;
    for (const cState of Object.values(userCases)) {
      if (cState?.unlocked) casesUnlockedCount += 1;
      if (cState?.solved) casesSolvedCount += 1;
    }

    const createdAtValue = up.createdAt ?? cleanString(knownRecord?.created_at, 64);
    const lastSeenAtValue = up.lastSeenAt ?? cleanString(knownRecord?.lastSeenAt, 64);

    const modulesCompletedCount = Math.max(
      modules.filter((m) => m.completionPercent >= 100 || m.quizPassed).length,
      up.modulesCompletedCount ?? 0,
    );
    const testsCompletedCount = Math.max(
      testsCompleted.length,
      up.testsCompletedCount ?? 0,
    );
    const finalCasesSolvedCount = Math.max(casesSolvedCount, up.casesSolvedCount ?? 0);

    const record: AdminUserRecord = {
      id: uid,
      email: resolvedEmail,
      ...(fullName ? { full_name: fullName } : {}),
      ...(displayName !== null && displayName !== undefined ? { display_name: displayName } : { display_name: null }),
      ...(avatarUrl !== null && avatarUrl !== undefined ? { avatar_url: avatarUrl } : { avatar_url: null }),
      ...(schoolName !== null && schoolName !== undefined ? { school_name: schoolName } : { school_name: null }),
      ...(customSchoolName !== null && customSchoolName !== undefined
        ? { custom_school_name: customSchoolName }
        : { custom_school_name: null }),
      leaderboard_opt_in: leaderboardOptIn,
      role: roles[0],
      roles,
      credits: effectiveCredits,
      ...(createdAtValue ? { created_at: createdAtValue } : {}),
      ...(override?.updatedAt ? { updated_at: override.updatedAt } : {}),
      ...(lastSeenAtValue ? { lastSeenAt: lastSeenAtValue } : {}),
      reputationScore,
      rareCredits,
      regularCredits,
      currentStreak,
      longestStreak,
      reputationTier: tier,
      verifiedPurchasedCredits,
      casesSolvedCount: finalCasesSolvedCount,
      casesUnlockedCount: Math.max(casesUnlockedCount, finalCasesSolvedCount),
      modulesCompletedCount,
      testsCompletedCount,
      modules,
      testsCompleted,
    };

    if (searchTerm) {
      const hay = [
        record.email,
        record.full_name,
        record.display_name,
        record.school_name,
        record.custom_school_name,
        ...(record.roles ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchTerm)) {
        continue;
      }
    }

    results.push(record);
  }

  results.sort((a, b) => {
    const aTime = Date.parse(a.created_at || a.lastSeenAt || '') || 0;
    const bTime = Date.parse(b.created_at || b.lastSeenAt || '') || 0;
    if (bTime !== aTime) return bTime - aTime;
    return (a.email || a.id).localeCompare(b.email || b.id);
  });

  return results;
}
