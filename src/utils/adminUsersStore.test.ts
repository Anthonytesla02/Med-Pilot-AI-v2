import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UPSTREAM_ADMIN_USERS_STRATEGIES,
  createEmptyAdminUsersStore,
  createEmptyUserActivityStore,
  extractUpstreamUserRecord,
  extractUpstreamUsersCollection,
  isUserDeletedInAdminStore,
  mergeAdminUserDirectory,
  mergeUserActivityBucket,
  normalizeAdminUsersStore,
  normalizeUserActivityStore,
  purgeDeletedUserAcrossStores,
  resolveUserEmailAcrossStores,
  shouldRetryNextAdminUsersStrategy,
  upsertKnownUserRecord,
  validateAdminPasswordReset,
  validateAdminUserPatch,
} from './adminUsersStore.ts';
import { createEmptyCreditLedgerStore } from './creditLedger.ts';
import { hydrateUserTestCompletionsFromHistory, listUserTestCompletions } from './practiceTestsStore.ts';
import { createEmptyReputationBucket } from './reputationSync.ts';
import { createEmptySelarStore } from './selarPayments.ts';
import type { CasePoolStoreState } from './casePoolEngine.ts';

test('validateAdminUserPatch validates roles, credits, points, and rejects invalid inputs', () => {
  const valid = validateAdminUserPatch({
    fullName: 'Ama Mensah',
    schoolName: 'Origin College',
    roles: ['pharmacist', 'student', 'worker_intern'],
    creditAdjustment: { amount: 25, reason: 'Scholarship grant' },
    rareCredits: 8,
    regularCredits: 12,
    currentStreak: 4,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.patch.fullName, 'Ama Mensah');
    assert.deepEqual(valid.patch.roles, ['student', 'worker_intern']);
    assert.equal(valid.patch.creditAdjustmentAmount, 25);
    assert.equal(valid.patch.rareCredits, 8);
  }

  const badRole = validateAdminUserPatch({ roles: ['super_hacker'] });
  assert.equal(badRole.ok, false);

  const badPoints = validateAdminUserPatch({ rareCredits: -5 });
  assert.equal(badPoints.ok, false);

  const badCredits = validateAdminUserPatch({ credits: -1 });
  assert.equal(badCredits.ok, false);
});

