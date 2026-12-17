import type { PoolCaseEntry } from './casePoolEngine';

export interface StgConditionEntry {
  key: string;
  name: string;
  stars: 0 | 1 | 2 | 3 | 4 | 5;
  weight: number;
  aliases: string[];
}

export const STAR_FREQUENCY_WEIGHTS: Record<0 | 1 | 2 | 3 | 4 | 5, number> = {
  0: 1,
  1: 2.5,
  2: 4.5,
  3: 7,
  4: 10,
  5: 14,
};

function slugifyConditionKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const RAW_STG_CONDITIONS: Array<{ name: string; stars: 0 | 1 | 2 | 3 | 4 | 5; aliases?: string[] }> = [
  { name: 'Diarrhoea', stars: 4, aliases: ['diarrhea', 'acute watery diarrhoea', 'gastroenteritis'] },
  { name: 'Rotavirus Disease and Diarrhoea', stars: 0, aliases: ['rotavirus'] },
  { name: 'Constipation', stars: 4 },
  { name: 'Peptic Ulcer Disease', stars: 4, aliases: ['pud', 'gastric ulcer', 'duodenal ulcer', 'stomach ulcer'] },
  { name: 'Gastro-oesophageal Reflux Disease', stars: 0, aliases: ['gerd', 'gord', 'acid reflux', 'heartburn'] },
  { name: 'Haemorrhoids', stars: 4, aliases: ['hemorrhoids', 'piles'] },
  { name: 'Vomiting', stars: 4, aliases: ['emesis', 'nausea and vomiting'] },
  { name: 'Anaemia', stars: 0, aliases: ['anemia', 'iron deficiency anaemia'] },
  { name: 'Measles', stars: 1 },
  { name: 'Pertussis', stars: 0, aliases: ['whooping cough'] },
  { name: 'Common cold', stars: 5, aliases: ['acute viral rhinosinusitis', 'coryza', 'upper respiratory viral infection'] },
  { name: 'Pneumonia', stars: 0, aliases: ['community acquired pneumonia', 'cap'] },
  { name: 'Headache', stars: 5, aliases: ['tension headache', 'migraine'] },
  { name: 'Boils', stars: 1, aliases: ['furuncle', 'carbuncle'] },
  { name: 'Impetigo', stars: 0 },
  { name: 'Buruli ulcer', stars: 0, aliases: ['mycobacterium ulcerans'] },
  { name: 'Yaws', stars: 0 },
  { name: 'Superficial Fungal Skin infections', stars: 0, aliases: ['tinea', 'ringworm', 'dermatophytosis'] },
  { name: 'Pityriasis Versicolor', stars: 0, aliases: ['tinea versicolor'] },
  { name: 'Herpes Simplex Infections', stars: 0, aliases: ['cold sore', 'hsv', 'herpes labialis'] },
  { name: 'Herpes Zoster Infections', stars: 0, aliases: ['shingles'] },
  { name: 'Chicken pox', stars: 4, aliases: ['varicella', 'chickenpox'] },
  { name: 'Large Chronic Ulcers', stars: 0, aliases: ['chronic leg ulcer', 'venous ulcer'] },
  { name: 'Pruritus', stars: 1, aliases: ['itching'] },
  { name: 'Urticaria', stars: 1, aliases: ['hives'] },
  { name: 'Reactive Erythema and Bullous Reaction', stars: 0, aliases: ['erythema multiforme', 'stevens-johnson'] },
  { name: 'Acne Vulgaris', stars: 1, aliases: ['acne'] },
  { name: 'Eczema', stars: 2, aliases: ['atopic dermatitis'] },
  { name: 'Intertrigo', stars: 0 },
  { name: 'Diabetes Mellitus', stars: 0, aliases: ['type 2 diabetes', 'type 1 diabetes'] },
  { name: 'Diabetic Ketoacidosis', stars: 0, aliases: ['dka'] },
  { name: 'Diabetes in Pregnancy', stars: 0, aliases: ['gestational diabetes'] },
  { name: 'Treatment-Induced Hypoglycemia', stars: 0, aliases: ['hypoglycaemia', 'low blood sugar'] },
  { name: 'Dyslipidaemia', stars: 0, aliases: ['dyslipidemia', 'hyperlipidaemia'] },
  { name: 'Goitre', stars: 0, aliases: ['goiter'] },
  { name: 'Hypothyroidism', stars: 0 },
  { name: 'Hyperthyroidism', stars: 0, aliases: ['thyrotoxicosis'] },
  { name: 'Overweight and Obesity', stars: 0, aliases: ['obesity'] },
  { name: 'Dysmenorrhoea', stars: 1, aliases: ['dysmenorrhea', 'menstrual cramps', 'period pain'] },
  { name: 'Abortion', stars: 0, aliases: ['miscarriage', 'incomplete abortion'] },
  { name: 'Abnormal Vaginal Bleeding', stars: 1, aliases: ['abnormal uterine bleeding'] },
  { name: 'Abnormal Vaginal Discharge', stars: 0, aliases: ['vaginitis', 'candidiasis vaginal'] },
  { name: 'Acute Lower Abdominal Pain', stars: 1, aliases: ['pelvic inflammatory disease', 'lower abdominal pain'] },
  { name: 'Menopause', stars: 0, aliases: ['perimenopause'] },
  { name: 'Erectile Dysfunction', stars: 0 },
  { name: 'Urinary Tract Infection', stars: 2, aliases: ['uti', 'cystitis'] },
  { name: 'Sexually Transmitted Infections in Adults', stars: 2, aliases: ['sti in adults'] },
  { name: 'STI-related Urethral Discharge in Males', stars: 0, aliases: ['urethral discharge in males', 'gonococcal urethritis'] },
  { name: 'Mycoplasma genitalum', stars: 0, aliases: ['mycoplasma genitalium'] },
  { name: 'STI-related Persistent or Recurrent Urethral Discharge', stars: 1, aliases: ['recurrent urethral discharge'] },
  { name: 'STI-related Vaginal Discharge', stars: 0, aliases: ['sti vaginal discharge'] },
  { name: 'STI-related Lower Abdominal Pain in Women', stars: 1, aliases: ['sti lower abdominal pain in women', 'pelvic inflammatory disease'] },
  { name: 'STI-related Genital Ulcer', stars: 0, aliases: ['genital ulcer syndrome'] },
  { name: 'STI-related Scrotal Swelling', stars: 0, aliases: ['scrotal swelling', 'epididymo-orchitis'] },
  { name: 'STI-related Inguinal Bubo', stars: 0, aliases: ['inguinal bubo', 'lymphogranuloma venereum'] },
  { name: 'STI-related Genital Warts', stars: 0, aliases: ['genital warts', 'condyloma'] },
  { name: 'STI-related Ano-rectal Related Syndromes', stars: 0, aliases: ['ano-rectal syndrome', 'proctitis'] },
  { name: 'STI-related Urethral Discharge Syndrome in Children', stars: 0, aliases: ['urethral discharge syndrome in children'] },
  { name: 'STI-related Vaginal Discharge Syndromes in Children', stars: 0, aliases: ['vaginal discharge syndromes in children'] },
  {
    name: 'STI-related Lower Abdominal Pain or Pelvic Inflammatory Disease Syndrome in Children',
    stars: 0,
    aliases: ['pid syndrome in children'],
  },
  { name: 'STI-related Genital Ulcer Syndrome in Children', stars: 0, aliases: ['genital ulcer syndrome in children'] },
  {
    name: 'STI-related Ano-rectal Related Syndromes in Children',
    stars: 0,
    aliases: ['ano-rectal related syndromes in children'],
  },
  { name: 'Fever', stars: 0, aliases: ['pyrexia', 'acute febrile illness'] },
  { name: 'Tuberculosis', stars: 0, aliases: ['pulmonary tuberculosis', 'tb'] },
  { name: 'Typhoid fever', stars: 1, aliases: ['enteric fever'] },
  { name: 'Malaria', stars: 4 },
  { name: 'Uncomplicated Malaria', stars: 3, aliases: ['plasmodium falciparum'] },
  { name: 'Severe Malaria', stars: 0 },
  { name: 'Malaria in Pregnancy', stars: 4 },
  { name: 'Worm Infestation', stars: 4, aliases: ['helminthiasis', 'intestinal worms', 'deworming'] },
  { name: 'Xerophthalmia', stars: 0, aliases: ['vitamin a deficiency'] },
  { name: 'Foreign body in the eye', stars: 0, aliases: ['ocular foreign body'] },
  { name: 'Neonatal conjunctivitis', stars: 0, aliases: ['ophthalmia neonatorum'] },
  { name: 'Red eye', stars: 3, aliases: ['conjunctivitis', 'acute red eye'] },
  { name: 'Stridor', stars: 0, aliases: ['croup'] },
  { name: 'Acute Epiglottitis', stars: 0, aliases: ['epiglottitis'] },
  { name: 'Retropharyngeal Abscess', stars: 0 },
  { name: 'Pharyngitis and Tonsillitis', stars: 2, aliases: ['sore throat', 'tonsillitis', 'pharyngitis'] },
  { name: 'Acute Sinusitis', stars: 2, aliases: ['sinusitis'] },
  { name: 'Acute otitis Media', stars: 1, aliases: ['aom', 'acute ear infection'] },
  { name: 'Chronic Otitis Media', stars: 0, aliases: ['csom', 'chronic suppurative otitis media'] },
  { name: 'Epistaxis', stars: 0, aliases: ['nosebleed'] },
  { name: 'Dental Caries', stars: 0, aliases: ['toothache', 'tooth decay'] },
  { name: 'Oral Candidiasis', stars: 1, aliases: ['oral thrush'] },
  { name: 'Acute Necrotizing Ulcerative Gingivitis', stars: 0, aliases: ['anug'] },
  { name: 'Acute Bacterial Sialoadenitis', stars: 0, aliases: ['sialadenitis'] },
  { name: 'Chronic Periodontal Infections', stars: 0, aliases: ['periodontitis'] },
  { name: 'Odontogenic Infections', stars: 0, aliases: ['dental abscess'] },
  { name: 'Osteoarthritis', stars: 0, aliases: ['degenerative joint disease'] },
  { name: 'Rheumatoid arthritis', stars: 0 },
  { name: 'Juvenile Idiopathic Arthritis', stars: 0, aliases: ['jia'] },
  { name: 'Back pain', stars: 4, aliases: ['low back pain', 'lumbago'] },
  { name: 'Gout', stars: 0, aliases: ['acute gouty arthritis'] },
  { name: 'Dislocations', stars: 0, aliases: ['joint dislocation'] },
  { name: 'Open Fractures', stars: 0, aliases: ['compound fracture'] },
  { name: 'Cellulitis', stars: 0 },
  { name: 'Burns', stars: 0, aliases: ['thermal burn'] },
  { name: 'Wounds', stars: 4, aliases: ['laceration', 'wound dressing', 'tetanus prophylaxis'] },
  { name: 'Bites and Stings', stars: 3, aliases: ['snake bite', 'dog bite', 'insect sting'] },
  { name: 'Shock', stars: 0, aliases: ['hypovolaemic shock', 'septic shock'] },
  { name: 'Acute Allergic Reaction', stars: 0, aliases: ['anaphylaxis', 'angioedema'] },
];

