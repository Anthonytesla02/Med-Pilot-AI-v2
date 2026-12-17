export type PublicRole = 'student' | 'teacher' | 'worker_intern';
export type UserRole = PublicRole | 'admin';

export const SCHOOL_OPTIONS = [
  'Origin College',
  'Pharma Trust',
  'Senes College',
  'Ghana Health Service Training School',
  'Other',
] as const;

export type SchoolOption = (typeof SCHOOL_OPTIONS)[number];

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  expiresIn: number;
}

export interface CreditBalance {
  balance: number;
  held?: number;
  available?: number;
}

export interface CreditTransaction {
  id: string;
  amount: number;
  type: string;
  description?: string;
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  displayName?: string | null;
  role: UserRole;
  roles: string[];
  isAdmin: boolean;
  schoolName: string;
  customSchoolName?: string | null;
  avatarUrl?: string | null;
  leaderboardOptIn?: boolean;
  credits: number;
  creditDetails?: CreditBalance;
  createdAt?: string;
}

export interface CreditPack {
  id: string;
  code: string;
  name: string;
  price: number;
  pricePesewas: number;
  currency: string;
  credits: number;
  isActive?: boolean;
  sortOrder?: number;
}

export interface PricingResponse {
  packs: CreditPack[];
  costs: {
    chatRequest: number;
    caseGeneration: number;
    caseUnlock?: number;
    caseGrading: number;
  };
  creditsExpire: boolean;
  paymentsEnabled: boolean;
}

export interface ProviderKeyCheckResult {
  ok?: boolean;
  valid?: boolean;
  status?: string;
  model?: string;
  error?: string;
  latencyMs?: number;
  [key: string]: unknown;
}

export interface SystemHealthResponse {
  status: string;
  database: string;
  groqConfigured: boolean;
  nvidiaConfigured: boolean;
  paymentsConfigured: boolean;
  chatModel?: string;
  embeddingModel?: string;
  version?: string;
  groqKeyCheck?: ProviderKeyCheckResult | boolean | null;
  nvidiaKeyCheck?: ProviderKeyCheckResult | boolean | null;
}

export interface ChatSourceCitation {
  label?: string;
  chunkId?: string;
  documentTitle?: string;
  edition?: string;
  chapter?: string;
  section?: string;
  subsection?: string;
  pageStart?: number;
  pageEnd?: number;
  excerpt?: string;
  similarity?: number;
  cited?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  citations?: ChatSourceCitation[];
  insufficientEvidence?: boolean;
  isStreaming?: boolean;
}

export interface ChatConversation {
  id: string;
  title: string;
  updated_at?: string;
  created_at?: string;
}

export type CaseDifficulty = 'easy' | 'medium' | 'hard';

export interface ClinicalCaseContent {
  patient?: string;
  presentingComplaint?: string;
  history?: string;
  symptoms?: string[];
  vitalSigns?: string[];
  examinationFindings?: string[];
  investigations?: string[];
  task?: string;
}

export interface ClinicalCaseAttempt {
  id: string;
  diagnosis?: string;
  treatment?: string;
  score?: number;
  diagnosis_correct?: boolean;
  diagnosis_score?: number;
  treatment_score?: number;
  grading?: ClinicalCaseGrading;
  created_at?: string;
}

export interface ClinicalCaseRecord {
  id: string;
  difficulty: CaseDifficulty | string;
  topic: string;
  title: string;
  case: ClinicalCaseContent;
  citations?: ChatSourceCitation[];
  attempts?: ClinicalCaseAttempt[];
  created_at?: string;
  isUnlocked?: boolean;
  isSolved?: boolean;
  unlockCost?: number;
  visibleUntil?: string | null;
  solvedAt?: string | null;
  teaser?: string;
}

export interface ClinicalCaseGrading {
  score: number;
  diagnosisCorrect: boolean;
  diagnosisScore?: number;
  treatmentScore?: number;
  diagnosisFeedback?: string;
  treatmentFeedback?: string;
  studentDiagnosis?: string;
  studentTreatment?: string;
  expectedDiagnosis: string;
  expectedTreatment: string[];
  correctPoints: string[];
  missingPoints: string[];
  corrections: string[];
  explanation: string;
  stgReferences?: ChatSourceCitation[];
}

