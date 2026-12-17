import type { CaseDifficulty, ClinicalCaseRecord } from '../types/medpilot';

export const LOCAL_PHARMACY_CASE_ID_PREFIX = 'rx-case-';

export const PHARMACY_SCENARIO_DOMAINS: ReadonlyArray<string> = [
  'Walk-in fever patient demanding antimalarial tablets without an RDT (differentiate malaria vs UTI/viral illness; GHS RDT-first policy)',
  'Caregiver at the counter seeking antidiarrhoeal medicine for a young child with watery stools and lethargy (ORS + zinc vs dehydration danger-sign referral)',
  'Patient requesting strong antacids/PPIs for worsening epigastric burning with dark tarry stools while taking OTC diclofenac (NSAID GI bleed red flag)',
  'Customer asking for antibiotic eye drops for a painful unilateral red eye with photophobia and blurred vision (keratitis/glaucoma red flag vs simple conjunctivitis)',
  'Young adult requesting a steroid-antifungal combination cream for an itchy scaly circular rash on the arm (tinea corporis vs topical steroid masking)',
  'Customer buying cough syrup for a 4-week productive cough with night sweats and weight loss (suspected TB prompt referral vs repeated OTC suppression)',
  'Middle-aged adult complaining of chest heaviness while walking, asking for "gas/acidity" medicine (ACS emergency referral vs dyspepsia)',
  'Patient taking diabetes medication (glimepiride or insulin) feeling shaky, sweaty, and confused after skipping a meal (hypoglycemia first aid & medication review)',
  'Hypertensive patient experiencing persistent dry hacking cough since starting lisinopril, asking for cough suppressants (ACE-inhibitor ADR triage)',
  'Patient on warfarin asking for OTC ibuprofen or metronidazole for dental pain (serious DDI / bleeding risk & safe analgesic alternative)',
  'Woman quietly requesting medicine for vaginal discharge accompanied by lower abdominal pain and missed period (PID / possible ectopic pregnancy urgent referral)',
  'Customer developing hives, lip swelling, and wheezing 20 minutes after taking an oral penicillin/antibiotic (anaphylaxis emergency response)',
  'Asthmatic patient purchasing multiple salbutamol inhalers every month without using an inhaled corticosteroid preventer (poor asthma control & pharmacist counseling)',
  'Elderly hyperopic patient asking for an OTC cold decongestant/antihistamine despite narrow-angle glaucoma symptoms or severe urinary hesitancy',
  'Patient asking for strong OTC painkillers for acute back pain with new groin/saddle numbness and difficulty urinating (cauda equina emergency referral)',
];

export function isLocalPharmacyCaseId(caseId?: string | null): boolean {
  return typeof caseId === 'string' && caseId.startsWith(LOCAL_PHARMACY_CASE_ID_PREFIX);
}

const MAX_REMOTE_TOPIC_LENGTH = 195;

export function buildRemotePharmacyTopicDirective(topic?: string, seedIndex?: number): string {
  const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
  if (cleanTopic) {
    const directive = `Community pharmacy counter case on ${cleanTopic} (retail OTC/STG triage & referral, not hospital)`;
    return directive.length <= MAX_REMOTE_TOPIC_LENGTH
      ? directive
      : directive.slice(0, MAX_REMOTE_TOPIC_LENGTH).trim();
  }
  const idx =
    typeof seedIndex === 'number' && Number.isFinite(seedIndex)
      ? Math.abs(Math.floor(seedIndex)) % PHARMACY_SCENARIO_DOMAINS.length
      : Math.floor(Math.random() * PHARMACY_SCENARIO_DOMAINS.length);
  const picked = PHARMACY_SCENARIO_DOMAINS[idx] || PHARMACY_SCENARIO_DOMAINS[0];
  const directive = `Pharmacy counter (not hospital): ${picked}`;
  return directive.length <= MAX_REMOTE_TOPIC_LENGTH
    ? directive
    : directive.slice(0, MAX_REMOTE_TOPIC_LENGTH).trim();
}