test('mergeAdminUserDirectory combines points, modules, tests completed, credits, overrides, and filters deleted users', () => {
  const adminStore = createEmptyAdminUsersStore();
  adminStore.overrides['u-1'] = {
    userId: 'u-1',
    fullName: 'Kwame Boateng Updated',
    schoolName: 'Pharma Trust',
    creditDelta: 15,
    updatedAt: '2026-12-03T00:00:00.000Z',
  };
  adminStore.overrides['u-deleted'] = {
    userId: 'u-deleted',
    email: 'deleted@example.com',
    deleted: true,
    deletedAt: '2026-12-03T00:00:00.000Z',
  };

  let activityStore = createEmptyUserActivityStore();
  activityStore = mergeUserActivityBucket(activityStore, {
    userId: 'u-1',
    email: 'kwame@example.com',
    modules: [
      {
        moduleId: 'mod-1',
        moduleTitle: 'Cardiovascular Pharmacotherapy',
        completedSubtopics: 4,
        subtopicCount: 5,
        completionPercent: 80,
        bestQuizScore: 90,
        quizPassed: true,
      },
    ],
    testsCompleted: [
      {
        testId: 'test-1',
        testTitle: 'A4 Pharmacy Practice',
        attempts: 2,
        bestScore: 88,
        lastScore: 84,
        completedAt: '2026-12-02T14:00:00.000Z',
      },
    ],
  });

  const repStore = {
    'u-1': {
      ...createEmptyReputationBucket(),
      rareCredits: 3,
      regularCredits: 5,
      currentStreak: 2,
      longestStreak: 4,
    },
  };

  const casePool: CasePoolStoreState = {
    pool: [],
    userStates: {
      'u-1': {
        c1: { appearedAt: '2026-12-01T10:00:00.000Z', cycle: 0, unlocked: true, solved: true, attempts: [] },
        c2: { appearedAt: '2026-12-01T10:00:00.000Z', cycle: 0, unlocked: true, solved: false, attempts: [] },
      },
    },
    emailAliases: {},
    lastDailyDropDateKey: null,
    lastDailyDropAt: null,
  };

  const list = mergeAdminUserDirectory({
    upstreamUsers: [
      { id: 'u-1', email: 'kwame@example.com', full_name: 'Kwame', credits: 10, roles: ['student'] },
      { id: 'u-deleted', email: 'deleted@example.com', full_name: 'Old User', credits: 5, roles: ['student'] },
    ],
    adminStore,
    reputationStore: repStore,
    selarStore: createEmptySelarStore(),
    creditLedger: createEmptyCreditLedgerStore(),
    userActivityStore: activityStore,
    casePoolStore: casePool,
  });

  assert.equal(list.length, 1);
  const u = list[0];
  assert.equal(u.id, 'u-1');
  assert.equal(u.full_name, 'Kwame Boateng Updated');
  assert.equal(u.school_name, 'Pharma Trust');
  assert.equal(u.credits, 25); // 10 remote + 15 override
  assert.equal(u.rareCredits, 3);
  assert.equal(u.regularCredits, 5);
  assert.equal(u.reputationScore, 3 * 25 + 5 * 2 + 4 * 15);
  assert.equal(u.modules?.length, 1);
  assert.equal(u.testsCompleted?.length, 1);
  assert.equal(u.testsCompletedCount, 1);
  assert.equal(u.casesSolvedCount, 1);
  assert.equal(u.casesUnlockedCount, 2);
  assert.equal(isUserDeletedInAdminStore(adminStore, 'u-deleted', 'deleted@example.com'), true);
});

test('upsertKnownUserRecord surfaces new signups immediately without pendingConfirmation and never resurrects deleted accounts', () => {
  let adminStore = createEmptyAdminUsersStore();
  adminStore = upsertKnownUserRecord(adminStore, {
    userId: 'u-new',
    email: 'newstudent@example.com',
    fullName: 'Kofi Owusu',
    schoolName: 'KNUST',
    roles: ['student'],
    credits: 10,
    createdAt: '2026-12-04T09:00:00.000Z',
    lastSeenAt: '2026-12-04T09:00:00.000Z',
    pendingConfirmation: false,
  });

  const directory = mergeAdminUserDirectory({
    upstreamUsers: [
      { id: 'u-older', email: 'older@example.com', full_name: 'Older User', created_at: '2026-12-01T00:00:00.000Z' },
    ],
    adminStore,
    reputationStore: {},
    selarStore: createEmptySelarStore(),
    creditLedger: createEmptyCreditLedgerStore(),
    userActivityStore: createEmptyUserActivityStore(),
    casePoolStore: {
      pool: [],
      userStates: {},
      emailAliases: {},
      lastDailyDropDateKey: null,
      lastDailyDropAt: null,
    },
  });

  assert.equal(directory.length, 2);
  assert.equal(directory[0].id, 'u-new');
  assert.equal(directory[0].pendingConfirmation, undefined);
  assert.equal(directory[0].school_name, 'KNUST');
  assert.equal(directory[0].credits, 10);

  adminStore = upsertKnownUserRecord(adminStore, {
    userId: 'u-new',
    email: 'newstudent@example.com',
    pendingConfirmation: false,
    credits: 15,
  });

  const updatedList = mergeAdminUserDirectory({
    upstreamUsers: [],
    adminStore,
    reputationStore: {},
    selarStore: createEmptySelarStore(),
    creditLedger: createEmptyCreditLedgerStore(),
    userActivityStore: createEmptyUserActivityStore(),
    casePoolStore: {
      pool: [],
      userStates: {},
      emailAliases: {},
      lastDailyDropDateKey: null,
      lastDailyDropAt: null,
    },
  });
  assert.equal(updatedList[0].pendingConfirmation, undefined);
  assert.equal(updatedList[0].credits, 15);

  adminStore.overrides['u-new'] = {
    userId: 'u-new',
    email: 'newstudent@example.com',
    deleted: true,
    deletedAt: '2026-12-04T10:00:00.000Z',
  };
  const afterDeletedAttempt = upsertKnownUserRecord(adminStore, {
    userId: 'u-new',
    email: 'newstudent@example.com',
    fullName: 'Should Not Resurrect',
  });
  assert.equal(isUserDeletedInAdminStore(afterDeletedAttempt, 'u-new', 'newstudent@example.com'), true);
});