export const STG_ILLNESS_CATALOG: ReadonlyArray<StgConditionEntry> = RAW_STG_CONDITIONS.map((item) => ({
  key: slugifyConditionKey(item.name),
  name: item.name,
  stars: item.stars,
  weight: STAR_FREQUENCY_WEIGHTS[item.stars],
  aliases: item.aliases ? [...item.aliases] : [],
}));

const CATALOG_BY_KEY = new Map<string, StgConditionEntry>(
  STG_ILLNESS_CATALOG.map((item) => [item.key, item]),
);

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findStgConditionByNameOrText(text?: string | null): StgConditionEntry | null {
  if (!text) return null;
  const norm = normalizeForMatch(text);
  if (!norm) return null;

  // Check exact name match first
  for (const entry of STG_ILLNESS_CATALOG) {
    if (normalizeForMatch(entry.name) === norm || entry.key === slugifyConditionKey(text)) {
      return entry;
    }
  }

  // Longest specific name/alias match inside larger titles
  const sortedCandidates: Array<{ entry: StgConditionEntry; term: string }> = [];
  for (const entry of STG_ILLNESS_CATALOG) {
    sortedCandidates.push({ entry, term: normalizeForMatch(entry.name) });
    for (const alias of entry.aliases) {
      sortedCandidates.push({ entry, term: normalizeForMatch(alias) });
    }
  }
  sortedCandidates.sort((a, b) => b.term.length - a.term.length);

  const paddedNorm = ` ${norm} `;
  for (const candidate of sortedCandidates) {
    if (!candidate.term || candidate.term.length < 3) continue;
    if (paddedNorm.includes(` ${candidate.term} `)) {
      return candidate.entry;
    }
  }

  return null;
}

