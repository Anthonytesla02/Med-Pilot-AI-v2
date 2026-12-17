export type ReleaseNoticeKind = 'test' | 'module' | 'case';

export type ReleaseNoticeCaseSource = 'local' | 'shared_pool';

export type ReleaseNoticeDeliverySource = 'live' | 'offline';

export interface ReleaseNoticeRecord {
  id: string;
  kind: ReleaseNoticeKind;
  itemId: string;
  title: string;
  description?: string | null;
  topic?: string | null;
  difficulty?: string | null;
  questionCount?: number | null;
  subtopicCount?: number | null;
  isPaid: boolean;
  creditCost: number;
  caseSource?: ReleaseNoticeCaseSource | null;
  publishedAt: string;
  publishedByName?: string | null;
  publishedById?: string | null;
}

export interface QueuedReleaseNotice {
  notice: ReleaseNoticeRecord;
  source: ReleaseNoticeDeliverySource;
}

export interface ReleaseNoticeStoreState {
  notices: ReleaseNoticeRecord[];
  dismissedByUser: Record<string, string[]>;
}

export interface CreateReleaseNoticeInput {
  id?: string;
  kind: ReleaseNoticeKind;
  itemId: string;
  title: string;
  description?: string | null;
  topic?: string | null;
  difficulty?: string | null;
  questionCount?: number | null;
  subtopicCount?: number | null;
  isPaid?: boolean;
  creditCost?: number;
  caseSource?: ReleaseNoticeCaseSource | null;
  publishedAt?: string;
  publishedByName?: string | null;
  publishedById?: string | null;
}

export type ReleaseNoticeCtaMode =
  | 'open_free'
  | 'open_admin'
  | 'purchase_and_open'
  | 'insufficient_credits';

export interface ReleaseNoticeCtaState {
  mode: ReleaseNoticeCtaMode;
  label: string;
  cost: number;
  shortfall: number;
}

export const MAX_STORED_RELEASE_NOTICES = 50;
export const MAX_DISMISSED_RELEASE_NOTICES_PER_USER = 200;
export const DEFAULT_RELEASE_NOTICE_MAX_AGE_DAYS = 14;
export const RELEASE_NOTICE_DEDUPE_WINDOW_MS = 60_000;

function cleanOptionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function cleanOptionalPositiveInt(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

export function normalizeReleaseNoticeKind(raw: unknown): ReleaseNoticeKind | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'test' || clean === 'tests' || clean === 'practice_test') return 'test';
  if (clean === 'module' || clean === 'modules' || clean === 'learning_module') return 'module';
  if (clean === 'case' || clean === 'cases' || clean === 'case_study') return 'case';
  return null;
}

export function normalizeReleaseNoticeRecord(raw: unknown): ReleaseNoticeRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = normalizeReleaseNoticeKind(obj.kind);
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const itemId = typeof obj.itemId === 'string' ? obj.itemId.trim().slice(0, 160) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 220) : '';

  if (!kind || !id || !itemId || !title) {
    return null;
  }

  const rawCost = Number(obj.creditCost ?? 0);
  const normalizedCost = Number.isFinite(rawCost) && rawCost > 0 ? Math.round(rawCost) : 0;
  const isPaid = Boolean(obj.isPaid) && normalizedCost > 0;
  const rawCaseSource = typeof obj.caseSource === 'string' ? obj.caseSource.trim().toLowerCase() : '';
  const caseSource: ReleaseNoticeCaseSource | null =
    kind === 'case'
      ? rawCaseSource === 'shared_pool'
        ? 'shared_pool'
        : 'local'
      : null;

  const parsedTs = typeof obj.publishedAt === 'string' ? Date.parse(obj.publishedAt) : Number.NaN;
  const publishedAt = Number.isFinite(parsedTs)
    ? new Date(parsedTs).toISOString()
    : new Date().toISOString();

  return {
    id,
    kind,
    itemId,
    title,
    description: cleanOptionalText(obj.description, 420),
    topic: cleanOptionalText(obj.topic, 140),
    difficulty: cleanOptionalText(obj.difficulty, 40),
    questionCount: cleanOptionalPositiveInt(obj.questionCount),
    subtopicCount: cleanOptionalPositiveInt(obj.subtopicCount),
    isPaid,
    creditCost: isPaid ? normalizedCost : 0,
    caseSource,
    publishedAt,
    publishedByName: cleanOptionalText(obj.publishedByName, 120),
    publishedById: cleanOptionalText(obj.publishedById, 120),
  };
}

export function createEmptyReleaseNoticeStore(): ReleaseNoticeStoreState {
  return {
    notices: [],
    dismissedByUser: {},
  };
}