test('resolveUserEmailAcrossStores locates emails from activity, Selar, or upstream users and purgeDeletedUserAcrossStores wipes every store', () => {
  let adminStore = createEmptyAdminUsersStore();
  adminStore = upsertKnownUserRecord(adminStore, {
    userId: 'u-target',
    email: 'target@example.com',
    fullName: 'Target User',
  });

  let activityStore = createEmptyUserActivityStore();
  activityStore = mergeUserActivityBucket(activityStore, {
    userId: 'u-target',
    email: 'target@example.com',
    testsCompleted: [
      {
        testId: 't-1',
        testTitle: 'Test 1',
        attempts: 1,
        bestScore: 90,
        lastScore: 90,
        completedAt: '2026-12-03T12:00:00.000Z',
      },
    ],
  });

  const selarStore = createEmptySelarStore();
  selarStore.emailAliases['target@example.com'] = 'u-target';
  selarStore.orders['MP-1'] = {
    clientReference: 'MP-1',
    userId: 'u-from-selar',
    userEmail: 'selar-only@example.com',
    customerName: 'Selar Buyer',
    packId: 'pack-basic',
    packCode: 'basic',
    packName: 'Basic',
    credits: 20,
    amountGhs: 20,
    amountPesewas: 2000,
    paidAmountPesewas: 2000,
    currency: 'GHS',
    status: 'paid',
    mode: 'live',
    provider: 'selar',
    selarOrderId: 'SEL-1',
    selarTransactionRef: 'SEL-1',
    receiptNote: null,
    receiptSubmittedAt: null,
    verifiedBy: null,
    failureReason: null,
    creditsAwarded: true,
    creditedAt: '2026-12-02T00:00:00.000Z',
    checkoutUrl: null,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  };

  assert.equal(
    resolveUserEmailAcrossStores({
      userId: 'u-from-selar',
      adminStore,
      userActivityStore: activityStore,
      selarStore,
    }),
    'selar-only@example.com',
  );
  assert.equal(
    resolveUserEmailAcrossStores({
      userId: 'u-upstream-only',
      adminStore,
      userActivityStore: activityStore,
      selarStore,
      upstreamUsers: [{ id: 'u-upstream-only', email: 'upstream@example.com' }],
    }),
    'upstream@example.com',
  );

  const repStore = {
    buckets: {
      'u-target': { ...createEmptyReputationBucket(), rareCredits: 4 },
      'email:target@example.com': { ...createEmptyReputationBucket(), rareCredits: 4 },
      'u-other': { ...createEmptyReputationBucket(), rareCredits: 1 },
    },
    emailAliases: { 'target@example.com': 'u-target', 'other@example.com': 'u-other' },
  };
  const casePool: CasePoolStoreState = {
    pool: [],
    userStates: {
      'u-target': { c1: { appearedAt: '2026-12-01T00:00:00.000Z', cycle: 0, unlocked: true, solved: true, attempts: [] } },
      'email:target@example.com': { c1: { appearedAt: '2026-12-01T00:00:00.000Z', cycle: 0, unlocked: true, solved: true, attempts: [] } },
      'u-other': {},
    },
    emailAliases: { 'target@example.com': 'u-target' },
    lastDailyDropDateKey: null,
    lastDailyDropAt: null,
  };
  const creditLedger = createEmptyCreditLedgerStore();
  creditLedger.spends.push(
    {
      id: 'sp-1',
      userId: 'u-target',
      type: 'chat_message',
      amount: 1,
      description: 'Chat',
      createdAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'sp-2',
      userId: 'u-other',
      type: 'chat_message',
      amount: 1,
      description: 'Chat',
      createdAt: '2026-12-02T00:00:00.000Z',
    },
  );
  creditLedger.emailAliases['target@example.com'] = 'u-target';

  const purged = purgeDeletedUserAcrossStores({
    targetUserId: 'u-target',
    targetEmail: 'target@example.com',
    deletedBy: 'admin@example.com',
    adminStore,
    userActivityStore: activityStore,
    reputationStore: repStore,
    casePoolStore: casePool,
    creditLedger,
    selarStore,
  });

  assert.equal(purged.removedKnownUser, true);
  assert.equal(purged.removedActivity, true);
  assert.equal(purged.removedReputation, true);
  assert.equal(purged.removedCaseStates, true);
  assert.equal(purged.removedCreditSpends, 1);

  assert.equal(purged.adminStore.knownUsers['u-target'], undefined);
  assert.equal(purged.adminStore.overrides['u-target']?.deleted, true);
  assert.equal(purged.adminStore.overrides['email:target@example.com']?.deleted, true);
  assert.equal(purged.userActivityStore.users['u-target'], undefined);
  assert.equal(purged.userActivityStore.emailAliases['target@example.com'], undefined);
  assert.equal(purged.reputationStore.buckets['u-target'], undefined);
  assert.equal(purged.reputationStore.buckets['email:target@example.com'], undefined);
  assert.ok(purged.reputationStore.buckets['u-other']);
  assert.equal(purged.casePoolStore.userStates['u-target'], undefined);
  assert.equal(purged.casePoolStore.userStates['email:target@example.com'], undefined);
  assert.equal(purged.creditLedger.spends.length, 1);
  assert.equal(purged.creditLedger.emailAliases['target@example.com'], undefined);
  assert.equal(purged.selarStore.emailAliases['target@example.com'], undefined);

  const postPurgeDirectory = mergeAdminUserDirectory({
    upstreamUsers: [{ id: 'u-target', email: 'target@example.com', full_name: 'Ghost' }],
    adminStore: purged.adminStore,
    reputationStore: purged.reputationStore.buckets,
    selarStore: purged.selarStore,
    creditLedger: purged.creditLedger,
    userActivityStore: purged.userActivityStore,
    casePoolStore: purged.casePoolStore,
  });
  assert.equal(postPurgeDirectory.some((u) => u.id === 'u-target' || u.email === 'target@example.com'), false);
  assert.equal(postPurgeDirectory.length, 1);
  assert.equal(postPurgeDirectory[0].id, 'u-from-selar');
});

