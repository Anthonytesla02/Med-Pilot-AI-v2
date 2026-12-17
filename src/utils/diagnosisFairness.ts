import type { ChatSourceCitation, ClinicalCaseGrading } from '../types/medpilot';

export interface DiagnosisComparisonResult {
  matched: boolean;
  exactMatch: boolean;
  matchReason?: string;
}

export interface DeterministicCaseRubricInput {
  caseRecord: {
    title?: string;
    topic?: string;
    case?: {
      presentingComplaint?: string;
      task?: string;
    };
    citations?: ChatSourceCitation[];
  };
  answerKey?: {
    expectedDiagnosis?: string;
    expectedDisposition?: string;
    expectedTreatment?: string[];
    keyReasoningPoints?: string[];
  };
  studentDiagnosis: string;
  studentTreatment: string;
}

const MODIFIER_WORDS = new Set([
  'suspected',
  'possible',
  'probable',
  'presumed',
  'acute',
  'chronic',
  'subacute',
  'uncomplicated',
  'complicated',
  'simple',
  'severe',
  'mild',
  'moderate',
  'primary',
  'secondary',
  'early',
  'late',
  'red',
  'flag',
  'redflag',
  'emergency',
  'urgent',
  'induced',
  'associated',
  'related',
  'bacterial',
  'viral',
  'community',
  'acquired',
  'hospital',
  'plasmodium',
  'falciparum',
  'pulmonary',
  'upper',
  'lower',
  'unilateral',
  'bilateral',
  'superficial',
  'nsaid',
  'drug',
  'medication',
  'oral',
  'topical',
  'disease',
  'disorder',
  'syndrome',
  'condition',
  'illness',
  'infection',
  'presenting',
  'patient',
  'with',
  'without',
  'and',
  'or',
  'the',
  'of',
  'in',
  'for',
  'to',
  'due',
  'secondary',
  'from',
  'by',
  'a',
  'an',
  'on',
  'type',
  'stage',
  'grade',
  'episode',
  'attack',
  'reaction',
]);

/**
 * Canonical clinical concept groups: any alias inside a group maps to the same condition key
 * so concise, lay, abbreviated, or alternative medical phrasing matches the Ghana STG title.
 */