export function normalizeReleaseNoticeStore(raw: unknown): ReleaseNoticeStoreState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyReleaseNoticeStore();
  }
  const obj = raw as Record<string, unknown>;
  const rawNotices = Array.isArray(obj.notices) ? obj.notices : [];
  const notices: ReleaseNoticeRecord[] = [];
  const seenIds = new Set<string>();

  for (const item of rawNotices) {
    const normalized = normalizeReleaseNoticeRecord(item);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    notices.push(normalized);
  }

  notices.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const dismissedByUser: Record<string, string[]> = {};
  if (obj.dismissedByUser && typeof obj.dismissedByUser === 'object') {
    for (const [userKey, ids] of Object.entries(obj.dismissedByUser as Record<string, unknown>)) {
      const cleanUserKey = userKey.trim();
      if (
        !cleanUserKey ||
        cleanUserKey === '__proto__' ||
        cleanUserKey === 'constructor' ||
        cleanUserKey === 'prototype' ||
        !Array.isArray(ids)
      ) {
        continue;
      }
      const uniqueIds: string[] = [];
      const seenUserNoticeIds = new Set<string>();
      for (const rawId of ids) {
        const cleanId = typeof rawId === 'string' ? rawId.trim() : '';
        if (!cleanId || seenUserNoticeIds.has(cleanId)) continue;
        seenUserNoticeIds.add(cleanId);
        uniqueIds.push(cleanId);
      }
      if (uniqueIds.length > 0) {
        dismissedByUser[cleanUserKey] = uniqueIds.slice(-MAX_DISMISSED_RELEASE_NOTICES_PER_USER);
      }
    }
  }

  return {
    notices: notices.slice(0, MAX_STORED_RELEASE_NOTICES),
    dismissedByUser,
  };
}