test('normalize stores strip prototype pollution keys safely', () => {
  const adminParsed = normalizeAdminUsersStore(
    JSON.parse('{"overrides":{"__proto__":{"deleted":true}},"knownUsers":{},"emailAliases":{}}'),
  );
  assert.equal(Object.prototype.hasOwnProperty.call(adminParsed.overrides, '__proto__'), false);

  const actParsed = normalizeUserActivityStore(
    JSON.parse('{"users":{"constructor":{"userId":"bad"}},"emailAliases":{}}'),
  );
  assert.equal(Object.prototype.hasOwnProperty.call(actParsed.users, 'constructor'), false);
});

test('extractUpstreamUsersCollection supports users, profiles, items, records, top-level arrays, and nested data envelopes', () => {
  const fromUsers = extractUpstreamUsersCollection({ users: [{ id: '1' }], totalCount: 12 });
  assert.equal(fromUsers.users.length, 1);
  assert.equal(fromUsers.total, 12);

  const fromProfiles = extractUpstreamUsersCollection({ profiles: [{ user_id: '2' }], count: 7 });
  assert.equal(fromProfiles.users.length, 1);
  assert.equal(fromProfiles.total, 7);

  const fromItems = extractUpstreamUsersCollection({ items: [{ uid: '3' }], total: 3 });
  assert.equal(fromItems.users.length, 1);
  assert.equal(fromItems.total, 3);

  const fromRecords = extractUpstreamUsersCollection({ records: [{ id: '4' }] });
  assert.equal(fromRecords.users.length, 1);

  const fromTopArray = extractUpstreamUsersCollection([{ id: '5' }, { id: '6' }]);
  assert.equal(fromTopArray.users.length, 2);

  const fromNestedDataArray = extractUpstreamUsersCollection(undefined, {
    success: true,
    data: [{ id: '7' }],
    total: 1,
  });
  assert.equal(fromNestedDataArray.users.length, 1);
  assert.equal(fromNestedDataArray.total, 1);

  const fromNestedDataUsers = extractUpstreamUsersCollection({
    data: { users: [{ id: '8' }], total_count: 9 },
  });
  assert.equal(fromNestedDataUsers.users.length, 1);
  assert.equal(fromNestedDataUsers.total, 9);
});