const CLINICAL_CONCEPT_GROUPS: ReadonlyArray<{
  key: string;
  aliases: ReadonlyArray<string>;
}> = [
  {
    key: 'malaria',
    aliases: [
      'malaria',
      'uncomplicated malaria',
      'falciparum malaria',
      'plasmodium falciparum',
      'severe malaria',
      'malarial fever',
    ],
  },
  {
    key: 'uti',
    aliases: [
      'uti',
      'urinary tract infection',
      'cystitis',
      'bladder infection',
      'pyelonephritis',
      'urine infection',
    ],
  },
  {
    key: 'tuberculosis',
    aliases: [
      'tb',
      'ptb',
      'tuberculosis',
      'pulmonary tuberculosis',
      'pulmonary tb',
    ],
  },
  {
    key: 'peptic_ulcer_gi_bleed',
    aliases: [
      'pud',
      'peptic ulcer',
      'peptic ulcer disease',
      'stomach ulcer',
      'gastric ulcer',
      'duodenal ulcer',
      'ulcer',
      'gastritis',
      'gastropathy',
      'gi bleed',
      'upper gi bleed',
      'gastrointestinal bleed',
      'gastrointestinal bleeding',
      'upper gastrointestinal bleeding',
      'nsaid gastropathy',
      'nsaid ulcer',
      'melaena',
      'melena',
    ],
  },
  {
    key: 'dyspepsia_gerd',
    aliases: [
      'gerd',
      'gord',
      'acid reflux',
      'reflux',
      'heartburn',
      'dyspepsia',
      'indigestion',
      'gastroesophageal reflux',
      'gastro-oesophageal reflux',
      'gastroesophageal reflux disease',
    ],
  },
  {
    key: 'acs_ischemia',
    aliases: [
      'acs',
      'acute coronary syndrome',
      'myocardial infarction',
      'mi',
      'stemi',
      'nstemi',
      'heart attack',
      'angina',
      'unstable angina',
      'ischemic chest pain',
      'ischaemic chest pain',
      'coronary ischemia',
    ],
  },
  {
    key: 'hypertension',
    aliases: [
      'htn',
      'hypertension',
      'high blood pressure',
      'high bp',
      'hypertensive urgency',
      'hypertensive crisis',
      'elevated blood pressure',
    ],
  },
  {
    key: 'diabetes',
    aliases: [
      'dm',
      't2dm',
      't1dm',
      'diabetes',
      'diabetes mellitus',
      'hyperglycemia',
      'hyperglycaemia',
      'high blood sugar',
    ],
  },
  {
    key: 'hypoglycemia',
    aliases: [
      'hypoglycemia',
      'hypoglycaemia',
      'hypoglycemic',
      'hypoglycaemic',
      'low blood sugar',
      'low sugar',
      'insulin shock',
    ],
  },
  {
    key: 'dka',
    aliases: ['dka', 'diabetic ketoacidosis', 'ketoacidosis'],
  },
  {
    key: 'asthma',
    aliases: [
      'asthma',
      'asthma attack',
      'asthma exacerbation',
      'poorly controlled asthma',
      'bronchial asthma',
      'bronchospasm',
    ],
  },
  {
    key: 'copd',
    aliases: ['copd', 'chronic obstructive pulmonary disease', 'emphysema', 'chronic bronchitis'],
  },
  {
    key: 'pneumonia',
    aliases: ['pneumonia', 'cap', 'community acquired pneumonia', 'lower respiratory tract infection', 'lrti'],
  },
  {
    key: 'urti_cold',
    aliases: [
      'urti',
      'upper respiratory tract infection',
      'common cold',
      'viral rhinitis',
      'rhinitis',
      'rhinosinusitis',
      'sinusitis',
      'flu',
      'influenza',
      'catarrh',
    ],
  },
  {
    key: 'tinea_fungal',
    aliases: [
      'ringworm',
      'tinea',
      'tinea corporis',
      'tinea pedis',
      'tinea cruris',
      'tinea capitis',
      'dermatophytosis',
      'fungal skin infection',
      'fungal rash',
      'cutaneous candidiasis',
      'steroid modified tinea',
      'tinea incognito',
    ],
  },
  {
    key: 'candidiasis',
    aliases: [
      'candidiasis',
      'thrush',
      'oral thrush',
      'vaginal thrush',
      'yeast infection',
      'vulvovaginal candidiasis',
      'candida',
    ],
  },
  {
    key: 'pid',
    aliases: ['pid', 'pelvic inflammatory disease', 'pelvic infection'],
  },
  {
    key: 'ectopic_pregnancy',
    aliases: ['ectopic pregnancy', 'ectopic'],
  },
  {
    key: 'angle_closure_glaucoma',
    aliases: [
      'glaucoma',
      'acute glaucoma',
      'angle closure glaucoma',
      'acute angle closure glaucoma',
      'narrow angle glaucoma',
    ],
  },
  {
    key: 'keratitis_red_eye',
    aliases: ['keratitis', 'corneal ulcer', 'serious red eye', 'sight threatening eye condition'],
  },
  {
    key: 'conjunctivitis',
    aliases: ['conjunctivitis', 'pink eye', 'apollo', 'allergic conjunctivitis', 'bacterial conjunctivitis'],
  },
  {
    key: 'anaphylaxis',
    aliases: [
      'anaphylaxis',
      'anaphylactic shock',
      'anaphylactic reaction',
      'severe allergic reaction',
      'angioedema',
      'drug allergy',
      'penicillin allergy',
      'hypersensitivity reaction',
    ],
  },
  {
    key: 'diarrhoea_dehydration',
    aliases: [
      'diarrhoea',
      'diarrhea',
      'watery diarrhoea',
      'watery diarrhea',
      'gastroenteritis',
      'age',
      'dehydration',
      'cholera',
    ],
  },
  {
    key: 'ace_inhibitor_cough',
    aliases: [
      'ace inhibitor cough',
      'acei cough',
      'ace cough',
      'lisinopril cough',
      'enalapril cough',
      'drug induced cough',
      'dry cough adr',
      'adverse drug reaction',
    ],
  },
  {
    key: 'warfarin_ddi',
    aliases: [
      'warfarin',
      'warfarin interaction',
      'warfarin nsaid interaction',
      'warfarin drug interaction',
      'warfarin toxicity',
      'drug drug interaction',
      'ddi',
      'warfarin bleeding risk',
      'anticoagulant interaction',
      'bleeding risk',
    ],
  },
  {
    key: 'gout_ckd',
    aliases: ['gout', 'acute gout', 'gout flare', 'gouty arthritis', 'hyperuricemia'],
  },
  {
    key: 'contraceptive_ddi',
    aliases: [
      'contraceptive failure',
      'rifampicin interaction',
      'enzyme induction',
      'breakthrough bleeding',
      'cyp3a4 interaction',
      'ocp failure',
    ],
  },
  {
    key: 'cauda_equina',
    aliases: ['cauda equina', 'cauda equina syndrome', 'ces', 'spinal cord compression', 'nerve compression'],
  },
  {
    key: 'bph_retention',
    aliases: [
      'bph',
      'benign prostatic hyperplasia',
      'enlarged prostate',
      'urinary retention',
      'acute urinary retention',
    ],
  },
  {
    key: 'typhoid',
    aliases: ['typhoid', 'typhoid fever', 'enteric fever'],
  },
  {
    key: 'otitis_media',
    aliases: [
      'otitis media',
      'ear infection',
      'aom',
      'acute otitis media',
      'underdosing',
      'under dosing',
      'subtherapeutic paracetamol',
    ],
  },
  {
    key: 'pharyngitis',
    aliases: ['pharyngitis', 'tonsillitis', 'sore throat', 'strep throat', 'tonsillopharyngitis'],
  },
  {
    key: 'migraine',
    aliases: ['migraine', 'migraine headache'],
  },
  {
    key: 'anemia',
    aliases: ['anemia', 'anaemia', 'iron deficiency anemia', 'iron deficiency anaemia'],
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCoreTokens(value: string): string[] {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .map((token) => normalizeSpelling(token))
    .filter((token) => token.length > 1 && !MODIFIER_WORDS.has(token));
}

function normalizeSpelling(word: string): string {
  return word
    .replace(/ae/g, 'e')
    .replace(/oe/g, 'e')
    .replace(/diarrhea/g, 'diarrhoea')
    .replace(/hypoglycemia/g, 'hypoglycaemia')
    .replace(/hyperglycemia/g, 'hyperglycaemia')
    .replace(/anaemia/g, 'anemia')
    .replace(/oesophag/g, 'esophag')
    .replace(/paediatric/g, 'pediatric');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

function tokensFuzzyMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) {
    return true;
  }
  if (a.length >= 6 && b.length >= 6) {
    const maxDist = a.length >= 9 || b.length >= 9 ? 2 : 1;
    return levenshtein(a, b) <= maxDist;
  }
  return false;
}

function containsExplicitNegation(text: string): boolean {
  return /\b(?:not|no|ruled out|excludes|unlikely|negative for)\b/i.test(text);
}

function findMatchingConceptKeys(text: string): Set<string> {
  const norm = ` ${normalizeSpelling(normalizeText(text))} `;
  const keys = new Set<string>();
  for (const group of CLINICAL_CONCEPT_GROUPS) {
    for (const alias of group.aliases) {
      const normAlias = normalizeSpelling(normalizeText(alias));
      if (!normAlias) continue;
      if (norm.includes(` ${normAlias} `)) {
        keys.add(group.key);
        break;
      }
    }
  }
  return keys;
}

export function areDiagnosesClinicallyEquivalent(
  studentDiagnosis: string,
  expectedDiagnosis: string,
  extraReferenceText?: string,
): DiagnosisComparisonResult {
  const cleanStudent = normalizeText(studentDiagnosis);
  const cleanExpected = normalizeText(expectedDiagnosis);

  if (!cleanStudent || !cleanExpected) {
    return { matched: false, exactMatch: false };
  }

  if (containsExplicitNegation(studentDiagnosis) && !containsExplicitNegation(expectedDiagnosis)) {
    return { matched: false, exactMatch: false };
  }

  if (normalizeSpelling(cleanStudent) === normalizeSpelling(cleanExpected)) {
    return { matched: true, exactMatch: true, matchReason: 'Exact clinical match' };
  }

  const combinedReference = extraReferenceText
    ? `${expectedDiagnosis} ${extraReferenceText}`
    : expectedDiagnosis;

  // 1. Check canonical synonym / abbreviation groups
  const studentConcepts = findMatchingConceptKeys(studentDiagnosis);
  const expectedConcepts = findMatchingConceptKeys(combinedReference);

  for (const key of studentConcepts) {
    if (expectedConcepts.has(key)) {
      return {
        matched: true,
        exactMatch: false,
        matchReason: 'Accepted equivalent clinical diagnosis / common name',
      };
    }
  }

  // 2. Check normalized core tokens (ignoring STG qualifiers like "uncomplicated", "acute", "suspected")
  const studentTokens = extractCoreTokens(studentDiagnosis);
  const expectedTokens = extractCoreTokens(expectedDiagnosis);

  if (studentTokens.length > 0 && expectedTokens.length > 0) {
    const studentMatchesInExpected = studentTokens.filter((st) =>
      expectedTokens.some((et) => tokensFuzzyMatch(st, et)),
    );
    const expectedMatchesInStudent = expectedTokens.filter((et) =>
      studentTokens.some((st) => tokensFuzzyMatch(st, et)),
    );

    const allStudentCoreTokensMatched = studentMatchesInExpected.length === studentTokens.length;
    const allExpectedCoreTokensMatched = expectedMatchesInStudent.length === expectedTokens.length;
    const overlapRatio =
      Math.max(
        studentMatchesInExpected.length / studentTokens.length,
        expectedMatchesInStudent.length / expectedTokens.length,
      );

    if (
      allStudentCoreTokensMatched ||
      allExpectedCoreTokensMatched ||
      (studentMatchesInExpected.length >= 2 && overlapRatio >= 0.6)
    ) {
      return {
        matched: true,
        exactMatch: false,
        matchReason: 'Matched core illness name without requiring full STG phrasing',
      };
    }
  }

  return { matched: false, exactMatch: false };
}

export function reconcileGenerousCaseGrading(
  grading: ClinicalCaseGrading,
  studentDiagnosis: string,
  caseTitle?: string,
): ClinicalCaseGrading {
  const cleanStudentDiag = studentDiagnosis.trim();
  const baseDiagnosisScore =
    typeof grading.diagnosisScore === 'number' && Number.isFinite(grading.diagnosisScore)
      ? Math.max(0, Math.min(100, Math.round(grading.diagnosisScore)))
      : undefined;
  const baseTreatmentScore =
    typeof grading.treatmentScore === 'number' && Number.isFinite(grading.treatmentScore)
      ? Math.max(0, Math.min(100, Math.round(grading.treatmentScore)))
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((Math.max(0, Math.min(100, Math.round(Number(grading.score) || 0))) -
                0.45 * (baseDiagnosisScore ?? (grading.diagnosisCorrect ? 85 : 0))) /
                0.55),
            ),
          ),
        );

  if (grading.diagnosisCorrect) {
    return {
      ...grading,
      ...(cleanStudentDiag && !grading.studentDiagnosis
        ? { studentDiagnosis: cleanStudentDiag }
        : {}),
      diagnosisScore: baseDiagnosisScore ?? (grading.score >= 90 ? 100 : 85),
      treatmentScore: baseTreatmentScore,
    };
  }

  const expected = grading.expectedDiagnosis?.trim() || caseTitle?.trim() || '';
  if (!expected) {
    return {
      ...grading,
      ...(cleanStudentDiag && !grading.studentDiagnosis
        ? { studentDiagnosis: cleanStudentDiag }
        : {}),
      diagnosisScore: baseDiagnosisScore ?? 0,
      treatmentScore: baseTreatmentScore,
    };
  }

  const comparison = areDiagnosesClinicallyEquivalent(
    studentDiagnosis,
    expected,
    caseTitle && caseTitle !== expected ? caseTitle : undefined,
  );

  if (!comparison.matched) {
    return {
      ...grading,
      ...(cleanStudentDiag && !grading.studentDiagnosis
        ? { studentDiagnosis: cleanStudentDiag }
        : {}),
      diagnosisScore: baseDiagnosisScore ?? 0,
      treatmentScore: baseTreatmentScore,
    };
  }

  const baseScore = Math.max(0, Math.min(100, Math.round(Number(grading.score) || 0)));
  // Generous partial credit: raise strict failing diagnosis deductions without always forcing 100%
  const adjustedScore = comparison.exactMatch
    ? Math.min(90, Math.max(68, baseScore + 20))
    : Math.min(82, Math.max(62, baseScore + 15));
  const reconciledDiagnosisScore = comparison.exactMatch ? 100 : 85;

  const precisionNote = `Accepted "${cleanStudentDiag}" as clinically equivalent to "${expected}" (partial STG naming credit applied).`;
  const alreadyNoted = grading.correctPoints.some((pt) =>
    pt.toLowerCase().includes('equivalent'),
  );

  const nextCorrectPoints = alreadyNoted
    ? grading.correctPoints
    : [precisionNote, ...grading.correctPoints];

  const nextMissingPoints = grading.missingPoints.filter(
    (item) => !/wrong diagnosis|incorrect diagnosis|missed diagnosis/i.test(item),
  );

  if (!comparison.exactMatch && !nextMissingPoints.some((m) => m.toLowerCase().includes(expected.toLowerCase()))) {
    nextMissingPoints.unshift(`Full STG wording: ${expected}`);
  }

  const nextDiagnosisFeedback = comparison.exactMatch
    ? `Your diagnosis is right on target.`
    : `Good call — "${cleanStudentDiag}" matches ${expected}. Using the full guideline name earns full marks.`;

  const nextExplanation =
    baseTreatmentScore >= 60
      ? `Your diagnosis matches ${expected}, and your treatment plan covers key steps needed for this patient.`
      : `Your diagnosis matches ${expected}. Review the treatment section below to fill in the remaining care steps.`;

  return {
    ...grading,
    diagnosisCorrect: true,
    score: adjustedScore,
    diagnosisScore: reconciledDiagnosisScore,
    treatmentScore: baseTreatmentScore,
    diagnosisFeedback: nextDiagnosisFeedback,
    ...(cleanStudentDiag && !grading.studentDiagnosis
      ? { studentDiagnosis: cleanStudentDiag }
      : {}),
    correctPoints: nextCorrectPoints,
    missingPoints: nextMissingPoints,
    explanation: nextExplanation,
  };
}

