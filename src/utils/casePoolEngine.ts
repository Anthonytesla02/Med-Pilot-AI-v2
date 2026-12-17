import type {
  CaseDifficulty,
  ChatSourceCitation,
  ClinicalCaseAttempt,
  ClinicalCaseContent,
  ClinicalCaseRecord,
} from '../types/medpilot';

export const CASE_UNLOCK_CREDIT_COST = 5;
export const CHAT_MESSAGE_CREDIT_COST = 1;
export const CASE_UNSOLVED_VISIBLE_MS = 24 * 60 * 60 * 1000;
export const MIN_REAPPEAR_COOLDOWN_MS = 4 * 60 * 60 * 1000;
export const MAX_REAPPEAR_COOLDOWN_MS = 16 * 60 * 60 * 1000;
export const DAILY_DROP_HOUR_UTC = 10;

export interface StoredPharmacyAnswerKey {
  expectedDiagnosis: string;
  expectedDisposition: string;
  expectedTreatment: string[];
  keyReasoningPoints: string[];
}

export interface PoolCaseEntry {
  id: string;
  difficulty: CaseDifficulty;
  topic: string;
  title: string;
  conditionKey?: string | null;
  conditionStars?: number | null;
  case: ClinicalCaseContent;
  citations?: ChatSourceCitation[];
  created_at: string;
  releasedAt: string;
  createdBy: 'system' | 'daily_drop' | 'admin';
  createdByUserId?: string | null;
  answerKey: StoredPharmacyAnswerKey;
}

export interface UserCaseVisibilityState {
  appearedAt: string;
  cycle: number;
  drawn?: boolean;
  drawnAt?: string | null;
  disappearedAt?: string | null;
  reappearAt?: string | null;
  unlocked: boolean;
  unlockedAt?: string | null;
  solved: boolean;
  solvedAt?: string | null;
  attempts: ClinicalCaseAttempt[];
}

export interface CasePoolStoreState {
  pool: PoolCaseEntry[];
  userStates: Record<string, Record<string, UserCaseVisibilityState>>;
  emailAliases: Record<string, string>;
  lastDailyDropDateKey: string | null;
  lastDailyDropAt: string | null;
}

export interface DailyDropScheduleInfo {
  dateKey: string;
  latestDropAtIso: string;
  nextDropAtIso: string;
  isAfterTodayDrop: boolean;
}

export function normalizeCaseDifficultyValue(raw?: unknown): CaseDifficulty {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'easy' || clean === 'hard') return clean;
  }
  return 'medium';
}

/**
 * Computes the latest 10:00 AM GMT (Africa/Accra) daily drop window and the next 10:00 AM drop.
 */
export function getLatestDailyDropBoundary(nowInput: Date | number = new Date()): DailyDropScheduleInfo {
  const nowMs = typeof nowInput === 'number' ? nowInput : nowInput.getTime();
  const now = new Date(nowMs);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();

  const todayDropMs = Date.UTC(year, month, day, DAILY_DROP_HOUR_UTC, 0, 0, 0);
  const isAfterTodayDrop = nowMs >= todayDropMs;

  const latestDropDate = new Date(
    isAfterTodayDrop
      ? todayDropMs
      : Date.UTC(year, month, day - 1, DAILY_DROP_HOUR_UTC, 0, 0, 0),
  );
  const nextDropDate = new Date(
    isAfterTodayDrop
      ? Date.UTC(year, month, day + 1, DAILY_DROP_HOUR_UTC, 0, 0, 0)
      : todayDropMs,
  );

  const dateKey = latestDropDate.toISOString().slice(0, 10);
  return {
    dateKey,
    latestDropAtIso: latestDropDate.toISOString(),
    nextDropAtIso: nextDropDate.toISOString(),
    isAfterTodayDrop,
  };
}

/**
 * Deterministic per-user, per-case, per-cycle cooldown in [4h, 16h] so unsolved
 * cases disappear after 24h and reappear at varied times.
 */