export function resolvePoolCaseConditionKeys(entry: Partial<PoolCaseEntry>): string[] {
  const keys = new Set<string>();
  const explicitKey = typeof entry.conditionKey === 'string' ? entry.conditionKey.trim() : '';
  if (explicitKey && CATALOG_BY_KEY.has(explicitKey)) {
    keys.add(explicitKey);
  }

  const textFields = [
    entry.title,
    entry.topic,
    entry.answerKey?.expectedDiagnosis,
  ];
  for (const field of textFields) {
    const matched = findStgConditionByNameOrText(field);
    if (matched) {
      keys.add(matched.key);
    }
  }
  return Array.from(keys);
}

export function weightedRandomPick<T extends { weight: number }>(
  items: ReadonlyArray<T>,
  rng: () => number = Math.random,
): T {
  if (items.length === 0) {
    throw new Error('Cannot pick from an empty weighted list.');
  }
  const totalWeight = items.reduce((sum, item) => sum + Math.max(0.01, item.weight), 0);
  let target = Math.max(0, Math.min(0.9999999, rng())) * totalWeight;
  for (const item of items) {
    const w = Math.max(0.01, item.weight);
    if (target < w) {
      return item;
    }
    target -= w;
  }
  return items[items.length - 1];
}

export interface StgCasePickResult {
  condition: StgConditionEntry;
  cycleNumber: number;
  unusedInCycleRemaining: number;
  coveredCount: number;
  catalogSize: number;
}