const RUBRIC_STOP_WORDS = new Set([
  'about',
  'after',
  'against',
  'also',
  'and',
  'any',
  'are',
  'because',
  'before',
  'both',
  'can',
  'case',
  'clinical',
  'counsel',
  'current',
  'daily',
  'days',
  'dispense',
  'due',
  'every',
  'explain',
  'for',
  'from',
  'give',
  'ghana',
  'guidelines',
  'hours',
  'immediately',
  'into',
  'may',
  'more',
  'most',
  'must',
  'not',
  'only',
  'other',
  'out',
  'over',
  'patient',
  'per',
  'pharmacist',
  'pharmacy',
  'prompt',
  'promptly',
  'rather',
  'recommend',
  'such',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'this',
  'through',
  'today',
  'until',
  'use',
  'using',
  'when',
  'where',
  'which',
  'while',
  'with',
  'without',
  'within',
]);

const CLINICAL_SYNONYM_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bacetaminophen\b/gi, 'paracetamol'],
  [/\bcoartem\b|\bartemether[\s-]*lumefantrine\b/gi, 'act artemether lumefantrine'],
  [/\brapid diagnostic test\b/gi, 'rdt'],
  [/\boral rehydration (?:salts?|solution)\b/gi, 'ors'],
  [/\balbuterol\b/gi, 'salbutamol'],
  [/\binhaled corticosteroid(?:s)?\b/gi, 'ics preventer steroid inhaler'],
  [/\bbeclometasone\b|\bbeclomethasone\b|\bbudesonide\b/gi, 'ics preventer'],
  [/\b(?:hospital|emergency|clinic|doctor|physician|dentist|ophthalmologist|ophthalmology|prescriber|eye unit)\b/gi, 'refer referral'],
  [/\b(?:withhold|decline|refuse|avoid|stop|discontinue|do not|don't|never)\b/gi, 'avoid_refuse'],
  [/\bnon[\s-]*steroidal anti[\s-]*inflammatory\b|\bnsaids?\b/gi, 'nsaid ibuprofen diclofenac'],
  [/\bbeta[\s-]*lactam\b|\bcefalexin\b|\bcephalexin\b|\bamoxicillin\b/gi, 'antibiotic pregnancy safe'],
];

const CONTRAININDICATED_DRUG_CHECKS: ReadonlyArray<{
  drugLabel: string;
  drugPattern: RegExp;
  avoidContextPattern: RegExp;
}> = [
  {
    drugLabel: 'ibuprofen / NSAIDs',
    drugPattern: /\b(?:ibuprofen|diclofenac|naproxen|nsaids?)\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|stop|discontinue|not\s+sell|do\s+not|don't|never|contraindicated)\b[^.!;\n]{0,65}\b(?:ibuprofen|diclofenac|nsaids?)\b/i,
  },
  {
    drugLabel: 'loperamide / anti-motility agents',
    drugPattern: /\b(?:loperamide|diphenoxylate|imodium|anti[\s-]*motility)\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|stop|do\s+not|don't|never|contraindicated)\b[^.!;\n]{0,65}\b(?:loperamide|diphenoxylate|anti[\s-]*motility)\b/i,
  },
  {
    drugLabel: 'metronidazole OTC',
    drugPattern: /\bmetronidazole\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|not\s+sell|do\s+not|don't|never|contraindicated)\b[^.!;\n]{0,65}\bmetronidazole\b/i,
  },
  {
    drugLabel: 'topical steroid / triple-action creams',
    drugPattern: /\b(?:triple[\s-]*action|betamethasone|topical\s+steroid|steroid\s+eye\s+drop|steroid\s+cream)\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|stop|discontinue|do\s+not|don't|never|contraindicated)\b[^.!;\n]{0,70}\b(?:triple[\s-]*action|steroid|combination\s+cream)\b/i,
  },
  {
    drugLabel: 'ciprofloxacin or co-trimoxazole',
    drugPattern: /\b(?:ciprofloxacin|co[\s-]*trimoxazole|septrin)\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|do\s+not|don't|never|contraindicated)\b[^.!;\n]{0,65}\b(?:ciprofloxacin|co[\s-]*trimoxazole)\b/i,
  },
  {
    drugLabel: 'OTC cough syrups / suppressants',
    drugPattern: /\b(?:dextromethorphan|codeine|cough\s+syrup|cough\s+suppressant)\b/i,
    avoidContextPattern: /\b(?:refuse|avoid|not\s+sell|do\s+not|don't|never|against)\b[^.!;\n]{0,65}\b(?:cough\s+syrup|cough\s+suppressant|codeine|dextromethorphan)\b/i,
  },
  {
    drugLabel: 'double-dose combined oral contraceptives',
    drugPattern: /\b(?:double|two\s+tablets|2\s+tablets)\b[^.!;\n]{0,40}\b(?:microgynon|pill|ocp|contraceptive)\b/i,
    avoidContextPattern: /\b(?:against|avoid|do\s+not|don't|never|ineffective)\b[^.!;\n]{0,55}\b(?:doubl|two\s+tablets|microgynon)\b/i,
  },
];

function expandClinicalText(raw: string): string {
  let text = normalizeSpelling(raw.toLowerCase());
  for (const [pattern, replacement] of CLINICAL_SYNONYM_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  return normalizeText(text);
}

function extractRubricKeywords(text: string): string[] {
  const expanded = expandClinicalText(text);
  if (!expanded) return [];
  const tokens = expanded
    .split(' ')
    .filter((token) => token.length >= 3 && !RUBRIC_STOP_WORDS.has(token));
  return Array.from(new Set(tokens));
}

function hasNegationNearMatch(text: string, matchIndex: number): boolean {
  const start = Math.max(0, matchIndex - 55);
  const end = Math.min(text.length, matchIndex + 55);
  const windowText = text.slice(start, end);
  return /\b(?:no|not|never|avoid|avoided|refuse|refused|stop|stopped|withhold|do not|don't|contraindicated|without|unsafe|harmful|against)\b/i.test(
    windowText,
  );
}

export function gradePharmacyCaseAgainstAnswerKey(
  input: DeterministicCaseRubricInput,
): ClinicalCaseGrading {
  const studentDiagnosis = input.studentDiagnosis.trim();
  const studentTreatment = input.studentTreatment.trim();
  const expectedDiagnosis =
    input.answerKey?.expectedDiagnosis?.trim() ||
    input.caseRecord.title?.trim() ||
    'Community pharmacy clinical triage';
  const expectedDisposition = input.answerKey?.expectedDisposition?.trim() || '';
  const expectedTreatmentSteps = (input.answerKey?.expectedTreatment ?? [])
    .map((step) => step.trim())
    .filter(Boolean);
  const keyReasoningPoints = (input.answerKey?.keyReasoningPoints ?? [])
    .map((point) => point.trim())
    .filter(Boolean);

  const expectedTreatmentDisplay =
    expectedTreatmentSteps.length > 0
      ? expectedTreatmentSteps
      : expectedDisposition
      ? [expectedDisposition]
      : [];

  // 1. Score working impression / diagnosis (up to 45 points)
  const diagComparison = areDiagnosesClinicallyEquivalent(
    studentDiagnosis,
    expectedDiagnosis,
    [input.caseRecord.title, input.caseRecord.topic].filter(Boolean).join(' '),
  );

  let diagnosisScore = 0;
  let diagnosisCorrect = false;
  let diagnosisPartialMatch = false;
  const correctPoints: string[] = [];
  const missingPoints: string[] = [];
  const matchedTreatmentSteps: string[] = [];
  const missedTreatmentSteps: string[] = [];
  const corrections: string[] = [];

  if (diagComparison.exactMatch) {
    diagnosisScore = 45;
    diagnosisCorrect = true;
    correctPoints.push(`Accurate working diagnosis: ${expectedDiagnosis}`);
  } else if (diagComparison.matched) {
    diagnosisScore = 39;
    diagnosisCorrect = true;
    diagnosisPartialMatch = true;
    correctPoints.push(
      `Accepted "${studentDiagnosis}" as clinically equivalent to "${expectedDiagnosis}".`,
    );
    missingPoints.push(`Full STG wording: ${expectedDiagnosis}`);
  } else {
    const studentDiagTokens = extractRubricKeywords(studentDiagnosis);
    const expectedDiagTokens = extractRubricKeywords(
      `${expectedDiagnosis} ${input.caseRecord.title ?? ''} ${input.caseRecord.topic ?? ''}`,
    );
    const overlap = studentDiagTokens.filter((st) =>
      expectedDiagTokens.some((et) => tokensFuzzyMatch(st, et)),
    );
    if (overlap.length >= 2 && !containsExplicitNegation(studentDiagnosis)) {
      diagnosisScore = 32;
      diagnosisCorrect = true;
      diagnosisPartialMatch = true;
      correctPoints.push(
        `Identified key clinical features of the condition ("${studentDiagnosis}").`,
      );
      missingPoints.push(`Full STG diagnosis: ${expectedDiagnosis}`);
    } else if (overlap.length === 1 && !containsExplicitNegation(studentDiagnosis)) {
      diagnosisScore = 18;
      diagnosisCorrect = false;
      missingPoints.push(`Expected diagnosis / clinical problem: ${expectedDiagnosis}`);
    } else {
      diagnosisScore = 0;
      diagnosisCorrect = false;
      missingPoints.push(`Expected diagnosis / clinical problem: ${expectedDiagnosis}`);
    }
  }

  // 2. Check for unsafe contraindicated drug recommendations in the student's plan
  const rubricTextCombined = [expectedDisposition, ...expectedTreatmentSteps, ...keyReasoningPoints].join(' ');
  const blockedDrugNames: string[] = [];
  for (const check of CONTRAININDICATED_DRUG_CHECKS) {
    if (!check.avoidContextPattern.test(rubricTextCombined)) continue;
    const match = check.drugPattern.exec(studentTreatment);
    if (match && !hasNegationNearMatch(studentTreatment, match.index)) {
      blockedDrugNames.push(check.drugLabel);
      corrections.push(
        `Safety warning: Do not sell or recommend ${check.drugLabel} for this patient.`,
      );
    }
  }

  // 3. Score management, Act 857 safety, counseling, and referral steps (up to 55 points)
  const studentPlanTokens = extractRubricKeywords(`${studentDiagnosis} ${studentTreatment}`);
  const studentActionTokens = extractRubricKeywords(studentTreatment);
  const rubricSteps = [
    ...(expectedDisposition ? [expectedDisposition] : []),
    ...expectedTreatmentSteps,
  ];

  let matchedStepCount = 0;
  for (const step of rubricSteps) {
    const stepTokens = extractRubricKeywords(step);
    const matchedTokens = stepTokens.filter((rt) =>
      studentPlanTokens.some((st) => tokensFuzzyMatch(st, rt)),
    );
    const ratio = stepTokens.length > 0 ? matchedTokens.length / stepTokens.length : 0;
    const isAvoidStep = /\b(?:do not|don't|refuse|avoid|never|stop)\b/i.test(step);
    const avoidedInStudent =
      !isAvoidStep ||
      (blockedDrugNames.length === 0 && studentActionTokens.includes('avoid_refuse'));

    if ((matchedTokens.length >= 2 || (stepTokens.length <= 4 && ratio >= 0.4)) && avoidedInStudent) {
      matchedStepCount += 1;
      correctPoints.push(step);
      matchedTreatmentSteps.push(step);
    } else {
      missingPoints.push(step);
      missedTreatmentSteps.push(step);
    }
  }

  // Bonus check for key reasoning points not already matched
  for (const point of keyReasoningPoints) {
    const pointTokens = extractRubricKeywords(point);
    const hits = pointTokens.filter((rt) =>
      studentPlanTokens.some((st) => tokensFuzzyMatch(st, rt)),
    );
    if (hits.length >= 2) {
      correctPoints.push(point);
    }
  }

  const allRubricTokens = extractRubricKeywords(rubricSteps.join(' '));
  const coveredRubricTokens = allRubricTokens.filter((rt) =>
    studentPlanTokens.some((st) => tokensFuzzyMatch(st, rt)),
  );
  const keywordRecall =
    allRubricTokens.length > 0 ? Math.min(1, coveredRubricTokens.length / Math.min(14, allRubricTokens.length)) : 0.6;
  const stepRatio = rubricSteps.length > 0 ? matchedStepCount / rubricSteps.length : 0.65;
  const blendedRatio = Math.min(1, stepRatio * 0.7 + keywordRecall * 0.35);

  let managementScore = Math.round(blendedRatio * 55);
  if (studentActionTokens.length >= 4 && managementScore < 18) {
    managementScore = 18;
  }
  managementScore = Math.max(0, managementScore - blockedDrugNames.length * 15);

  const totalScore = Math.max(0, Math.min(100, diagnosisScore + managementScore));
  const diagnosisPct = Math.max(0, Math.min(100, Math.round((diagnosisScore / 45) * 100)));
  const treatmentPct = Math.max(0, Math.min(100, Math.round((managementScore / 55) * 100)));

  const shortenStepPhrase = (step: string): string => {
    const firstSentence = step.split(/[:.;]/)[0]?.trim() || step.trim();
    return firstSentence.length > 70 ? `${firstSentence.slice(0, 67).trim()}...` : firstSentence;
  };

  let diagnosisFeedback = '';
  if (diagnosisCorrect && !diagnosisPartialMatch) {
    diagnosisFeedback = `Your diagnosis matches ${expectedDiagnosis}.`;
  } else if (diagnosisCorrect) {
    diagnosisFeedback = `Good call — "${studentDiagnosis}" matches ${expectedDiagnosis}. Using the full guideline name is best.`;
  } else if (diagnosisPct > 0) {
    diagnosisFeedback = `Close, but too general. The patient's symptoms point specifically to ${expectedDiagnosis}.`;
  } else {
    diagnosisFeedback = `Your answer does not fit these symptoms. The clues point to ${expectedDiagnosis}.`;
  }

  const treatmentFeedbackParts: string[] = [];
  if (blockedDrugNames.length > 0) {
    treatmentFeedbackParts.push(
      `Avoid ${blockedDrugNames.join(' and ')} here because it puts this patient at risk.`,
    );
  }
  if (rubricSteps.length > 0 && matchedStepCount === rubricSteps.length && blockedDrugNames.length === 0) {
    treatmentFeedbackParts.push('You included all the key treatment, safety, and counseling steps.');
  } else if (matchedStepCount > 0) {
    const missedPreview = missedTreatmentSteps.slice(0, 2).map(shortenStepPhrase);
    treatmentFeedbackParts.push(
      missedPreview.length > 0
        ? `You got ${matchedStepCount} of ${rubricSteps.length} key steps right. Also remember to include: ${missedPreview.join('; ')}.`
        : `You covered ${matchedStepCount} of ${rubricSteps.length} key steps cleanly.`,
    );
  } else {
    const missedPreview = missedTreatmentSteps.slice(0, 2).map(shortenStepPhrase);
    treatmentFeedbackParts.push(
      missedPreview.length > 0
        ? `Your plan missed core actions for this patient, especially: ${missedPreview.join('; ')}.`
        : 'Your plan missed the main treatment and referral steps for this case.',
    );
  }
  const treatmentFeedback = treatmentFeedbackParts.join(' ');

  let overallExplanation = '';
  if (diagnosisCorrect && treatmentPct >= 70) {
    overallExplanation = `Great work — you recognized ${expectedDiagnosis} and outlined a safe, solid treatment plan.`;
  } else if (!diagnosisCorrect && treatmentPct >= 50) {
    overallExplanation = `Your diagnosis wasn't right for this case, though you still picked useful parts of the right treatment.`;
  } else if (diagnosisCorrect) {
    overallExplanation = `You spotted the right condition (${expectedDiagnosis}), but important treatment or safety steps were missing.`;
  } else {
    overallExplanation = `Both your diagnosis and treatment plan missed key parts of this case. Compare your answers with the correct ones below.`;
  }

  const baseGrading: ClinicalCaseGrading = {
    score: totalScore,
    diagnosisCorrect,
    diagnosisScore: diagnosisPct,
    treatmentScore: treatmentPct,
    diagnosisFeedback,
    treatmentFeedback,
    studentDiagnosis,
    studentTreatment,
    expectedDiagnosis,
    expectedTreatment: expectedTreatmentDisplay,
    correctPoints: Array.from(new Set(correctPoints)).slice(0, 6),
    missingPoints: Array.from(new Set(missingPoints)).slice(0, 6),
    corrections: Array.from(new Set(corrections)),
    explanation: overallExplanation,
    stgReferences: input.caseRecord.citations ?? [],
  };

  return reconcileGenerousCaseGrading(
    baseGrading,
    studentDiagnosis,
    input.caseRecord.title,
  );
}