export interface LearningModuleSummary {
  id: string;
  title: string;
  description: string;
  sourceFileName?: string | null;
  sort_order?: number;
  difficulty?: TestDifficulty;
  isPaid?: boolean;
  creditCost?: number;
  isPurchased?: boolean;
  topicCount?: number;
  completedTopics?: number;
  subtopicCount: number;
  completedSubtopics: number;
  completionPercent: number;
  quizQuestionCount: number;
  bestQuizScore?: number | null;
  quizPassed?: boolean;
}

export interface LearningSubtopic {
  id: string;
  title: string;
  content: string;
  completed: boolean;
}

export interface LearningTopic {
  id: string;
  title: string;
  subtopics: LearningSubtopic[];
}

export interface LearningModuleProgress {
  completedTopics?: number;
  topicCount?: number;
  completedSubtopics: number;
  subtopicCount: number;
  completionPercent: number;
}

export interface LearningModuleDetailResponse {
  module: {
    id: string;
    title: string;
    description: string;
    difficulty?: TestDifficulty;
    isPaid?: boolean;
    creditCost?: number;
    isPurchased?: boolean;
  };
  topics: LearningTopic[];
  progress: LearningModuleProgress;
  quiz: {
    passMark: number;
    attempts: Array<{
      id?: string;
      score: number;
      passed: boolean;
      created_at?: string;
    }>;
  };
}

export interface ModuleQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
}

export interface ModuleQuizResultItem {
  questionId: string;
  correctIndex: number;
  isCorrect: boolean;
  explanation?: string;
}

export interface AdminLearningModule {
  id: string;
  title: string;
  description: string;
  sourceFileName?: string | null;
  sortOrder: number;
  isPublished: boolean;
  difficulty?: TestDifficulty;
  isPaid?: boolean;
  creditCost?: number;
  preserveVerbatim?: boolean;
  topicCount: number;
  subtopicCount: number;
  quizQuestionCount: number;
  createdAt?: string;
  topics: LearningTopic[];
  quizQuestions?: ModuleQuizQuestion[];
}

export interface PaidModulePurchaseRecord {
  moduleId: string;
  moduleTitle: string;
  creditsSpent: number;
  difficulty: TestDifficulty;
  topicCount: number;
  subtopicCount: number;
  purchasedAt: string;
}

export type TestDifficulty = 'easy' | 'medium' | 'hard';

export interface PracticeTestSummary {
  id: string;
  title: string;
  description?: string;
  is_timed?: boolean;
  time_limit_minutes?: number | null;
  difficulty?: TestDifficulty;
  isPaid?: boolean;
  creditCost?: number;
  isPurchased?: boolean;
  questionCount: number;
  attempts?: number;
  bestScore?: number | null;
  isCompleted?: boolean;
  completedAt?: string | null;
  lastScore?: number | null;
}

export interface PracticeTestQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number | null;
  explanation?: string;
}

export interface PracticeTestAttemptStart {
  attemptId: string;
  test?: PracticeTestSummary;
  startedAt: string;
  expiresAt?: string | null;
  questions: PracticeTestQuestion[];
}

export type EarnedCurrencyType = 'clinical_merit' | 'study_mark';

export interface TestCompletionRewardSummary {
  earnedCurrency: EarnedCurrencyType | 'none';
  earnedCurrencyLabel: string;
  earnedAmount: number;
  reputationDelta: number;
  newReputationScore: number;
  newRareBalance: number;
  newRegularBalance: number;
  reason: string;
}

export interface PracticeTestSubmitResponse {
  total: number;
  correct: number;
  score: number;
  timeTakenSeconds?: number;
  timeExpired?: boolean;
  rewardsEarned?: TestCompletionRewardSummary;
  results: Array<{
    questionId: string;
    correctIndex: number;
    isCorrect: boolean;
    explanation?: string;
  }>;
}

export interface TestHistoryRecord {
  id: string;
  user_id?: string | null;
  test_id?: string;
  test_title?: string;
  title?: string;
  score: number;
  total?: number;
  correct?: number;
  time_expired?: boolean;
  created_at: string;
}

export interface AdminPracticeTestQuestion {
  id: string;
  questionNumber?: number;
  question: string;
  options: string[];
  correctIndex: number | null;
  explanation?: string;
}

export interface AdminPracticeTest {
  id: string;
  title: string;
  description: string;
  sourceFileName?: string | null;
  difficulty: TestDifficulty;
  isPaid: boolean;
  creditCost: number;
  isTimed: boolean;
  timeLimitMinutes: number | null;
  isPublished: boolean;
  questionCount: number;
  createdAt: string;
  updatedAt?: string;
  isSeeded?: boolean;
  questions: AdminPracticeTestQuestion[];
}