test('extractUpstreamUserRecord normalizes nested profile, user_metadata, credit objects, stats, and admin flags', () => {
  const parsed = extractUpstreamUserRecord({
    user_id: 'u-nested-1',
    credits: { available: 18, balance: 20 },
    user_metadata: {
      email: 'Student@Example.com',
      full_name: 'Nana Adjei',
      custom_school_name: 'KNUST Pharmacy',
    },
    last_sign_in_at: '2026-12-04T08:00:00.000Z',
    is_admin: true,
    points: 140,
    streak: 5,
    stats: {
      modulesCompleted: 2,
      testsCompleted: 4,
      casesSolved: 3,
    },
  });

  assert.equal(parsed.id, 'u-nested-1');
  assert.equal(parsed.email, 'student@example.com');
  assert.equal(parsed.fullName, 'Nana Adjei');
  assert.equal(parsed.schoolName, 'KNUST Pharmacy');
  assert.equal(parsed.credits, 18);
  assert.equal(parsed.lastSeenAt, '2026-12-04T08:00:00.000Z');
  assert.deepEqual(parsed.roles, ['admin']);
  assert.equal(parsed.reputationScore, 140);
  assert.equal(parsed.currentStreak, 5);
  assert.equal(parsed.modulesCompletedCount, 2);
  assert.equal(parsed.testsCompletedCount, 4);
  assert.equal(parsed.casesSolvedCount, 3);
});

test('shouldRetryNextAdminUsersStrategy retries validation/server errors but stops on 401/403', () => {
  assert.equal(UPSTREAM_ADMIN_USERS_STRATEGIES.length, 3);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: false, status: 400 }), true);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: false, status: 422 }), true);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: false, status: 500 }), true);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: false, status: 401 }), false);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: false, status: 403 }), false);
  assert.equal(shouldRetryNextAdminUsersStrategy({ ok: true, status: 200 }), false);
});