export function appendReleaseNotice(
  store: ReleaseNoticeStoreState,
  input: CreateReleaseNoticeInput,
  nowMs: number = Date.now(),
): {
  store: ReleaseNoticeStoreState;
  notice: ReleaseNoticeRecord | null;
  created: boolean;
} {
  const generatedId =
    input.id?.trim() ||
    `rel-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const normalized = normalizeReleaseNoticeRecord({
    ...input,
    id: generatedId,
    publishedAt: input.publishedAt || new Date(nowMs).toISOString(),
  });
  if (!normalized) {
    return { store, notice: null, created: false };
  }

  const candidateMs = Date.parse(normalized.publishedAt);
  const duplicateRecent = store.notices.find((existing) => {
    if (existing.kind !== normalized.kind || existing.itemId !== normalized.itemId) {
      return false;
    }
    const existingMs = Date.parse(existing.publishedAt);
    return Math.abs(candidateMs - existingMs) <= RELEASE_NOTICE_DEDUPE_WINDOW_MS;
  });

  if (duplicateRecent) {
    return {
      store,
      notice: duplicateRecent,
      created: false,
    };
  }

  const nextNotices = [
    normalized,
    ...store.notices.filter((existing) => existing.id !== normalized.id),
  ]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, MAX_STORED_RELEASE_NOTICES);

  return {
    store: {
      notices: nextNotices,
      dismissedByUser: { ...store.dismissedByUser },
    },
    notice: normalized,
    created: true,
  };
}

export function listPendingReleaseNoticesForUser(
  store: ReleaseNoticeStoreState,
  userId: string,
  options?: {
    sinceIso?: string | null;
    nowMs?: number;
    maxAgeDays?: number;
  },
): ReleaseNoticeRecord[] {
  const cleanUserId = userId.trim();
  if (!cleanUserId) return [];

  const dismissedSet = new Set(store.dismissedByUser[cleanUserId] ?? []);
  const nowMs = options?.nowMs ?? Date.now();
  const maxAgeDays = options?.maxAgeDays ?? DEFAULT_RELEASE_NOTICE_MAX_AGE_DAYS;
  const minPublishedMs = nowMs - maxAgeDays * 24 * 60 * 60 * 1000;
  const sinceMs = options?.sinceIso ? Date.parse(options.sinceIso) : Number.NaN;

  return store.notices.filter((notice) => {
    if (dismissedSet.has(notice.id)) return false;
    const publishedMs = Date.parse(notice.publishedAt);
    if (!Number.isFinite(publishedMs)) return false;
    if (publishedMs < minPublishedMs) return false;
    if (Number.isFinite(sinceMs) && publishedMs <= sinceMs) return false;
    return true;
  });
}

export function markReleaseNoticeDismissed(
  store: ReleaseNoticeStoreState,
  userId: string,
  noticeId: string,
): ReleaseNoticeStoreState {
  const cleanUserId = userId.trim();
  const cleanNoticeId = noticeId.trim();
  if (
    !cleanUserId ||
    !cleanNoticeId ||
    cleanUserId === '__proto__' ||
    cleanUserId === 'constructor' ||
    cleanUserId === 'prototype'
  ) {
    return store;
  }

  const prevList = store.dismissedByUser[cleanUserId] ?? [];
  if (prevList.includes(cleanNoticeId)) {
    return store;
  }

  const nextList = [...prevList, cleanNoticeId].slice(-MAX_DISMISSED_RELEASE_NOTICES_PER_USER);
  return {
    notices: store.notices,
    dismissedByUser: {
      ...store.dismissedByUser,
      [cleanUserId]: nextList,
    },
  };
}

export function purgeUserFromReleaseNoticeStore(
  store: ReleaseNoticeStoreState,
  userId: string,
): { store: ReleaseNoticeStoreState; removed: boolean } {
  const cleanUserId = userId.trim();
  if (!cleanUserId || !(cleanUserId in store.dismissedByUser)) {
    return { store, removed: false };
  }
  const nextDismissed = { ...store.dismissedByUser };
  delete nextDismissed[cleanUserId];
  return {
    store: {
      notices: store.notices,
      dismissedByUser: nextDismissed,
    },
    removed: true,
  };
}

export function buildReleaseNoticeActionPath(notice: ReleaseNoticeRecord): string {
  const encodedId = encodeURIComponent(notice.itemId);
  if (notice.kind === 'test') {
    return `/mcq-practice?testId=${encodedId}`;
  }
  if (notice.kind === 'module') {
    return `/modules?moduleId=${encodedId}`;
  }
  if (notice.caseSource === 'shared_pool') {
    return `/cases?poolCaseId=${encodedId}`;
  }
  return `/cases?caseId=${encodedId}`;
}

export function getReleaseNoticeCategoryLabel(kind: ReleaseNoticeKind): string {
  if (kind === 'test') return 'Practice Test';
  if (kind === 'module') return 'Learning Module';
  return 'Case Study';
}

export function resolveReleaseNoticeCtaState(
  notice: ReleaseNoticeRecord,
  options: { availableCredits: number; isAdmin: boolean },
): ReleaseNoticeCtaState {
  const cost = notice.isPaid && notice.creditCost > 0 ? Math.round(notice.creditCost) : 0;
  const credits = Math.max(0, Math.floor(Number(options.availableCredits) || 0));

  if (options.isAdmin) {
    return {
      mode: 'open_admin',
      label:
        notice.kind === 'test'
          ? 'Open Test'
          : notice.kind === 'module'
            ? 'Open Module'
            : 'Open Case Study',
      cost,
      shortfall: 0,
    };
  }

  if (!notice.isPaid || cost <= 0) {
    return {
      mode: 'open_free',
      label:
        notice.kind === 'test'
          ? 'Open & Start Test'
          : notice.kind === 'module'
            ? 'Open Module'
            : 'Open Case Study',
      cost: 0,
      shortfall: 0,
    };
  }

  if (credits >= cost) {
    return {
      mode: 'purchase_and_open',
      label:
        notice.kind === 'test'
          ? `Unlock & Start (${cost} cr)`
          : notice.kind === 'module'
            ? `Unlock & Open (${cost} cr)`
            : `Unlock & Start Case (${cost} cr)`,
      cost,
      shortfall: 0,
    };
  }

  return {
    mode: 'insufficient_credits',
    label: `Top Up Credits (${cost} cr needed)`,
    cost,
    shortfall: cost - credits,
  };
}

export function enqueueReleaseNotices(
  currentQueue: QueuedReleaseNotice[],
  incoming: Array<{ notice: ReleaseNoticeRecord; source: ReleaseNoticeDeliverySource }>,
): QueuedReleaseNotice[] {
  if (incoming.length === 0) return currentQueue;
  const next = [...currentQueue];
  for (const entry of incoming) {
    const existingIndex = next.findIndex(
      (item) =>
        item.notice.id === entry.notice.id ||
        (item.notice.kind === entry.notice.kind && item.notice.itemId === entry.notice.itemId),
    );
    if (existingIndex >= 0) {
      if (entry.source === 'live' && next[existingIndex].source !== 'live') {
        next[existingIndex] = entry;
      }
      continue;
    }
    if (entry.source === 'live') {
      next.unshift(entry);
    } else {
      next.push(entry);
    }
  }
  return next;
}

export function shouldDisplayReleaseNoticeModal(input: {
  isAuthenticated: boolean;
  pathname: string;
  queueLength: number;
  streakGateLocked: boolean;
}): boolean {
  if (!input.isAuthenticated || input.queueLength <= 0) {
    return false;
  }
  if (
    input.pathname.startsWith('/auth') ||
    input.pathname.startsWith('/payment-callback')
  ) {
    return false;
  }
  if (input.streakGateLocked) {
    return false;
  }
  return true;
}