export function pickWeightedUnusedStgCondition(
  existingPoolItems: ReadonlyArray<Partial<PoolCaseEntry>>,
  options?: {
    requestedTopic?: string;
    extraExcludedKeys?: ReadonlyArray<string>;
    rng?: () => number;
  },
): StgCasePickResult {
  const rng = options?.rng ?? Math.random;
  const counts = new Map<string, number>();
  for (const entry of STG_ILLNESS_CATALOG) {
    counts.set(entry.key, 0);
  }

  for (const poolItem of existingPoolItems) {
    const matchedKeys = resolvePoolCaseConditionKeys(poolItem);
    for (const k of matchedKeys) {
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }

  const excludedSet = new Set(
    (options?.extraExcludedKeys ?? []).map((k) => k.trim()).filter(Boolean),
  );

  // If admin typed a specific condition from the catalog, respect it directly
  const requested = findStgConditionByNameOrText(options?.requestedTopic);
  if (requested && !excludedSet.has(requested.key)) {
    const currentCount = counts.get(requested.key) ?? 0;
    const coveredCount = Array.from(counts.values()).filter((c) => c > 0).length;
    return {
      condition: requested,
      cycleNumber: currentCount + 1,
      unusedInCycleRemaining: Math.max(0, STG_ILLNESS_CATALOG.length - coveredCount),
      coveredCount,
      catalogSize: STG_ILLNESS_CATALOG.length,
    };
  }

  const coveredCount = Array.from(counts.values()).filter((c) => c > 0).length;
  const eligible = STG_ILLNESS_CATALOG.filter((entry) => !excludedSet.has(entry.key));
  const poolToDrawFrom = eligible.length > 0 ? eligible : STG_ILLNESS_CATALOG;

  let minCount = Infinity;
  for (const entry of poolToDrawFrom) {
    const c = counts.get(entry.key) ?? 0;
    if (c < minCount) minCount = c;
  }

  const leastCoveredTier = poolToDrawFrom.filter((entry) => (counts.get(entry.key) ?? 0) === minCount);
  const picked = weightedRandomPick(leastCoveredTier, rng);

  const unusedRemainingAfterPick =
    minCount === 0
      ? Math.max(0, leastCoveredTier.length - 1)
      : 0;

  return {
    condition: picked,
    cycleNumber: minCount + 1,
    unusedInCycleRemaining: unusedRemainingAfterPick,
    coveredCount,
    catalogSize: STG_ILLNESS_CATALOG.length,
  };
}

export function pickWeightedStgTopicsForTest(
  existingTests: ReadonlyArray<{ title: string; description?: string }>,
  count = 4,
  options?: {
    rng?: () => number;
  },
): StgConditionEntry[] {
  const rng = options?.rng ?? Math.random;
  const counts = new Map<string, number>();
  for (const entry of STG_ILLNESS_CATALOG) {
    counts.set(entry.key, 0);
  }

  for (const testItem of existingTests) {
    const haystack = normalizeForMatch(`${testItem.title} ${testItem.description ?? ''}`);
    if (!haystack) continue;
    const padded = ` ${haystack} `;
    for (const entry of STG_ILLNESS_CATALOG) {
      const normName = normalizeForMatch(entry.name);
      if (padded.includes(` ${normName} `)) {
        counts.set(entry.key, (counts.get(entry.key) ?? 0) + 1);
        continue;
      }
      for (const alias of entry.aliases) {
        const normAlias = normalizeForMatch(alias);
        if (normAlias.length >= 4 && padded.includes(` ${normAlias} `)) {
          counts.set(entry.key, (counts.get(entry.key) ?? 0) + 1);
          break;
        }
      }
    }
  }

  const targetCount = Math.max(1, Math.min(STG_ILLNESS_CATALOG.length, Math.round(count)));
  const selected: StgConditionEntry[] = [];
  const selectedKeys = new Set<string>();

  for (let i = 0; i < targetCount; i += 1) {
    const remaining = STG_ILLNESS_CATALOG.filter((entry) => !selectedKeys.has(entry.key));
    if (remaining.length === 0) break;

    let minCount = Infinity;
    for (const entry of remaining) {
      const c = counts.get(entry.key) ?? 0;
      if (c < minCount) minCount = c;
    }

    const tier = remaining.filter((entry) => (counts.get(entry.key) ?? 0) === minCount);
    const picked = weightedRandomPick(tier, rng);
    selected.push(picked);
    selectedKeys.add(picked.key);
  }

  return selected;
}

function significantTokens(text: string): Set<string> {
  const stop = new Set([
    'the',
    'and',
    'for',
    'with',
    'from',
    'patient',
    'pharmacy',
    'counter',
    'walks',
    'into',
    'asking',
    'case',
    'study',
    'acute',
    'mild',
    'years',
    'year',
    'old',
    'male',
    'female',
    'man',
    'woman',
  ]);
  return new Set(
    normalizeForMatch(text)
      .split(' ')
      .filter((t) => t.length >= 3 && !stop.has(t)),
  );
}

function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size < 3 || b.size < 3) return 0;
  let inter = 0;
  for (const t of a) {
    if (b.has(t)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export function isDuplicatePoolCase(
  candidate: {
    title?: string;
    topic?: string;
    conditionKey?: string | null;
    presentingComplaint?: string;
    expectedDiagnosis?: string;
  },
  existingPool: ReadonlyArray<Partial<PoolCaseEntry>>,
): boolean {
  const candTitle = normalizeForMatch(candidate.title ?? '');
  const candComplaint = normalizeForMatch(candidate.presentingComplaint ?? '');
  const candDiag = normalizeForMatch(candidate.expectedDiagnosis ?? '');
  const candCombinedTokens = significantTokens(
    `${candidate.title ?? ''} ${candidate.presentingComplaint ?? ''} ${candidate.expectedDiagnosis ?? ''}`,
  );

  for (const existing of existingPool) {
    const exTitle = normalizeForMatch(existing.title ?? '');
    const exComplaint = normalizeForMatch(existing.case?.presentingComplaint ?? '');
    const exDiag = normalizeForMatch(existing.answerKey?.expectedDiagnosis ?? '');

    if (candTitle && exTitle && candTitle === exTitle) {
      return true;
    }
    if (candComplaint && exComplaint && candComplaint.length >= 24 && candComplaint === exComplaint) {
      return true;
    }

    const exCombinedTokens = significantTokens(
      `${existing.title ?? ''} ${existing.case?.presentingComplaint ?? ''} ${existing.answerKey?.expectedDiagnosis ?? ''}`,
    );
    if (jaccardOverlap(candCombinedTokens, exCombinedTokens) >= 0.72) {
      return true;
    }

    if (
      candidate.conditionKey &&
      existing.conditionKey &&
      candidate.conditionKey === existing.conditionKey &&
      candDiag &&
      exDiag &&
      jaccardOverlap(significantTokens(candComplaint), significantTokens(exComplaint)) >= 0.52
    ) {
      return true;
    }
  }

  return false;
}
