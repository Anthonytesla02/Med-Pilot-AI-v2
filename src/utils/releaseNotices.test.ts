import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendReleaseNotice,
  buildReleaseNoticeActionPath,
  createEmptyReleaseNoticeStore,
  enqueueReleaseNotices,
  listPendingReleaseNoticesForUser,
  markReleaseNoticeDismissed,
  normalizeReleaseNoticeStore,
  purgeUserFromReleaseNoticeStore,
  resolveReleaseNoticeCtaState,
  shouldDisplayReleaseNoticeModal,
  type ReleaseNoticeRecord,
} from './releaseNotices';

test('appendReleaseNotice normalizes fields, sets pricing cleanly, and deduplicates within 60s', () => {
  const baseTime = Date.parse('2026-12-15T09:00:00.000Z');
  const store0 = createEmptyReleaseNoticeStore();

  const first = appendReleaseNotice(
    store0,
    {
      kind: 'test',
      itemId: 'test-malaria-01',
      title: 'Acute Malaria Therapeutics Drill',
      difficulty: 'medium',
      questionCount: 15,
      isPaid: true,
      creditCost: 4,
    },
    baseTime,
  );

  assert.equal(first.created, true);
  assert.ok(first.notice);
  assert.equal(first.notice.kind, 'test');
  assert.equal(first.notice.creditCost, 4);
  assert.equal(first.notice.isPaid, true);
  assert.equal(first.store.notices.length, 1);

  // Duplicate publish for same test within 60s should dedupe
  const dup = appendReleaseNotice(
    first.store,
    {
      kind: 'test',
      itemId: 'test-malaria-01',
      title: 'Acute Malaria Therapeutics Drill',
      isPaid: true,
      creditCost: 4,
    },
    baseTime + 25_000,
  );
  assert.equal(dup.created, false);
  assert.equal(dup.store.notices.length, 1);

  // Publishing another module after 70s creates a separate notice ordered newest-first
  const mod = appendReleaseNotice(
    dup.store,
    {
      kind: 'module',
      itemId: 'mod-hypertension-02',
      title: 'Ghana STG Hypertension Management',
      isPaid: false,
      creditCost: 0,
      subtopicCount: 6,
    },
    baseTime + 70_000,
  );
  assert.equal(mod.created, true);
  assert.equal(mod.store.notices.length, 2);
  assert.equal(mod.store.notices[0].itemId, 'mod-hypertension-02');
});

test('listPendingReleaseNoticesForUser isolates per-user dismissals and prunes expired items', () => {
  const nowMs = Date.parse('2026-12-15T12:00:00.000Z');
  let store = createEmptyReleaseNoticeStore();

  const recent = appendReleaseNotice(
    store,
    {
      id: 'rel-recent-case',
      kind: 'case',
      itemId: 'stg-pool-001',
      title: 'Severe Pre-Eclampsia MgSO4 Case',
      caseSource: 'local',
      isPaid: true,
      creditCost: 5,
    },
    nowMs - 2 * 60 * 60 * 1000,
  );
  store = recent.store;

  const old = appendReleaseNotice(
    store,
    {
      id: 'rel-stale-test',
      kind: 'test',
      itemId: 'test-old',
      title: 'Old Expired Test',
      isPaid: false,
    },
    nowMs - 20 * 24 * 60 * 60 * 1000,
  );
  store = old.store;

  const userAPending = listPendingReleaseNoticesForUser(store, 'user-a', { nowMs });
  assert.equal(userAPending.length, 1);
  assert.equal(userAPending[0].id, 'rel-recent-case');

  // Dismissing for user-a hides it for user-a, not user-b
  store = markReleaseNoticeDismissed(store, 'user-a', 'rel-recent-case');
  assert.equal(listPendingReleaseNoticesForUser(store, 'user-a', { nowMs }).length, 0);
  assert.equal(listPendingReleaseNoticesForUser(store, 'user-b', { nowMs }).length, 1);

  // Round-trip store normalization preserves dismissals and drops prototype keys
  const normalized = normalizeReleaseNoticeStore({
    ...store,
    dismissedByUser: {
      ...store.dismissedByUser,
      __proto__: ['bad'],
    },
  });
  assert.equal(listPendingReleaseNoticesForUser(normalized, 'user-a', { nowMs }).length, 0);
  assert.equal(listPendingReleaseNoticesForUser(normalized, 'user-b', { nowMs }).length, 1);

  const purged = purgeUserFromReleaseNoticeStore(normalized, 'user-a');
  assert.equal(purged.removed, true);
  assert.equal(purged.store.dismissedByUser['user-a'], undefined);
});