export interface PaidTestPurchaseRecord {
  testId: string;
  testTitle: string;
  creditsSpent: number;
  difficulty: TestDifficulty;
  questionCount: number;
  purchasedAt: string;
}

export interface StreakCheckInLocation {
  source: 'gps' | 'timezone_fallback';
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  timezone: string;
  locationLabel: string;
  capturedAtIso: string;
  localDateKey: string;
  localTimeLabel: string;
}

export interface DailyStreakState {
  currentStreak: number;
  longestStreak: number;
  lastClaimDateKey: string | null;
  lastClaimAt: string | null;
  lastLocation: StreakCheckInLocation | null;
  claimedToday: boolean;
  totalCheckIns: number;
  recentCheckIns: StreakCheckInLocation[];
}

export interface ReputationLedgerEntry {
  id: string;
  currency: EarnedCurrencyType;
  amount: number;
  reputationDelta: number;
  source:
    | 'daily_streak'
    | 'streak_milestone'
    | 'paid_test_completion'
    | 'paid_test_mastery'
    | 'free_test_completion';
  description: string;
  createdAt: string;
}

export interface ReputationSummary {
  rareCredits: number;
  regularCredits: number;
  reputationScore: number;
  reputationTier: string;
  nextTierLabel: string | null;
  nextTierMinScore: number | null;
  streak: DailyStreakState;
  ledger: ReputationLedgerEntry[];
}

export interface DrugCategorySummary {
  name: string;
  drugCount: number;
  available: boolean;
}

export interface DrugQuizQuestion {
  drugId: string;
  brandName: string;
  prompt: string;
  options: string[];
}