export function computeDeterministicCooldownMs(
  userKey: string,
  caseId: string,
  cycle: number,
): number {
  const input = `${userKey}:${caseId}:${cycle}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) / 4294967295;
  const span = MAX_REAPPEAR_COOLDOWN_MS - MIN_REAPPEAR_COOLDOWN_MS;
  // Round to whole minutes for clean display & scheduling
  const offsetMinutes = Math.floor((normalized * span) / 60000);
  return MIN_REAPPEAR_COOLDOWN_MS + offsetMinutes * 60000;
}

export interface EvaluatedCaseVisibility {
  visible: boolean;
  updatedState: UserCaseVisibilityState;
  visibleUntilIso: string | null;
  reappearAtIso: string | null;
  stateChanged: boolean;
}

export function evaluateUserCaseVisibility(params: {
  userKey: string;
  caseId: string;
  releasedAtIso: string;
  state?: UserCaseVisibilityState;
  nowMs?: number;
}): EvaluatedCaseVisibility {
  const nowMs = params.nowMs ?? Date.now();
  const releasedMsRaw = Date.parse(params.releasedAtIso);
  const releasedMs = Number.isFinite(releasedMsRaw) ? releasedMsRaw : nowMs;

  if (params.state?.solved) {
    return {
      visible: true,
      updatedState: params.state,
      visibleUntilIso: null,
      reappearAtIso: null,
      stateChanged: false,
    };
  }

  let stateChanged = !params.state;
  const parsedAppeared = params.state?.appearedAt ? Date.parse(params.state.appearedAt) : NaN;
  let appearedAtMs = Number.isFinite(parsedAppeared)
    ? parsedAppeared
    : Math.max(releasedMs, nowMs);
  let cycle = Math.max(0, Math.floor(params.state?.cycle ?? 0));

  for (let step = 0; step < 500; step += 1) {
    const visibleUntilMs = appearedAtMs + CASE_UNSOLVED_VISIBLE_MS;
    if (nowMs < visibleUntilMs) {
      const updatedState: UserCaseVisibilityState = {
        appearedAt: new Date(appearedAtMs).toISOString(),
        cycle,
        disappearedAt: null,
        reappearAt: null,
        unlocked: Boolean(params.state?.unlocked),
        unlockedAt: params.state?.unlockedAt ?? null,
        solved: false,
        solvedAt: null,
        attempts: Array.isArray(params.state?.attempts) ? params.state!.attempts : [],
      };
      return {
        visible: true,
        updatedState,
        visibleUntilIso: new Date(visibleUntilMs).toISOString(),
        reappearAtIso: null,
        stateChanged:
          stateChanged ||
          updatedState.appearedAt !== params.state?.appearedAt ||
          updatedState.cycle !== params.state?.cycle ||
          Boolean(params.state?.reappearAt),
      };
    }

    const cooldownMs = computeDeterministicCooldownMs(params.userKey, params.caseId, cycle);
    const reappearAtMs = visibleUntilMs + cooldownMs;
    if (nowMs < reappearAtMs) {
      const updatedState: UserCaseVisibilityState = {
        appearedAt: new Date(appearedAtMs).toISOString(),
        cycle,
        disappearedAt: new Date(visibleUntilMs).toISOString(),
        reappearAt: new Date(reappearAtMs).toISOString(),
        unlocked: Boolean(params.state?.unlocked),
        unlockedAt: params.state?.unlockedAt ?? null,
        solved: false,
        solvedAt: null,
        attempts: Array.isArray(params.state?.attempts) ? params.state!.attempts : [],
      };
      return {
        visible: false,
        updatedState,
        visibleUntilIso: null,
        reappearAtIso: new Date(reappearAtMs).toISOString(),
        stateChanged:
          stateChanged ||
          updatedState.reappearAt !== params.state?.reappearAt ||
          updatedState.cycle !== params.state?.cycle,
      };
    }

    // Reappeared — start new 24h cycle from reappearAtMs
    appearedAtMs = reappearAtMs;
    cycle += 1;
    stateChanged = true;
  }

  // Fallback for far-future timestamps (> 1.5 years ahead)
  const fallbackState: UserCaseVisibilityState = {
    appearedAt: new Date(nowMs).toISOString(),
    cycle: cycle + 1,
    disappearedAt: null,
    reappearAt: null,
    unlocked: Boolean(params.state?.unlocked),
    unlockedAt: params.state?.unlockedAt ?? null,
    solved: false,
    solvedAt: null,
    attempts: Array.isArray(params.state?.attempts) ? params.state!.attempts : [],
  };
  return {
    visible: true,
    updatedState: fallbackState,
    visibleUntilIso: new Date(nowMs + CASE_UNSOLVED_VISIBLE_MS).toISOString(),
    reappearAtIso: null,
    stateChanged: true,
  };
}

export function shuffleCasesRandomly<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

export function searchAvailablePoolCases(
  entries: readonly PoolCaseEntry[],
  query: {
    difficulty?: 'all' | CaseDifficulty;
    topic?: string;
  },
  rng: () => number = Math.random,
): PoolCaseEntry[] {
  const diffFilter = query.difficulty && query.difficulty !== 'all' ? query.difficulty : null;
  const tokens = (query.topic || '')
    .toLowerCase()
    .split(/[\s,;:/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const matched = entries.filter((entry) => {
    if (diffFilter && normalizeCaseDifficultyValue(entry.difficulty) !== diffFilter) {
      return false;
    }
    if (tokens.length === 0) return true;

    const haystack = [
      entry.topic,
      entry.title,
      entry.case?.patient,
      entry.case?.presentingComplaint,
      entry.case?.history,
      ...(entry.case?.symptoms ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return tokens.some((tok) => haystack.includes(tok));
  });

  return shuffleCasesRandomly(matched, rng);
}

export function hasUserDrawnCase(state?: UserCaseVisibilityState | null): boolean {
  if (!state) return false;
  return Boolean(
    state.drawn ||
      state.unlocked ||
      state.solved ||
      (Array.isArray(state.attempts) && state.attempts.length > 0),
  );
}

export interface UserPoolStats {
  totalPoolCount: number;
  solvedCount: number;
  remainingUnsolvedCount: number;
  allPoolCasesSolved: boolean;
}

export function computeUserPoolStats(
  pool: readonly PoolCaseEntry[],
  userStateMap: Record<string, UserCaseVisibilityState> = {},
): UserPoolStats {
  const totalPoolCount = pool.length;
  let solvedCount = 0;
  for (let i = 0; i < totalPoolCount; i += 1) {
    if (userStateMap[pool[i].id]?.solved) {
      solvedCount += 1;
    }
  }
  const remainingUnsolvedCount = Math.max(0, totalPoolCount - solvedCount);
  return {
    totalPoolCount,
    solvedCount,
    remainingUnsolvedCount,
    allPoolCasesSolved: totalPoolCount > 0 && remainingUnsolvedCount === 0,
  };
}

function matchesTopicTokens(entry: PoolCaseEntry, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = [
    entry.topic,
    entry.title,
    entry.case?.patient,
    entry.case?.presentingComplaint,
    entry.case?.history,
    ...(entry.case?.symptoms ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.some((tok) => haystack.includes(tok));
}

export type PickRandomUnsolvedOutcome =
  | {
      status: 'found';
      entry: PoolCaseEntry;
      stats: UserPoolStats;
      nextDailyDropAt: string;
    }
  | {
      status: 'exhausted';
      entry: null;
      stats: UserPoolStats;
      nextDailyDropAt: string;
    }
  | {
      status: 'topic_no_match';
      entry: null;
      stats: UserPoolStats;
      nextDailyDropAt: string;
    };

/**
 * Randomly selects an entry from the admin/pool catalog using O(1) swap-and-pop
 * without replacement, checks whether the user has already solved it, and repeats
 * until an unsolved case is found (preferring cases not yet drawn by this user).
 * Guaranteed O(N) worst-case, O(1) expected with zero duplicate probes.
 */
export function pickRandomUnsolvedCaseFromPool(params: {
  pool: readonly PoolCaseEntry[];
  userStateMap?: Record<string, UserCaseVisibilityState>;
  topic?: string;
  rng?: () => number;
  now?: Date;
}): PickRandomUnsolvedOutcome {
  const pool = params.pool;
  const userStateMap = params.userStateMap ?? {};
  const rng = params.rng ?? Math.random;
  const nextDailyDropAt = getLatestDailyDropBoundary(params.now ?? new Date()).nextDropAtIso;
  const stats = computeUserPoolStats(pool, userStateMap);

  if (pool.length === 0 || stats.allPoolCasesSolved) {
    return {
      status: 'exhausted',
      entry: null,
      stats,
      nextDailyDropAt,
    };
  }

  const tokens = (params.topic || '')
    .toLowerCase()
    .split(/[\s,;:/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // Build mutable candidate index pool once: O(N)
  const remainingIndices: number[] = new Array(pool.length);
  for (let i = 0; i < pool.length; i += 1) {
    remainingIndices[i] = i;
  }

  let fallbackDrawnUnsolved: PoolCaseEntry | null = null;

  while (remainingIndices.length > 0) {
    const pickPos = Math.floor(rng() * remainingIndices.length);
    const chosenIndex = remainingIndices[pickPos];
    // Swap-with-last and pop in O(1) so each case is inspected at most once
    const lastIndex = remainingIndices[remainingIndices.length - 1];
    remainingIndices[pickPos] = lastIndex;
    remainingIndices.pop();

    const candidate = pool[chosenIndex];
    const state = userStateMap[candidate.id];

    // Check if the user has already solved this case study
    if (state?.solved) {
      continue;
    }

    // Apply optional keyword filter only if user supplied search tokens
    if (tokens.length > 0 && !matchesTopicTokens(candidate, tokens)) {
      continue;
    }

    // Prefer an unsolved case the user has not drawn yet; otherwise fall back to drawn-unsolved
    if (!hasUserDrawnCase(state)) {
      return {
        status: 'found',
        entry: candidate,
        stats,
        nextDailyDropAt,
      };
    }

    if (!fallbackDrawnUnsolved) {
      fallbackDrawnUnsolved = candidate;
    }
  }

  if (fallbackDrawnUnsolved) {
    return {
      status: 'found',
      entry: fallbackDrawnUnsolved,
      stats,
      nextDailyDropAt,
    };
  }

  if (tokens.length > 0 && !stats.allPoolCasesSolved) {
    return {
      status: 'topic_no_match',
      entry: null,
      stats,
      nextDailyDropAt,
    };
  }

  return {
    status: 'exhausted',
    entry: null,
    stats,
    nextDailyDropAt,
  };
}

export function sanitizePoolCaseForUser(
  entry: PoolCaseEntry,
  opts: {
    unlocked: boolean;
    solved: boolean;
    isAdmin: boolean;
    attempts: ClinicalCaseAttempt[];
    visibleUntilIso?: string | null;
    solvedAtIso?: string | null;
  },
): ClinicalCaseRecord {
  const canInspectDetails = opts.unlocked || opts.isAdmin;

  if (!canInspectDetails) {
    return {
      id: entry.id,
      difficulty: entry.difficulty,
      topic: entry.topic || 'Community Pharmacy',
      title: 'Locked Pharmacy Case Study',
      case: {},
      citations: [],
      attempts: [],
      created_at: entry.releasedAt || entry.created_at,
      isUnlocked: false,
      isSolved: false,
      unlockCost: CASE_UNLOCK_CREDIT_COST,
      visibleUntil: opts.visibleUntilIso ?? null,
      teaser: `Ghana community pharmacy ${entry.difficulty} case · Unlock for ${CASE_UNLOCK_CREDIT_COST} credits to view patient presentation and submit STG grading.`,
    };
  }

  const revealDiagnosis = opts.solved || opts.isAdmin;
  return {
    id: entry.id,
    difficulty: entry.difficulty,
    topic: entry.topic,
    title: revealDiagnosis ? entry.title : 'Blind Clinical Case Vignette',
    case: entry.case,
    citations: revealDiagnosis ? entry.citations ?? [] : [],
    attempts: opts.attempts,
    created_at: entry.releasedAt || entry.created_at,
    isUnlocked: true,
    isSolved: opts.solved,
    unlockCost: CASE_UNLOCK_CREDIT_COST,
    visibleUntil: opts.visibleUntilIso ?? null,
    solvedAt: opts.solvedAtIso ?? null,
  };
}

export function buildSeededPoolCases(baseTimestampIso = '2026-12-01T10:00:00.000Z'): PoolCaseEntry[] {
  return [
    {
      id: 'rx-case-seed-malaria-rdt',
      difficulty: 'easy',
      topic: 'Malaria Triage & GHS RDT Policy',
      title: 'Fever Requesting Antimalarial Without RDT',
      case: {
        patient: '26-year-old male trader walking into a community pharmacy in Kumasi',
        presentingComplaint:
          'Asking to buy "strong malaria tablets" (artemether-lumefantrine) for a 2-day fever, headache, and body aches.',
        history:
          'Started feeling feverish and fatigued two evenings ago after working in the market. Took paracetamol 1g twice yesterday with temporary relief. No vomiting, no confusion, no dark urine, no recent RDT test done. No known drug allergies.',
        symptoms: ['Intermittent fever for 2 days', 'Generalized body aches', 'Mild frontal headache'],
        vitalSigns: ['Axillary temperature: 38.2°C', 'BP: 118/74 mmHg', 'Pulse: 88 bpm'],
        examinationFindings: [
          'Alert and oriented, speaking comfortably at the counter',
          'No pallor, no jaundice, no neck stiffness',
        ],
        investigations: ['Malaria RDT: Not yet performed (available at pharmacy counter)'],
        task: 'State your working impression/differential and outline your pharmacy management, RDT requirement, STG regimen if positive, and counseling plan.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Infections and Infestations',
          section: 'Uncomplicated Malaria & GHS Test-Treat-Track Policy',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Suspected uncomplicated malaria (requires confirmatory Malaria RDT before dispensing ACT)',
        expectedDisposition: 'Perform point-of-care Malaria RDT at counter; dispense weight-based ACT only if positive, or investigate alternative fever causes / refer if negative or red flags appear.',
        expectedTreatment: [
          'Perform a Malaria Rapid Diagnostic Test (RDT) before dispensing any antimalarial per GHS guidelines.',
          'If RDT is positive: dispense Artemether-Lumefantrine 20/120 mg (adult weight >=35 kg: 4 tablets at 0h, 8h, 24h, 36h, 48h, 60h with fatty food/milk).',
          'Continue paracetamol 1g every 6–8 hours PRN (max 4g/day) for fever/headache.',
          'Counsel on completing the full 3-day ACT course and returning/visiting a clinic immediately if danger signs develop.',
        ],
        keyReasoningPoints: [
          'Never dispense presumptive ACTs without testing (GHS 3T: Test, Treat, Track).',
          'Confirm absence of severe malaria danger signs before community management.',
        ],
      },
    },
    {
      id: 'rx-case-seed-ors-zinc',
      difficulty: 'easy',
      topic: 'Paediatric Acute Diarrhoea',
      title: 'Paediatric Acute Watery Diarrhoea (ORS + Zinc)',
      case: {
        patient: '3-year-old boy (14 kg) brought to the counter by his mother',
        presentingComplaint:
          'Mother asks for "something fast to stop running stomach" (loperamide or flagship antibiotic syrup) for her child.',
        history:
          'Child has passed 4 loose watery stools over the past 18 hours without blood or mucus. Has vomited once, still drinking water eagerly and playing between episodes. Passing urine normally. No fever.',
        symptoms: ['4 watery stools in 18 hours', '1 episode of vomiting', 'Thirsty but drinking well'],
        vitalSigns: ['Temperature: 37.1°C', 'Child alert and active'],
        examinationFindings: [
          'Moist oral mucosa, normal tears when crying',
          'Skin pinch returns immediately (<1 second)',
        ],
        investigations: [],
        task: 'Identify the assessment and explain your pharmacist management plan (what to dispense, what to avoid, and caregiver counseling).',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Gastrointestinal Disorders',
          section: 'Acute Diarrhoea in Children',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Acute watery diarrhoea in a child without severe dehydration',
        expectedDisposition: 'Manage at home with Low-Osmolarity ORS and Zinc tablets; refuse loperamide and unnecessary antibiotics.',
        expectedTreatment: [
          'Do NOT dispense loperamide/diphenoxylate or routine antibiotics (contraindicated in young children and unnecessary for non-bloody viral diarrhoea).',
          'Dispense Low-Osmolarity ORS sachets: give ~100 mL after each loose stool.',
          'Dispense Zinc sulphate dispersible tablets 20 mg once daily for 10–14 days (for child >=6 months).',
          'Advise continued feeding/breastfeeding and urgent clinic referral if bloody stools, persistent vomiting, sunken eyes, lethargy, or inability to drink occur.',
        ],
        keyReasoningPoints: [
          'Anti-motility agents are unsafe in children under 5.',
          'Zinc shortens diarrhoea duration and reduces recurrence.',
        ],
      },
    },
    {
      id: 'rx-case-seed-tinea-steroid',
      difficulty: 'easy',
      topic: 'Dermatology & Topical Steroid Misuse',
      title: 'Tinea Corporis Masked by Triple-Action Cream',
      case: {
        patient: '22-year-old university student at the pharmacy counter',
        presentingComplaint:
          'Requests another tube of "triple action" (betamethasone + clotrimazole + gentamicin) cream for a spreading itchy rash.',
        history:
          'Started as a small circular itchy patch on the forearm 3 weeks ago. Used triple-action cream twice daily — itching calmed initially, but the patch has now grown wider with less distinct borders and satellite pustules. No systemic fever.',
        symptoms: ['Pruritic annular rash expanding on forearm', 'Recurrence whenever cream is stopped'],
        vitalSigns: [],
        examinationFindings: [
          '4 cm erythematous plaque with a faint scaly active border and central clearing on right forearm',
        ],
        investigations: [],
        task: 'Provide your working impression and counsel the student on appropriate OTC antifungal management.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Skin Diseases',
          section: 'Fungal Skin Infections (Tinea)',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Tinea corporis / tinea incognito aggravated by potent topical corticosteroid combination',
        expectedDisposition: 'Stop combination steroid cream immediately; switch to plain topical antifungal monotherapy.',
        expectedTreatment: [
          'Explain why triple-action steroid creams worsen superficial fungal infections (suppress local skin immunity -> tinea incognito).',
          'Dispense plain topical antifungal cream (Clotrimazole 1% or Miconazole 2% or Terbinafine 1% cream) applied twice daily.',
          'Counsel to apply 2 cm beyond the rash edge and continue for 1–2 weeks AFTER visible clearing (total 2–4 weeks).',
          'Advise keeping skin dry, avoiding sharing towels, and referring if widespread or scalp/nail involvement is present.',
        ],
        keyReasoningPoints: [
          'Steroid-antifungal combinations mask erythema while allowing dermatophytes to spread.',
        ],
      },
    },
    {
      id: 'rx-case-seed-nsaid-gi-bleed',
      difficulty: 'medium',
      topic: 'OTC Safety & Red-Flag Referral',
      title: 'NSAID-Induced Upper GI Bleed Red Flag',
      case: {
        patient: '48-year-old carpenter walking into the pharmacy',
        presentingComplaint:
          'Asking for a "stronger stomach ulcer medicine" (omeprazole + extra antacid suspension) because his stomach burning has worsened.',
        history:
          'Has been taking over-the-counter diclofenac 50 mg twice or thrice daily for chronic knee pain for the past 5 weeks. Over the last 3 days he noticed severe epigastric pain, dizziness on standing, and black tarry foul-smelling stools this morning.',
        symptoms: ['Worsening epigastric burning pain', 'Black tarry stools (melena) for 1 day', 'Lightheadedness on standing'],
        vitalSigns: ['BP (seated): 102/66 mmHg', 'Pulse: 106 bpm'],
        examinationFindings: ['Mildly pale conjunctivae, appears fatigued'],
        investigations: [],
        task: 'State your working impression and urgent pharmacy triage, safety, and referral plan.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Gastrointestinal Disorders',
          section: 'Peptic Ulcer Disease & Upper GI Bleeding',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Suspected NSAID-induced peptic ulcer complicated by upper gastrointestinal bleeding (melena)',
        expectedDisposition: 'URGENT same-day hospital / emergency medical referral — do NOT manage solely with OTC antacids/PPIs.',
        expectedTreatment: [
          'Stop diclofenac and all NSAIDs immediately.',
          'Do NOT delay care by dispensing OTC antacids/PPIs alone — arrange urgent same-day medical/hospital evaluation (emergency signs: melena, tachycardia, mild hypotension, pallor).',
          'Document NSAID exposure and counsel patient/family not to resume diclofenac or ibuprofen.',
        ],
        keyReasoningPoints: [
          'Black tarry stools + tachycardia/dizziness while on chronic NSAIDs = GI hemorrhage red flag requiring urgent referral.',
        ],
      },
    },
    {
      id: 'rx-case-seed-lisinopril-cough',
      difficulty: 'medium',
      topic: 'Chronic Disease Medication Triage',
      title: 'ACE-Inhibitor Induced Dry Cough',
      case: {
        patient: '54-year-old female teacher at the counter',
        presentingComplaint:
          'Requests a cough suppressant (dextromethorphan/codeine syrup) for an irritating dry cough lasting 6 weeks.',
        history:
          'Started lisinopril 10 mg daily and bendroflumethiazide 2.5 mg daily 2 months ago after a hypertension diagnosis at the polyclinic. Has already tried two bottles of herbal and OTC cough mixtures with no relief. Cough is non-productive, tickly, worse at night, and not accompanied by fever, chest pain, weight loss, or leg/facial swelling.',
        symptoms: ['Persistent dry hacking cough for 6 weeks', 'No sputum, fever, night sweats, or hemoptysis'],
        vitalSigns: ['Pharmacy BP check: 132/82 mmHg', 'Temperature: 36.7°C'],
        examinationFindings: ['Normal voice, no lip/tongue swelling, comfortable breathing at rest'],
        investigations: [],
        task: 'Determine the most likely cause of the cough and outline your pharmacist intervention and referral advice.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Cardiovascular Disorders',
          section: 'Hypertension — Adverse Effects of ACE Inhibitors',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'ACE-inhibitor (lisinopril) induced dry cough (bradykinin-mediated ADR)',
        expectedDisposition: 'Advise against repeated OTC cough suppressants; refer back to prescriber for switch to an ARB (e.g., losartan) without stopping antihypertensive abruptly on her own.',
        expectedTreatment: [
          'Explain that dry tickly cough is a classic adverse effect of lisinopril caused by bradykinin accumulation, which will not respond to cough syrups.',
          'Avoid selling sedating/codeine cough syrups.',
          'Refer to her prescribing clinic/physician to switch lisinopril to an Angiotensin Receptor Blocker (ARB) such as losartan, while continuing current BP meds until review unless angioedema develops.',
          'Counsel on angioedema warning signs (lip/tongue/throat swelling -> emergency care immediately).',
        ],
        keyReasoningPoints: [
          'Recognizing drug-induced ADR prevents unnecessary OTC spending and improves hypertension adherence.',
        ],
      },
    },
    {
      id: 'rx-case-seed-asthma-saba',
      difficulty: 'medium',
      topic: 'Respiratory Care & Inhaler Stewardship',
      title: 'Uncontrolled Asthma with Salbutamol Over-Reliance',
      case: {
        patient: '29-year-old seamstress presenting a crumpled inhaler canister',
        presentingComplaint:
          'Asks to buy two more salbutamol pressurized metered-dose inhalers (pMDIs) without a prescription.',
        history:
          'Diagnosed with asthma 4 years ago. States she uses her blue inhaler 4–5 times most days and wakes up wheezing 3 nights per week. Stopped using her brown preventive inhaler (beclomethasone) 6 months ago because "it didn’t give instant relief". Demonstrates rapid forceful inhalation before pressing canister.',
        symptoms: ['Daily wheeze and chest tightness', 'Nocturnal awakenings 3 nights/week', 'Using >1 salbutamol canister per month'],
        vitalSigns: ['Alert, speaking in full sentences at counter'],
        examinationFindings: ['Observed poor inhaler actuation-inhalation coordination'],
        investigations: [],
        task: 'Provide your assessment of her asthma control and a structured pharmacist intervention & referral plan.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Respiratory System Disorders',
          section: 'Bronchial Asthma in Adults',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Poorly controlled persistent asthma due to SABA over-reliance and ICS non-adherence + poor inhaler technique',
        expectedDisposition: 'Refer for prescriber asthma review & step-up ICS-containing controller therapy; verify inhaler technique + spacer use.',
        expectedTreatment: [
          'Explain that needing reliever >2 times/week or waking at night indicates poorly controlled asthma and airway inflammation.',
          'Counsel on restarting/adhering to an Inhaled Corticosteroid (ICS) preventer (e.g., beclomethasone or ICS-formoterol per review) and rinsing mouth after ICS doses.',
          'Demonstrate slow deep inhalation technique and recommend a valved holding chamber (spacer).',
          'Do not normalize selling multiple SABA canisters without medical review; advise clinic review within days (or emergency if severe breathlessness/inability to speak sentences).',
        ],
        keyReasoningPoints: [
          'SABA-only reliance increases severe exacerbation risk.',
        ],
      },
    },
    {
      id: 'rx-case-seed-warfarin-ddi',
      difficulty: 'hard',
      topic: 'High-Alert Drug-Drug Interactions',
      title: 'Warfarin + OTC Ibuprofen / Metronidazole Bleeding Risk',
      case: {
        patient: '61-year-old man holding a dental clinic note and asking for pain/tooth infection relief',
        presentingComplaint:
          'Asks for OTC ibuprofen 400 mg tablets and metronidazole 400 mg for a painful molar swelling over 2 days.',
        history:
          'Takes warfarin 5 mg daily for atrial fibrillation/mechanical valve prophylaxis, plus atorvastatin 20 mg and bisoprolol 5 mg. Last INR check was 4 weeks ago. No active bleeding currently, mild left cheek gum tenderness, afebrile.',
        symptoms: ['Localized molar toothache for 2 days', 'Mild gum tenderness'],
        vitalSigns: ['BP: 126/78 mmHg', 'Pulse: 74 bpm irregular', 'Temp: 37.0°C'],
        examinationFindings: ['No facial cellulitis spread, no trismus, no epistaxis or gum hemorrhage'],
        investigations: [],
        task: 'Identify all high-risk drug interactions and outline safe pain control, Act 857 antibiotic boundaries, and dental/INR follow-up.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed) & Act 857',
          chapter: 'Cardiovascular / Oral Conditions',
          section: 'Oral Anticoagulant Drug Interactions',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Severe warfarin drug-interaction hazard (NSAID GI bleeding + metronidazole CYP2C9 inhibition) in dental pain',
        expectedDisposition: 'Refuse OTC ibuprofen and unprescribed metronidazole; recommend paracetamol short-term + urgent dentist & anticoagulation clinic coordination.',
        expectedTreatment: [
          'Refuse ibuprofen/NSAIDs: additive antiplatelet effect + gastric mucosal injury severely increases life-threatening hemorrhage on warfarin.',
          'Do NOT sell metronidazole OTC (Prescription-Only Medicine under Ghana Act 857 AND potent CYP2C9 inhibitor that spikes INR/warfarin toxicity).',
          'Recommend paracetamol 500 mg–1 g every 6–8 hours (max 4 g/day, shortest duration) as safer temporary analgesia.',
          'Refer promptly to dentist and prescribing doctor (if an antibiotic is truly indicated, prescriber must select safest regimen and arrange early INR monitoring).',
        ],
        keyReasoningPoints: [
          'Both NSAIDs and metronidazole carry dangerous bleeding risks with warfarin.',
        ],
      },
    },
    {
      id: 'rx-case-seed-red-eye',
      difficulty: 'hard',
      topic: 'Ophthalmic Triage & Glaucoma Red Flags',
      title: 'Painful Unilateral Red Eye (Acute Angle-Closure Glaucoma)',
      case: {
        patient: '58-year-old woman escorted into the pharmacy by her daughter',
        presentingComplaint:
          'Asking for antibiotic or "clear eye" drops for sudden right eye redness and pain that started 4 hours ago.',
        history:
          'Severe throbbing right eye pain radiating to her forehead, accompanied by blurred vision, rainbow halos around shop lights, and one episode of nausea/vomiting. No eye trauma or chemical splash. Wears reading glasses (+2.50 hyperopia).',
        symptoms: [
          'Sudden severe unilateral eye pain',
          'Blurred vision with coloured halos around lights',
          'Nausea and 1 episode of vomiting',
        ],
        vitalSigns: ['BP: 148/88 mmHg'],
        examinationFindings: [
          'Marked right conjunctival injection',
          'Right cornea appears hazy with a mid-dilated poorly reactive pupil compared to left eye',
        ],
        investigations: [],
        task: 'State your working impression, explain what drops MUST be avoided, and give immediate disposition instructions.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Eye Disorders',
          section: 'Acute Red Eye & Glaucoma Emergency Referral',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Suspected acute angle-closure glaucoma (ophthalmic emergency)',
        expectedDisposition: 'EMERGENCY immediate referral to hospital eye unit / ophthalmology today to prevent permanent blindness; dispense NO OTC eye drops.',
        expectedTreatment: [
          'Do NOT sell OTC chloramphenicol, steroid eye drops, or decongestant/mydriatic drops (steroids/decongestants worsen pressure and delay sight-saving treatment).',
          'Counsel daughter and patient that this is a sight-threatening emergency and arrange immediate transport to the nearest hospital emergency / eye clinic.',
          'Highlight red flags: severe eye pain + halos + blurred vision + nausea + mid-dilated pupil.',
        ],
        keyReasoningPoints: [
          'Differentiate benign conjunctivitis from vision-threatening acute glaucoma/keratitis.',
        ],
      },
    },
    {
      id: 'rx-case-seed-gout-ckd',
      difficulty: 'medium',
      topic: 'Gout Flare & Renal Analgesic Triage',
      title: 'Acute Gout Flare Requesting OTC NSAIDs in CKD Stage 3',
      case: {
        patient: '57-year-old commercial driver arriving in slippers at the pharmacy counter',
        presentingComplaint:
          'Requests strong diclofenac 75 mg tablets or intramuscular pain injection for sudden excruciating swelling of his right big toe.',
        history:
          'Woke up at 3:00 AM with throbbing pain, warmth, and bright erythema of the right first metatarsophalangeal joint. Has stage 3 chronic kidney disease (eGFR 39 mL/min/1.73m2) and hypertension managed on amlodipine 10 mg daily plus losartan 50 mg daily. Already takes no urate-lowering therapy.',
        symptoms: [
          'Sudden severe nocturnal right great toe pain and swelling',
          'Warm erythematous joint tender even to bedsheet touch',
        ],
        vitalSigns: ['BP: 142/86 mmHg', 'Temperature: 37.3°C', 'Pulse: 84 bpm'],
        examinationFindings: [
          'Hot, erythematous, swollen right 1st MTP joint; no open skin abrasion or laceration',
        ],
        investigations: ['Recent clinic lab card shows eGFR 39 mL/min/1.73m2'],
        task: 'State your working impression, explain why OTC/oral NSAIDs must be avoided here, and outline safe anti-inflammatory management and follow-up.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Musculoskeletal Disorders',
          section: 'Acute Gout & Analgesic Contraindications in CKD',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Acute gouty arthritis flare in a patient with stage 3 chronic kidney disease',
        expectedDisposition: 'Avoid NSAIDs (diclofenac/ibuprofen) completely due to CKD + losartan AKI risk; refer for prescriber short-course oral corticosteroid (prednisolone) or renally adjusted low-dose colchicine and future urate evaluation.',
        expectedTreatment: [
          'Refuse diclofenac, ibuprofen, and other NSAIDs — combining NSAIDs with losartan in CKD stage 3 risks acute kidney injury and fluid retention.',
          'Recommend clinician-prescribed short course of oral prednisolone (e.g., 30–35 mg daily for 5 days, preferred in eGFR 39) or carefully renally adjusted low-dose colchicine if started early.',
          'Do NOT initiate allopurinol abruptly during an acute flare at the counter; arrange post-flare serum urate follow-up.',
          'Advise joint elevation, ice pack application, hydration, and limiting alcohol/organ meats.',
        ],
        keyReasoningPoints: [
          'Protect renal perfusion in CKD stage 3 by refusing NSAIDs and avoiding triple-whammy-style renal injury.',
        ],
      },
    },
    {
      id: 'rx-case-seed-pregnancy-uti',
      difficulty: 'medium',
      topic: 'Antenatal Urinary Symptoms & Prescribing Boundaries',
      title: 'First-Trimester Dysuria & OTC Antibiotic Request',
      case: {
        patient: '27-year-old woman in her 10th week of pregnancy at the counter',
        presentingComplaint:
          'Asks to buy 3 days of ciprofloxacin or co-trimoxazole tablets for burning urination that started yesterday.',
        history:
          'Reports dysuria and urinary frequency since yesterday morning. No flank pain, no rigors, no fever, no vomiting, and no vaginal bleeding or contractions. Taking only daily folic acid 5 mg and multivitamins.',
        symptoms: ['Painful urination (dysuria)', 'Increased urinary frequency without fever or flank pain'],
        vitalSigns: ['Temperature: 36.8°C', 'BP: 112/70 mmHg', 'Pulse: 80 bpm'],
        examinationFindings: ['Comfortable, non-toxic appearance, no costovertebral angle tenderness'],
        investigations: [],
        task: 'Provide your assessment, explain Act 857 and pregnancy safety reasons for refusing requested drugs, and outline safe next steps.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed) & Act 857',
          chapter: 'Obstetric & Gynaecological Conditions / Urinary Infections',
          section: 'UTI in Pregnancy',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Suspected acute uncomplicated urinary tract infection (cystitis) in first-trimester pregnancy',
        expectedDisposition: 'Refuse non-prescription ciprofloxacin and co-trimoxazole; refer same day to antenatal clinic/physician for urine dipstick/culture and safe pregnancy-compatible beta-lactam prescription.',
        expectedTreatment: [
          'Do NOT dispense ciprofloxacin (fluoroquinolones avoided in pregnancy due to fetal cartilage arthropathy concerns) or co-trimoxazole (trimethoprim is a folate antagonist carrying first-trimester neural tube defect risk).',
          'Explain that antibiotics are Prescription-Only Medicines under Ghana Act 857 and UTI in pregnancy requires urine testing/culture to prevent ascending pyelonephritis.',
          'Refer promptly to antenatal/medical prescriber for safe first-trimester options (e.g., cephalexin or amoxicillin-clavulanate/amoxicillin per susceptibility for 7 days).',
          'Advise hydration, completing the prescribed course, and returning immediately if fever, back/flank pain, or nausea develops.',
        ],
        keyReasoningPoints: [
          'Avoid folate-antagonist trimethoprim in trimester 1 and fluoroquinolones throughout pregnancy.',
        ],
      },
    },
    {
      id: 'rx-case-seed-diabetes-hypo',
      difficulty: 'medium',
      topic: 'Diabetes Medication Safety & Hypoglycemia',
      title: 'Recurrent Afternoon Shakes on Glibenclamide in Elderly Patient',
      case: {
        patient: '69-year-old retired seamstress accompanied by her son',
        presentingComplaint:
          'Son asks for glucose vitamin syrup because his mother keeps feeling sweaty, shaky, and dizzy around 4:00 PM every afternoon.',
        history:
          'Diagnosed with type 2 diabetes 9 years ago. Takes glibenclamide 10 mg every morning and metformin 500 mg twice daily, plus mild hydrochlorothiazide 25 mg daily. Over the past 3 weeks her appetite decreased after dental extractions so she skips lunch some days. Checked glucometer yesterday during an episode: 2.7 mmol/L.',
        symptoms: [
          'Afternoon diaphoresis, palpitations, and hand tremor around 4:00 PM',
          'Recorded capillary glucose 2.7 mmol/L during yesterday episode',
          'Poor afternoon food intake after dental pain',
        ],
        vitalSigns: ['BP: 134/78 mmHg', 'Pulse: 88 bpm', 'Random pharmacy fingerstick now: 4.1 mmol/L'],
        examinationFindings: ['Alert, slightly frail elderly woman; normal speech today'],
        investigations: ['Yesterday symptom capillary glucose: 2.7 mmol/L'],
        task: 'Identify the primary drug-related problem, outline immediate Rule-of-15 hypoglycemia education, and give prescriber optimization advice.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Endocrine & Metabolic Disorders',
          section: 'Type 2 Diabetes & Hypoglycemia Management',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Recurrent sulfonylurea (glibenclamide)-induced hypoglycemia worsened by reduced oral intake and advanced age',
        expectedDisposition: 'Educate on Rule-of-15 fast carbohydrate rescue and refer promptly to her diabetes clinician to discontinue/reduce long-acting glibenclamide (switch to safer alternative such as gliclazide/DPP-4i or lower-risk regimen).',
        expectedTreatment: [
          'Identify long-acting glibenclamide (active renal metabolites, long half-life) combined with skipped lunches as the cause of severe recurrent afternoon hypoglycemia in an older adult.',
          'Teach Rule of 15: take 15–20 g fast-acting glucose (e.g., 3–4 glucose tablets or 150 mL fruit juice/sugar water) at symptoms/glucose <3.9 mmol/L, recheck after 15 minutes, then eat a small snack.',
          'Refer promptly to prescriber to stop/replace glibenclamide (or adjust regimen) and review renal function; counsel never to take glibenclamide when fasting/unable to eat.',
        ],
        keyReasoningPoints: [
          'Glibenclamide carries high prolonged hypoglycemia risk in older adults with irregular meals.',
        ],
      },
    },
    {
      id: 'rx-case-seed-paed-fever-dosing',
      difficulty: 'medium',
      topic: 'Paediatric Antipyretic Dosing & Suppository Safety',
      title: 'Mismeasured Infant Antipyretic Dose at Community Counter',
      case: {
        patient: '18-month-old girl (weight 11 kg) brought in by her father',
        presentingComplaint:
          'Father asks for adult diclofenac 50 mg tablets to quarter or paracetamol drops because his daughter\'s earache fever returns after giving "half a teaspoon" of paracetamol syrup.',
        history:
          'Child has had mild fever and right ear tugging for 24 hours after a runny nose. Alert, feeding breastmilk and porridge well, passing wet diapers normally. Father shows an uncalibrated household teaspoon and a bottle of standard paracetamol 120 mg/5 mL suspension.',
        symptoms: ['Right ear tugging and fussiness for 24 hours', 'Intermittent fever'],
        vitalSigns: ['Axillary temperature: 38.4°C', 'Weight: 11 kg', 'Pulse: 116 bpm'],
        examinationFindings: ['Playful on father\'s lap, good eye contact, no neck stiffness, no rash, no respiratory distress'],
        investigations: [],
        task: 'Calculate the exact weight-based paracetamol volume in a 120 mg/5 mL bottle, explain why splitting adult diclofenac is unsafe, and outline counseling + referral.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed)',
          chapter: 'Paediatric Pharmacotherapy',
          section: 'Fever & Acute Otitis Media in Young Children',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Under-dosed paediatric antipyretic administration in suspected acute otitis media',
        expectedDisposition: 'Refuse adult diclofenac splitting; provide accurate calibrated syringe weight-based paracetamol dosing and refer to clinic/prescriber for otoscopic ear exam.',
        expectedTreatment: [
          'Explain that half a teaspoon (~2.5 mL) only delivered 60 mg (~5.5 mg/kg), explaining apparent treatment failure.',
          'Calculate proper dose at 10–15 mg/kg/dose for 11 kg = 110–165 mg -> using 120 mg/5 mL suspension = 4.6 to 6.8 mL (e.g., 6 mL = 144 mg) every 4–6 hours (max 4 doses/24h), measured with a calibrated oral syringe.',
          'Refuse splitting adult diclofenac 50 mg tablets (inaccurate splitting, GI/renal toxicity hazard in young children).',
          'Refer for clinician otoscopy to confirm whether acute otitis media requires antibiotic treatment (or red flags: lethargy, febrile convulsion, poor feeding).',
        ],
        keyReasoningPoints: [
          'Household spoons cause major pediatric under- or overdosing; calibrated oral syringes and mg/kg math resolve subtherapeutic fever control safely.',
        ],
      },
    },
    {
      id: 'rx-case-seed-ocp-missed-ddi',
      difficulty: 'medium',
      topic: 'Hormonal Contraception & Enzyme-Inducer Counseling',
      title: 'Combined Oral Contraceptive Breakthrough Bleeding on Rifampicin',
      case: {
        patient: '24-year-old woman presenting a clinic TB refill card and oral contraceptive blister pack',
        presentingComplaint:
          'Worried about light spotting between periods over the past 2 weeks and asks whether taking two Microgynon tablets a day will stop the spotting.',
        history:
          'Started Category 1 anti-tuberculosis regimen (rifampicin, isoniazid, pyrazinamide, ethambutol) 5 weeks ago and takes Microgynon 30 (ethinylestradiol 30 mcg / levonorgestrel 150 mcg) consistently every morning at 7:00 AM. Sexually active and strongly wishes to avoid pregnancy while recovering from TB.',
        symptoms: [
          'Mid-cycle breakthrough vaginal spotting for 2 weeks',
          'Adherent to daily pill schedule',
        ],
        vitalSigns: ['BP: 114/72 mmHg'],
        examinationFindings: ['Comfortable, no abdominal tenderness'],
        investigations: [],
        task: 'Identify the drug interaction explaining breakthrough spotting and provide accurate contraceptive backup and prescriber referral advice.',
      },
      citations: [
        {
          documentTitle: 'Ghana Standard Treatment Guidelines (7th Ed) / WHO MEC',
          chapter: 'Family Planning & Infectious Disease Co-Management',
          section: 'Rifampicin Contraceptive Drug Interactions',
        },
      ],
      created_at: baseTimestampIso,
      releasedAt: baseTimestampIso,
      createdBy: 'system',
      createdByUserId: null,
      answerKey: {
        expectedDiagnosis: 'Rifampicin-induced CYP3A4 failure of combined oral contraceptive (breakthrough bleeding signaling subtherapeutic hormone levels)',
        expectedDisposition: 'Advise immediate barrier contraception (condoms) and refer to family planning / TB clinic to switch to a non-affected method (copper IUD or DMPA injection) through rifampicin therapy + 28 days after completion.',
        expectedTreatment: [
          'Explain that rifampicin is one of the strongest CYP3A4 enzyme inducers, rapidly metabolizing both ethinylestradiol and levonorgestrel—causing breakthrough spotting and high pregnancy failure risk.',
          'Advise AGAINST simply doubling Microgynon arbitrarily; counsel consistent condom use immediately and check pregnancy status if a period was missed.',
          'Refer to family planning clinic for reliable enzyme-inducer-unaffected contraception such as a copper IUD or depot medroxyprogesterone acetate (DMPA) injection during rifampicin and for 4 weeks afterward.',
        ],
        keyReasoningPoints: [
          'Breakthrough bleeding on enzyme inducers is a red flag of contraceptive failure risk.',
        ],
      },
    },
  ];
}