test('buildReleaseNoticeActionPath generates exact routes for tests, modules, local cases, and shared pool cases', () => {
  const base: ReleaseNoticeRecord = {
    id: 'rel-1',
    kind: 'test',
    itemId: 'abc 123',
    title: 'Sample',
    isPaid: false,
    creditCost: 0,
    publishedAt: '2026-12-15T10:00:00.000Z',
  };

  assert.equal(buildReleaseNoticeActionPath(base), '/mcq-practice?testId=abc%20123');
  assert.equal(
    buildReleaseNoticeActionPath({ ...base, kind: 'module', itemId: 'mod-9' }),
    '/modules?moduleId=mod-9',
  );
  assert.equal(
    buildReleaseNoticeActionPath({ ...base, kind: 'case', itemId: 'stg-pool-5', caseSource: 'local' }),
    '/cases?caseId=stg-pool-5',
  );
  assert.equal(
    buildReleaseNoticeActionPath({
      ...base,
      kind: 'case',
      itemId: 'pool-uuid-7',
      caseSource: 'shared_pool',
    }),
    '/cases?poolCaseId=pool-uuid-7',
  );
});

test('resolveReleaseNoticeCtaState handles free, admin, purchasable, and insufficient credits', () => {
  const paidNotice: ReleaseNoticeRecord = {
    id: 'rel-paid',
    kind: 'module',
    itemId: 'mod-1',
    title: 'Clinical Kinetics',
    isPaid: true,
    creditCost: 6,
    publishedAt: '2026-12-15T10:00:00.000Z',
  };

  const enough = resolveReleaseNoticeCtaState(paidNotice, { availableCredits: 10, isAdmin: false });
  assert.equal(enough.mode, 'purchase_and_open');
  assert.equal(enough.cost, 6);
  assert.equal(enough.shortfall, 0);

  const short = resolveReleaseNoticeCtaState(paidNotice, { availableCredits: 2, isAdmin: false });
  assert.equal(short.mode, 'insufficient_credits');
  assert.equal(short.shortfall, 4);

  const admin = resolveReleaseNoticeCtaState(paidNotice, { availableCredits: 0, isAdmin: true });
  assert.equal(admin.mode, 'open_admin');

  const freeNotice: ReleaseNoticeRecord = {
    ...paidNotice,
    kind: 'test',
    isPaid: false,
    creditCost: 0,
  };
  const free = resolveReleaseNoticeCtaState(freeNotice, { availableCredits: 0, isAdmin: false });
  assert.equal(free.mode, 'open_free');
  assert.equal(free.label, 'Open & Start Test');
});

test('shouldDisplayReleaseNoticeModal waits for daily streak claim before showing offline or live notices', () => {
  assert.equal(
    shouldDisplayReleaseNoticeModal({
      isAuthenticated: true,
      pathname: '/chat',
      queueLength: 1,
      streakGateLocked: true,
    }),
    false,
  );

  // Immediately once streakGateLocked flips false (e.g. after streak claimed), modal shows on any page
  for (const pathname of ['/chat', '/modules', '/cases', '/tests', '/mcq-practice', '/pricing', '/admin']) {
    assert.equal(
      shouldDisplayReleaseNoticeModal({
        isAuthenticated: true,
        pathname,
        queueLength: 1,
        streakGateLocked: false,
      }),
      true,
    );
  }

  // Hidden on /auth or /payment-callback or unauthenticated
  assert.equal(
    shouldDisplayReleaseNoticeModal({
      isAuthenticated: true,
      pathname: '/payment-callback',
      queueLength: 1,
      streakGateLocked: false,
    }),
    false,
  );
  assert.equal(
    shouldDisplayReleaseNoticeModal({
      isAuthenticated: false,
      pathname: '/pricing',
      queueLength: 1,
      streakGateLocked: false,
    }),
    false,
  );
});

test('enqueueReleaseNotices prioritizes live arrivals at front and avoids duplicates', () => {
  const n1: ReleaseNoticeRecord = {
    id: 'rel-offline-1',
    kind: 'test',
    itemId: 't-1',
    title: 'Offline Test',
    isPaid: false,
    creditCost: 0,
    publishedAt: '2026-12-15T08:00:00.000Z',
  };
  const n2: ReleaseNoticeRecord = {
    id: 'rel-live-2',
    kind: 'case',
    itemId: 'c-2',
    title: 'Live Case',
    isPaid: true,
    creditCost: 5,
    caseSource: 'local',
    publishedAt: '2026-12-15T09:00:00.000Z',
  };

  let queue = enqueueReleaseNotices([], [{ notice: n1, source: 'offline' }]);
  queue = enqueueReleaseNotices(queue, [
    { notice: n2, source: 'live' },
    { notice: n1, source: 'live' },
  ]);

  assert.equal(queue.length, 2);
  assert.equal(queue[0].notice.id, 'rel-live-2');
  assert.equal(queue[1].source, 'live');
});