test('mergeAdminUserDirectory resolves email-aliased activity & cases, ignores email: pseudo-rows, and respects adminOverrideAt', () => {
  const adminStore = createEmptyAdminUsersStore();
  let activityStore = createEmptyUserActivityStore();
  activityStore = mergeUserActivityBucket(activityStore, {
    userId: 'email:alias@example.com',
    email: 'alias@example.com',
    modules: [
      {
        moduleId: 'mod-alias',
        moduleTitle: 'Pharmacotherapy',
        completedSubtopics: 3,
        subtopicCount: 3,
        completionPercent: 100,
        quizPassed: true,
      },
    ],
    testsCompleted: [
      {
        testId: 'test-alias',
        testTitle: 'STG Mock',
        attempts: 1,
        bestScore: 92,
        lastScore: 92,
        completedAt: '2026-12-04T11:00:00.000Z',
      },
    ],
  });

  const casePool: CasePoolStoreState = {
    pool: [],
    userStates: {
      'email:alias@example.com': {
        'case-1': {
          appearedAt: '2026-12-04T10:00:00.000Z',
          cycle: 0,
          unlocked: true,
          solved: true,
          attempts: [],
        },
      },
    },
    emailAliases: {},
    lastDailyDropDateKey: null,
    lastDailyDropAt: null,
  };

  const repStore = {
    'u-override': {
      ...createEmptyReputationBucket(),
      rareCredits: 1,
      regularCredits: 2,
      currentStreak: 1,
      longestStreak: 1,
      adminOverrideAt: '2026-12-04T12:00:00.000Z',
    },
  };

  const directory = mergeAdminUserDirectory({
    upstreamUsers: [
      {
        uid: 'u-alias',
        user_metadata: { email: 'alias@example.com', full_name: 'Alias Learner' },
        credits: { balance: 12 },
      },
      {
        id: 'u-override',
        email: 'override@example.com',
        points: 9999,
        rareCredits: 50,
        currentStreak: 20,
      },
    ],
    adminStore,
    reputationStore: repStore,
    selarStore: createEmptySelarStore(),
    creditLedger: createEmptyCreditLedgerStore(),
    userActivityStore: activityStore,
    casePoolStore: casePool,
  });

  assert.equal(directory.length, 2);
  assert.equal(directory.some((u) => u.id.startsWith('email:')), false);

  const aliasUser = directory.find((u) => u.id === 'u-alias');
  assert.ok(aliasUser);
  assert.equal(aliasUser.credits, 12);
  assert.equal(aliasUser.modulesCompletedCount, 1);
  assert.equal(aliasUser.testsCompletedCount, 1);
  assert.equal(aliasUser.casesSolvedCount, 1);

  const overrideUser = directory.find((u) => u.id === 'u-override');
  assert.ok(overrideUser);
  assert.equal(overrideUser.rareCredits, 1);
  assert.equal(overrideUser.currentStreak, 1);
  assert.equal(overrideUser.reputationScore, 1 * 25 + 2 * 2 + 1 * 15);
});

test('hydrateUserTestCompletionsFromHistory folds remote test history idempotently', () => {
  const uid = 'u-history-test';
  const records = [
    {
      id: 'att-1',
      test_id: 'paper-1',
      user_id: uid,
      score: 72,
      total_questions: 20,
      created_at: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'att-2',
      test_id: 'paper-1',
      user_id: uid,
      score: 86,
      total_questions: 20,
      created_at: '2026-12-02T10:00:00.000Z',
    },
  ];

  hydrateUserTestCompletionsFromHistory(uid, records);
  const first = listUserTestCompletions(uid);
  assert.equal(first['paper-1'].attempts, 2);
  assert.equal(first['paper-1'].bestScore, 86);
  assert.equal(first['paper-1'].lastScore, 86);

  // Calling again with identical remote history must not inflate attempt count
  hydrateUserTestCompletionsFromHistory(uid, records);
  const second = listUserTestCompletions(uid);
  assert.equal(second['paper-1'].attempts, 2);
  assert.equal(second['paper-1'].bestScore, 86);
});