export function buildPharmacyCaseGenerationPrompt(params: {
  difficulty: CaseDifficulty;
  topic?: string;
  recentSummaries?: string[];
  variationSeed: string;
}): string {
  const cleanTopic = typeof params.topic === 'string' ? params.topic.trim() : '';
  const difficultyGuide =
    params.difficulty === 'easy'
      ? 'Straightforward community pharmacy counter presentation with clear WWHAM history, minor ailment management under Ghana STG / OTCMS scope, or a textbook red flag.'
      : params.difficulty === 'hard'
      ? 'Nuanced pharmacy counter dilemma involving polypharmacy drug interactions, masking/disguised symptoms, special populations (pregnancy/paediatrics/renal impairment), or subtle red flags disguised as a routine OTC request.'
      : 'Realistic everyday Ghanaian community pharmacy consultation requiring structured WWHAM differential reasoning, RDT/medicine-history verification, and deciding between safe pharmacist management vs timely referral.';

  const avoidBlock =
    params.recentSummaries && params.recentSummaries.length > 0
      ? `Previously generated cases (DO NOT repeat these exact scenarios or complaints):\n${params.recentSummaries
          .slice(0, 12)
          .map((s, idx) => `${idx + 1}. ${s}`)
          .join('\n')}`
      : '';

  const fallbackPoolHint = cleanTopic
    ? `Requested pharmacy counter focus / topic: "${cleanTopic}". Frame the case authentically as a walk-in patient, caregiver, or prescription-holder at a Ghanaian community pharmacy.`
    : `Choose ONE distinct community pharmacy scenario domain (inspired by scenarios like: ${PHARMACY_SCENARIO_DOMAINS.slice(0, 6).join('; ')}) and invent completely original patient details (seed: ${params.variationSeed}).`;

  return [
    `Generate ONE original Ghana community/retail pharmacy case study at "${params.difficulty.toUpperCase()}" difficulty.`,
    `Difficulty guidance: ${difficultyGuide}`,
    fallbackPoolHint,
    avoidBlock,
    'Strict Community Pharmacy Rules:',
    '1. Setting MUST be a retail/community pharmacy counter — NEVER a hospital ward, ICU, operating theatre, or inpatient clinic.',
    '2. Do NOT include hospital-only diagnostics (NO arterial blood gases, CT/MRI scans, chest X-rays, troponin, serum creatinine/electrolyte panels, blood cultures, or lumbar puncture).',
    '3. Only include information obtainable at a pharmacy counter: what the customer/patient asks for, WWHAM history, current OTC/prescription/herbal medicines, externally visible signs, and optionally basic pharmacy point-of-care checks (BP cuff, thermometer, glucometer, or Malaria RDT result/status).',
    '4. Never mention the final diagnosis or "case answer" inside presentingComplaint or history; save the full diagnostic title strictly for the hidden `title` and `answerKey` fields.',
    '5. Align all expected management with Ghana Standard Treatment Guidelines (7th Ed), GHS Malaria Guidelines (RDT before antimalarials), and Ghana Pharmacy Council / Act 857 scope (when a pharmacist can dispense/counsel OTC or STG items vs when same-day or emergency 112 referral is mandatory).',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildPharmacyCaseGradingPrompt(params: {
  caseRecord: ClinicalCaseRecord;
  answerKey?: {
    expectedDiagnosis?: string;
    expectedDisposition?: string;
    expectedTreatment?: string[];
    keyReasoningPoints?: string[];
  };
  studentDiagnosis: string;
  studentTreatment: string;
}): string {
  const c = params.caseRecord.case;
  const caseContext = [
    `Difficulty: ${params.caseRecord.difficulty}`,
    c.patient ? `Patient at Counter: ${c.patient}` : '',
    c.presentingComplaint ? `Counter Request / Complaint: ${c.presentingComplaint}` : '',
    c.history ? `Consultation & Medication History: ${c.history}` : '',
    c.symptoms?.length ? `Reported Symptoms: ${c.symptoms.join('; ')}` : '',
    c.vitalSigns?.length ? `Pharmacy Checks / Vitals: ${c.vitalSigns.join('; ')}` : '',
    c.examinationFindings?.length ? `Visible Observations: ${c.examinationFindings.join('; ')}` : '',
    c.investigations?.length ? `Pharmacy POC Tests (e.g., RDT/Glucometer): ${c.investigations.join('; ')}` : '',
    c.task ? `Task: ${c.task}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const rubricBlock = params.answerKey
    ? [
        `Reference Expected Impression/Diagnosis: ${params.answerKey.expectedDiagnosis || params.caseRecord.title}`,
        params.answerKey.expectedDisposition
          ? `Reference Pharmacy Disposition: ${params.answerKey.expectedDisposition}`
          : '',
        params.answerKey.expectedTreatment?.length
          ? `Reference Pharmacy Management Steps:\n${params.answerKey.expectedTreatment.map((t) => `- ${t}`).join('\n')}`
          : '',
        params.answerKey.keyReasoningPoints?.length
          ? `Key Reasoning Points:\n${params.answerKey.keyReasoningPoints.map((p) => `- ${p}`).join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : `Case Title Reference: ${params.caseRecord.title}`;

  return [
    'Grade the pharmacy student\'s response to this Ghanaian community pharmacy counter case study.',
    '',
    '=== PHARMACY CASE VIGNETTE ===',
    caseContext,
    '',
    '=== REFERENCE PHARMACY ANSWER KEY ===',
    rubricBlock,
    '',
    '=== STUDENT SUBMISSION ===',
    `Working Impression / Differential: ${params.studentDiagnosis}`,
    `Pharmacy Management, Counseling & Referral Plan: ${params.studentTreatment}`,
    '',
    'Grading Criteria (Be Generous on Equivalent Diagnoses):',
    '- Score 0–100 fairly based on clinical pharmacy safety, differential reasoning, Ghana STG / GHS RDT compliance, Act 857 scope (no unlawful POM dispensing without prescription/authority), patient counseling, and appropriate referral urgency.',
    '- Return `score` (0–100 overall) plus two separate section scores 0–100: `diagnosisScore` (for their working diagnosis) and `treatmentScore` (for their medicines, dosing, counseling, safety, and referral).',
    '- IMPORTANT Diagnosis Fairness Rule: Students often type concise, everyday, abbreviated, or slightly differently worded illness names instead of the exact formal Ghana STG title (for example: "malaria" for "Uncomplicated Plasmodium falciparum malaria", "UTI" for "Acute uncomplicated cystitis", "ringworm" for "Tinea corporis", "stomach ulcer" for "NSAID-induced peptic ulcer disease", "TB" for "Pulmonary tuberculosis", or "glaucoma" for "Acute angle-closure glaucoma").',
    '- If the student\'s diagnosis clinically refers to the SAME illness or core emergency concern as the expected diagnosis, you MUST set diagnosisCorrect = true and award generous credit (`diagnosisScore` 80–90 for equivalent/shorter naming, 100 for exact STG specificity, gently noting the full STG phrasing in `diagnosisFeedback`). Only mark diagnosisCorrect = false when the student identifies a genuinely different condition or misses the core clinical problem.',
    '- Write `explanation` (1–2 short, clear plain-English sentences summarizing the overall result), `diagnosisFeedback` (1–2 short plain-English sentences explaining why their diagnosis was right, close, or wrong), and `treatmentFeedback` (1–2 short plain-English sentences explaining what they got right and what important steps or safety checks were missing). Speak directly to the student using "You/Your" — never write "the user" or stiff textbook jargon.',
    '- Populate expectedDiagnosis, expectedTreatment (clear, numbered or step-by-step pharmacy actions), correctPoints, missingPoints, corrections (explicitly flag unsafe OTC/steroid/antibiotic/NSAID sales if suggested), and stgReferences.',
  ].join('\n');
}

export function mergeCaseRecords(
  primaryCases: ReadonlyArray<ClinicalCaseRecord>,
  secondaryCases: ReadonlyArray<ClinicalCaseRecord>,
): ClinicalCaseRecord[] {
  const seen = new Set<string>();
  const merged: ClinicalCaseRecord[] = [];

  for (const item of [...primaryCases, ...secondaryCases]) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }

  return merged.sort((a, b) => {
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    return 0;
  });
}