export interface DrugQuizResultItem {
  drugId: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface ProfileAnalyticsResponse {
  chat?: { conversations?: number; messages?: number };
  cases?: { generated?: number; graded?: number; avgScore?: number };
  tests?: { attempts?: number; avgScore?: number };
  learning?: { modulesCompleted?: number; subtopicsCompleted?: number };
  drugPractice?: { attempts?: number; avgScore?: number };
  credits?: CreditBalance;
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  school?: string;
  points: number;
  reputationScore?: number;
  rareCredits?: number;
  regularCredits?: number;
  streakDays?: number;
  reputationTier?: string;
  isCurrentUser?: boolean;
}

export interface FeedbackItem {
  id: string;
  category: string;
  subject?: string;
  message: string;
  status?: string;
  admin_reply?: string | null;
  created_at: string;
}

export type SelarPaymentMode = 'test' | 'live';

export type SelarPaymentStatus =
  | 'initiated'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface SelarPaymentOrder {
  clientReference: string;
  userId: string;
  userEmail: string;
  customerName?: string | null;
  packId: string;
  packCode: string;
  packName: string;
  credits: number;
  amountGhs: number;
  amountPesewas: number;
  paidAmountPesewas?: number | null;
  currency: string;
  status: SelarPaymentStatus;
  mode: SelarPaymentMode;
  provider: 'selar';
  selarOrderId?: string | null;
  selarTransactionRef?: string | null;
  receiptNote?: string | null;
  receiptSubmittedAt?: string | null;
  verifiedBy?: string | null;
  failureReason?: string | null;
  creditsAwarded: boolean;
  creditedAt?: string | null;
  syncedToUpstream?: boolean;
  upstreamSyncedAt?: string | null;
  checkoutUrl?: string | null;
  fallbackCheckoutUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SelarConfigResponse {
  provider: 'selar';
  mode: SelarPaymentMode;
  liveConfigured: boolean;
  webhookSecretConfigured: boolean;
  missingRequirements: string[];
  packs: CreditPack[];
  costs: PricingResponse['costs'];
  supportedChannels: string[];
  configuredPackLinks: {
    basic: boolean;
    standard: boolean;
    premium: boolean;
  };
}

export interface SelarInitializeResponse {
  reference: string;
  clientReference: string;
  authorizationUrl: string;
  checkoutUrl: string;
  fallbackCheckoutUrl?: string | null;
  mode: SelarPaymentMode;
  reusedExisting?: boolean;
  order: SelarPaymentOrder;
}

export interface SelarOrdersResponse {
  orders: SelarPaymentOrder[];
  verifiedPurchasedCredits: number;
  totalVerifiedSelarCredits?: number;
  unsyncedPurchasedCredits?: number;
  syncedCount?: number;
  mode: SelarPaymentMode;
  liveConfigured: boolean;
  webhookSecretConfigured?: boolean;
}

export interface AdminSelarOrdersResponse {
  orders: SelarPaymentOrder[];
  pendingCount: number;
  paidCount: number;
  totalRevenueGhs: number;
  mode: SelarPaymentMode;
  liveConfigured: boolean;
  webhookSecretConfigured: boolean;
}

export interface PaymentVerificationResult {
  creditsAdded: number;
  alreadyCredited?: boolean;
  credits: CreditBalance;
  status?: SelarPaymentStatus | string;
  provider?: 'selar';
  webhookSecretConfigured?: boolean;
  message?: string;
  order?: SelarPaymentOrder;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  edition?: string;
  published_year?: number;
  source_name?: string;
  status: string;
  is_active?: boolean;
  is_archived?: boolean;
  total_pages?: number;
  pages_extracted?: number;
  chunk_count?: number;
  embedded_count?: number;
  created_at?: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  documentId: string;
  chunkIndex?: number;
  chapter?: string | null;
  section?: string | null;
  subsection?: string | null;
  pageStart?: number | null;
  pageEnd?: number | null;
  content: string;
  isActive: boolean;
  tokenCount?: number | null;
  hasEmbedding?: boolean;
}

export type TestGenerationMode = 'topic' | 'mixed';

export interface AdminGenerationTopic {
  name: string;
  weight: number;
}

export interface AdminGenerationTopicsResponse {
  topics: AdminGenerationTopic[];
  model?: string;
  generationModes?: TestGenerationMode[];
  maxMixedTopics?: number;
}

export interface AdminGenerationResultSummary {
  poolCaseId?: string;
  testId?: string;
  title?: string;
  topic?: string;
  topics?: string[];
  generationMode?: TestGenerationMode | string;
  questionCount?: number;
  creditCost?: number;
}

export interface AdminGenerationProgressEvent {
  jobId: string;
  stage: string;
  topic?: string;
  topics?: string[];
  generationMode?: TestGenerationMode | string;
  characters?: number;
}

export interface AdminGenerationCompleteEvent {
  jobId: string;
  status: string;
  result: AdminGenerationResultSummary;
}

export interface AdminGenerationErrorEvent {
  jobId?: string;
  status?: string;
  code?: string;
  message: string;
}

export interface AdminGenerationJob {
  id: string;
  action: 'admin.cases.generate' | 'admin.tests.generate' | string;
  status: 'generating' | 'completed' | 'failed' | 'unknown' | string;
  idempotencyKey?: string;
  difficulty?: string;
  generationMode?: TestGenerationMode | string;
  topic?: string;
  topics?: string[];
  result?: AdminGenerationResultSummary | null;
  error?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCasePoolItem extends ClinicalCaseRecord {
  poolCaseId: string;
  isPublished: boolean;
  expectedDiagnosis?: string;
  expectedTreatment?: string[];
  stgReferences?: ChatSourceCitation[];
}

export interface LearnerCasePoolSummary {
  poolCaseId: string;
  caseId?: string | null;
  difficulty: string;
  topic: string;
  title: string;
  teaser?: string;
  presentingComplaint?: string;
  alreadyStarted: boolean;
  createdAt?: string;
}

export interface AdminDrugRecord {
  id: string;
  brand_name: string;
  active_ingredient: string;
  drug_category: string;
  description?: string | null;
  review_status: 'pending' | 'approved' | 'rejected' | string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AdminSettingRecord {
  key: string;
  value: unknown;
  description?: string;
  updated_at?: string;
}

export interface AdminCreditPackUpsertPayload {
  id?: string;
  code: string;
  name: string;
  pricePesewas: number;
  credits: number;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminAuditLogEntry {
  id: string;
  adminUserId?: string;
  adminEmail?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminAiUsageEntry {
  id: string;
  userId?: string;
  userEmail?: string;
  action: string;
  model?: string;
  provider?: string;
  creditsCharged?: number;
  tokensUsed?: number;
  status?: string;
  latencyMs?: number;
  created_at: string;
}

export interface AdminDashboardResponse {
  users?: { total?: number };
  knowledge?: { activeDocument?: string | null; totalChunks?: number };
  aiUsage?: { totalRequests?: number };
  [key: string]: unknown;
}

export interface AdminUserModuleProgress {
  moduleId: string;
  moduleTitle: string;
  completedSubtopics: number;
  subtopicCount: number;
  completionPercent: number;
  bestQuizScore?: number | null;
  quizAttemptsCount?: number;
  quizPassed?: boolean;
  isPurchased?: boolean;
  updatedAt?: string;
}

export interface AdminUserTestProgress {
  testId: string;
  testTitle: string;
  attempts: number;
  bestScore: number;
  lastScore: number;
  passed?: boolean;
  difficulty?: TestDifficulty | string;
  completedAt: string;
  isPurchased?: boolean;
}

export interface AdminCaseGradingItem {
  id: string;
  caseId: string;
  caseTitle: string;
  topic: string;
  difficulty: string;
  score: number;
  diagnosisScore: number;
  treatmentScore: number;
  diagnosisCorrect: boolean;
  passed: boolean;
  studentDiagnosis: string;
  expectedDiagnosis: string;
  studentTreatment: string;
  expectedTreatment: string[];
  explanation: string;
  timestamp: string;
}

export interface AdminTestAttemptDetail {
  attemptId: string;
  testId: string;
  testTitle: string;
  difficulty: string;
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  timeTakenSeconds?: number;
  timestamp: string;
}

export interface AdminModuleQuizAttemptDetail {
  id: string;
  moduleId: string;
  moduleTitle: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  attemptNumber?: number;
  timestamp: string;
}

export interface AdminDrugQuizAttemptDetail {
  id: string;
  category: string;
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  timestamp: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  full_name?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  school_name?: string | null;
  custom_school_name?: string | null;
  leaderboard_opt_in?: boolean;
  role?: string;
  roles?: string[];
  credits?: number;
  creditsSpent?: number;
  created_at?: string;
  updated_at?: string;
  lastSeenAt?: string;
  pendingConfirmation?: boolean;
  reputationScore?: number;
  rareCredits?: number;
  regularCredits?: number;
  currentStreak?: number;
  longestStreak?: number;
  reputationTier?: string;
  verifiedPurchasedCredits?: number;
  casesTriedCount?: number;
  casesSolvedCount?: number;
  casesUnlockedCount?: number;
  casesPassedCount?: number;
  casesAvgScore?: number | null;
  modulesStartedCount?: number;
  modulesCompletedCount?: number;
  modulesQuizTriedCount?: number;
  modulesQuizPassedCount?: number;
  testsTriedCount?: number;
  testsCompletedCount?: number;
  testsPassedCount?: number;
  testsAvgScore?: number | null;
  drugQuizzesCount?: number;
  drugQuizzesPassedCount?: number;
  drugQuizAvgScore?: number | null;
  modules?: AdminUserModuleProgress[];
  testsCompleted?: AdminUserTestProgress[];
  caseGradings?: AdminCaseGradingItem[];
  testAttempts?: AdminTestAttemptDetail[];
  moduleQuizAttempts?: AdminModuleQuizAttemptDetail[];
  drugQuizHistory?: AdminDrugQuizAttemptDetail[];
}

export interface AdminUserAnalyticsDetail {
  userId: string;
  email: string;
  fullName: string;
  displayName: string;
  schoolName: string;
  roles: string[];
  creditsRemaining: number;
  creditsSpent: number;
  verifiedPurchasedCredits: number;
  reputationScore: number;
  reputationTier: string;
  currentStreak: number;
  longestStreak: number;
  lastActiveAt: string | null;
  cases: {
    triedCount: number;
    unlockedCount: number;
    solvedCount: number;
    passedCount: number;
    failedCount: number;
    attemptsCount: number;
    avgScore: number | null;
    avgDiagnosisScore: number | null;
    avgTreatmentScore: number | null;
    gradings: AdminCaseGradingItem[];
  };
  tests: {
    triedCount: number;
    completedCount: number;
    passedCount: number;
    failedCount: number;
    attemptsCount: number;
    avgScore: number | null;
    bestScore: number | null;
    summaries: AdminUserTestProgress[];
    attemptHistory: AdminTestAttemptDetail[];
  };
  modules: {
    startedCount: number;
    completedCount: number;
    lessonsCompletedCount: number;
    quizTriedCount: number;
    quizPassedCount: number;
    quizFailedCount: number;
    avgCompletionPercent: number | null;
    avgQuizScore: number | null;
    progress: AdminUserModuleProgress[];
    quizAttempts: AdminModuleQuizAttemptDetail[];
  };
  drugs: {
    attemptsCount: number;
    passedCount: number;
    failedCount: number;
    avgScore: number | null;
    bestScore: number | null;
    history: AdminDrugQuizAttemptDetail[];
  };
}

export interface AdminRecentGradingEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  schoolName: string;
  kind: 'case' | 'test' | 'module_quiz' | 'drug_quiz';
  title: string;
  topicOrCategory: string;
  score: number;
  diagnosisScore?: number;
  treatmentScore?: number;
  passed: boolean;
  summaryText: string;
  timestamp: string;
}

export interface AdminConditionPerformance {
  topic: string;
  attempts: number;
  passedCount: number;
  passRate: number;
  avgScore: number;
  avgDiagnosisScore: number;
  avgTreatmentScore: number;
}

export interface AdminDailyActivityPoint {
  dateKey: string;
  label: string;
  testsCompleted: number;
  casesGraded: number;
  moduleLessons: number;
  drugQuizzes: number;
  totalEvents: number;
}

export interface PostHogEventStreamItem {
  id: string;
  event: string;
  distinctId: string;
  userName?: string;
  userEmail?: string;
  timestamp: string;
  properties: Record<string, unknown>;
}

export interface PostHogAdminSummary {
  captureConfigured: boolean;
  queryConfigured: boolean;
  captureHost: string;
  apiHost: string;
  projectId: string | null;
  capturedSinceBoot: number;
  failedSinceBoot: number;
  lastCaptureAt: string | null;
  lastCaptureError: string | null;
  queriedAt: string | null;
  queriedTotalEvents30d: number | null;
  queriedUniqueUsers30d: number | null;
  queriedEventBreakdown: Array<{ event: string; count: number }>;
  queriedRecentEvents: PostHogEventStreamItem[];
  hydratedEventsCount: number;
  queryError: string | null;
  localMirroredTotal: number;
  localEventBreakdown: Array<{ event: string; count: number }>;
  localRecentEvents: PostHogEventStreamItem[];
}

export interface PostHogVerificationResult {
  verifiedAt: string;
  captureConfigured: boolean;
  queryConfigured: boolean;
  captureHost: string;
  apiHost: string;
  projectIdSet: boolean;
  captureOk: boolean;
  captureError: string | null;
  queryOk: boolean;
  queryError: string | null;
  totalEvents30d: number | null;
  uniqueUsers30d: number | null;
  testEventSent: boolean;
}

export interface AdminComprehensiveAnalyticsResponse {
  generatedAt: string;
  overview: {
    totalUsers: number;
    activeLearners: number;
    activeLearners7d: number;
    cases: {
      totalPoolCount: number;
      triedCount: number;
      unlockedCount: number;
      solvedCount: number;
      passedCount: number;
      failedCount: number;
      attemptsCount: number;
      avgScore: number | null;
      avgDiagnosisScore: number | null;
      avgTreatmentScore: number | null;
      passRate: number | null;
    };
    tests: {
      triedCount: number;
      completedCount: number;
      passedCount: number;
      failedCount: number;
      attemptsCount: number;
      uniqueUsersCompleted: number;
      avgScore: number | null;
      passRate: number | null;
    };
    modules: {
      startedCount: number;
      completedCount: number;
      quizTriedCount: number;
      quizPassedCount: number;
      quizFailedCount: number;
      lessonsCompletedCount: number;
      avgCompletionPercent: number | null;
      avgQuizScore: number | null;
      quizPassRate: number | null;
    };
    drugs: {
      quizzesCount: number;
      passedCount: number;
      failedCount: number;
      avgScore: number | null;
      passRate: number | null;
      uniqueUsersCount: number;
    };
    credits: {
      totalRemaining: number;
      totalServerSpent: number;
      totalSelarVerifiedPurchased: number;
      totalRevenueGhs: number;
    };
  };
  users: AdminUserAnalyticsDetail[];
  recentGradings: AdminRecentGradingEntry[];
  dailyActivitySeries: AdminDailyActivityPoint[];
  conditionPerformance: AdminConditionPerformance[];
  posthog: PostHogAdminSummary;
}

export interface AdminUserUpdatePayload {
  userId: string;
  email?: string;
  fullName?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  schoolName?: string | null;
  customSchoolName?: string | null;
  leaderboardOptIn?: boolean;
  roles?: string[];
  credits?: number;
  creditAdjustment?: { amount: number; reason: string };
  rareCredits?: number;
  regularCredits?: number;
  currentStreak?: number;
  longestStreak?: number;
  pointsReason?: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  requestId: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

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

