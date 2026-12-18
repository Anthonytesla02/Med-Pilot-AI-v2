import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name'),
  schoolName: text('school_name'),
  roles: jsonb('roles').$type<string[]>().notNull().default(['student']),
  lastSeenAt: timestamp('last_seen_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const modulePricingOverrides = pgTable('module_pricing_overrides', {
  pricingKey: text('pricing_key').primaryKey(),
  moduleId: text('module_id'),
  title: text('title'),
  sourceFileName: text('source_file_name'),
  isPaid: boolean('is_paid').notNull().default(false),
  creditCost: integer('credit_cost').notNull().default(0),
  difficulty: text('difficulty').notNull().default('medium'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const creditLedgerEntries = pgTable(
  'credit_ledger_entries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    entryType: text('entry_type').notNull(),
    amount: integer('amount').notNull(),
    referenceId: text('reference_id'),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('credit_ledger_user_type_ref_idx').on(
      table.userId,
      table.entryType,
      table.referenceId,
    ),
  ],
);

export const creditEmailAliases = pgTable('credit_email_aliases', {
  email: text('email').primaryKey(),
  userId: text('user_id').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userEntitlements = pgTable(
  'user_entitlements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    itemType: text('item_type').notNull(),
    itemId: text('item_id').notNull(),
    itemTitle: text('item_title').notNull(),
    creditsSpent: integer('credits_spent').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    purchasedAt: timestamp('purchased_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_entitlements_user_type_item_idx').on(
      table.userId,
      table.itemType,
      table.itemId,
    ),
  ],
);

export const practiceTestsCatalog = pgTable('practice_tests_catalog', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  sourceFileName: text('source_file_name'),
  difficulty: text('difficulty').notNull().default('medium'),
  isPaid: boolean('is_paid').notNull().default(false),
  creditCost: integer('credit_cost').notNull().default(0),
  isTimed: boolean('is_timed').notNull().default(false),
  timeLimitMinutes: integer('time_limit_minutes'),
  isPublished: boolean('is_published').notNull().default(true),
  questionCount: integer('question_count').notNull().default(0),
  questions: jsonb('questions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const practiceTestAttempts = pgTable('practice_test_attempts', {
  attemptId: text('attempt_id').primaryKey(),
  userId: text('user_id').notNull(),
  testId: text('test_id').notNull(),
  testTitle: text('test_title').notNull(),
  isPaid: boolean('is_paid').notNull().default(false),
  isTimed: boolean('is_timed').notNull().default(false),
  difficulty: text('difficulty').notNull().default('medium'),
  questionCount: integer('question_count').notNull().default(0),
  questions: jsonb('questions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  revealedQuestions: jsonb('revealed_questions')
    .$type<Record<string, { selectedIndex: number; correctIndex: number; isCorrect: boolean }>>()
    .notNull()
    .default({}),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  submittedAt: timestamp('submitted_at'),
  score: integer('score'),
  correctCount: integer('correct_count'),
  timeExpired: boolean('time_expired').notNull().default(false),
  rewardsAwarded: jsonb('rewards_awarded').$type<Record<string, unknown>>(),
});

export const learningModulesCatalog = pgTable('learning_modules_catalog', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  sourceFileName: text('source_file_name'),
  sortOrder: integer('sort_order').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(true),
  difficulty: text('difficulty').notNull().default('medium'),
  isPaid: boolean('is_paid').notNull().default(false),
  creditCost: integer('credit_cost').notNull().default(0),
  preserveVerbatim: boolean('preserve_verbatim').notNull().default(true),
  topicCount: integer('topic_count').notNull().default(0),
  subtopicCount: integer('subtopic_count').notNull().default(0),
  quizQuestionCount: integer('quiz_question_count').notNull().default(0),
  topics: jsonb('topics').$type<Array<Record<string, unknown>>>().notNull().default([]),
  quizQuestions: jsonb('quiz_questions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const moduleSubtopicProgress = pgTable(
  'module_subtopic_progress',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    moduleId: text('module_id').notNull(),
    subtopicId: text('subtopic_id').notNull(),
    completed: boolean('completed').notNull().default(true),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('module_subtopic_user_sub_idx').on(table.userId, table.subtopicId),
  ],
);

export const moduleQuizAttempts = pgTable('module_quiz_attempts', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  moduleId: text('module_id').notNull(),
  score: integer('score').notNull(),
  passed: boolean('passed').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reputationBuckets = pgTable('reputation_buckets', {
  userId: text('user_id').primaryKey(),
  email: text('email'),
  rareCredits: integer('rare_credits').notNull().default(0),
  regularCredits: integer('regular_credits').notNull().default(0),
  currentStreak: integer('current_streak').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastClaimDateKey: text('last_claim_date_key'),
  lastClaimAt: text('last_claim_at'),
  totalCheckIns: integer('total_check_ins').notNull().default(0),
  adminOverrideAt: text('admin_override_at'),
  bucketData: jsonb('bucket_data').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reputationEmailAliases = pgTable('reputation_email_aliases', {
  email: text('email').primaryKey(),
  userId: text('user_id').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const selarOrders = pgTable('selar_orders', {
  clientReference: text('client_reference').primaryKey(),
  userId: text('user_id').notNull(),
  userEmail: text('user_email').notNull().default(''),
  customerName: text('customer_name'),
  packId: text('pack_id').notNull(),
  packCode: text('pack_code').notNull(),
  packName: text('pack_name').notNull(),
  credits: integer('credits').notNull(),
  amountGhs: integer('amount_ghs').notNull(),
  amountPesewas: integer('amount_pesewas').notNull(),
  paidAmountPesewas: integer('paid_amount_pesewas'),
  currency: text('currency').notNull().default('GHS'),
  status: text('status').notNull().default('initiated'),
  mode: text('mode').notNull().default('live'),
  selarOrderId: text('selar_order_id'),
  selarTransactionRef: text('selar_transaction_ref'),
  creditsAwarded: boolean('credits_awarded').notNull().default(false),
  syncedToUpstream: boolean('synced_to_upstream').notNull().default(false),
  orderData: jsonb('order_data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const selarProcessedReceipts = pgTable('selar_processed_receipts', {
  receiptId: text('receipt_id').primaryKey(),
  clientReference: text('client_reference').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminKnownUsers = pgTable('admin_known_users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().default(''),
  userData: jsonb('user_data').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminUserOverrides = pgTable('admin_user_overrides', {
  userId: text('user_id').primaryKey(),
  email: text('email'),
  creditDelta: integer('credit_delta').notNull().default(0),
  deleted: boolean('deleted').notNull().default(false),
  overrideData: jsonb('override_data').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deletedUsers = pgTable('deleted_users', {
  key: text('key').primaryKey(),
  userId: text('user_id'),
  email: text('email'),
  deletedBy: text('deleted_by'),
  deletedAt: text('deleted_at').notNull(),
});

export const userActivityBuckets = pgTable('user_activity_buckets', {
  userId: text('user_id').primaryKey(),
  email: text('email'),
  modules: jsonb('modules').$type<Record<string, unknown>>().notNull().default({}),
  testsCompleted: jsonb('tests_completed').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: text('updated_at').notNull(),
});

export const analyticsEvents = pgTable('analytics_events', {
  id: text('id').primaryKey(),
  event: text('event').notNull(),
  userId: text('user_id').notNull(),
  userEmail: text('user_email'),
  userName: text('user_name'),
  timestamp: text('timestamp').notNull(),
  properties: jsonb('properties').$type<Record<string, unknown>>().notNull().default({}),
});

export const pharmacyCases = pgTable('pharmacy_cases', {
  id: text('id').primaryKey(),
  difficulty: text('difficulty').notNull(),
  topic: text('topic').notNull(),
  title: text('title').notNull(),
  caseData: jsonb('case_data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: text('created_at').notNull(),
});

export const userCaseStates = pgTable(
  'user_case_states',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    caseId: text('case_id').notNull(),
    unlocked: boolean('unlocked').notNull().default(false),
    solved: boolean('solved').notNull().default(false),
    stateData: jsonb('state_data').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_case_states_user_case_idx').on(table.userId, table.caseId)],
);

export const releaseNotices = pgTable('release_notices', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  itemId: text('item_id').notNull(),
  title: text('title').notNull(),
  publishedAt: text('published_at').notNull(),
  noticeData: jsonb('notice_data').$type<Record<string, unknown>>().notNull().default({}),
});

export const releaseNoticeDismissals = pgTable(
  'release_notice_dismissals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    noticeId: text('notice_id').notNull(),
    dismissedAt: text('dismissed_at').notNull(),
  },
  (table) => [uniqueIndex('release_dismissal_user_notice_idx').on(table.userId, table.noticeId)],
);

export const appStoreMeta = pgTable('app_store_meta', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