test('Dec 13 admin.users.update validation handles email, null clears, Other school pairing, and creditAdjustment reason rules', () => {
  const fullUpdate = validateAdminUserPatch({
    email: '  Updated.Learner@Example.com  ',
    fullName: 'Abena Boateng',
    displayName: null,
    avatarUrl: 'https://cdn.example.com/avatar.png',
    schoolName: 'Other',
    customSchoolName: 'Kumasi Teaching Pharmacy School',
    leaderboardOptIn: false,
    roles: ['student', 'worker_intern'],
    creditAdjustment: { amount: 15, reason: 'Support grant' },
  });
  assert.equal(fullUpdate.ok, true);
  if (fullUpdate.ok) {
    assert.equal(fullUpdate.patch.email, 'updated.learner@example.com');
    assert.equal(fullUpdate.patch.displayName, null);
    assert.equal(fullUpdate.patch.avatarUrl, 'https://cdn.example.com/avatar.png');
    assert.equal(fullUpdate.patch.schoolName, 'Other');
    assert.equal(fullUpdate.patch.customSchoolName, 'Kumasi Teaching Pharmacy School');
    assert.equal(fullUpdate.patch.leaderboardOptIn, false);
    assert.deepEqual(fullUpdate.patch.roles, ['student', 'worker_intern']);
    assert.equal(fullUpdate.patch.creditAdjustmentAmount, 15);
    assert.equal(fullUpdate.patch.creditReason, 'Support grant');
  }

  // Null clearing for optional strings
  const clearNulls = validateAdminUserPatch({
    displayName: null,
    avatarUrl: null,
    schoolName: null,
    customSchoolName: null,
  });
  assert.equal(clearNulls.ok, true);
  if (clearNulls.ok) {
    assert.equal(clearNulls.patch.displayName, null);
    assert.equal(clearNulls.patch.avatarUrl, null);
    assert.equal(clearNulls.patch.schoolName, null);
    assert.equal(clearNulls.patch.customSchoolName, null);
  }

  // Reject Other school without customSchoolName
  const missingCustomSchool = validateAdminUserPatch({
    schoolName: 'Other',
    customSchoolName: null,
  });
  assert.equal(missingCustomSchool.ok, false);

  // Reject invalid email, bad avatar URL, and short creditAdjustment reason
  assert.equal(validateAdminUserPatch({ email: 'not-an-email' }).ok, false);
  assert.equal(validateAdminUserPatch({ avatarUrl: 'javascript:alert(1)' }).ok, false);
  assert.equal(
    validateAdminUserPatch({ creditAdjustment: { amount: 10, reason: 'ok' } }).ok,
    false,
  );
  assert.equal(
    validateAdminUserPatch({ creditAdjustment: { amount: 0, reason: 'Zero delta' } }).ok,
    false,
  );
  assert.equal(
    validateAdminUserPatch({ creditAdjustment: { amount: 1.5, reason: 'Fractional' } }).ok,
    false,
  );
});

test('mergeAdminUserDirectory respects explicit null clears for display_name, avatar_url, school_name, custom_school_name, and leaderboard_opt_in', () => {
  const adminStore = createEmptyAdminUsersStore();
  adminStore.overrides['u-clear'] = {
    userId: 'u-clear',
    email: 'renamed@example.com',
    displayName: null,
    avatarUrl: null,
    schoolName: null,
    customSchoolName: null,
    leaderboardOptIn: false,
    updatedAt: '2026-12-13T00:00:00.000Z',
  };

  const list = mergeAdminUserDirectory({
    upstreamUsers: [
      {
        id: 'u-clear',
        email: 'old@example.com',
        full_name: 'Kofi Mensah',
        display_name: 'KofiM',
        avatar_url: 'https://example.com/old.png',
        school_name: 'Other',
        custom_school_name: 'Old Custom School',
        leaderboard_opt_in: true,
        roles: ['student'],
        credits: 20,
      },
    ],
    adminStore,
    reputationStore: {},
    selarStore: createEmptySelarStore(),
    creditLedger: createEmptyCreditLedgerStore(),
    userActivityStore: createEmptyUserActivityStore(),
    casePoolStore: {
      pool: [],
      userStates: {},
      emailAliases: {},
      lastDailyDropDateKey: null,
      lastDailyDropAt: null,
    },
  });

  assert.equal(list.length, 1);
  assert.equal(list[0].email, 'renamed@example.com');
  assert.equal(list[0].display_name, null);
  assert.equal(list[0].avatar_url, null);
  assert.equal(list[0].school_name, null);
  assert.equal(list[0].custom_school_name, null);
  assert.equal(list[0].leaderboard_opt_in, false);
});

test('validateAdminPasswordReset enforces 8 to 128 characters', () => {
  assert.equal(validateAdminPasswordReset({ newPassword: 'short' }).ok, false);
  assert.equal(validateAdminPasswordReset({ newPassword: '        ' }).ok, false);
  assert.equal(validateAdminPasswordReset({ newPassword: 'a'.repeat(129) }).ok, false);
  assert.equal(validateAdminPasswordReset({ newPassword: 'ValidPass123!' }).ok, true);
});



